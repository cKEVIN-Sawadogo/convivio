"""
Ouvrir une image venue de l'extérieur — le seul chemin pour le faire.

Le défaut que ce module ferme (2026-10-28)
-------------------------------------------
Pillow 13.0.0 a corrigé une quarantaine de failles de la 12.3.0 : débordements
de tas, « use-after-free », doubles libérations, bombes de décompression. La
plupart vivent dans des décodeurs dont Convivio n'a aucun usage : TIFF, PDF,
EPS (qui appelle Ghostscript), MSP, SPIDER, XBM, FlashPix, BMP en RLE…

Or `Image.open(flux)` les ESSAIE TOUS, sur n'importe quel fichier téléversé :
c'est le contenu qui choisit le décodeur, pas nous. Une photo de galerie peut
être envoyée par n'importe quel invité, c'est-à-dire par n'importe qui. Monter
de version corrige les failles connues ; restreindre les formats retire du
chemin celles qu'on ne connaît pas encore.

Pourquoi ces quatre formats
---------------------------
  · JPEG — la photo de téléphone, y compris le JPEG « multi-images » (MPO)
           de certains téléphones, que le décodeur JPEG ouvre lui-même ;
  · PNG  — les captures d'écran ;
  · WEBP — les images enregistrées depuis le web ou WhatsApp.

Le GIF n'y est pas : ce n'est pas un format de photo, et son décodeur figure
dans les avis de la 13.0.0. Le produit annonçait déjà « Formats acceptés : JPG
ou PNG » ; c'est désormais le décodeur qui tient cette promesse, plus seulement
le message.

Ce module n'ouvre que les entrées EXTÉRIEURES. Nos propres rendus (le tampon,
la planche, les aperçus) et les fichiers déjà réencodés par nous en JPEG
s'ouvrent normalement.
"""

from PIL import Image, ImageOps

# TROIS CLÉS, ET PAS QUATRE. « MPO » n'est pas un décodeur d'ouverture : un
# fichier MPO s'ouvre par le décodeur JPEG, qui renvoie une image dont
# `.format` vaut « MPO ». La première version listait « MPO » ici ; Pillow
# levait alors KeyError en parcourant la liste — et comme les routes
# traduisent toute exception en « image illisible », TOUS les PNG et WEBP
# auraient été refusés sans la moindre trace. Trouvé par les tests de ce
# module avant la mise en service.
FORMATS_ACCEPTES = ("JPEG", "PNG", "WEBP")


def ouvrir(flux):
    """`Image.open`, limité aux formats d'une photo — et REDRESSÉE.

    Lève `PIL.UnidentifiedImageError` pour tout autre format — les routes
    l'attrapent déjà (`except Exception` → 400 « image illisible »). Le
    contrôle porte sur le décodeur réellement choisi par Pillow, pas sur
    l'extension du fichier ni sur son type MIME, que l'expéditeur choisit.

    LE REDRESSEMENT (2026-10-28). Un téléphone tenu en portrait enregistre
    très souvent l'image couchée, avec une simple étiquette EXIF
    « Orientation » qui dit comment la tourner. Les navigateurs la lisent ; un
    réencodage Pillow, non — et il JETTE l'étiquette en écrivant le JPEG. La
    photo du couple, prise en portrait, ressortait couchée sur la page de
    l'événement et dans la galerie, définitivement. `exif_transpose` applique
    la rotation aux pixels avant que l'étiquette ne disparaisse.
    """
    img = Image.open(flux, formats=FORMATS_ACCEPTES)
    try:
        return ImageOps.exif_transpose(img)
    except Exception:
        # Un bloc EXIF abîmé ne doit pas faire refuser une photo lisible : on
        # la garde telle qu'elle est, quitte à ce qu'elle reste couchée.
        # Refuser serait pire — l'organisateur ne comprendrait pas pourquoi.
        return img
