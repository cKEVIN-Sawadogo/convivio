"""
Le tracé du QR à échelle entière — ce qui reste du moteur de carte (ADR-010).

POURQUOI CE MODULE EXISTE
-------------------------
Le studio et le moteur de rendu ont été retirés le 2026-11-19 (ADR-010, D3) :
l'invitation ne porte plus de QR (ADR-009, D1). Mais la planche d'essai du QR
(`planche_qr.py`, l'instrument du test de pénombre) dessinait ses QR avec
`carte_tampon.dessiner_qr`, et la règle qui en fait la valeur — des modules
d'un nombre ENTIER de pixels — ne devait pas partir avec le reste. Elle vit
ici, seule, sans aucune dépendance au document de carte.

Repris À L'IDENTIQUE de `carte_tampon.py` et `carte_document.py` (étiquette
git `studio-v1`) : mêmes calculs, mêmes constantes. Une planche imprimée
avant le retrait et une planche imprimée après mesurent la même chose.
"""
import colorsys
import os

from PIL import Image, ImageDraw

MM_PAR_POUCE = 25.4
# La résolution à laquelle les cartons étaient générés : la planche reste
# l'image de ce qui aurait été imprimé.
PPP_GENERATION = 260
POLICE_CODE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                           "polices", "Inter-Regular.ttf")


class QrImpossible(RuntimeError):
    """Aucun QR ne peut être dessiné (bibliothèque absente, charge vide)."""


def mm_en_px(mm, ppp):
    return mm / MM_PAR_POUCE * ppp


def matrice(charge_utile):
    """Matrice booléenne du QR, zone de silence comprise."""
    try:
        import qrcode
        from qrcode.constants import ERROR_CORRECT_M
    except ImportError as e:  # pragma: no cover - qrcode est dans requirements.lock
        raise QrImpossible("la bibliothèque qrcode est absente") from e
    qr = qrcode.QRCode(error_correction=ERROR_CORRECT_M, border=4)
    qr.add_data(charge_utile)
    qr.make(fit=True)
    return qr.get_matrix()


def dessiner(charge_utile, cote_px, fonce=(0, 0, 0), clair=(255, 255, 255)):
    """Le QR au plus grand multiple ENTIER de sa grille qui tienne dans
    `cote_px`, centré dans un carré de cette taille.

    Pas de simple `resize` : 33 modules vers 240 pixels donnent des modules
    de 7 puis 8 pixels en alternance. L'œil ne le voit pas ; un décodeur perd
    de la marge, et il n'en a déjà plus beaucoup dans une salle mal éclairée.
    """
    m = matrice(charge_utile)
    modules = len(m)
    if modules == 0:
        raise QrImpossible("QR vide")
    echelle = max(1, int(cote_px) // modules)
    reel = echelle * modules
    img = Image.new("RGB", (reel, reel), clair)
    dessin = ImageDraw.Draw(img)
    for j, ligne in enumerate(m):
        for i, actif in enumerate(ligne):
            if actif:
                dessin.rectangle([i * echelle, j * echelle,
                                  (i + 1) * echelle - 1, (j + 1) * echelle - 1], fill=fonce)
    if reel == int(cote_px):
        return img
    fond = Image.new("RGB", (int(cote_px), int(cote_px)), clair)
    decalage = (int(cote_px) - reel) // 2
    fond.paste(img, (decalage, decalage))
    return fond


def teinte_pale(fond_hex):
    """La teinte d'un fond, portée à une clarté FIXE de 0,95, saturation
    plafonnée à 0,18 : le cartouche pâle d'une carte sombre, cas de contraste
    le plus faible que la planche éprouve."""
    fond_hex = (fond_hex or "#000000").strip()
    r = int(fond_hex[1:3], 16) / 255
    v = int(fond_hex[3:5], 16) / 255
    b = int(fond_hex[5:7], 16) / 255
    teinte, _, saturation = colorsys.rgb_to_hls(r, v, b)
    r, v, b = colorsys.hls_to_rgb(teinte, 0.95, min(saturation, 0.18))
    return (int(round(r * 255)), int(round(v * 255)), int(round(b * 255)))
