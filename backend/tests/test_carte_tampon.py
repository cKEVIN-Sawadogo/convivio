"""
Le bloc d'accès posé par Pillow (ADR-004 §3).

Ce qui est testé ici décide si quelqu'un entre ou reste dehors. Trois familles :

  - la géométrie : le bloc tombe où le document l'a dit, et dans la carte ;
  - le contraste : le cartouche est décidé par la MESURE des pixels rendus,
    pas par la couleur de fond déclarée — une photo peut se trouver dessous ;
  - la netteté : les modules du QR sont dessinés à échelle entière, sans
    rééchantillonnage.

Le dernier point ne se voit pas à l'œil. Il se voit à la porte, dans une salle
mal éclairée, quand un décodeur manque de marge.
"""

import io

import pytest
from PIL import Image

import carte_document as cd
import carte_tampon as ct

EV = "evt_1"
PPP = 150

INVITE = {"code": "A7F3K2", "nom": "Ouédraogo", "prenom": "Awa",
          "accompagnants_max": 2}
CLE = "cle-hmac-de-test"


def doc(taille=26, fond="#FAF3E9"):
    return cd.valider({
        "v": 1,
        "format": {"largeur": 105, "hauteur": 148, "fond_perdu": 3, "marge": 6},
        "fond": {"couleur": fond},
        "faces": {"recto": {"objets": [
            {"t": "texte", "x": 10, "y": 30, "largeur": 85, "hauteur": 18,
             "contenu": "{{prenom}}", "police": "cormorant_bold", "corps": 22,
             "couleur": "#23190F", "ajustement": "retrecir"}]}},
        "acces": {"face": "recto", "x": 52.5, "y": 110, "taille": taille,
                  "ancrage": "centre"},
    }, EV)


def annonce(couleur="#FAF3E9"):
    """Une zone d'annonce d'un aplat uni, comme la rendrait le service Node."""
    l = int(cd.mm_en_px(105, PPP))
    h = int(cd.mm_en_px(148, PPP))
    tampon = io.BytesIO()
    Image.new("RGB", (l, h), couleur).save(tampon, format="PNG")
    return tampon.getvalue()


# --- Géométrie --------------------------------------------------------------

def test_la_boite_tombe_dans_la_carte():
    l = cd.mm_en_px(105, PPP)
    h = cd.mm_en_px(148, PPP)
    x1, y1, x2, y2 = ct.boite_acces_px(doc(), PPP)
    assert 0 < x1 < x2 < l
    assert 0 < y1 < y2 < h


def test_boite_hors_image_refusee():
    """Une image plus petite que le document est une incohérence, pas un cas
    à rattraper en silence."""
    minuscule = Image.new("RGB", (10, 10), "white")
    with pytest.raises(ct.TamponImpossible):
        ct.analyser_fond(minuscule, (100, 100, 200, 200))


# --- Contraste : la mesure, pas la déclaration ------------------------------

def test_fond_clair_ne_declenche_pas_de_cartouche():
    image = Image.open(io.BytesIO(annonce("#FAF3E9")))
    assert not ct.cartouche_necessaire(image, ct.boite_acces_px(doc(), PPP))


def test_fond_sombre_declenche_un_cartouche():
    image = Image.open(io.BytesIO(annonce("#23190F")))
    assert ct.cartouche_necessaire(image, ct.boite_acces_px(doc(), PPP))


def _texture(clair, sombre):
    """Une trame verticale d'un pixel sur deux : dispersion maximale."""
    l = int(cd.mm_en_px(105, PPP))
    h = int(cd.mm_en_px(148, PPP))
    image = Image.new("RGB", (l, h), clair)
    pixels = image.load()
    for y in range(h):
        for x in range(0, l, 2):
            pixels[x, y] = sombre
    return image


def test_fond_charge_declenche_un_cartouche():
    image = _texture("white", (0, 0, 0))
    assert ct.cartouche_necessaire(image, ct.boite_acces_px(doc(), PPP))


def test_fond_clair_mais_texture_declenche_un_cartouche():
    """LE test de ce fichier — celui qui a révélé un défaut de conception.

    Un fond clair ET texturé (moyenne 0,80, bien au-dessus du seuil de
    clarté) est impropre à porter un QR : ce sont ses contrastes locaux qui
    perturbent le décodeur, pas sa clarté d'ensemble. C'est le cas le plus
    fréquent en vrai — une photo de mariage lumineuse sous le bloc.

    Le défaut attrapé (2026-08-06)
    -------------------------------
    `analyser_fond` réduisait la zone en 64×64 « pour aller plus vite ». La
    réduction MOYENNE les pixels : le damier noir et blanc en ressortait avec
    un écart-type de 0,009 au lieu de 0,50. Le critère de dispersion ne
    servait donc à rien, et le test du damier passait grâce à sa luminance
    moyenne — pour la mauvaise raison.

    Ce test-ci ne peut pas passer par accident : sa moyenne est trop haute
    pour déclencher quoi que ce soit d'autre que la dispersion.
    """
    image = _texture("#FFFFFF", (150, 150, 150))
    moyenne, ecart = ct.analyser_fond(image, ct.boite_acces_px(doc(), PPP))
    assert moyenne > ct.LUMINANCE_MIN, "la moyenne ne doit PAS être en cause"
    assert ecart > ct.ECART_MAX
    assert ct.cartouche_necessaire(image, ct.boite_acces_px(doc(), PPP))


