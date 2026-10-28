"""
Le document de carte est une entrée utilisateur (ADR-004 §7).

Ces tests couvrent le chemin nominal ET les chemins tordus, parce que le
document arrive d'un navigateur et qu'un navigateur n'est qu'un client parmi
d'autres — `curl` en est un aussi.

Les cas de registre A (bloc d'accès) sont testés en premier : ce sont les
seuls dont l'échec se paie à la porte, un samedi soir.
"""

import copy
import json

import pytest

import carte_document as cd

EV = "evt_123"


def doc_valide():
    """Une carte A6 minimale et correcte : un titre, un filet, le bloc d'accès."""
    return {
        "v": 1,
        "format": {"largeur": 105, "hauteur": 148, "fond_perdu": 3, "marge": 6},
        "fond": {"couleur": "#FAF3E9"},
        "faces": {
            "recto": {
                "objets": [
                    {"t": "forme", "forme": "rect", "x": 8, "y": 8,
                     "largeur": 89, "hauteur": 132,
                     "trait": "#C9A96E", "epaisseur": 0.4},
                    {"t": "texte", "x": 10, "y": 30, "largeur": 85, "hauteur": 18,
                     "contenu": "{{prenom}} {{nom}}", "police": "cormorant_bold",
                     "corps": 22, "couleur": "#23190F", "ajustement": "retrecir"},
                ]
            }
        },
        "acces": {"face": "recto", "x": 52.5, "y": 110, "taille": 26,
                  "ancrage": "centre"},
    }


# --- Chemin nominal ---------------------------------------------------------

def test_document_valide_passe():
    d = cd.valider(doc_valide(), EV)
    assert d["v"] == 1
    assert d["format"]["largeur"] == 105
    assert len(d["faces"]["recto"]["objets"]) == 2


def test_accepte_le_json_en_chaine():
    d = cd.valider(json.dumps(doc_valide()), EV)
    assert d["acces"]["taille"] == 26


def test_verso_facultatif():
    d = cd.valider(doc_valide(), EV)
    assert "verso" not in d["faces"]


def test_valeurs_par_defaut_normalisees():
    """Un document qui omet les champs facultatifs ressort complet et normalisé :
    le moteur de rendu ne doit jamais avoir à deviner."""
    doc = doc_valide()
    texte = doc["faces"]["recto"]["objets"][1]
    texte.pop("align", None)
    texte.pop("interligne", None)

    d = cd.valider(doc, EV)

    normalise = d["faces"]["recto"]["objets"][1]
    assert normalise["align"] == "centre"
    assert normalise["interligne"] == 1.2
    assert normalise["interlettre"] == 0


# --- Registre A : le bloc d'accès -------------------------------------------

def test_qr_trop_petit_refuse():
    doc = doc_valide()
    doc["acces"]["taille"] = cd.QR_MM_MIN - 0.5
    with pytest.raises(cd.DocumentInvalide, match="ne se lit pas"):
        cd.valider(doc, EV)


def test_qr_au_plancher_exact_accepte():
    doc = doc_valide()
    doc["acces"]["taille"] = cd.QR_MM_MIN
    assert cd.valider(doc, EV)["acces"]["taille"] == cd.QR_MM_MIN


def test_objet_qui_recouvre_le_qr_refuse():
    doc = doc_valide()
    doc["faces"]["recto"]["objets"].append(
        {"t": "forme", "forme": "rect", "x": 45, "y": 100,
         "largeur": 20, "hauteur": 20, "remplissage": "#000000"})
    with pytest.raises(cd.DocumentInvalide, match="recouvre le QR"):
        cd.valider(doc, EV)


