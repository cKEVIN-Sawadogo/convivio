"""
La console de contrôle (ADR-006 §2.4, lot 2).

Ce que Christian y trouve : qui se connecte (le journal), les comptes, et le
pouvoir de suspendre, bannir ou réactiver — chaque fois avec un motif.

Deux portes, et deux seulement
-------------------------------
1. Les routes `/api/console/*`, toutes derrière `admin_required` (404 pour
   tout autre compte : la console ne révèle pas qu'elle existe).
2. La ligne de commande, sur le serveur, pour accorder ou retirer le rôle :

       docker compose -f docker-compose.prod.yml exec backend \\
           python -m console promouvoir <adresse>
       ... python -m console retrograder <adresse>

   AUCUNE route ne change un rôle. Une route « faire de ce compte un admin »
   serait la première chose qu'un attaquant chercherait ; si elle n'existe
   pas, il n'y a rien à trouver. Pour devenir admin, il faut déjà tenir le
   serveur.

Garde-fous sur les statuts
---------------------------
- Un motif est exigé pour suspendre ou bannir (« chaque refus est motivé »).
- Un admin ne peut pas suspendre un autre admin, ni lui-même : on ne se
  ferme pas la porte de la console par une fausse manœuvre. Retirer d'abord le
  rôle par la ligne de commande.
- Suspendre ou bannir incrémente `jeton_version` : toutes les sessions du
  compte tombent immédiatement, en plus du contrôle de statut à chaque requête.
- Les événements du compte ne sont PAS touchés : les invités d'un organisateur
  suspendu gardent leurs liens. Couper un mariage n'est pas une décision que
  la console prend seule (ADR-006 §2.4, non décidé).
"""

import json
from collections import Counter
from datetime import date, datetime, timedelta, timezone

from flask import g, jsonify, request
from sqlalchemy import func, or_, select

import config
import journal
import security as sec

STATUTS = ("actif", "suspendu", "banni")
ACTION_DU_STATUT = {"actif": "compte_reactive", "suspendu": "compte_suspendu",
                    "banni": "compte_banni"}
MOTIF_MAX = 500
LIMITE_MAX = 200


def _maintenant():
    return datetime.now(timezone.utc)


def _aware(d):
    """SQLite rend des dates naïves ; PostgreSQL, des dates avec fuseau."""
    if d is None:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _serie_par_jour(dates, jours, aujourd_hui):
    """[{jour, n}] sur `jours` jours, jusqu'à aujourd'hui inclus, zéros compris.

    Les jours vides sont présents : un graphique qui saute les jours sans
    activité ment sur le rythme.
    """
    compte = Counter(_aware(d).date().isoformat() for d in dates if d)
    debut = aujourd_hui - timedelta(days=jours - 1)
    return [{"jour": (debut + timedelta(days=i)).isoformat(),
             "n": compte.get((debut + timedelta(days=i)).isoformat(), 0)}
            for i in range(jours)]


def resume(s, maintenant=None):
    from models import Compte, EntreeJournal, Evenement, InscriptionAttente
    a = maintenant or _maintenant()
    il_y_a_24h = a - timedelta(hours=24)
    il_y_a_7j = a - timedelta(days=7)
    il_y_a_14j = a - timedelta(days=14)

    def nb(requete):
        return s.scalar(requete) or 0

    par_action_24h = dict(s.execute(
        select(EntreeJournal.action, func.count())
        .where(EntreeJournal.quand >= il_y_a_24h)
        .group_by(EntreeJournal.action)).all())
    statuts = dict(s.execute(
        select(Compte.statut, func.count()).group_by(Compte.statut)).all())

    # `date_ceremonie` est une chaîne AAAA-MM-JJ ; une comparaison de chaînes
    # suffit et marche sur les deux bases.
    aujourd_hui = a.date()
    a_venir = nb(select(func.count()).select_from(Evenement)
                 .where(Evenement.date_ceremonie >= aujourd_hui.isoformat()))

    connexions = s.scalars(select(EntreeJournal.quand).where(
        EntreeJournal.action == "connexion", EntreeJournal.quand >= il_y_a_14j)).all()
    inscriptions = s.scalars(select(Compte.cree_le).where(Compte.cree_le >= il_y_a_14j)).all()

    return {
        "comptes": nb(select(func.count()).select_from(Compte)),
        "comptes_7j": nb(select(func.count()).select_from(Compte)
                         .where(Compte.cree_le >= il_y_a_7j)),
        "suspendus": statuts.get("suspendu", 0),
        "bannis": statuts.get("banni", 0),
        "connexions_24h": par_action_24h.get("connexion", 0),
        "echecs_24h": par_action_24h.get("connexion_echec", 0),
        "refus_24h": par_action_24h.get("connexion_refusee", 0),
        "evenements": nb(select(func.count()).select_from(Evenement)),
        "evenements_a_venir": a_venir,
        "attente_confirmes": nb(select(func.count()).select_from(InscriptionAttente)
                                .where(InscriptionAttente.confirme_le.isnot(None))),
        "attente_en_cours": nb(select(func.count()).select_from(InscriptionAttente)
                               .where(InscriptionAttente.confirme_le.is_(None))),
        "serie_connexions": _serie_par_jour(connexions, 14, aujourd_hui),
        "serie_inscriptions": _serie_par_jour(inscriptions, 14, aujourd_hui),
    }


