"""Les co-organisateurs d'une fête (lot V2 de la vitrine, 2026-11-23). Registre A
(accès).

La vitrine du gala promettait « Organisateurs, hôtesses, partenaires :
chacun voit et modifie seulement ce qui le concerne ». Décision de Christian
(2026-11-23) : d'abord le CO-ORGANISATEUR — l'autre famille, une agence —,
qui a les droits du créateur, SAUF :
  · supprimer la fête ;
  · payer (la formule, le livre photo) ;
  · ajouter ou retirer des co-organisateurs ;
  · toucher à la cagnotte (de l'argent qui revient au créateur).
Les droits de la FORMULE restent ceux du créateur (droits.py) : une agence
abonnée invitée en co-organisatrice ne débloque rien sans paiement.

L'invitation : le créateur donne un courriel ; un lien signé (14 jours)
part à ce courriel. Le lien ne suffit pas : il faut être connecté AVEC CE
COURRIEL pour accepter — un lien transféré n'ouvre la fête à personne
d'autre. Retirer un co-organisateur lui ferme la fête tout de suite.
"""
from datetime import datetime, timezone

from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from sqlalchemy import select

import config
from models import CoOrganisateur

MAX = 5
DUREE_S = 14 * 24 * 3600
_SEL = "coorganisateur"


class CoorgErreur(ValueError):
    def __init__(self, message, statut=400):
        super().__init__(message)
        self.statut = statut


def _serieur():
    return URLSafeTimedSerializer(config.SECRET_KEY, salt=_SEL)


def jeton(c):
    return _serieur().dumps(c.id)


def role(s, ev, compte):
    """« proprietaire », « coorganisateur » ou None — pour tenant_required."""
    if ev is None or compte is None:
        return None
    if ev.compte_id == compte.id:
        return "proprietaire"
    c = s.scalar(select(CoOrganisateur).where(CoOrganisateur.evenement_id == ev.id,
                                              CoOrganisateur.compte_id == compte.id,
                                              CoOrganisateur.accepte_le.is_not(None)))
    return "coorganisateur" if c else None


def lister(s, ev):
    return [{"id": c.id, "courriel": c.courriel, "accepte": c.accepte_le is not None}
            for c in s.scalars(select(CoOrganisateur).where(CoOrganisateur.evenement_id == ev.id)
                               .order_by(CoOrganisateur.cree_le)).all()]


def inviter(s, ev, proprietaire, courriel):
    courriel = (courriel or "").strip().lower()
    if "@" not in courriel or len(courriel) > 255:
        raise CoorgErreur("Adresse courriel invalide")
    if courriel == (proprietaire.email or "").lower():
        raise CoorgErreur("C'est votre propre adresse")
    deja = s.scalar(select(CoOrganisateur).where(CoOrganisateur.evenement_id == ev.id, CoOrganisateur.courriel == courriel))
    if deja:
        return deja
    if len(lister(s, ev)) >= MAX:
        raise CoorgErreur(f"{MAX} co-organisateurs au plus")
    c = CoOrganisateur(evenement_id=ev.id, courriel=courriel, cree_le=datetime.now(timezone.utc))
    s.add(c)
    s.flush()
    return c


def accepter(s, brut, compte):
    """Lie l'invitation au compte connecté. Lève CoorgErreur."""
    try:
        cid = _serieur().loads(brut or "", max_age=DUREE_S)
    except SignatureExpired:
        raise CoorgErreur("Ce lien a expiré : demandez-en un nouveau", 410)
    except BadSignature:
        raise CoorgErreur("Lien invalide", 404)
    c = s.get(CoOrganisateur, cid)
    if not c:
        raise CoorgErreur("Invitation retirée", 404)
    if (compte.email or "").lower() != c.courriel:
        # Un lien transféré n'ouvre la fête à personne d'autre.
        raise CoorgErreur(f"Cette invitation est pour {c.courriel} : connectez-vous avec cette adresse", 403)
    if c.compte_id and c.compte_id != compte.id:
        raise CoorgErreur("Invitation déjà acceptée", 409)
    c.compte_id, c.accepte_le = compte.id, c.accepte_le or datetime.now(timezone.utc)
    return c


def retirer(s, ev, cid):
    c = s.get(CoOrganisateur, cid)
    if not c or c.evenement_id != ev.id:
        raise CoorgErreur("Co-organisateur introuvable", 404)
    s.delete(c)


def fetes_de(s, compte):
    """Les fêtes que ce compte co-organise (acceptées)."""
    return [c.evenement_id for c in s.scalars(select(CoOrganisateur).where(
        CoOrganisateur.compte_id == compte.id, CoOrganisateur.accepte_le.is_not(None))).all()]
