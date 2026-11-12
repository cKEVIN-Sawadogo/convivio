"""Les signalements confiés à l'équipe Convivio (refonte, phase 10·b ;
maquette Admin-signalements).

Les hôtes règlent d'abord eux-mêmes les signalements du fil (fil.py). Quand
ils n'y arrivent pas, ils « demandent l'aide de Convivio » : la publication
arrive au back-office. L'équipe :
- voit la publication, ses signalements (nombre et motifs — jamais qui a
  signalé) et son historique ;
- voit les photos FLOUTÉES par défaut ; les afficher nettes est journalisé ;
- décide : retirer pour tout le monde, laisser visible, ou retirer et
  suspendre l'auteur du fil (il lit encore, il ne publie plus).
Chaque geste est journalisé (journal.py).
"""
from datetime import datetime, timezone

from sqlalchemy import func, select

from models import Evenement, Invite, Media, ProfilFil, Publication, SignalementFil

DECISIONS = ("retirer", "garder", "suspendre")


class EscaladeErreur(ValueError):
    def __init__(self, message, statut=400):
        super().__init__(message)
        self.statut = statut


def _iso(m):
    if not m:
        return None
    return (m if m.tzinfo else m.replace(tzinfo=timezone.utc)).isoformat()


def demander_aide(s, ev, pub):
    """Par les hôtes : seulement pour une publication signalée."""
    n = s.scalar(select(func.count()).select_from(SignalementFil).where(SignalementFil.publication_id == pub.id)) or 0
    if not n:
        raise EscaladeErreur("Cette publication n'a pas été signalée.")
    if pub.aide_demandee_le and not pub.aide_decidee_le:
        return
    pub.aide_demandee_le = datetime.now(timezone.utc)
    pub.aide_decidee_le = None


def _vue(s, pub, detail=False):
    ev = s.get(Evenement, pub.evenement_id)
    titre = f"{ev.nom_marie} & {ev.nom_mariee}" if ev.nom_marie and ev.nom_mariee else (ev.titre or "")
    sigs = s.scalars(select(SignalementFil).where(SignalementFil.publication_id == pub.id).order_by(SignalementFil.cree_le)).all()
    d = {"id": pub.id, "evenement_id": ev.id, "fete": titre, "type": pub.type, "etat": pub.etat,
         "aide_demandee_le": _iso(pub.aide_demandee_le), "aide_decidee_le": _iso(pub.aide_decidee_le),
         "signalements": len(sigs), "motifs": sorted({x.motif for x in sigs})}
    if detail:
        p = s.scalar(select(ProfilFil).where(ProfilFil.invite_id == pub.invite_id)) if pub.invite_id else None
        inv = s.get(Invite, pub.invite_id) if pub.invite_id else None
        d.update({
            "texte": pub.texte,
            "auteur": "hôtes" if pub.par_hotes else (p.nom_affiche if p else (f"{inv.prenom} {inv.nom}".strip() if inv else "")),
            "auteur_suspendu": bool(p and p.suspendu),
            "photos": [m.id for m in s.scalars(select(Media).where(Media.publication_id == pub.id)).all()],
            "historique": [h for h in (
                {"quand": _iso(pub.cree_le), "quoi": "publiee"},
                {"quand": _iso(pub.decide_le), "quoi": "decidee_par_les_hotes"} if pub.decide_le else None,
                *({"quand": _iso(x.cree_le), "quoi": "signalee", "motif": x.motif} for x in sigs),
                {"quand": _iso(pub.aide_demandee_le), "quoi": "aide_demandee"},
                {"quand": _iso(pub.aide_decidee_le), "quoi": "decidee_par_convivio"} if pub.aide_decidee_le else None,
            ) if h],
        })
    return d


def lister(s, ouverts=True):
    q = select(Publication).where(Publication.aide_demandee_le.isnot(None))
    q = q.where(Publication.aide_decidee_le.is_(None) if ouverts else Publication.aide_decidee_le.isnot(None))
    return [_vue(s, p) for p in s.scalars(q.order_by(Publication.aide_demandee_le.desc())).all()]


def detail(s, pub_id):
    pub = s.get(Publication, pub_id or "")
    if not pub or not pub.aide_demandee_le:
        return None
    return _vue(s, pub, detail=True)


def photo(s, pub_id, media_id):
    pub = s.get(Publication, pub_id or "")
    m = s.get(Media, media_id or "")
    if not pub or not pub.aide_demandee_le or not m or m.publication_id != pub.id:
        return None
    return m


def decider(s, pub_id, decision):
    """Renvoie la publication décidée. L'appelant journalise."""
    pub = s.get(Publication, pub_id or "")
    if not pub or not pub.aide_demandee_le:
        raise EscaladeErreur("Signalement introuvable", 404)
    if decision not in DECISIONS:
        raise EscaladeErreur("Décision inconnue.")
    maintenant = datetime.now(timezone.utc)
    if decision in ("retirer", "suspendre"):
        pub.etat = "retiree"
    if decision == "suspendre" and pub.invite_id:
        p = s.scalar(select(ProfilFil).where(ProfilFil.invite_id == pub.invite_id))
        if p:
            p.suspendu = True
    for sig in s.scalars(select(SignalementFil).where(SignalementFil.publication_id == pub.id, SignalementFil.decision == "")).all():
        sig.decision, sig.decide_le = ("garde" if decision == "garder" else "retire"), maintenant
    pub.aide_decidee_le = maintenant
    return pub
