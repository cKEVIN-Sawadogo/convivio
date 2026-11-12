"""Les demandes des hôtes aux artisans (refonte, phase 9·b ; ADR-007).

- un hôte écrit à un artisan VÉRIFIÉ, pour une de SES fêtes ; une seule
  demande ouverte par artisan et par fête ;
- la demande arrive « déjà préparée » (maquette Devenir-artisan) : date,
  ville, lieu, nombre de places attendues — jamais la liste des invités ;
- l'artisan répond disponible ou pas ; la conversation reste dans la
  demande : ni l'un ni l'autre ne voit le courriel de l'autre ;
- aucune réservation, aucun paiement : le tarif et le contrat se règlent
  entre eux (REFONTE.md).
"""
from datetime import datetime, timezone

from sqlalchemy import select

from models import Artisan, DemandeArtisan, Evenement, Invite, MessageDemande

MAX_TEXTE = 2000
ETATS = ("nouvelle", "disponible", "pas_disponible", "close")


class DemandeErreur(ValueError):
    def __init__(self, message, statut=400):
        super().__init__(message)
        self.statut = statut


def _iso(moment):
    if not moment:
        return None
    return (moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)).isoformat()


def _places(s, ev):
    invs = s.scalars(select(Invite).where(Invite.evenement_id == ev.id)).all()
    oui = [i for i in invs if i.rsvp_reponse == "present"]
    if oui:
        return sum(1 + (i.rsvp_nb or 0) for i in oui)
    return sum(1 + (i.accompagnants_max or 0) for i in invs if i.rsvp_reponse != "absent")


def _titre(ev):
    if ev.nom_marie and ev.nom_mariee:
        return f"{ev.nom_marie} & {ev.nom_mariee}"
    return ev.titre or ""


def vue(s, d, cote):
    """`cote` : « hote » ou « artisan » — chacun voit l'autre par son nom,
    jamais par son courriel."""
    ev = s.get(Evenement, d.evenement_id)
    a = s.get(Artisan, d.artisan_id)
    msgs = s.scalars(select(MessageDemande).where(MessageDemande.demande_id == d.id).order_by(MessageDemande.cree_le)).all()
    return {
        "id": d.id, "etat": d.etat, "besoin": d.besoin, "cree_le": _iso(d.cree_le),
        "fete": {"titre": _titre(ev), "type": ev.type, "date": ev.date_ceremonie or "", "ville": ev.ville or "",
                 "lieu": ev.lieu_ceremonie or "", "places": _places(s, ev)},
        "artisan": {"nom": a.nom, "slug": a.slug, "metier": a.metier},
        "messages": [{"id": m.id, "de": m.de, "de_moi": m.de == cote, "texte": m.texte, "cree_le": _iso(m.cree_le)} for m in msgs],
    }


def creer(s, compte, artisan, evenement_id, besoin):
    if artisan.etat != "verifie":
        raise DemandeErreur("Artisan introuvable", 404)
    ev = s.get(Evenement, evenement_id or "")
    if not ev or ev.compte_id != compte.id:
        raise DemandeErreur("Choisissez une de vos fêtes.", 404)
    if artisan.compte_id == compte.id:
        raise DemandeErreur("Vous ne pouvez pas vous écrire à vous-même.")
    besoin = str(besoin or "").strip()[:MAX_TEXTE]
    if not besoin:
        raise DemandeErreur("Dites ce que vous attendez de l'artisan.")
    ouverte = s.scalar(select(DemandeArtisan).where(DemandeArtisan.artisan_id == artisan.id, DemandeArtisan.evenement_id == ev.id,
                                                    DemandeArtisan.etat.in_(("nouvelle", "disponible"))))
    if ouverte:
        raise DemandeErreur("Une demande est déjà ouverte avec cet artisan pour cette fête.", 409)
    d = DemandeArtisan(artisan_id=artisan.id, evenement_id=ev.id, besoin=besoin)
    s.add(d)
    s.flush()
    return d


def du_cote(s, compte, demande_id):
    """La demande et le côté de celui qui la lit, ou (None, None)."""
    d = s.get(DemandeArtisan, demande_id or "")
    if not d:
        return None, None
    ev = s.get(Evenement, d.evenement_id)
    if ev and ev.compte_id == compte.id:
        return d, "hote"
    a = s.get(Artisan, d.artisan_id)
    if a and a.compte_id == compte.id:
        return d, "artisan"
    return None, None


def ecrire(s, d, cote, texte):
    if d.etat == "close":
        raise DemandeErreur("Cette demande est close.", 409)
    texte = str(texte or "").strip()[:MAX_TEXTE]
    if not texte:
        raise DemandeErreur("Le message est vide.")
    s.add(MessageDemande(demande_id=d.id, de=cote, texte=texte))


def repondre(s, d, disponible, texte=""):
    if d.etat == "close":
        raise DemandeErreur("Cette demande est close.", 409)
    d.etat = "disponible" if disponible else "pas_disponible"
    d.repondue_le = datetime.now(timezone.utc)
    if str(texte or "").strip():
        ecrire(s, d, "artisan", texte)


def clore(d):
    d.etat = "close"


def destinataire(s, d, cote):
    """Le compte à prévenir quand `cote` écrit : l'autre."""
    from models import Compte
    if cote == "hote":
        a = s.get(Artisan, d.artisan_id)
        return s.get(Compte, a.compte_id) if a else None
    ev = s.get(Evenement, d.evenement_id)
    return s.get(Compte, ev.compte_id) if ev else None