def test_objet_qui_touche_la_marge_de_silence_refuse():
    """Le refus porte sur la zone de silence, pas seulement sur le QR lui-même :
    un ornement collé au bord du code le rend illisible."""
    doc = doc_valide()
    zone = cd.rect_acces(doc["acces"])
    doc["faces"]["recto"]["objets"].append(
        {"t": "forme", "forme": "rect",
         "x": zone[0] + 0.5, "y": zone[1] + 0.5,
         "largeur": 1, "hauteur": 1, "remplissage": "#000000"})
    with pytest.raises(cd.DocumentInvalide, match="recouvre le QR"):
        cd.valider(doc, EV)


def test_le_cadre_decoratif_est_accepte():
    """Le défaut que ce test a attrapé (2026-08-05).

    L'ornement le plus banal d'une invitation est un cadre : un rectangle SANS
    remplissage, qui fait le tour de la carte. Sa boîte englobante couvre toute
    la carte, QR compris — alors qu'il n'y a rien au milieu.

    La première version de l'invariant testait les boîtes englobantes : elle
    refusait donc le cas le plus normal du métier. Une règle qui interdit le
    cas normal finit désactivée, et c'est ce qui la rend dangereuse — on
    n'aurait pas perdu un cadre, on aurait perdu la protection du QR.

    Le document de référence en contient un : si `couvre()` régresse vers un
    test de boîtes, la moitié de ce fichier tombe.
    """
    doc = doc_valide()
    cadre = doc["faces"]["recto"]["objets"][0]
    assert cadre["forme"] == "rect" and cadre.get("remplissage") is None
    assert cd.valider(doc, EV)


def test_le_meme_rectangle_rempli_est_refuse():
    """La symétrie du test précédent : ce n'est pas la forme qui décide, c'est
    ce qui pose de l'encre."""
    doc = doc_valide()
    doc["faces"]["recto"]["objets"][0]["remplissage"] = "#000000"
    with pytest.raises(cd.DocumentInvalide, match="recouvre le QR"):
        cd.valider(doc, EV)


def test_un_cadre_assez_epais_pour_manger_le_qr_est_refuse():
    doc = doc_valide()
    doc["faces"]["recto"]["objets"][0]["epaisseur"] = 20
    with pytest.raises(cd.DocumentInvalide, match="recouvre le QR"):
        cd.valider(doc, EV)


def test_image_totalement_transparente_sur_le_qr_acceptee():
    doc = doc_valide()
    doc["faces"]["recto"]["objets"].append(
        {"t": "image", "x": 40, "y": 100, "largeur": 30, "hauteur": 30,
         "cle": f"{EV}/photo.jpg", "opacite": 0})
    assert cd.valider(doc, EV)


def test_objet_juste_a_cote_du_qr_accepte():
    doc = doc_valide()
    zone = cd.rect_acces(doc["acces"])
    doc["faces"]["recto"]["objets"].append(
        {"t": "forme", "forme": "rect", "x": 8, "y": zone[3] + 1,
         "largeur": 10, "hauteur": 4, "remplissage": "#000000"})
    assert cd.valider(doc, EV)


def test_qr_hors_marge_de_securite_refuse():
    doc = doc_valide()
    doc["acces"]["y"] = 145  # trop bas : rogné à la coupe
    with pytest.raises(cd.DocumentInvalide, match="marge de sécurité"):
        cd.valider(doc, EV)


def test_acces_sur_une_face_absente_refuse():
    doc = doc_valide()
    doc["acces"]["face"] = "verso"
    with pytest.raises(cd.DocumentInvalide, match="n'existe pas"):
        cd.valider(doc, EV)


def test_acces_manquant_refuse():
    doc = doc_valide()
    del doc["acces"]
    with pytest.raises(cd.DocumentInvalide):
        cd.valider(doc, EV)


def test_contraste_signale_un_fond_sombre():
    assert cd.contraste_suffisant("#FAF3E9")
    assert not cd.contraste_suffisant("#23190F")


# --- Sécurité : le document est une entrée utilisateur ----------------------

def test_image_d_un_autre_evenement_refusee():
    doc = doc_valide()
    doc["faces"]["recto"]["objets"].append(
        {"t": "image", "x": 0, "y": 0, "largeur": 105, "hauteur": 40,
         "cle": "evt_999/photo.jpg"})
    with pytest.raises(cd.DocumentInvalide, match="hors de cet événement"):
        cd.valider(doc, EV)


