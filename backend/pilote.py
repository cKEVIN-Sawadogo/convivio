"""
Le pilote mesuré (ADR-010, chantier hors des lots, 2026-11-19).

Pourquoi : le recentrage (la carte devient la page de l'invité, l'étape 2
refaite, une ouverture par fête) doit être éprouvé sur 5 à 10 vraies fêtes
avant d'ouvrir le site. Ce module dit, pour chaque fête du pilote, ce que
l'ADR-010 demande de mesurer :

  · le PASSAGE DE L'ÉTAPE 2 (la carte) : la création est-elle allée au-delà ?
    et ce que l'organisateur y a choisi (ambiance, tête, formule, ouverture) ;
  · les ENVOIS : combien d'invitations sont parties ;
  · les OUVERTURES et le TAUX DE RÉPONSE, et le délai médian entre l'envoi
    et la réponse ;
  · les SCANS à la porte : entrées, passages forcés, entrées hors ligne.

DES COMPTES, JAMAIS DE NOMS. Rien de ce qui sort d'ici ne nomme un invité :
le pilote mesure le produit, pas les gens. La console est réservée à
l'administrateur ; les chiffres restent ceux d'une fête qu'il suit avec
l'accord de l'organisateur (à recueillir hors du produit — dit dans le
RUNBOOK).

Une fête entre au pilote par la console (`evenements.pilote`, migration
0059) ; chaque entrée et sortie est notée au journal.
"""
import statistics
from datetime import datetime, timezone

from sqlalchemy import func, select

ETAPES = ("fete", "carte", "invites", "envoi")


def _aware(d):
    return d.replace(tzinfo=timezone.utc) if d is not None and d.tzinfo is None else d


def mesures(s, ev):
    """Les chiffres d'une fête du pilote. Des comptes, aucun nom."""
    import ambiances
    from models import Arrivee, Invite

    invites = s.scalars(select(Invite).where(Invite.evenement_id == ev.id)).all()
    total = len(invites)
    envoyes = [i for i in invites if i.envoyee_le]
    ouverts = sum(1 for i in invites if i.ouverte_le)
    presents = sum(1 for i in invites if i.rsvp_reponse == "present")
    absents = sum(1 for i in invites if i.rsvp_reponse == "absent")
    repondus = presents + absents
    delais = [(_aware(i.rsvp_le) - _aware(i.envoyee_le)).total_seconds() / 3600
              for i in envoyes if i.rsvp_le and i.rsvp_reponse and _aware(i.rsvp_le) >= _aware(i.envoyee_le)]
    entrees = s.scalar(select(func.count(func.distinct(Arrivee.invite_id))).where(Arrivee.evenement_id == ev.id)) or 0
    forces = s.scalar(select(func.count()).select_from(Arrivee).where(
        Arrivee.evenement_id == ev.id, Arrivee.force.is_(True))) or 0
    hors_ligne = s.scalar(select(func.count()).select_from(Arrivee).where(
        Arrivee.evenement_id == ev.id, Arrivee.motif.like("hors_ligne%"))) or 0

    etape = ev.creation_etape or ""
    # Passée : la création est allée au-delà de la carte, ou elle est finie
    # (étape vide) avec des invités — une fête créée avant le suivi des
    # étapes n'a pas d'étape notée.
    etape2 = etape in ("invites", "envoi") or (etape == "" and total > 0)
    reglages = ambiances.reglages(ev)
    return {
        "id": ev.id,
        "titre": ev.titre or " & ".join(x for x in (ev.nom_marie, ev.nom_mariee) if x) or "",
        "type": ev.genre or ev.type or "",
        "date": ev.date_ceremonie or "",
        "creation": {"etape": etape, "etape2_passee": etape2},
        "carte": {
            "ambiance": reglages["ambiance_effective"], "ambiance_choisie": bool(reglages["ambiance"]),
            "tete": reglages["tete"], "formule": reglages["formule"].get("mode"),
            "ouverture": reglages["ouverture"],
        },
        "invites": total,
        "envoyes": len(envoyes),
        "ouverts": ouverts,
        "repondus": repondus,
        "presents": presents,
        "absents": absents,
        # Le taux de réponse se rapporte aux invitations PARTIES : une
        # invitation jamais envoyée ne peut pas recevoir de réponse.
        "taux_reponse": round(repondus / len(envoyes), 3) if envoyes else None,
        "delai_median_h": round(statistics.median(delais), 1) if delais else None,
        "scans": {"entrees": entrees, "forces": forces, "hors_ligne": hors_ligne},
    }


def lister(s):
    from models import Evenement
    fetes = s.scalars(select(Evenement).where(Evenement.pilote.is_(True))
                      .order_by(Evenement.date_ceremonie)).all()
    lignes = [mesures(s, ev) for ev in fetes]
    envoyes = sum(l["envoyes"] for l in lignes)
    repondus = sum(l["repondus"] for l in lignes)
    return {
        "fetes": lignes,
        "ensemble": {
            "fetes": len(lignes),
            "etape2_passee": sum(1 for l in lignes if l["creation"]["etape2_passee"]),
            "envoyes": envoyes,
            "repondus": repondus,
            "taux_reponse": round(repondus / envoyes, 3) if envoyes else None,
            "entrees": sum(l["scans"]["entrees"] for l in lignes),
        },
    }


def chercher(s, q):
    """Les fêtes à proposer pour le pilote : par identifiant, ou par l'adresse
    du compte organisateur (pour l'administrateur seul)."""
    from models import Compte, Evenement
    q = (q or "").strip()
    if not q:
        return []
    fetes = []
    ev = s.get(Evenement, q)
    if ev:
        fetes.append(ev)
    if "@" in q:
        compte = s.scalar(select(Compte).where(func.lower(Compte.email) == q.lower()))
        if compte:
            fetes += s.scalars(select(Evenement).where(Evenement.compte_id == compte.id)).all()
    return [{"id": e.id, "titre": e.titre or " & ".join(x for x in (e.nom_marie, e.nom_mariee) if x) or "",
             "date": e.date_ceremonie or "", "pilote": bool(e.pilote)} for e in fetes[:20]]


def changer(s, admin, ev, pilote):
    import journal
    ev.pilote = bool(pilote)
    journal.noter(s, "pilote_entree" if pilote else "pilote_sortie", admin, commit=False,
                  details={"evenement": ev.id})
    s.commit()


def installer(app, db):
    from flask import g, jsonify, request
    import security as sec
    from models import Evenement

    @app.get("/api/console/pilote")
    @sec.admin_required
    def console_pilote():
        return jsonify(lister(db()))

    @app.get("/api/console/pilote/chercher")
    @sec.admin_required
    def console_pilote_chercher():
        return jsonify(chercher(db(), request.args.get("q", "")))

    @app.post("/api/console/evenements/<evenement_id>/pilote")
    @sec.admin_required
    def console_pilote_changer(evenement_id):
        s = db()
        ev = s.get(Evenement, evenement_id)
        if not ev:
            return jsonify({"erreur": "Fête introuvable"}), 404
        changer(s, g.compte, ev, (request.get_json(silent=True) or {}).get("pilote"))
        return jsonify({"id": ev.id, "pilote": bool(ev.pilote)})