def _entier(valeur, defaut, maxi):
    try:
        return max(1, min(int(valeur), maxi))
    except (TypeError, ValueError):
        return defaut


def lister_journal(s, action="", q="", avant="", limite=50):
    from models import EntreeJournal
    req = select(EntreeJournal).order_by(EntreeJournal.quand.desc())
    if action:
        if action == "sensibles":
            req = req.where(EntreeJournal.action.in_(sorted(journal.SENSIBLES)))
        else:
            req = req.where(EntreeJournal.action == action)
    if q:
        motif = f"%{q.strip().lower()}%"
        req = req.where(or_(EntreeJournal.email.like(motif), EntreeJournal.ip.like(motif)))
    if avant:
        try:
            req = req.where(EntreeJournal.quand < _aware(datetime.fromisoformat(avant)))
        except ValueError:
            pass
    lignes = s.scalars(req.limit(limite)).all()
    return [dict(l.to_dict(), libelle=journal.ACTIONS.get(l.action, l.action),
                 sensible=l.action in journal.SENSIBLES) for l in lignes]


def _compte_pour_console(c, nb_evenements, derniere_connexion):
    return {
        "id": c.id, "email": c.email, "nom": c.nom, "type": c.type,
        "role": c.role or "client", "statut": c.statut or "actif",
        "statut_motif": c.statut_motif or "",
        "statut_le": _aware(c.statut_le).isoformat() if c.statut_le else None,
        "cree_le": _aware(c.cree_le).isoformat() if c.cree_le else None,
        "abonnement_actif": bool(c.abonnement_actif),
        "evenements": nb_evenements,
        "derniere_connexion": _aware(derniere_connexion).isoformat() if derniere_connexion else None,
    }


def lister_comptes(s, q="", statut="", limite=50):
    from models import Compte, EntreeJournal, Evenement
    req = select(Compte).order_by(Compte.cree_le.desc())
    if q:
        motif = f"%{q.strip().lower()}%"
        req = req.where(or_(func.lower(Compte.email).like(motif),
                            func.lower(Compte.nom).like(motif)))
    if statut in STATUTS:
        req = req.where(Compte.statut == statut)
    comptes = s.scalars(req.limit(limite)).all()
    ids = [c.id for c in comptes]
    if not ids:
        return []
    nb_ev = dict(s.execute(select(Evenement.compte_id, func.count())
                           .where(Evenement.compte_id.in_(ids))
                           .group_by(Evenement.compte_id)).all())
    derniere = dict(s.execute(select(EntreeJournal.compte_id, func.max(EntreeJournal.quand))
                              .where(EntreeJournal.compte_id.in_(ids),
                                     EntreeJournal.action == "connexion")
                              .group_by(EntreeJournal.compte_id)).all())
    return [_compte_pour_console(c, nb_ev.get(c.id, 0), derniere.get(c.id)) for c in comptes]


class StatutRefuse(ValueError):
    """La demande de changement de statut est refusée. Texte pour l'admin."""