def test_url_distante_refusee():
    doc = doc_valide()
    doc["faces"]["recto"]["objets"].append(
        {"t": "image", "x": 0, "y": 0, "largeur": 105, "hauteur": 40,
         "cle": "https://exemple.test/pixel.png"})
    with pytest.raises(cd.DocumentInvalide, match="URL distantes"):
        cd.valider(doc, EV)


def test_image_de_l_evenement_acceptee():
    doc = doc_valide()
    doc["faces"]["recto"]["objets"].insert(
        0, {"t": "image", "x": 0, "y": 0, "largeur": 105, "hauteur": 40,
            "cle": f"{EV}/photo.jpg"})
    assert cd.valider(doc, EV)


def test_police_hors_liste_refusee():
    doc = doc_valide()
    doc["faces"]["recto"]["objets"][1]["police"] = "../../etc/passwd"
    with pytest.raises(cd.DocumentInvalide, match="police"):
        cd.valider(doc, EV)


def test_ornement_hors_liste_refuse():
    doc = doc_valide()
    doc["faces"]["recto"]["objets"].append(
        {"t": "ornement", "id": "<svg onload=alert(1)>", "x": 5, "y": 5,
         "largeur": 10, "hauteur": 10, "couleur": "#000000"})
    with pytest.raises(cd.DocumentInvalide, match="id"):
        cd.valider(doc, EV)


def test_marqueur_inconnu_refuse():
    doc = doc_valide()
    doc["faces"]["recto"]["objets"][1]["contenu"] = "{{telephone}}"
    with pytest.raises(cd.DocumentInvalide, match="champ inconnu"):
        cd.valider(doc, EV)


def test_trop_d_objets_refuse():
    doc = doc_valide()
    gabarit = {"t": "forme", "forme": "rect", "x": 1, "y": 1,
               "largeur": 1, "hauteur": 1, "remplissage": "#000000"}
    doc["faces"]["recto"]["objets"] = [copy.deepcopy(gabarit)
                                       for _ in range(cd.MAX_OBJETS_PAR_FACE + 1)]
    with pytest.raises(cd.DocumentInvalide, match="trop d'éléments"):
        cd.valider(doc, EV)


def test_document_trop_volumineux_refuse():
    with pytest.raises(cd.DocumentInvalide, match="volumineux"):
        cd.valider("x" * (cd.MAX_OCTETS + 1), EV)


def test_version_inconnue_refusee():
    doc = doc_valide()
    doc["v"] = 99
    with pytest.raises(cd.DocumentInvalide, match="Version"):
        cd.valider(doc, EV)


# --- Valeurs numériques tordues ---------------------------------------------

@pytest.mark.parametrize("valeur", [float("nan"), float("inf"), float("-inf")])
def test_valeurs_non_finies_refusees(valeur):
    """NaN et l'infini traversent les comparaisons sans les déclencher.
    Sans refus explicite, ils se propagent jusque dans le rendu."""
    doc = doc_valide()
    doc["faces"]["recto"]["objets"][0]["x"] = valeur
    with pytest.raises(cd.DocumentInvalide, match="non finie"):
        cd.valider(doc, EV)


def test_booleen_refuse_comme_nombre():
    doc = doc_valide()
    doc["faces"]["recto"]["objets"][0]["x"] = True
    with pytest.raises(cd.DocumentInvalide, match="nombre attendu"):
        cd.valider(doc, EV)


def test_filet_trop_fin_refuse():
    doc = doc_valide()
    doc["faces"]["recto"]["objets"][0]["epaisseur"] = 0.05
    with pytest.raises(cd.DocumentInvalide, match="epaisseur"):
        cd.valider(doc, EV)