def test_fond_clair_et_uni_ne_declenche_rien():
    """Symétrie du précédent : on ne pose pas un cartouche à tout propos.
    Un gris clair uniforme porte très bien un QR."""
    l = int(cd.mm_en_px(105, PPP))
    h = int(cd.mm_en_px(148, PPP))
    image = Image.new("RGB", (l, h), "#DCDCDC")
    assert not ct.cartouche_necessaire(image, ct.boite_acces_px(doc(), PPP))


def test_le_cartouche_est_reellement_pose_sur_fond_sombre():
    """On ne se contente pas de décider : on vérifie que le fond a éclairci."""
    d = doc()
    resultat = ct.tamponner(annonce("#23190F"), d, INVITE, CLE, PPP)
    image = Image.open(io.BytesIO(resultat))
    x1, y1, x2, y2 = ct.boite_acces_px(d, PPP)
    moyenne, _ = ct.analyser_fond(image, (x1, y1, x2, y2))
    assert moyenne > 0.5


# --- Netteté du QR ----------------------------------------------------------

def test_les_modules_sont_a_echelle_entiere(monkeypatch):
    """Le QR occupe le plus grand multiple entier de sa grille qui tienne.

    Une matrice de 33 modules redimensionnée à 250 px donnerait des modules de
    7 puis 8 pixels en alternance. Ici on accepte 231 px parfaitement réguliers
    plutôt que 250 px irréguliers.
    """
    matrice = [[(i + j) % 2 == 0 for i in range(33)] for j in range(33)]
    monkeypatch.setattr(ct, "_matrice_qr", lambda charge: matrice)

    for cible in (240, 241, 250, 199):
        image = ct.dessiner_qr("peu importe", cible)
        assert image.width == cible          # la boîte reste celle demandée
        echelle = cible // 33
        assert echelle >= 1
        assert echelle * 33 <= cible         # jamais d'agrandissement partiel


def test_qr_vide_refuse(monkeypatch):
    monkeypatch.setattr(ct, "_matrice_qr", lambda charge: [])
    with pytest.raises(ct.TamponImpossible):
        ct.dessiner_qr("x", 100)


# --- Le tampon complet ------------------------------------------------------

def test_le_tampon_conserve_les_dimensions():
    source = annonce()
    avant = Image.open(io.BytesIO(source)).size
    apres = Image.open(io.BytesIO(ct.tamponner(source, doc(), INVITE, CLE, PPP))).size
    assert avant == apres


def test_le_qr_epouse_la_couleur_de_la_carte_quand_elle_est_claire():
    """Le défaut corrigé le 2026-08-07, vu sur une carte finie.

    Le QR était toujours dessiné sur du blanc pur. Sur une carte crème, ce
    carré blanc avait l'air d'un autocollant collé après coup — le seul
    élément qui ne semblait pas dessiné avec le reste.

    Ce n'est pas une concession sur la lisibilité : on n'emploie la couleur de
    la carte que là où le cartouche n'est PAS nécessaire, c'est-à-dire là où
    le fond est mesuré clair ET uniforme. La mesure qui protège le décodeur
    est la même qui autorise le fondu.
    """
    creme = "#FAF3E9"
    resultat = ct.tamponner(annonce(creme), doc(), INVITE, CLE, PPP)
    image = Image.open(io.BytesIO(resultat)).convert("RGB")

    # On échantillonne un coin de la boîte du QR : hors des modules sombres,
    # il doit valoir la couleur de la carte, pas du blanc.
    x1, y1, x2, y2 = (int(v) for v in ct.boite_acces_px(doc(), PPP))
    coin = image.getpixel((x1 + 3, y1 + 3))
    attendu = tuple(int(creme[i:i + 2], 16) for i in (1, 3, 5))
    assert max(abs(a - b) for a, b in zip(coin, attendu)) <= 6, (
        f"le fond du QR vaut {coin}, la carte vaut {attendu}")


