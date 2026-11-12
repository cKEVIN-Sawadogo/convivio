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
- SUSPENDU : les fêtes du compte continuent ; ses invités gardent leurs liens.
- BANNI : ses fêtes ne sont plus servies — chaque route d'une fête répond
  « Désolé, cet événement n'est plus disponible » (décision de Christian,
  2026-11-08 ; contrôle central dans app.py). Rien n'est effacé : réactiver
  le compte rend tout.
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

# Ce que voit un invité quand la fête appartient à un compte banni (app.py).
# Bilingue : l'invité n'a pas choisi de langue, il a juste ouvert un lien.
MESSAGE_FETE_INDISPONIBLE = ("Désolé, cet événement n'est plus disponible. · "
                             "Sorry, this event is no longer available.")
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
        "cagnottes_en_attente": nb(
            select(func.count(func.distinct(Evenement.compte_id))).select_from(Evenement)
            .join(Compte, Compte.id == Evenement.compte_id)
            .where(Evenement.cagnotte_active.is_(True), Compte.cagnotte_confiance.is_(False))),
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
        elif action == "equipe":
            # Phase 10·d : ce que l'équipe a fait (une ligne avec un acteur).
            req = req.where(EntreeJournal.acteur_id != "")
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
    # Qui, dans l'équipe, a fait le geste : l'adresse de l'acteur, lue en une
    # requête. Un acteur supprimé depuis garde son identifiant, sans adresse.
    from models import Compte
    ids = {l.acteur_id for l in lignes if l.acteur_id}
    acteurs = dict(s.execute(select(Compte.id, Compte.email).where(Compte.id.in_(ids))).all()) if ids else {}
    return [dict(l.to_dict(), libelle=journal.ACTIONS.get(l.action, l.action),
                 sensible=l.action in journal.SENSIBLES, acteur_email=acteurs.get(l.acteur_id, ""))
            for l in lignes]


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


# --- Cagnottes : approbation et versements (lot 2·b) --------------------------

MOYENS = {"interac": "Interac", "virement": "Virement bancaire", "autre": "Autre"}
JOURS_COMPTE_RECENT = 7
# Un seul donateur qui pèse plus de la moitié d'une cagnotte d'au moins trois
# dons : c'est le motif classique du fraudeur qui « donne » lui-même avec des
# cartes volées pour encaisser le versement.
PART_DONATEUR_DOMINANT = 0.5
TOLERANCE = 0.005   # arrondis au cent


def _signaux(compte, contributions, a):
    """Ce qui doit faire réfléchir avant de verser. Liste de codes."""
    signaux = []
    cree = _aware(compte.cree_le)
    if cree and a - cree < timedelta(days=JOURS_COMPTE_RECENT):
        signaux.append("compte_recent")
    if (compte.statut or "actif") != "actif":
        signaux.append("compte_non_actif")
    if len(contributions) >= 3:
        total = sum(float(c.montant or 0) for c in contributions)
        par_donateur = Counter()
        for c in contributions:
            par_donateur[(c.donateur or "").strip().lower() or "anonyme"] += float(c.montant or 0)
        if total > 0 and max(par_donateur.values()) / total > PART_DONATEUR_DOMINANT:
            signaux.append("donateur_dominant")
    return signaux


def _ligne_cagnotte(s, ev, a):
    from models import Contribution, Versement
    contributions = s.scalars(select(Contribution).where(
        Contribution.evenement_id == ev.id, Contribution.statut == "reussi")).all()
    versements = s.scalars(select(Versement).where(Versement.evenement_id == ev.id)
                           .order_by(Versement.cree_le.desc())).all()
    brut = round(sum(float(c.montant or 0) for c in contributions), 2)
    frais = round(sum(float(c.frais or 0) for c in contributions), 2)
    net = round(brut - frais, 2)
    verse = round(sum(float(v.montant or 0) for v in versements), 2)
    compte = ev.compte
    if not compte.cagnotte_confiance and ev.cagnotte_active:
        etat = "en_attente"
    elif ev.versements_bloques:
        etat = "bloquee"
    elif ev.cagnotte_active:
        etat = "ouverte"
    else:
        etat = "fermee"
    noms = " & ".join(x for x in (ev.nom_marie, ev.nom_mariee) if x)
    return {
        "evenement_id": ev.id,
        "titre": ev.titre or noms or "Sans titre",
        "date": ev.date_ceremonie or "",
        "devise": (ev.devise or config.DEVISE).upper(),
        "compte": {"id": compte.id, "email": compte.email, "nom": compte.nom,
                   "statut": compte.statut or "actif",
                   "confiance": bool(compte.cagnotte_confiance),
                   "cree_le": _aware(compte.cree_le).isoformat() if compte.cree_le else None},
        "etat": etat,
        "nb_contributions": len(contributions),
        "brut": brut, "frais": frais, "net": net, "verse": verse,
        "reste": round(net - verse, 2),
        "versements_bloques": bool(ev.versements_bloques),
        "versements_motif": ev.versements_motif or "",
        "versements": [v.to_dict() for v in versements],
        "signaux": _signaux(compte, contributions, a),
    }