def test_forme_invisible_refusee():
    doc = doc_valide()
    doc["faces"]["recto"]["objets"][0] = {
        "t": "forme", "forme": "rect", "x": 8, "y": 8,
        "largeur": 10, "hauteur": 10, "trait": None, "remplissage": None}
    with pytest.raises(cd.DocumentInvalide, match="invisible"):
        cd.valider(doc, EV)


def test_ajustement_obligatoire_sur_un_texte():
    """Aucune valeur par défaut n'est raisonnable : l'organisateur doit avoir
    choisi ce qui arrive quand un nom long ne tient pas."""
    doc = doc_valide()
    del doc["faces"]["recto"]["objets"][1]["ajustement"]
    with pytest.raises(cd.DocumentInvalide, match="ajustement"):
        cd.valider(doc, EV)


def test_marge_plus_grande_que_la_carte_refusee():
    doc = doc_valide()
    doc["format"]["marge"] = 60
    with pytest.raises(cd.DocumentInvalide, match="marge"):
        cd.valider(doc, EV)


# --- Conversions ------------------------------------------------------------

def test_conversion_mm_px():
    assert cd.mm_en_px(25.4, 300) == pytest.approx(300)
    assert cd.mm_en_px(105, 300) == pytest.approx(1240.157, abs=0.01)


def test_conversion_points():
    assert cd.pt_en_mm(72) == pytest.approx(25.4)
    assert cd.pt_en_px(72, 300) == pytest.approx(300)


def test_marge_de_silence_a_un_plancher():
    assert cd.marge_silence(20) == cd.SILENCE_MM_MIN
    assert cd.marge_silence(100) == 10.0


# --- Changement de format (docs/MODELES_CARTE.md §3) ------------------------

def test_agrandir_met_tout_a_l_echelle():
    d = cd.adapter_format(doc_valide(), 148, 210, EV)
    k = min(148 / 105, 210 / 148)
    assert d["format"]["largeur"] == 148
    texte = d["faces"]["recto"]["objets"][1]
    assert texte["corps"] == pytest.approx(22 * k)
    assert d["acces"]["taille"] > 26


def test_le_contenu_est_recentre():
    """Un contenu mis à l'échelle occupe k× l'ancien format : on le pose au
    milieu, pas collé en haut à gauche."""
    d = cd.adapter_format(doc_valide(), 148, 148, EV)
    k = min(148 / 105, 148 / 148)
    decalage = (148 - 105 * k) / 2
    cadre = d["faces"]["recto"]["objets"][0]
    assert cadre["x"] == pytest.approx(8 * k + decalage)


def test_le_plancher_du_qr_l_emporte_sur_l_echelle():
    """LE test de cette section.

    Réduire une carte réduit tout — sauf le QR. Son plancher vient d'une
    contrainte physique : un code trop petit ne se lit pas, quelle que soit la
    taille de la carte. Sans cette règle, passer en A7 produirait un QR de
    13 mm que le scanner refuserait à la porte, sans que rien ne l'ait dit.
    """
    d = cd.adapter_format(doc_valide(), 74, 105, EV)
    assert d["acces"]["taille"] >= cd.QR_MM_MIN


def test_un_format_de_billet_tient_encore():
    """Vérifié plutôt que supposé (2026-08-07).

    J'avais écrit dans `docs/MODELES_CARTE.md` qu'un billet de 50 mm ne
    pouvait pas porter le QR. C'était faux : le bloc au plancher demande
    20 + 2×2 = 24 mm, et 50 mm de large en laissent 38 entre les marges. Le
    mécanisme du refus était juste, la justification ne l'était pas.
    """
    d = cd.adapter_format(doc_valide(), 50, 140, EV)
    assert d["acces"]["taille"] == cd.QR_MM_MIN


