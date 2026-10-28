"""
La planche d'essai du QR doit dire la vérité sur ce que le produit imprime.

Un instrument de mesure qui s'écarte de ce qu'il mesure est pire que pas
d'instrument : il donne confiance. Ces tests attachent la planche au code qui
fabrique les vrais cartons — si l'un bouge sans l'autre, ils tombent.
"""

import io
import os
import re
import secrets
import sys

import pytest
from PIL import Image, ImageOps

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import carte_document as cd       # noqa: E402
import carte_tampon as ct         # noqa: E402
import modeles                    # noqa: E402
import planche_qr as pq           # noqa: E402
import studio                     # noqa: E402

CLE = secrets.token_hex(32)
COURT = {"code": "G0001", "nom": "BA", "prenom": "Awa", "accompagnants_max": 0}
LONG = {"code": "G0002", "nom": "Ouédraogo-Kaboré", "prenom": "Marie-Christine",
        "accompagnants_max": 3}


def test_la_charge_est_exactement_celle_des_cartons(monkeypatch):
    """LE test de ce fichier.

    On fait tamponner une vraie carte et on intercepte ce que `tamponner`
    confie à `dessiner_qr`. La planche doit produire la même chaîne, octet pour
    octet. Sinon on éprouverait en pénombre un QR que personne ne recevra.
    """
    capture = []
    vrai = ct.dessiner_qr
    monkeypatch.setattr(ct, "dessiner_qr",
                        lambda charge, *a, **k: capture.append(charge) or vrai(charge, *a, **k))

    doc = cd.valider(modeles.composer("croix", "or_ivoire"), "ev-essai")
    ppp = 100
    larg = int(cd.mm_en_px(doc["format"]["largeur"], ppp))
    haut = int(cd.mm_en_px(doc["format"]["hauteur"], ppp))
    fond = io.BytesIO()
    Image.new("RGB", (larg, haut), "white").save(fond, "PNG")
    ct.tamponner(fond.getvalue(), doc, LONG, CLE, ppp)

    assert capture, "tamponner n'a dessiné aucun QR"
    assert capture[0] == pq._charge(LONG, CLE)


def test_la_taille_reelle_annoncee_est_celle_qui_est_dessinee():
    """« réel 16,7 mm » sous un QR doit être vrai, au pixel près."""
    ppp = studio.PPP_GENERATION
    charge = pq._charge(LONG, CLE)
    for taille in pq.TAILLES_MM:
        m = pq.mesurer(charge, taille, ppp)
        img = ct.dessiner_qr(charge, cd.mm_en_px(taille, ppp))
        # Le QR est centré dans un carré blanc : on mesure ce qui n'est pas
        # blanc. La zone de silence (4 modules) est blanche, on la rajoute.
        boite = ImageOps.invert(img.convert("L")).getbbox()
        dessine_px = (boite[2] - boite[0]) + 8 * m["px_par_module"]
        assert dessine_px == m["px_par_module"] * m["modules"], taille


def test_le_module_imprime_a_20_mm():
    """Ce qui décide de la lecture en pénombre, figé ici.

    Avant le 2026-10-28, la charge portait le nom de l'invité et un QR
    « de 20 mm » sortait avec des modules de 0,29 mm. Depuis la charge courte,
    un code automatique (8 caractères hexadécimaux) donne des modules d'au
    moins 0,48 mm, et le pire cas — un code importé de 40 caractères — ne
    descend pas sous 0,39 mm.

    Si ce test tombe, le QR a regrossi : la lecture en pénombre est à
    re-mesurer avec `planche_qr`, pas seulement ce test à corriger.
    """
    ppp = studio.PPP_GENERATION
    auto = pq.mesurer(pq._charge({"code": "a3f91c0d"}, CLE), 20, ppp)
    pire = pq.mesurer(pq._charge({"code": "x" * 40}, CLE), 20, ppp)
    assert auto["module_mm"] >= 0.48, auto
    assert pire["module_mm"] >= 0.39, pire


def test_les_extremes_se_trient_sur_la_charge_encodee_pas_sur_le_nom():
    """Depuis la charge courte, le NOM ne pèse plus rien : seul le code voyage.
    « Café-1 » et « Cafe-1 » ont six caractères, le premier un octet de plus en
    UTF-8. C'est la charge encodée qui fixe le nombre de modules, et c'est sur
    elle qu'on trie — un nom très long ne doit plus faire croire au pire cas."""
    accents = {"code": "Café-1", "nom": "A", "prenom": "", "accompagnants_max": 0}
    sans = {"code": "Cafe-1", "nom": "Ouédraogo-Kaboré-Sawadogo", "prenom": "Marie-Christine",
            "accompagnants_max": 9}
    court, long_ = pq.extremes([accents, sans], CLE)
    assert court["code"] == "Cafe-1" and long_["code"] == "Café-1"


def test_la_page_fait_un_a4_reel():
    """Si la page n'est pas un A4 de 210 × 297 mm, chaque QR est à une autre
    échelle que celle annoncée — et la règle de 100 mm ment avec elle."""
    pdf, _ = pq.fabriquer(CLE, [COURT, LONG])
    mb = re.search(rb"/MediaBox \[ ?0 0 ([\d.]+) ([\d.]+)", pdf)
    assert mb, "MediaBox introuvable"
    largeur_mm = float(mb.group(1)) / 72 * 25.4
    hauteur_mm = float(mb.group(2)) / 72 * 25.4
    assert abs(largeur_mm - 210) < 0.5 and abs(hauteur_mm - 297) < 0.5


def test_sans_invite_on_le_dit_au_lieu_de_produire_une_page_vide():
    with pytest.raises(ValueError, match="aucun invité"):
        pq.fabriquer(CLE, [])


def test_douze_qr_et_trois_cas():
    _, mesures = pq.fabriquer(CLE, [COURT, LONG])
    assert len(mesures) == 3 * len(pq.TAILLES_MM)
    assert {m["invite"] for m in mesures} == {"G0001", "G0002"}