def changer_statut(s, admin, compte, statut, motif):
    motif = (motif or "").strip()
    if statut not in STATUTS:
        raise StatutRefuse("Statut inconnu.")
    if compte.id == admin.id:
        raise StatutRefuse("Vous ne pouvez pas changer votre propre statut.")
    if (compte.role or "client") == "admin":
        raise StatutRefuse("Ce compte est administrateur : retirez d'abord son rôle "
                           "sur le serveur (python -m console retrograder).")
    if statut != "actif" and len(motif) < 5:
        raise StatutRefuse("Un motif est obligatoire (5 caractères au moins).")
    if len(motif) > MOTIF_MAX:
        raise StatutRefuse(f"Le motif dépasse {MOTIF_MAX} caractères.")
    if (compte.statut or "actif") == statut:
        raise StatutRefuse("Le compte a déjà ce statut.")

    ancien = compte.statut or "actif"
    compte.statut = statut
    compte.statut_motif = motif if statut != "actif" else ""
    compte.statut_le = _maintenant()
    if statut != "actif":
        # Toutes les sessions tombent tout de suite.
        compte.jeton_version = (compte.jeton_version or 0) + 1
    s.commit()
    journal.noter(s, ACTION_DU_STATUT[statut], compte, acteur=admin,
                  details={"avant": ancien, "motif": motif})
    return compte


def installer(app, db, limiter):
    """Enregistre les routes de la console sur l'application Flask."""
    from models import Compte

    @app.get("/api/console/resume")
    @sec.admin_required
    def console_resume():
        return jsonify(resume(db()))

    @app.get("/api/console/journal")
    @sec.admin_required
    def console_journal():
        a = request.args
        return jsonify(lister_journal(
            db(), action=a.get("action", ""), q=a.get("q", ""), avant=a.get("avant", ""),
            limite=_entier(a.get("limite"), 50, LIMITE_MAX)))

    @app.get("/api/console/comptes")
    @sec.admin_required
    def console_comptes():
        a = request.args
        return jsonify(lister_comptes(db(), q=a.get("q", ""), statut=a.get("statut", ""),
                                      limite=_entier(a.get("limite"), 50, LIMITE_MAX)))

    @app.post("/api/console/comptes/<compte_id>/statut")
    @sec.admin_required
    def console_changer_statut(compte_id):
        s = db()
        compte = s.get(Compte, compte_id)
        if not compte:
            return jsonify({"erreur": "Compte introuvable"}), 404
        data = request.get_json(silent=True) or {}
        try:
            changer_statut(s, g.compte, compte, data.get("statut", ""), data.get("motif", ""))
        except StatutRefuse as e:
            return jsonify({"erreur": str(e)}), 400
        ligne = lister_comptes(s, q=compte.email, limite=1)
        return jsonify(ligne[0] if ligne else {})


# --- Ligne de commande (sur le serveur seulement) ------------------------------

def _cli(argv=None):
    import argparse
    p = argparse.ArgumentParser(
        prog="python -m console",
        description="Accorder ou retirer le rôle d'administrateur de la console.")
    p.add_argument("commande", choices=["promouvoir", "retrograder", "lister"])
    p.add_argument("email", nargs="?", default="")
    args = p.parse_args(argv)

    from db import SessionLocal
    from models import Compte
    s = SessionLocal()
    try:
        if args.commande == "lister":
            for c in s.scalars(select(Compte).where(Compte.role == "admin")).all():
                print(c.email)
            return 0
        email = args.email.strip().lower()
        compte = s.scalar(select(Compte).where(Compte.email == email)) if email else None
        if not compte:
            print(f"Aucun compte pour « {email} ». Le compte doit exister (inscription) avant.")
            return 1
        compte.role = "admin" if args.commande == "promouvoir" else "client"
        # Changer de rôle déconnecte : le nouveau rôle s'applique à une
        # session neuve, jamais à une session ouverte avant.
        compte.jeton_version = (compte.jeton_version or 0) + 1
        s.commit()
        print(f"{email} : rôle « {compte.role} ». Reconnectez-vous pour l'appliquer.")
        return 0
    finally:
        SessionLocal.remove()


if __name__ == "__main__":
    import sys
    sys.exit(_cli())
