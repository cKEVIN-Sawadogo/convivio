"""
La porte côté base (ADR-009) : rassembler les faits, appliquer `porte.decider`,
inscrire l'arrivée. `porte.py` reste pur (aucune base, aucune heure) ; ce
module-ci est le seul à lire et écrire pour lui.

Les quatre routes de la porte l'appellent toutes :
  · /api/scan/<ev>/verifier et /confirmer (scanner délégué : PIN ou clé) ;
  · /api/evenements/<ev>/verifier-qr et /confirmer-arrivee (organisateur).
Avant l'ADR-009, chacune décidait seule ; la règle sans « oui » et les moments
auraient dû être recopiés quatre fois.
"""
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

import fuseaux
import moments as moments_mod
import porte
from models import Arrivee, ClePorte, Invite, ReponseMoment


def maintenant_local(ev, maintenant=None):
    """'YYYY-MM-DD HH:MM' à l'heure de la FÊTE (UTC si son fuseau manque)."""
    maintenant = maintenant or datetime.now(timezone.utc)
    return maintenant.astimezone(fuseaux._zone(ev.fuseau or "")).strftime("%Y-%m-%d %H:%M")


def resoudre_moment(tous, ev, demande, maintenant=None):
    """Le moment de l'entrée : celui que l'agent a choisi s'il existe encore,
    sinon celui de l'heure (`porte.moment_courant`)."""
    if not tous:
        return porte.SANS_MOMENT
    if demande and demande in {m["id"] for m in tous}:
        return demande
    return porte.moment_courant(tous, ev.date_ceremonie or "", maintenant_local(ev, maintenant))


def peut_forcer(session, cle_id):
    """Le porteur peut-il forcer un passage ?

    · organisateur connecté, ou scanner ouvert par le PIN (cle_id vide) : oui —
      le PIN est celui de l'organisateur, il vaut l'organisateur ;
    · une clé du trousseau : seulement si l'organisateur l'a cochée
      « peut laisser passer ».
    """
    if not cle_id:
        return True
    cle = session.get(ClePorte, cle_id)
    return bool(cle and cle.peut_forcer and cle.revoquee_le is None)


def verdict(session, ev, inv, moment_demande="", maintenant=None):
    """Le verdict de la porte pour cet invité à cette entrée, avec les faits
    qui l'expliquent à l'agent."""
    tous = moments_mod.lister(session, ev.id)
    moment = resoudre_moment(tous, ev, moment_demande, maintenant)
    choisis = session.scalars(select(ReponseMoment.moment_id).where(
        ReponseMoment.invite_id == inv.id)).all()
    siens = porte.moments_de_l_invite(tous, inv.cote, inv.rsvp_reponse or "", choisis)
    deja = session.scalar(select(Arrivee).where(
        Arrivee.invite_id == inv.id, Arrivee.moment_id == moment))
    d = porte.decider(inv.rsvp_reponse or "", siens, moment, ev.porte_sans_oui, deja is not None)
    noms = {m["id"]: m["nom"] for m in tous}
    return dict(d, moment=moment, moment_nom=noms.get(moment, ""),
                moments_invite=[noms[i] for i in siens if i in noms],
                deja_heure=(deja.heure_arrivee or "") if deja else "")


def reponse_verifier(v, inv, vue_invite, table, mode, forcer_permis):
    """Le corps renvoyé au scanner par les deux routes « vérifier »."""
    return {
        # `autorise` garde son sens d'avant pour les écrans déjà ouverts :
        # vrai = l'agent peut faire entrer (avec ou sans avertissement).
        "autorise": v["verdict"] != porte.REFUSER,
        "verdict": v["verdict"],
        "raison": v["raison"],
        # Forçable PAR CE PORTEUR : une clé sans le droit voit « appelez
        # l'organisateur », jamais un bouton qui échouerait.
        "forcable": bool(v["forcable"] and forcer_permis),
        "moment": v["moment"],
        "moment_nom": v["moment_nom"],
        "moments_invite": v["moments_invite"],
        "deja_heure": v["deja_heure"],
        # Le nom est TOUJOURS renvoyé, refus compris : l'agent doit savoir
        # qui est devant lui pour appeler l'organisateur ou chercher l'erreur.
        "invite": vue_invite,
        "table": table,
        # L'invité de marque : l'agent le conduit à sa place (lot V1).
        "marque": bool(getattr(inv, "marque", False)),
        "accompagnants": inv.rsvp_nb or 0,
        "mode": mode,
    }


