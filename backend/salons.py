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

from models import Invite, MessageSalon, ReactionSalon, SignalementSalon, Table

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


def _auteur(s, ev, m, noms):
    auteur = _nom_hotes(ev) if m.par_hotes else noms.get(m.invite_id)
    if auteur is None and m.invite_id:
        inv = s.get(Invite, m.invite_id)
        auteur = f"{inv.prenom} {inv.nom}".strip() if inv else ""
    return auteur or ""


def _vue(s, ev, m, noms=None, moi_id=None, hotes=False):
    import fil as _fil
    if noms is None:
        noms = _noms(s, ev)
    reacs = s.scalars(select(ReactionSalon).where(ReactionSalon.message_id == m.id)).all()
    vue = {"id": m.id, "auteur": _auteur(s, ev, m, noms), "texte": m.texte, "par_hotes": bool(m.par_hotes),
           "de_moi": bool(moi_id and m.invite_id == moi_id), "cree_le": _iso(m.cree_le),
           # ADR-013 : réactions comptées, la mienne, et le message cité.
           "reactions": _fil.compter_reactions(r.reaction for r in reacs),
           "ma_reaction": next((r.reaction for r in reacs if moi_id and r.invite_id == moi_id), None),
           "repond_a": None}
    if m.repond_a:
        cite = s.get(MessageSalon, m.repond_a)
        if cite is not None and not cite.retire:
            texte = " ".join((cite.texte or "").split())
            vue["repond_a"] = {"id": cite.id, "auteur": _auteur(s, ev, cite, noms),
                               "texte": texte if len(texte) <= 120 else texte[:119] + "…"}
    if hotes:
        # Les hôtes voient COMBIEN ont signalé, jamais qui.
        vue["signalements"] = len(s.scalars(select(SignalementSalon.id).where(SignalementSalon.message_id == m.id)).all())
    return vue


def messages(s, ev, cle, inv=None, hotes=False, limite=100):
    if not _salon(s, ev, cle, inv, hotes):
        raise SalonErreur("Salon introuvable", 404)
    noms = _noms(s, ev)
    ms = s.scalars(select(MessageSalon).where(MessageSalon.evenement_id == ev.id, MessageSalon.salon == cle,
                                              MessageSalon.retire.is_(False))
                   .order_by(MessageSalon.cree_le.desc()).limit(limite)).all()
    return [_vue(s, ev, m, noms, inv.id if inv else None, hotes=hotes) for m in reversed(ms)]


def ecrire(s, ev, cle, texte, inv=None, hotes=False, repond_a=None):
    salon = _salon(s, ev, cle, inv, hotes)
    if not salon:
        raise SalonErreur("Salon introuvable", 404)
    if not salon["ecrire"]:
        raise SalonErreur("Seuls les hôtes écrivent ici.", 403)
    texte = str(texte or "").strip()[:MAX_TEXTE]
    if not texte:
        raise SalonErreur("Le message est vide.")
    cite = None
    if repond_a:
        # On ne cite qu'un message VISIBLE du MÊME salon de la MÊME fête.
        cite = s.get(MessageSalon, str(repond_a))
        if cite is None or cite.evenement_id != ev.id or cite.salon != cle or cite.retire:
            raise SalonErreur("Le message auquel vous répondez n'est plus là.")
    m = MessageSalon(evenement_id=ev.id, salon=cle, invite_id=None if hotes else inv.id, par_hotes=hotes, texte=texte,
                     repond_a=cite.id if cite else None)
    s.add(m)
    return m


def _message_visible(s, ev, cle, mid, inv):
    """Un message que CET invité voit (son salon, pas retiré) ; sinon 404."""
    if not _salon(s, ev, cle, inv):
        raise SalonErreur("Salon introuvable", 404)
    m = s.get(MessageSalon, str(mid))
    if m is None or m.evenement_id != ev.id or m.salon != cle or m.retire:
        raise SalonErreur("Message introuvable", 404)
    return m


def reagir(s, ev, cle, mid, inv, reaction):
    """Une réaction par personne et par message (ADR-013), comme le fil."""
    import fil as _fil
    m = _message_visible(s, ev, cle, mid, inv)
    if reaction is not None and reaction not in _fil.REACTIONS:
        raise SalonErreur("Réaction inconnue.")
    r = s.scalar(select(ReactionSalon).where(ReactionSalon.message_id == m.id, ReactionSalon.invite_id == inv.id))
    if r and (reaction is None or r.reaction == reaction):
        s.delete(r)
        return None
    if reaction is None:
        return None
    if r is None:
        r = ReactionSalon(message_id=m.id, invite_id=inv.id, reaction=reaction)
        s.add(r)
    r.reaction = reaction
    return reaction


def supprimer_le_mien(s, ev, cle, mid, inv):
    """« Supprimer » : un invité retire SON message, et seulement le sien."""
    m = _message_visible(s, ev, cle, mid, inv)
    if m.invite_id != inv.id or m.par_hotes:
        raise SalonErreur("Vous ne pouvez supprimer que vos messages.", 403)
    m.retire = True


def signaler(s, ev, cle, mid, inv, motif):
    """Renvoie True si c'est un NOUVEAU signalement (les hôtes en sont prévenus)."""
    import fil as _fil
    m = _message_visible(s, ev, cle, mid, inv)
    if motif not in _fil.MOTIFS:
        raise SalonErreur("Motif inconnu.")
    if m.invite_id == inv.id:
        raise SalonErreur("Vous ne pouvez pas signaler votre propre message.")
    deja = s.scalar(select(SignalementSalon).where(SignalementSalon.message_id == m.id, SignalementSalon.invite_id == inv.id))
    if deja:
        return False
    s.add(SignalementSalon(message_id=m.id, invite_id=inv.id, motif=motif))
    return True


def retirer(s, ev, mid):
    m = s.get(MessageSalon, mid)
    if not m or m.evenement_id != ev.id:
        raise SalonErreur("Message introuvable", 404)
    m.retire = True


def purger(s, evenement_id):
    """Avec les invités : leurs messages partent (delete à la main, SQLite —
    les réactions et signalements d'abord, la cascade n'y joue pas)."""
    ids = select(MessageSalon.id).where(MessageSalon.evenement_id == evenement_id)
    s.query(ReactionSalon).filter(ReactionSalon.message_id.in_(ids)).delete(synchronize_session=False)
    s.query(SignalementSalon).filter(SignalementSalon.message_id.in_(ids)).delete(synchronize_session=False)
    s.query(MessageSalon).filter(MessageSalon.evenement_id == evenement_id).delete(synchronize_session=False)