def lister_cagnottes(s, filtre="", maintenant=None):
    """Les fêtes qui ont une cagnotte active OU de l'argent encaissé.

    Une cagnotte fermée qui a encore de l'argent à reverser reste dans la
    liste : c'est précisément celle qu'on oublierait.
    """
    from models import Contribution, Evenement
    a = maintenant or _maintenant()
    avec_argent = select(Contribution.evenement_id).where(Contribution.statut == "reussi")
    evs = s.scalars(select(Evenement).where(or_(Evenement.cagnotte_active.is_(True),
                                                Evenement.id.in_(avec_argent)))).all()
    lignes = [_ligne_cagnotte(s, ev, a) for ev in evs]
    if filtre == "en_attente":
        lignes = [l for l in lignes if l["etat"] == "en_attente"]
    elif filtre == "a_verser":
        lignes = [l for l in lignes if l["reste"] > TOLERANCE]
    elif filtre == "bloquees":
        lignes = [l for l in lignes if l["versements_bloques"]]
    # Ce qui attend une décision d'abord, puis ce qui reste dû, du plus gros au plus petit.
    ordre = {"en_attente": 0, "bloquee": 1, "ouverte": 2, "fermee": 3}
    return sorted(lignes, key=lambda l: (ordre[l["etat"]], -l["reste"]))


def decider_cagnotte(s, admin, compte, decision, motif):
    """Approuver (le compte devient de confiance) ou refuser (ses cagnottes se ferment)."""
    from models import Evenement
    motif = (motif or "").strip()
    if decision not in ("approuver", "refuser"):
        raise StatutRefuse("Décision inconnue.")
    if decision == "refuser" and len(motif) < 5:
        raise StatutRefuse("Un motif est obligatoire pour refuser (5 caractères au moins).")
    if len(motif) > MOTIF_MAX:
        raise StatutRefuse(f"Le motif dépasse {MOTIF_MAX} caractères.")
    if decision == "approuver":
        if (compte.statut or "actif") != "actif":
            raise StatutRefuse("Ce compte n'est pas actif : réactivez-le d'abord.")
        compte.cagnotte_confiance = True
        compte.cagnotte_confiance_le = _maintenant()
        s.commit()
        journal.noter(s, "cagnotte_approuvee", compte, acteur=admin, details={"motif": motif})
    else:
        fermees = 0
        for ev in s.scalars(select(Evenement).where(Evenement.compte_id == compte.id,
                                                    Evenement.cagnotte_active.is_(True))).all():
            ev.cagnotte_active = False
            fermees += 1
        compte.cagnotte_confiance = False
        compte.cagnotte_confiance_le = None
        s.commit()
        journal.noter(s, "cagnotte_refusee", compte, acteur=admin,
                      details={"motif": motif, "cagnottes_fermees": fermees})