def test_un_format_trop_etroit_est_refuse_et_non_approxime():
    """Le vrai cas limite : ce n'est pas la carte qui est trop petite, c'est
    la marge de sécurité qui est trop grande pour elle.

    Un imprimeur exigeant 12 mm de sécurité sur une carte de 40 mm ne laisse
    que 16 mm utiles, quand le bloc en demande 24. On refuse en expliquant —
    on ne livre pas une carte dont le QR sortira à la coupe, parce que ça ne
    se verra qu'à l'entrée, un samedi soir.
    """
    doc = doc_valide()
    doc["format"]["marge"] = 12
    doc = cd.valider(doc, EV)
    with pytest.raises(cd.FormatIncompatible, match="ne tient pas"):
        cd.adapter_format(doc, 40, 120, EV)


def test_le_resultat_repasse_toujours_la_validation():
    """La transformation ne court-circuite jamais les invariants : elle les
    rappelle. C'est ce qui rend le refus possible."""
    for largeur, hauteur in ((148, 210), (105, 148), (90, 130)):
        transpose = cd.adapter_format(doc_valide(), largeur, hauteur, EV)
        assert cd.valider(transpose, EV)


def test_le_filet_ne_descend_pas_sous_l_imprimable():
    """Réduire une carte réduit les traits — jusqu'à un plancher, en deçà
    duquel un imprimeur ne rend plus le filet."""
    doc = doc_valide()
    doc["faces"]["recto"]["objets"][0]["epaisseur"] = 0.3
    d = cd.adapter_format(doc, 74, 105, EV)
    assert d["faces"]["recto"]["objets"][0]["epaisseur"] >= cd.EPAISSEUR_MM_MIN


def test_le_document_valide_est_une_copie():
    """La validation ne modifie pas l'objet reçu : un appelant qui garde une
    référence ne doit pas voir ses données changer sous lui."""
    doc = doc_valide()
    avant = copy.deepcopy(doc)
    cd.valider(doc, EV)
    assert doc == avant


# --- L'épuration : ce qui n'est pas connu ne passe pas ----------------------
#
# Trouvé le 2026-08-11 en branchant l'API. Le document est reconstruit à la
# racine, si bien qu'un champ ajouté au premier niveau disparaissait bien. Les
# OBJETS, eux, étaient recopiés puis complétés sur place : un champ inconnu à
# l'intérieur d'un objet traversait la validation, entrait en base et repartait
# vers le service de rendu.
#
# Rien ne l'exploite aujourd'hui — et c'est ce qui rend le défaut sournois : il
# attend qu'un champ prenne un sens pour devenir un canal que personne n'a
# ouvert.

def test_un_champ_inconnu_dans_un_objet_ne_survit_pas():
    brut = doc_valide()
    brut["faces"]["recto"]["objets"][1]["surprise"] = "<img onerror=alert(1)>"
    brut["faces"]["recto"]["objets"][0]["shadow"] = {"blur": 40}
    doc = cd.valider(brut, EV)
    assert "surprise" not in doc["faces"]["recto"]["objets"][1]
    assert "shadow" not in doc["faces"]["recto"]["objets"][0]


def test_un_champ_inconnu_dans_le_bloc_d_acces_ne_survit_pas():
    """Le bloc d'accès n'a AUCUN champ ouvert : sa composition interne est du
    code. Ce qui n'est pas dans `CHAMPS_ACCES` n'a rien à y faire."""
    brut = doc_valide()
    brut["acces"]["couleur_qr"] = "#FFFFFF"
    doc = cd.valider(brut, EV)
    assert set(doc["acces"]) == cd.CHAMPS_ACCES


def test_l_epuration_ne_mange_aucun_champ_legitime():
    """Le risque symétrique, et le plus probable : une liste blanche qui oublie
    un champ le fait disparaître d'une carte SANS erreur. On vérifie donc que
    tout ce que la validation écrit revient bien."""
    doc = cd.valider(doc_valide(), EV)
    texte = doc["faces"]["recto"]["objets"][1]
    for champ in ("t", "x", "y", "largeur", "hauteur", "contenu", "police",
                  "corps", "corps_min", "interligne", "interlettre", "align",
                  "couleur", "ajustement", "rotation", "depend_de",
                  "miroir_x", "miroir_y"):
        assert champ in texte, f"« {champ} » perdu par l'épuration"
    forme = doc["faces"]["recto"]["objets"][0]
    for champ in ("forme", "trait", "epaisseur", "remplissage", "rayon"):
        assert champ in forme, f"« {champ} » perdu par l'épuration"


