"""Les artisans et leur vérification (refonte, phase 9 ; ADR-007, décision 16).

Le chemin d'un artisan :
1. il crée sa fiche (brouillon) depuis son compte ;
2. il remplit le formulaire de consentement et de responsabilité : ses
   renseignements et une preuve — sa page officielle, ou une pièce
   gouvernementale valide (permis de conduire, pièce d'identité,
   passeport) → `a_verifier` ;
3. l'administration (Christian) décide : `verifie` (la fiche paraît dans
   l'annuaire et reçoit des demandes), `precisions` (motif dit à
   l'artisan) ou `refuse`. Chaque décision est journalisée.

Les preuves sont des données sensibles :
- renseignements et fichier sont CHIFFRÉS au repos (Fernet) ; la clé vient
  de `PIECES_CHIFFREMENT_CLE` (sinon dérivée de la clé de l'application —
  à remplacer en production, voir le RUNBOOK) ;
- jamais servies publiquement : seule l'administration les lit, et chaque
  lecture est journalisée ;
- l'artisan peut les supprimer en tout temps ; la décision déjà prise
  reste (datée), la preuve, elle, disparaît.
Un logiciel officiel de vérification pourra plus tard poser la même
décision (`decider`), à la place de l'administration.
"""
import base64
import hashlib
import json
import os
import re
import unicodedata
from datetime import datetime, timezone

from sqlalchemy import select

from models import Artisan, PieceArtisan

ETATS = ("brouillon", "a_verifier", "precisions", "verifie", "refuse")
PIECES = ("page_officielle", "permis", "identite", "passeport")
METIERS = ("photographe", "videaste", "traiteur", "decoration", "fleuriste", "musique", "dj", "salle",
           "beaute", "tenue", "patisserie", "animation", "autre")
FICHIERS_ACCEPTES = {"image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf"}
TAILLE_MAX = 8 * 1024 * 1024
CHAMPS_FICHE = {"nom": 120, "ville": 80, "presentation": 2000, "langues": 40, "tarif_indicatif": 120, "site": 255}


class ArtisanErreur(ValueError):
    def __init__(self, message, statut=400):
        super().__init__(message)
        self.statut = statut


def _maintenant():
    return datetime.now(timezone.utc)


def _iso(moment):
    """Avec son fuseau : SQLite rend des dates sans fuseau, que le
    navigateur lirait en heure locale (« dans 5 heures »)."""
    if not moment:
        return None
    return (moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)).isoformat()


def _fernet():
    from cryptography.fernet import Fernet
    import config
    cle = os.environ.get("PIECES_CHIFFREMENT_CLE", "").strip()
    if not cle:
        cle = base64.urlsafe_b64encode(hashlib.sha256(f"{config.SECRET_KEY}|pieces-artisan".encode()).digest()).decode()
    return Fernet(cle.encode())


def chiffrer(octets):
    return _fernet().encrypt(octets)


def dechiffrer(octets):
    return _fernet().decrypt(octets)


def _slug(nom, s):
    base = unicodedata.normalize("NFKD", nom or "artisan").encode("ascii", "ignore").decode().lower()
    base = re.sub(r"[^a-z0-9]+", "-", base).strip("-")[:60] or "artisan"
    slug, k = base, 2
    while s.scalar(select(Artisan).where(Artisan.slug == slug)):
        slug, k = f"{base}-{k}", k + 1
    return slug


def de_compte(s, compte):
    return s.scalar(select(Artisan).where(Artisan.compte_id == compte.id))


def creer(s, compte, data):
    if de_compte(s, compte):
        raise ArtisanErreur("Vous avez déjà une fiche d'artisan.", 409)
    nom = str(data.get("nom") or "").strip()[:120]
    if not nom:
        raise ArtisanErreur("Le nom est obligatoire.")
    a = Artisan(compte_id=compte.id, slug=_slug(nom, s), nom=nom)
    s.add(a)
    modifier(a, data)
    s.flush()
    return a


def modifier(a, data):
    for champ, longueur in CHAMPS_FICHE.items():
        if champ in data:
            setattr(a, champ, str(data[champ] or "").strip()[:longueur])
    if "metier" in data:
        if data["metier"] not in METIERS:
            raise ArtisanErreur("Métier inconnu.")
        a.metier = data["metier"]
    if not (a.nom or "").strip():
        raise ArtisanErreur("Le nom est obligatoire.")


def vue(a, public=False):
    d = {"slug": a.slug, "nom": a.nom, "metier": a.metier, "ville": a.ville, "presentation": a.presentation,
         "langues": a.langues, "tarif_indicatif": a.tarif_indicatif, "site": a.site}
    if not public:
        d.update({"id": a.id, "etat": a.etat, "motif": a.motif,
                  "consentement_le": _iso(a.consentement_le), "verifie_le": _iso(a.verifie_le)})
    return d


