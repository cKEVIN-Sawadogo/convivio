"""
Le passe imprimable d'un invité sans téléphone (ADR-009, décision 4). Registre A.

POURQUOI UN PASSE PAR INVITÉ, ET PAS UNE PLANCHE
------------------------------------------------
L'invitation n'est plus un titre d'accès : la carte d'entrée (le QR signé)
n'est remise qu'après un « oui ». Une grand-mère sans téléphone doit pourtant
pouvoir entrer avec un papier. Deux formes étaient possibles :
  · une planche de plusieurs QR : une feuille qu'on photographie, et tous les
    accès partent avec la photo ; à la porte, l'agent ne sait plus quel carré
    viser ;
  · un passe par invité : une page, un nom, un QR. Retenu (Christian,
    2026-11-17).
Et la recherche par nom à la porte reste le repli (l'arrivée est alors
marquée « saisi »).

Ce que la page porte : le nom, la fête, la date, les moments de l'invité, le
QR et le code en clair (repli si le QR ne se lit pas). Le QR sort de
`qr_signing.charge_invite`, la fabrique unique : le passe papier, l'écran du
téléphone et la porte parlent du même QR.

LIMITE DITE : sans mise en forme du texte arabe (uharfbuzz absent de
l'image), un nom en écriture arabe s'imprimerait en lettres isolées et à
l'envers. On ne l'imprime donc pas dans ce cas : le passe porte le code, et
l'agent voit le nom sur son écran au scan. Le chinois et le latin n'en ont
pas besoin et s'impriment.

`planche_qr.py` reste l'instrument du test de pénombre : il n'est jamais
remis à un invité.
"""
import io
import os
import unicodedata

import qr_signing

ICI = os.path.dirname(os.path.abspath(__file__))
POLICES = os.environ.get("DOSSIER_POLICES") or os.path.join(os.path.dirname(ICI), "polices")

# Les quatre mots du passe, dans les six langues de Convivio. Sans genre.
MOTS = {
    "fr": ("Carte d'entrée", "À présenter à l'entrée, sur papier.", "Code", "Moments"),
    "en": ("Entry card", "Show this at the entrance, on paper.", "Code", "Moments"),
    "es": ("Tarjeta de entrada", "Preséntela en la entrada, en papel.", "Código", "Momentos"),
    "pt": ("Cartão de entrada", "Apresente na entrada, em papel.", "Código", "Momentos"),
    "ar": ("Entry card", "Show this at the entrance, on paper.", "Code", "Moments"),
    "zh": ("入场卡", "请在入口出示此纸质卡。", "代码", "环节"),
}


class PasseRefuse(ValueError):
    """Pas de passe sans « oui » : `raison` = 'sans_reponse' | 'a_decline'."""

    def __init__(self, raison):
        super().__init__(raison)
        self.raison = raison


def _arabe(texte):
    return any(unicodedata.bidirectional(c) in ("R", "AL") for c in texte or "")


def _shaping_disponible():
    try:
        import uharfbuzz  # noqa: F401
        return True
    except ImportError:
        return False


def fabriquer(ev, inv, titre, moments_noms, langue="fr"):
    """Les octets du PDF (A6). Lève PasseRefuse si l'invité n'a pas dit « oui »."""
    if inv.rsvp_reponse != "present":
        raise PasseRefuse("a_decline" if inv.rsvp_reponse == "absent" else "sans_reponse")
    import qrcode
    from fpdf import FPDF
    from fpdf.enums import XPos, YPos

    l = langue if langue in MOTS else "fr"
    # L'arabe : libellés en anglais tant que le texte n'est pas mis en forme
    # (voir l'en-tête) — des mots arabes imprimés à l'envers seraient pires.
    entete, consigne, mot_code, mot_moments = MOTS[l]
    saut = {"new_x": XPos.LMARGIN, "new_y": YPos.NEXT}

    pdf = FPDF(format=(105, 148))
    pdf.set_margins(10, 10, 10)
    pdf.set_auto_page_break(False)
    pdf.add_page()
    pdf.add_font("inter", "", os.path.join(POLICES, "Inter-Regular.ttf"))
    pdf.add_font("inter", "B", os.path.join(POLICES, "Inter-Bold.ttf"))
    pdf.add_font("noto-sc", "", os.path.join(POLICES, "NotoSansSC-Regular.ttf"))
    # Un nom chinois dans une page latine : la police de repli prend les
    # glyphes qu'Inter n'a pas.
    pdf.set_fallback_fonts(["noto-sc"])
    shaping = _shaping_disponible()
    if shaping:
        pdf.add_font("noto-ar", "", os.path.join(POLICES, "NotoNaskhArabic-Regular.ttf"))
        pdf.set_fallback_fonts(["noto-sc", "noto-ar"])
        pdf.set_text_shaping(True)

    def ligne(texte, taille, gras=False, hauteur=None):
        if _arabe(texte) and not shaping:
            return
        pdf.set_font("inter", "B" if gras else "", taille)
        pdf.multi_cell(0, hauteur or taille * 0.5, texte, align="C", **saut)

    ligne(entete.upper(), 8, gras=True)
    pdf.ln(1)
    ligne(titre, 13, gras=True, hauteur=6)
    ligne(ev.date_ceremonie or "", 9)
    pdf.ln(2)
    ligne(" ".join(x for x in (inv.prenom, inv.nom) if x), 15, gras=True, hauteur=7)

    charge = qr_signing.charge_invite(inv.code, ev.cle_hmac)
    image = qrcode.make(charge, box_size=10, border=4)
    tampon = io.BytesIO()
    image.save(tampon, format="PNG")
    tampon.seek(0)
    cote = 62  # mm : bien au-dessus du plancher de lecture (ADR-004 §12.7)
    pdf.image(tampon, x=(105 - cote) / 2, y=pdf.get_y() + 2, w=cote, h=cote)
    pdf.set_y(pdf.get_y() + cote + 4)

    # Le code en clair, espacé, pour le repli « code tapé » (casse tolérée
    # par la porte quand un seul invité correspond).
    ligne(f"{mot_code} : {' '.join(inv.code.upper())}", 10, gras=True)
    if moments_noms:
        ligne(f"{mot_moments} : {' · '.join(moments_noms)}", 8)
    pdf.ln(1)
    ligne(consigne, 7)
    return bytes(pdf.output())
