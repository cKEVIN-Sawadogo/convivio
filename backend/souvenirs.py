"""Les souvenirs de la fête (refonte, phase 8 ; ADR-007).

Ce qu'on garde de la fête, réuni : les photos de la galerie (dont celles
des professionnels), les photos PUBLIÉES du fil, et les mots laissés par
les invités (bénédictions non masquées).

Ce qui le garde :
- jamais public : l'invité y entre par SON lien, les hôtes par leur
  session ; une photo se sert seulement à ceux-là (REFONTE.md) ;
- une photo déposée par un invité attend l'accord des hôtes quand la fête
  valide le fil (`fil_validation`), comme une publication ;
- galerie coupée par les hôtes (`galerie_active`) = rien pour les invités.
"""
import io
import uuid

from sqlalchemy import select

from models import Media, Publication

MAX_PHOTOS = 20


class SouvenirErreur(ValueError):
    def __init__(self, message, statut=400):
        super().__init__(message)
        self.statut = statut


def _photos_galerie(s, ev, statuts):
    return [m for m in s.scalars(select(Media).where(Media.evenement_id == ev.id, Media.publication_id.is_(None),
                                                     Media.statut.in_(statuts)).order_by(Media.cree_le.desc())).all()
            if m.meilleure or not m.groupe_rafale or m.statut != "publie"]


def _photos_fil(s, ev):
    return s.scalars(select(Media).join(Publication, Publication.id == Media.publication_id)
                     .where(Media.evenement_id == ev.id, Publication.etat == "publiee")
                     .order_by(Media.cree_le.desc())).all()


def _vue_photo(m, moi_id=None):
    return {"id": m.id, "auteur": m.auteur_nom or "", "largeur": m.largeur or 0, "hauteur": m.hauteur or 0,
            "source": "fil" if m.publication_id else "galerie", "statut": m.statut,
            "mienne": bool(moi_id and m.invite_id == moi_id)}


def lister(s, ev, inv=None, hotes=False):
    import benedictions
    if not hotes and ev.galerie_active is False:
        return {"photos": [], "mots": [], "fermes": True, "attente": 0}
    statuts = ("publie", "attente") if hotes else ("publie",)
    galerie = _photos_galerie(s, ev, statuts)
    # L'invité voit aussi SES photos en attente (comme dans le fil).
    if inv is not None and not hotes:
        galerie += [m for m in s.scalars(select(Media).where(Media.evenement_id == ev.id, Media.invite_id == inv.id,
                                                              Media.statut == "attente")).all()]
    photos = [_vue_photo(m, inv.id if inv else None) for m in galerie + _photos_fil(s, ev)]
    mots = [{"texte": b["texte"], "auteur": b["auteur"]} for b in benedictions.lister(s, ev.id, publiques_seulement=True)]
    return {"photos": photos, "mots": mots, "fermes": False,
            "attente": sum(1 for p in photos if p["statut"] == "attente")}


def deposer(s, ev, inv, nom_auteur, fichiers, stockage, ouvrir_image):
    """Une photo déposée par un invité, par son lien. Elle passe par la même
    chaîne que la galerie (dédoublonnage, netteté) puis attend les hôtes si
    la fête valide."""
    import mur_souvenirs
    if ev.galerie_active is False:
        raise SouvenirErreur("Les hôtes ont fermé le partage de photos.", 403)
    fichiers = [f for f in (fichiers or []) if f]
    if not fichiers:
        raise SouvenirErreur("Ajoutez au moins une photo.")
    if len(fichiers) > MAX_PHOTOS:
        raise SouvenirErreur(f"Au plus {MAX_PHOTOS} photos à la fois.")
    attente = ev.fil_validation is not False
    deposees = []
    for f in fichiers:
        try:
            img = ouvrir_image(f).convert("RGB")
        except Exception:
            raise SouvenirErreur("Une des images n'a pas pu être lue. Formats acceptés : JPG ou PNG.")
        img.thumbnail((1600, 1600))
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=85)
        nom = f"{uuid.uuid4().hex}.jpg"
        stockage.save(f"{ev.id}/galerie/{nom}", buf.getvalue(), "image/jpeg")
        m = mur_souvenirs.enregistrer_media(s, ev.id, nom, img, auteur_nom=nom_auteur)
        m.invite_id = inv.id
        # Les mêmes filtres que l'ancienne galerie (reportés ici le
        # 2026-11-12, quand elle a été retirée — décision 17) : une photo
        # floue, ou refusée par le service de modération, est rejetée.
        if _rejetee(m, buf.getvalue()):
            m.statut = "rejete"
        elif attente:
            m.statut = "attente"
        deposees.append(m)
    return deposees


def _rejetee(m, octets):
    import config
    if config.NETTETE_MIN and float(m.nettete or 0) < config.NETTETE_MIN:
        return True
    if config.MODERATION_IMAGES:
        import moderation_provider
        prov = moderation_provider.get_moderation_provider()
        if prov and not prov.verifier(octets).get("ok"):
            return True
    return False


def media_visible(s, ev, media_id, inv=None, hotes=False):
    """Une photo des souvenirs, si celui qui la demande peut la voir.
    Renvoie (media, chemin de stockage) ou (None, None)."""
    m = s.get(Media, media_id)
    if not m or m.evenement_id != ev.id:
        return None, None
    if m.publication_id:
        pub = s.get(Publication, m.publication_id)
        ok = pub is not None and (hotes or pub.etat == "publiee")
        return (m, f"{ev.id}/fil/{m.nom_fichier}") if ok else (None, None)
    if not hotes and ev.galerie_active is False:
        return None, None
    ok = hotes or m.statut == "publie" or (m.statut == "attente" and inv is not None and m.invite_id == inv.id)
    return (m, f"{ev.id}/galerie/{m.nom_fichier}") if ok else (None, None)


def decider(s, ev, media_id, decision):
    m = s.get(Media, media_id)
    if not m or m.evenement_id != ev.id or m.publication_id:
        raise SouvenirErreur("Photo introuvable", 404)
    if decision not in ("accepter", "retirer"):
        raise SouvenirErreur("Décision inconnue.")
    m.statut = "publie" if decision == "accepter" else "retire"
    # Retirer la meilleure d'une rafale promeut la suivante (comme le
    # faisait la galerie, mur_souvenirs.retirer_media) : sinon les photos
    # sœurs, repliées derrière elle, disparaîtraient avec.
    if decision == "retirer" and m.groupe_rafale and m.meilleure:
        m.meilleure = False
        s.flush()
        restants = s.scalars(select(Media).where(Media.evenement_id == ev.id, Media.groupe_rafale == m.groupe_rafale,
                                                 Media.statut == "publie")).all()
        if restants:
            max(restants, key=lambda x: float(x.nettete or 0)).meilleure = True