def soumettre(s, a, data, fichier=None, stockage=None):
    """Le formulaire de consentement et de responsabilité, et sa preuve."""
    if a.etat not in ("brouillon", "precisions", "refuse"):
        raise ArtisanErreur("Votre fiche est déjà en vérification ou vérifiée.", 409)
    if str(data.get("consentement") or "").lower() not in ("1", "true", "oui", "on"):
        raise ArtisanErreur("Il faut accepter le formulaire de consentement et de responsabilité.")
    if not a.metier:
        raise ArtisanErreur("Choisissez votre métier dans votre fiche.")
    renseignements = {k: str(data.get(k) or "").strip()[:200] for k in ("nom_legal", "telephone", "adresse")}
    if not renseignements["nom_legal"]:
        raise ArtisanErreur("Votre nom légal est obligatoire.")
    type_piece = data.get("type_piece")
    if type_piece not in PIECES:
        raise ArtisanErreur("Choisissez votre preuve : page officielle ou pièce gouvernementale.")
    piece = PieceArtisan(artisan_id=a.id, type=type_piece,
                         renseignements=chiffrer(json.dumps(renseignements, ensure_ascii=False).encode()).decode())
    if type_piece == "page_officielle":
        url = str(data.get("page_url") or "").strip()[:500]
        if not re.match(r"^https://[^\s]+\.[^\s]+", url):
            raise ArtisanErreur("Donnez l'adresse complète de votre page officielle (https://…).")
        piece.page_url = url
    else:
        if fichier is None:
            raise ArtisanErreur("Joignez une photo ou un PDF de votre pièce.")
        octets = fichier.read(TAILLE_MAX + 1)
        if len(octets) > TAILLE_MAX:
            raise ArtisanErreur("Le fichier dépasse 8 Mo.")
        type_mime = (fichier.mimetype or "").lower()
        if type_mime not in FICHIERS_ACCEPTES or not octets:
            raise ArtisanErreur("Formats acceptés : JPG, PNG ou PDF.")
        cle = f"artisans/{a.id}/pieces/{os.urandom(16).hex()}.chiffre"
        stockage.save(cle, chiffrer(octets), "application/octet-stream")
        piece.fichier_cle, piece.fichier_type = cle, type_mime
    s.add(piece)
    a.etat, a.motif, a.consentement_le = "a_verifier", "", _maintenant()
    return piece


def supprimer_pieces(s, a, stockage):
    """À la demande de l'artisan, en tout temps : preuves et renseignements
    effacés (fichiers compris). Une fiche pas encore vérifiée redevient un
    brouillon ; une décision déjà prise reste, datée."""
    pieces = s.scalars(select(PieceArtisan).where(PieceArtisan.artisan_id == a.id)).all()
    for p in pieces:
        if p.fichier_cle:
            try:
                stockage.delete_prefix(p.fichier_cle)
            except Exception:
                pass
        s.delete(p)
    if a.etat == "a_verifier":
        a.etat = "brouillon"
    return len(pieces)


def pieces_admin(s, a):
    """Pour l'administration : les renseignements déchiffrés, sans le fichier."""
    sortie = []
    for p in s.scalars(select(PieceArtisan).where(PieceArtisan.artisan_id == a.id).order_by(PieceArtisan.cree_le)).all():
        try:
            r = json.loads(dechiffrer(p.renseignements.encode()).decode())
        except Exception:
            r = {}
        sortie.append({"id": p.id, "type": p.type, "page_url": p.page_url, "fichier": bool(p.fichier_cle),
                       "fichier_type": p.fichier_type, "renseignements": r,
                       "cree_le": _iso(p.cree_le)})
    return sortie


def fichier_admin(s, a, piece_id, stockage):
    p = s.get(PieceArtisan, piece_id)
    if not p or p.artisan_id != a.id or not p.fichier_cle:
        return None, None
    donnees = stockage.read(p.fichier_cle)
    return (dechiffrer(donnees), p.fichier_type) if donnees else (None, None)


def decider(a, decision, motif=""):
    """verifier | precisions | refuser. La même porte servira à un logiciel
    officiel de vérification."""
    if a.etat != "a_verifier" and decision == "verifier":
        raise ArtisanErreur("Cette fiche n'attend pas de vérification.", 409)
    motif = str(motif or "").strip()[:500]
    if decision == "verifier":
        a.etat, a.motif, a.verifie_le = "verifie", "", _maintenant()
    elif decision in ("precisions", "refuser"):
        if not motif:
            raise ArtisanErreur("Dites à l'artisan pourquoi.")
        a.etat, a.motif = ("precisions" if decision == "precisions" else "refuse"), motif
    else:
        raise ArtisanErreur("Décision inconnue.")


def annuaire(s, metier=None, ville=None):
    q = select(Artisan).where(Artisan.etat == "verifie")
    if metier:
        q = q.where(Artisan.metier == metier)
    rows = s.scalars(q.order_by(Artisan.nom)).all()
    if ville:
        v = ville.strip().lower()
        rows = [a for a in rows if v in (a.ville or "").lower()]
    return [vue(a, public=True) for a in rows]