def confirmer(session, ev, inv, data, cle_id, forcer_permis, mode_admission, compte=None,
              maintenant=None):
    """Inscrit l'arrivée si la règle le permet. Renvoie (corps, statut HTTP).

    `data` : le corps reçu — `presents`, `heure`, `moment`, `forcer` (vrai :
    passage forcé demandé), `hors_ligne` (vrai : l'arrivée a DÉJÀ eu lieu,
    décidée hors ligne, on la consigne).

    Pourquoi une arrivée hors ligne n'est jamais refusée ici : la personne est
    entrée. Le scanner a décidé avec la règle et la liste qu'il avait ; si
    elles ont changé depuis, refuser l'inscription ne la ferait pas ressortir,
    cela effacerait seulement la trace. On l'inscrit, avec le motif
    « hors_ligne:<raison> » que l'organisateur lira.
    """
    import journal
    v = verdict(session, ev, inv, str(data.get("moment") or ""), maintenant)
    if v["raison"] == porte.DEJA_ENTRE:
        return {"deja": True, "heure": v["deja_heure"]}, 200
    try:
        presents = max(1, min(50, int(data.get("presents") or 1)))
    except (TypeError, ValueError):
        presents = 1
    forcer = data.get("forcer") is True
    hors_ligne = data.get("hors_ligne") is True
    force = False
    motif = "" if v["raison"] == porte.OK else v["raison"]
    if v["verdict"] == porte.REFUSER:
        if forcer and forcer_permis:
            force = True
        elif hors_ligne:
            # Avant le refus du passage forcé : une clé à qui l'organisateur
            # a retiré le droit PENDANT la soirée a pu faire entrer hors ligne
            # avec le droit qu'elle avait. La personne est dedans ; on garde
            # la trace (motif), on ne la jette pas.
            motif = f"hors_ligne:{v['raison']}"
        elif forcer:
            return {"erreur": "passage_force_interdit", "raison": v["raison"]}, 403
        else:
            # Une confirmation sans passer par « vérifier », ou une règle
            # changée entre les deux : la porte ne s'ouvre pas en silence.
            return {"erreur": v["raison"], "refuse": True, "forcable": bool(forcer_permis)}, 409
    if not motif and porte.places_depassees(presents, inv.rsvp_nb):
        motif = "places"
    session.add(Arrivee(evenement_id=ev.id, invite_id=inv.id, cle_id=cle_id or "",
                        mode_admission=mode_admission, heure_arrivee=str(data.get("heure") or "")[:10],
                        nb_presents=presents, moment_id=v["moment"], force=force, motif=motif[:40]))
    try:
        session.commit()
    except IntegrityError:
        # Course entre deux scans quasi simultanés du même QR : déjà pointé.
        session.rollback()
        return {"deja": True}, 200
    if force:
        # Le journal ne porte que des identifiants, jamais le nom de
        # l'invité (journal.py : pas de données d'invités).
        journal.noter(session, "passage_force", compte, details={
            "evenement": ev.id, "invite": inv.id, "raison": v["raison"],
            "moment": v["moment"], "cle": cle_id or ""})
    return {"confirme": True, "force": force, "motif": motif, "moment": v["moment"]}, 200


def codes(session, ev):
    """La liste de la porte pour le hors ligne : de quoi reconnaître, nommer
    et appliquer la règle sans réseau. Ni contact, ni mot laissé aux hôtes,
    ni allergie (données de santé) : seulement ce que le geste demande."""
    from models import Table
    tous = moments_mod.lister(session, ev.id)
    invs = session.scalars(select(Invite).where(Invite.evenement_id == ev.id)).all()
    choix = {}
    for invite_id, moment_id in session.execute(
            select(ReponseMoment.invite_id, ReponseMoment.moment_id)
            .join(Invite, Invite.id == ReponseMoment.invite_id)
            .where(Invite.evenement_id == ev.id)).all():
        choix.setdefault(invite_id, []).append(moment_id)
    tables = {t.id: t.nom for t in session.scalars(select(Table).where(Table.evenement_id == ev.id)).all()}
    return [{"code": i.code, "prenom": i.prenom or "", "nom": i.nom or "",
             "table": tables.get(i.table_id), "rsvp_nb": i.rsvp_nb or 0,
             "marque": bool(i.marque),
             "rsvp_reponse": i.rsvp_reponse or "",
             "moments": porte.moments_de_l_invite(tous, i.cote, i.rsvp_reponse or "",
                                                  choix.get(i.id, []))}
            for i in invs]


def infos(session, ev, forcer_permis, maintenant=None):
    """Ce que le scanner doit savoir de la fête pour décider hors ligne, et
    rafraîchir pendant la soirée : la règle, les moments, le moment probable,
    le droit de forcer, et les entrées déjà faites (par tous les appareils)."""
    tous = moments_mod.lister(session, ev.id)
    entres = session.execute(
        select(Invite.code, Arrivee.moment_id).join(Invite, Invite.id == Arrivee.invite_id)
        .where(Arrivee.evenement_id == ev.id)).all()
    return {
        "regle": porte.regle_valide(ev.porte_sans_oui),
        "moments": [{k: m[k] for k in ("id", "nom", "date", "heure", "ordre")} for m in tous],
        "date": ev.date_ceremonie or "",
        "moment_courant": resoudre_moment(tous, ev, "", maintenant),
        "maintenant": maintenant_local(ev, maintenant),
        "peut_forcer": bool(forcer_permis),
        "entres": [[c, m or ""] for c, m in entres],
    }