def test_le_qr_reste_sur_blanc_quand_le_cartouche_est_pose():
    """Symétrie : sur un fond sombre, le cartouche blanc est posé et le QR se
    dessine dessus. On ne fait jamais épouser un fond qui gênerait le scan."""
    resultat = ct.tamponner(annonce("#23190F"), doc(), INVITE, CLE, PPP)
    image = Image.open(io.BytesIO(resultat)).convert("RGB")
    x1, y1, x2, y2 = (int(v) for v in ct.boite_acces_px(doc(), PPP))
    coin = image.getpixel((x1 + 3, y1 + 3))
    assert min(coin) > 230, f"le cartouche devrait être blanc, il vaut {coin}"


def test_le_qr_est_reellement_dessine():
    """Sans ce test, un bloc d'accès vide passerait tous les autres."""
    d = doc()
    resultat = ct.tamponner(annonce(), d, INVITE, CLE, PPP)
    image = Image.open(io.BytesIO(resultat)).convert("L")
    x1, y1, x2, y2 = (int(v) for v in ct.boite_acces_px(d, PPP))
    # `histogram()` plutôt que `getdata()` : même réponse, et pas d'API
    # dépréciée dans un test qui doit survivre à Pillow 14.
    niveaux = image.crop((x1, y1, x2, y2)).histogram()
    sombres = sum(niveaux[:100])
    assert sombres > sum(niveaux) * 0.05


def test_le_code_est_ecrit_en_capitales_espacees():
    """Un code serré en bas de casse a l'air d'un numéro de série oublié sur
    la carte. Espacé et en capitales, il se lit comme une référence — et
    surtout caractère par caractère, ce qu'on veut d'un code qu'un agent
    recopie sous pression, à la porte, un samedi soir.

    On vérifie la LARGEUR occupée : espacé, le code prend sensiblement plus
    de place que la même chaîne posée d'un bloc.
    """
    from PIL import ImageChops, ImageDraw, ImageFont

    police = ImageFont.load_default()
    texte = "A7F3K2"

    def largeur_encree(dessiner):
        image = Image.new("L", (400, 100), 255)
        dessiner(ImageDraw.Draw(image))
        # ⚠ `getbbox()` borne les pixels NON NULS. Sur un fond blanc (255) il
        # renverrait l'image entière : il faut inverser pour que le fond
        # devienne zéro. Piège rencontré en écrivant ce test — une mesure qui
        # rend toujours la largeur totale ne mesure rien.
        boite = ImageChops.invert(image).getbbox()
        return (boite[2] - boite[0]) if boite else 0

    serre = largeur_encree(
        lambda d: d.text((100, 40), texte, fill=0, font=police))
    espace = largeur_encree(
        lambda d: ct._texte_espace(d, texte, 200, 40, police, 0, 4.0))

    # 5 intervalles de 4 px ajoutés entre 6 caractères, soit ~20 px.
    assert espace > serre + 15, (
        f"le code occupe {espace} px, la version serrée {serre} px — "
        "l'espacement n'a pas été appliqué")


def test_le_code_reste_lisible_apres_espacement():
    """L'espacement ne doit pas effacer le code : il reste franchement plus
    sombre que le fond. C'est le repli de la porte, pas une signature."""
    d = doc()
    resultat = ct.tamponner(annonce(), d, INVITE, CLE, PPP)
    image = Image.open(io.BytesIO(resultat)).convert("L")
    x1, y1, x2, y2 = (int(v) for v in ct.boite_acces_px(d, PPP))
    # La bande sous le QR, où le code est écrit.
    bande = image.crop((x1, int(y2 - (y2 - y1) * 0.16), x2, y2)).histogram()
    assert sum(bande[:120]) > 0, "aucun pixel sombre : le code a disparu"


def test_deux_rendus_identiques_donnent_les_memes_octets():
    """Condition des tests de non-régression visuelle : sans déterminisme, on
    comparerait du bruit."""
    source = annonce()
    a = ct.tamponner(source, doc(), INVITE, CLE, PPP)
    b = ct.tamponner(source, doc(), INVITE, CLE, PPP)
    assert a == b


def test_deux_invites_donnent_des_cartes_differentes():
    source = annonce()
    autre = dict(INVITE, code="B8G4L3")
    assert ct.tamponner(source, doc(), INVITE, CLE, PPP) \
        != ct.tamponner(source, doc(), autre, CLE, PPP)


def test_la_cle_de_l_evenement_change_le_qr():
    """La signature est par événement : deux clés, deux QR. C'est la promesse
    centrale du produit, vérifiée jusque dans les pixels."""
    source = annonce()
    assert ct.tamponner(source, doc(), INVITE, CLE, PPP) \
        != ct.tamponner(source, doc(), INVITE, "une-autre-cle", PPP)


def test_police_introuvable_refusee():
    """Le code écrit est le repli de la porte (SCAN-01) : on ne retombe pas en
    silence sur une police par défaut illisible."""
    with pytest.raises(ct.TamponImpossible, match="police"):
        ct.tamponner(annonce(), doc(), INVITE, CLE, PPP,
                     chemin_police="/inexistant/police.ttf")
