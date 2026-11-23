"""Les salons de discussion de la fête (refonte, phase 7·b ; ADR-007).

Trois salons, qui découlent de la fête et du plan de table :
- « annonces » : tout le monde lit, seuls les hôtes écrivent ;
- « tous » : tous les invités ;
- « table:<id> » : ceux qui sont assis à cette table (et les hôtes) ;
- « covoiturage » : tous les invités, quand les hôtes l'ont ouvert (lot V2
  de la vitrine, hebergement.py) — on s'y propose une place, en public.
Personne n'écrit dans un salon dont il n'est pas membre. Aucun message
privé entre invités (REFONTE.md). Les hôtes peuvent retirer un message.
"""
from datetime import timezone

from sqlalchemy import select

from models import Invite, MessageSalon, Table

MAX_TEXTE = 1000


class SalonErreur(ValueError):
    def __init__(self, message, statut=400):
        super().__init__(message)
        self.statut = statut


def _iso(moment):
    if not moment:
        return None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.isoformat()


def _place_devoilee(ev):
    import pass_vivant
    return pass_vivant.place_devoilee(ev.date_ceremonie, ev.fuseau)


def salons_de(s, ev, inv=None, hotes=False):
    """Les salons visibles : annonces, tous, et la table de l'invité (ou
    toutes les tables pour les hôtes)."""
    l = [{"cle": "annonces", "type": "annonces", "nom": "", "ecrire": hotes},
         {"cle": "tous", "type": "tous", "nom": "", "ecrire": True}]
    if getattr(ev, "covoiturage", False):
        l.append({"cle": "covoiturage", "type": "covoiturage", "nom": "", "ecrire": True})
    if hotes:
        for t in s.scalars(select(Table).where(Table.evenement_id == ev.id).order_by(Table.ordre, Table.cree_le)).all():
            l.append({"cle": f"table:{t.id}", "type": "table", "nom": t.nom, "ecrire": True})
    # La table de l'invité n'est dévoilée qu'au jour J (« La Place »,
    # pass_vivant.py) : avant, son salon de table n'existe pas pour lui —
    # sinon le salon dirait la table plus tôt que sa carte.
    elif inv is not None and inv.table_id and _place_devoilee(ev):
        t = s.get(Table, inv.table_id)
        if t:
            l.append({"cle": f"table:{t.id}", "type": "table", "nom": t.nom, "ecrire": True})
    for x in l:
        dernier = s.scalar(select(MessageSalon).where(MessageSalon.evenement_id == ev.id, MessageSalon.salon == x["cle"],
                                                      MessageSalon.retire.is_(False)).order_by(MessageSalon.cree_le.desc()).limit(1))
        x["dernier"] = _vue(s, ev, dernier) if dernier else None
    return l


def _salon(s, ev, cle, inv=None, hotes=False):
    for x in salons_de(s, ev, inv, hotes):
        if x["cle"] == cle:
            return x
    return None


def _noms(s, ev):
    from models import ProfilFil
    noms = {p.invite_id: p.nom_affiche for p in s.scalars(select(ProfilFil).where(ProfilFil.evenement_id == ev.id)).all()}
    return noms


def _nom_hotes(ev):
    return f"{ev.nom_marie} & {ev.nom_mariee}" if ev.nom_marie and ev.nom_mariee else (ev.titre or "")


def _vue(s, ev, m, noms=None, moi_id=None):
    if noms is None:
        noms = _noms(s, ev)
    auteur = _nom_hotes(ev) if m.par_hotes else noms.get(m.invite_id)
    if auteur is None and m.invite_id:
        inv = s.get(Invite, m.invite_id)
        auteur = f"{inv.prenom} {inv.nom}".strip() if inv else ""
    return {"id": m.id, "auteur": auteur or "", "texte": m.texte, "par_hotes": bool(m.par_hotes),
            "de_moi": bool(moi_id and m.invite_id == moi_id), "cree_le": _iso(m.cree_le)}


def messages(s, ev, cle, inv=None, hotes=False, limite=100):
    if not _salon(s, ev, cle, inv, hotes):
        raise SalonErreur("Salon introuvable", 404)
    noms = _noms(s, ev)
    ms = s.scalars(select(MessageSalon).where(MessageSalon.evenement_id == ev.id, MessageSalon.salon == cle,
                                              MessageSalon.retire.is_(False))
                   .order_by(MessageSalon.cree_le.desc()).limit(limite)).all()
    return [_vue(s, ev, m, noms, inv.id if inv else None) for m in reversed(ms)]


def ecrire(s, ev, cle, texte, inv=None, hotes=False):
    salon = _salon(s, ev, cle, inv, hotes)
    if not salon:
        raise SalonErreur("Salon introuvable", 404)
    if not salon["ecrire"]:
        raise SalonErreur("Seuls les hôtes écrivent ici.", 403)
    texte = str(texte or "").strip()[:MAX_TEXTE]
    if not texte:
        raise SalonErreur("Le message est vide.")
    m = MessageSalon(evenement_id=ev.id, salon=cle, invite_id=None if hotes else inv.id, par_hotes=hotes, texte=texte)
    s.add(m)
    return m


def retirer(s, ev, mid):
    m = s.get(MessageSalon, mid)
    if not m or m.evenement_id != ev.id:
        raise SalonErreur("Message introuvable", 404)
    m.retire = True


def purger(s, evenement_id):
    """Avec les invités : leurs messages partent (delete à la main, SQLite)."""
    s.query(MessageSalon).filter(MessageSalon.evenement_id == evenement_id).delete(synchronize_session=False)
