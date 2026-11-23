"""« Mes fêtes » (maquette Mes-fetes ; refonte, phase 3) : le résumé de chaque
fête du compte, rangé en trois groupes.

- en préparation : la fête n'a pas encore eu lieu. Un BROUILLON est une fête
  dont aucune invitation n'est partie ; on dit alors à quelle étape de la
  création reprendre.
- passées : la date est passée (dans le fuseau de la fête).
- « vous aidez à organiser » : les fêtes d'autres comptes où ce compte est
  dans l'équipe. L'équipe arrive à la phase 5 ; la liste est vide d'ici là.
"""
from datetime import date

from sqlalchemy import func, select

from models import Evenement, Invite, Media
import fuseaux

ETAPES = ["fete", "carte", "invites", "envoi"]


def titre_affiche(ev):
    if (ev.nom_marie or "").strip() and (ev.nom_mariee or "").strip():
        return f"{ev.nom_marie.strip()} & {ev.nom_mariee.strip()}"
    return (ev.titre or ev.nom_marie or ev.nom_mariee or "").strip()


def etape_de_reprise(ev, nb_invites, envoye):
    """L'étape où reprendre un brouillon. La création note la dernière étape
    franchie (`creation_etape`) ; sans elle, on la déduit de ce qui existe."""
    if envoye:
        return None
    if ev.creation_etape in ETAPES:
        return ev.creation_etape
    return "invites" if not nb_invites else "envoi"


def resumer(ev, invites, nb_souvenirs=0, aujourdhui=None):
    aujourdhui = aujourdhui or fuseaux.aujourdhui(ev.fuseau)
    total = len(invites)
    presents = [i for i in invites if i.rsvp_reponse == "present"]
    absents = [i for i in invites if i.rsvp_reponse == "absent"]
    envoye = any(i.envoyee_par for i in invites)
    passee = bool(ev.date_ceremonie) and ev.date_ceremonie < aujourdhui.isoformat()
    jours = None
    if ev.date_ceremonie and not passee:
        try:
            jours = (date.fromisoformat(ev.date_ceremonie) - aujourdhui).days
        except ValueError:
            jours = None
    return {
        "id": ev.id, "type": ev.type, "genre": ev.genre or "", "titre": titre_affiche(ev),
        "date": ev.date_ceremonie or "", "ville": ev.ville or "", "lieu": ev.lieu_ceremonie or "",
        "statut": "passee" if passee else ("en_cours" if envoye else "brouillon"),
        "etape": etape_de_reprise(ev, total, envoye),
        "jours_restants": jours,
        "total": total, "acceptees": len(presents), "declinees": len(absents),
        "attente": total - len(presents) - len(absents),
        "a_placer": sum(1 + (i.rsvp_nb or 0) for i in presents if not i.table_id),
        "souvenirs": nb_souvenirs,
        "cree_le": ev.cree_le.isoformat() if ev.cree_le else "",
    }


def pour_compte(s, compte):
    # Ses fêtes, et celles qu'il co-organise (coorganisation.py).
    import coorganisation
    co = coorganisation.fetes_de(s, compte)
    evs = s.scalars(select(Evenement).where((Evenement.compte_id == compte.id) | (Evenement.id.in_(co or [""])))).all()
    ids = [e.id for e in evs]
    invites = {}
    souvenirs = {}
    if ids:
        for inv in s.scalars(select(Invite).where(Invite.evenement_id.in_(ids))).all():
            invites.setdefault(inv.evenement_id, []).append(inv)
        for eid, n in s.execute(select(Media.evenement_id, func.count()).where(Media.evenement_id.in_(ids)).group_by(Media.evenement_id)):
            souvenirs[eid] = n
    fetes = [resumer(e, invites.get(e.id, []), souvenirs.get(e.id, 0)) for e in evs]
    preparation = sorted((f for f in fetes if f["statut"] != "passee"), key=lambda f: (f["date"] or "9999", f["cree_le"]))
    passees = sorted((f for f in fetes if f["statut"] == "passee"), key=lambda f: f["date"], reverse=True)
    return {"preparation": preparation, "aide": [], "passees": passees}