def noter_versement(s, admin, ev, montant, moyen, reference, note=""):
    from models import Versement
    try:
        montant = round(float(montant), 2)
    except (TypeError, ValueError):
        raise StatutRefuse("Montant illisible.")
    reference = (reference or "").strip()
    note = (note or "").strip()
    if moyen not in MOYENS:
        raise StatutRefuse("Moyen de versement inconnu.")
    if montant == 0:
        raise StatutRefuse("Le montant ne peut pas être nul.")
    if len(reference) < 3:
        raise StatutRefuse("La référence du virement est obligatoire (3 caractères au moins).")
    if len(reference) > 200 or len(note) > MOTIF_MAX:
        raise StatutRefuse("Référence ou note trop longue.")
    ligne = _ligne_cagnotte(s, ev, _maintenant())
    if montant > 0:
        if ev.versements_bloques:
            raise StatutRefuse("Les versements de cette fête sont bloqués : débloquez-les d'abord.")
        if (ev.compte.statut or "actif") != "actif":
            raise StatutRefuse("Le compte n'est pas actif : aucun versement tant qu'il ne l'est pas.")
        if montant > ligne["reste"] + TOLERANCE:
            raise StatutRefuse(
                f"Le montant dépasse ce qui reste dû ({ligne['reste']:.2f} {ligne['devise']}).")
    else:
        # Une correction (montant négatif) annule une erreur de saisie : elle
        # doit dire pourquoi, et ne peut pas rendre le total versé négatif.
        if len(note) < 5:
            raise StatutRefuse("Une correction doit être expliquée dans la note.")
        if ligne["verse"] + montant < -TOLERANCE:
            raise StatutRefuse("La correction dépasse ce qui a été versé.")
    v = Versement(evenement_id=ev.id, montant=montant, devise=ligne["devise"], moyen=moyen,
                  reference=reference, note=note, acteur_id=admin.id)
    s.add(v)
    s.commit()
    journal.noter(s, "versement_note", ev.compte, acteur=admin, details={
        "evenement_id": ev.id, "montant": montant, "devise": ligne["devise"],
        "moyen": moyen, "reference": reference})
    return v


def bloquer_versements(s, admin, ev, bloque, motif):
    motif = (motif or "").strip()
    if bloque and len(motif) < 5:
        raise StatutRefuse("Un motif est obligatoire pour bloquer (5 caractères au moins).")
    if len(motif) > MOTIF_MAX:
        raise StatutRefuse(f"Le motif dépasse {MOTIF_MAX} caractères.")
    if bool(ev.versements_bloques) == bool(bloque):
        raise StatutRefuse("C'est déjà le cas.")
    ev.versements_bloques = bool(bloque)
    ev.versements_motif = motif if bloque else ""
    s.commit()
    journal.noter(s, "versements_bloques" if bloque else "versements_debloques", ev.compte,
                  acteur=admin, details={"evenement_id": ev.id, "motif": motif})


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

    @app.get("/api/console/cagnottes")
    @sec.admin_required
    def console_cagnottes():
        return jsonify(lister_cagnottes(db(), filtre=request.args.get("filtre", "")))

    @app.post("/api/console/comptes/<compte_id>/cagnotte")
    @sec.admin_required
    def console_decider_cagnotte(compte_id):
        s = db()
        compte = s.get(Compte, compte_id)
        if not compte:
            return jsonify({"erreur": "Compte introuvable"}), 404
        data = request.get_json(silent=True) or {}
        try:
            decider_cagnotte(s, g.compte, compte, data.get("decision", ""), data.get("motif", ""))
        except StatutRefuse as e:
            return jsonify({"erreur": str(e)}), 400
        return jsonify({"ok": True, "confiance": bool(compte.cagnotte_confiance)})

    def _fete(s, evenement_id):
        from models import Evenement
        return s.get(Evenement, evenement_id)

    @app.post("/api/console/evenements/<evenement_id>/versements")
    @sec.admin_required
    def console_noter_versement(evenement_id):
        s = db()
        ev = _fete(s, evenement_id)
        if not ev:
            return jsonify({"erreur": "Fête introuvable"}), 404
        d = request.get_json(silent=True) or {}
        try:
            noter_versement(s, g.compte, ev, d.get("montant"), d.get("moyen", ""),
                            d.get("reference", ""), d.get("note", ""))
        except StatutRefuse as e:
            return jsonify({"erreur": str(e)}), 400
        return jsonify(_ligne_cagnotte(s, ev, _maintenant()))

    @app.post("/api/console/evenements/<evenement_id>/blocage")
    @sec.admin_required
    def console_bloquer(evenement_id):
        s = db()
        ev = _fete(s, evenement_id)
        if not ev:
            return jsonify({"erreur": "Fête introuvable"}), 404
        d = request.get_json(silent=True) or {}
        try:
            bloquer_versements(s, g.compte, ev, bool(d.get("bloque")), d.get("motif", ""))
        except StatutRefuse as e:
            return jsonify({"erreur": str(e)}), 400
        return jsonify(_ligne_cagnotte(s, ev, _maintenant()))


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