def test_corps_min_ne_survit_pas_sans_retrecissement():
    """`corps_min` n'a de sens qu'avec `ajustement: retrecir` — le validateur
    ne l'écrit pas autrement, donc personne ne l'a borné. Un `corps_min: -400`
    inerte aujourd'hui serait lu le jour où un ajustement changerait."""
    brut = doc_valide()
    objet = brut["faces"]["recto"]["objets"][1]
    objet["ajustement"] = "couper"
    objet["corps_min"] = -400
    doc = cd.valider(brut, EV)
    assert "corps_min" not in doc["faces"]["recto"]["objets"][1]


def test_epaisseur_ne_survit_pas_sans_trait():
    brut = doc_valide()
    brut["faces"]["recto"]["objets"][0] = {
        "t": "forme", "forme": "rect", "x": 8, "y": 8, "largeur": 89,
        "hauteur": 60, "remplissage": "#EEE8DC", "trait": None,
        "epaisseur": 9999,
    }
    doc = cd.valider(brut, EV)
    assert "epaisseur" not in doc["faces"]["recto"]["objets"][0]


def test_une_image_garde_sa_cle():
    """Le champ que la liste blanche pouvait faire disparaître sans bruit :
    `_valider_image` le LISAIT sans jamais le réécrire."""
    brut = doc_valide()
    brut["faces"]["recto"]["objets"].append({
        "t": "image", "x": 0, "y": 0, "largeur": 105, "hauteur": 60,
        "cle": f"{EV}/photo.jpg",
    })
    doc = cd.valider(brut, EV)
    assert doc["faces"]["recto"]["objets"][-1]["cle"] == f"{EV}/photo.jpg"


# --- Registre B : un texte sur une photo (2026-10-28) ------------------------

def _doc_avec_photo(position):
    """Une structure du socle, plus une photo posée sur le bloc des prénoms
    (objet 1 de « croix »), au fond (« dessous ») ou au premier plan."""
    import modeles
    doc = cd.valider(modeles.composer("croix", "or_ivoire"), "ev-photo")
    noms = doc["faces"]["recto"]["objets"][1]
    photo = {"t": "image", "cle": "", "x": noms["x"], "y": noms["y"],
             "largeur": noms["largeur"], "hauteur": noms["hauteur"]}
    objets = doc["faces"]["recto"]["objets"]
    if position == "dessous":
        objets.insert(0, photo)
    else:
        objets.append(photo)
    return cd.valider(doc, "ev-photo")


def test_un_texte_pose_sur_une_photo_est_signale():
    avert = [a for a in cd.avertissements(_doc_avec_photo("dessous")) if a.get("type")]
    assert any(a["type"] == "texte_sur_photo" for a in avert), avert


def test_un_texte_cache_sous_une_photo_est_signale_autrement():
    """Ce n'est pas le même défaut : là, le nom ne se voit plus du tout."""
    avert = [a for a in cd.avertissements(_doc_avec_photo("dessus")) if a.get("type")]
    assert any(a["type"] == "texte_cache_par_photo" for a in avert), avert


def test_le_signalement_vaut_aussi_a_l_ecran():
    """Un nom illisible l'est aussi dans WhatsApp : ce n'est pas un défaut
    d'impression, il ne disparaît pas avec `pour_impression=False`."""
    assert cd.avertissements(_doc_avec_photo("dessous"), pour_impression=False)


def test_une_carte_sans_photo_ne_dit_rien_de_tel():
    import modeles
    doc = cd.valider(modeles.composer("croix", "or_ivoire"), "ev-photo")
    assert not [a for a in cd.avertissements(doc) if a.get("type")]
