"""
La contenance : rien ne sort de la carte, rien ne reste à moitié.

Ces trois défauts ont été trouvés le 2026-08-08 en répondant à une question
simple — « est-ce que la disposition s'adapte à tous les cas de figure ? ».
Ils ont la même forme : un cas que le développement ne rencontre jamais, parce
qu'en développement les champs sont toujours remplis et les modèles toujours
bien posés.

  1. Un objet entièrement hors de la carte  → validé, rendu, invisible.
  2. Un libellé fixe au-dessus d'un contenu absent → un mot seul sur du vide.
  3. Un mot sans espace plus large que sa boîte → il sort par la droite.

Le troisième se mesure en JavaScript (rendu/test-ajustement.mjs) : il exige
les polices composées.
"""

import copy

import pytest

import carte_document as cd
import carte_rendu as cr

EV = "evt_123"


def doc_deux_colonnes():
    """La composition à deux colonnes : cérémonie à gauche, réception à droite.

    C'est le cas que la question posait, et il n'existait dans aucun test.
    Le filet vertical et le libellé « RÉCEPTION » ne portent aucun marqueur :
    sans `depend_de`, ils survivent à l'absence de réception.
    """
    return {
        "v": 1,
        "format": {"largeur": 105, "hauteur": 148, "fond_perdu": 3, "marge": 6},
        "fond": {"couleur": "#FAF3E9"},
        "faces": {
            "recto": {
                "objets": [
                    # Colonne gauche — toujours là.
                    {"t": "texte", "x": 10, "y": 60, "largeur": 40, "hauteur": 6,
                     "contenu": "CÉRÉMONIE", "police": "jost", "corps": 9,
                     "couleur": "#8A6A3B", "interlettre": 1.2,
                     "align": "centre", "ajustement": "retrecir"},
                    {"t": "texte", "x": 10, "y": 68, "largeur": 40, "hauteur": 16,
                     "contenu": "{{lieu}}\n{{ville}}\n{{heure}}",
                     "police": "eb_garamond", "corps": 16, "couleur": "#23190F",
                     "align": "centre", "ajustement": "retrecir"},
                    # Le filet qui sépare les colonnes.
                    {"t": "forme", "forme": "rect", "x": 52.25, "y": 60,
                     "largeur": 0.5, "hauteur": 24, "remplissage": "#C9A96E",
                     "depend_de": ["lieu_reception"]},
                    # Colonne droite — n'existe que s'il y a une réception.
                    {"t": "texte", "x": 55, "y": 60, "largeur": 40, "hauteur": 6,
                     "contenu": "RÉCEPTION", "police": "jost", "corps": 9,
                     "couleur": "#8A6A3B", "interlettre": 1.2,
                     "align": "centre", "ajustement": "retrecir",
                     "depend_de": ["lieu_reception"]},
                    {"t": "texte", "x": 55, "y": 68, "largeur": 40, "hauteur": 16,
                     "contenu": "{{lieu_reception}}\n{{ville_reception}}"
                                "\n{{heure_reception}}",
                     "police": "eb_garamond", "corps": 16, "couleur": "#23190F",
                     "align": "centre", "ajustement": "retrecir"},
                ]
            }
        },
        # Recalé le 2026-08-08. Il était à y=100, taille 26 — posé sous les
        # colonnes en raisonnant avec 26 mm. L'empreinte réelle vaut
        # taille × 1,344, soit 35 mm : le bloc remontait dans les colonnes, et
        # rien ne le disait tant que le cartouche n'était pas compté.
        #
        # 24 mm à y=120 laissent 5,9 mm sous la ligne de l'heure et 5,9 mm
        # au-dessus de la marge. C'est le genre de calcul qu'aucun auteur de
        # carte ne fera de tête : voir FORMAT_DOCUMENT_CARTE §6.
        "acces": {"face": "recto", "x": 52.5, "y": 120, "taille": 24,
                  "fond": "#FAF3E9", "encre": "#23190F"},
    }


INVITE = {"prenom": "Awa", "nom": "Traoré", "code": "K7M2QX"}

DEUX_LIEUX = {
    "date_ceremonie": "2026-09-12",
    "heure_ceremonie": "15:00",
    "lieu_ceremonie": "Cathédrale de Ouagadougou, Ouagadougou",
    "lieu_reception": "Salle Le Baobab, 32 av. Kwame Nkrumah, Ouagadougou",
    "heure_reception": "19:30",
}

UN_LIEU = {
    "date_ceremonie": "2026-09-12",
    "heure_ceremonie": "15:00",
    "lieu_ceremonie": "Salle Le Baobab, Ouagadougou",
}


def objets(doc):
    return doc["faces"]["recto"]["objets"]


def textes(doc):
    return [o["contenu"] for o in objets(doc) if o["t"] == "texte"]


# --- 1. Rien ne sort de la carte ---------------------------------------------

def test_un_objet_entierement_hors_carte_est_refuse():
    """Le défaut silencieux par excellence : le document valide, le rendu
    réussit, l'image sort — et il manque un élément. Un élément absent ne se
    remarque pas comme un élément déplacé."""
    doc = doc_deux_colonnes()
    objets(doc)[0]["x"] = 400
    with pytest.raises(cd.DocumentInvalide, match="hors de la carte"):
        cd.valider(doc, EV)


def test_un_objet_hors_carte_par_le_haut_est_refuse_aussi():
    doc = doc_deux_colonnes()
    objets(doc)[0]["y"] = -50
    with pytest.raises(cd.DocumentInvalide, match="hors de la carte"):
        cd.valider(doc, EV)


def test_deborder_reste_permis_c_est_le_fond_perdu():
    """Un aplat qui court sous la coupe est une intention de mise en page, pas
    une erreur. On refuse ce qui est ENTIÈREMENT dehors, pas ce qui dépasse."""
    doc = doc_deux_colonnes()
    objets(doc).append({"t": "forme", "forme": "rect", "x": -3, "y": -3,
                        "largeur": 111, "hauteur": 20,
                        "remplissage": "#C9A96E"})
    assert cd.valider(doc, EV)


def test_un_objet_pose_pile_dans_la_zone_de_coupe_passe():
    """Il touche la carte au sens de l'imprimeur."""
    doc = doc_deux_colonnes()
    objets(doc).append({"t": "forme", "forme": "rect", "x": 105, "y": 10,
                        "largeur": 3, "hauteur": 10, "remplissage": "#C9A96E"})
    assert cd.valider(doc, EV)


def test_l_adaptation_de_format_ne_peut_plus_expulser_un_objet():
    """`adapter_format` repasse par `valider` : si un jour son calcul jetait un
    objet hors de la carte, le refus le dirait au lieu de le laisser passer.

    Refuser est une issue acceptable — c'est même l'issue voulue quand la
    réduction ferait tomber un corps sous son plancher (74 × 105 rend le
    libellé à 4 pt). Ce qui ne l'est pas, c'est un document qui sort valide
    avec un objet parti hors du cadre.
    """
    doc = cd.valider(doc_deux_colonnes(), EV)
    for largeur, hauteur in ((148, 210), (74, 105), (90, 130)):
        try:
            adapte = cd.adapter_format(doc, largeur, hauteur, EV)
        except cd.FormatIncompatible:
            continue
        for o in objets(adapte):
            assert o["x"] < largeur + 5 and o["y"] < hauteur + 5


# --- 2. Rien ne reste à moitié -----------------------------------------------

def test_deux_lieux_distincts_composent_les_deux_colonnes():
    """Le cas nominal : cérémonie et réception à des endroits différents."""
    doc = cd.valider(doc_deux_colonnes(), EV)
    perso = cr.personnaliser(doc, "recto", INVITE, "fr", DEUX_LIEUX)

    assert len(objets(perso)) == 5, "aucun objet ne doit disparaître"
    rendu = "\n".join(textes(perso))
    assert "CÉRÉMONIE" in rendu and "RÉCEPTION" in rendu
    assert "Cathédrale de Ouagadougou" in rendu
    assert "Salle Le Baobab" in rendu
    assert "15 h" in rendu and "19 h 30" in rendu


def test_sans_reception_la_colonne_entiere_s_en_va_libelle_et_filet_compris():
    """LE défaut que `depend_de` corrige.

    Sans lui : les lignes de la colonne droite disparaissent (elles portent
    des marqueurs vides), mais « RÉCEPTION » reste — du texte fixe, que la
    règle de la ligne n'atteint pas — et le filet vertical sépare une colonne
    d'un vide. La carte a l'air cassée, pas simplifiée.
    """
    doc = cd.valider(doc_deux_colonnes(), EV)
    perso = cr.personnaliser(doc, "recto", INVITE, "fr", UN_LIEU)

    rendu = "\n".join(textes(perso))
    assert "RÉCEPTION" not in rendu, "le libellé a survécu à son contenu"
    assert "CÉRÉMONIE" in rendu, "la colonne qui reste doit rester"
    assert not any(o["t"] == "forme" for o in objets(perso)), \
        "le filet sépare désormais une colonne d'un vide"


def test_un_texte_devenu_entierement_vide_disparait_aussi():
    """Un bloc dont toutes les lignes se sont tues ne doit pas garder sa
    place : une boîte vide pousse le reste vers le bas et décentre la
    composition, ce qui se voit alors qu'elle-même ne se voit pas."""
    doc = cd.valider(doc_deux_colonnes(), EV)
    perso = cr.personnaliser(doc, "recto", INVITE, "fr", UN_LIEU)
    assert all(o["contenu"].strip()
               for o in objets(perso) if o["t"] == "texte")


def test_depend_de_survit_a_l_adaptation_de_format():
    """Adapter une carte A6 en A5 ne doit pas perdre la dépendance : elle se
    perdrait en silence, et la colonne fantôme reviendrait au format suivant."""
    doc = cd.valider(doc_deux_colonnes(), EV)
    a5 = cd.adapter_format(doc, 148, 210, EV)
    perso = cr.personnaliser(a5, "recto", INVITE, "fr", UN_LIEU)
    assert "RÉCEPTION" not in "\n".join(textes(perso))


def test_un_marqueur_inconnu_dans_depend_de_est_refuse():
    """Une faute de frappe (« lieu_receptions ») rendrait la dépendance
    toujours vraie — donc inopérante, et silencieusement."""
    doc = doc_deux_colonnes()
    objets(doc)[3]["depend_de"] = ["lieu_receptions"]
    with pytest.raises(cd.DocumentInvalide, match="marqueur inconnu"):
        cd.valider(doc, EV)


def test_depend_de_doit_etre_une_liste():
    doc = doc_deux_colonnes()
    objets(doc)[3]["depend_de"] = "lieu_reception"
    with pytest.raises(cd.DocumentInvalide, match="liste attendue"):
        cd.valider(doc, EV)


def test_un_objet_sans_depend_de_ne_disparait_jamais():
    """Le défaut par défaut est l'ancien comportement : ne rien enlever."""
    doc = cd.valider(doc_deux_colonnes(), EV)
    for o in objets(doc):
        assert "depend_de" in o
    perso = cr.personnaliser(doc, "recto", INVITE, "fr", {})
    assert "CÉRÉMONIE" in "\n".join(textes(perso))


def test_il_suffit_d_un_marqueur_rempli_pour_garder_l_objet():
    """`depend_de` est un OU, pas un ET : un ornement qui coiffe un bloc de
    date reste dès qu'une part de la date existe."""
    doc = doc_deux_colonnes()
    objets(doc)[0]["depend_de"] = ["lieu_reception", "lieu"]
    doc = cd.valider(doc, EV)
    perso = cr.personnaliser(doc, "recto", INVITE, "fr", UN_LIEU)
    assert "CÉRÉMONIE" in "\n".join(textes(perso))


# --- Le verso, jamais rendu jusqu'ici ----------------------------------------

def doc_avec_verso():
    doc = doc_deux_colonnes()
    doc["faces"]["verso"] = {"objets": [
        {"t": "texte", "x": 10, "y": 40, "largeur": 85, "hauteur": 40,
         "contenu": "Votre présence est le plus beau des cadeaux.\n\n"
                    "{{lieu}}\n{{ville}}",
         "police": "eb_garamond_italic", "corps": 17, "couleur": "#23190F",
         "align": "centre", "ajustement": "retrecir", "corps_min": 17},
    ]}
    return doc


def test_le_verso_se_valide_et_se_personnalise():
    """Le format prévoyait le verso depuis le premier jour ; aucun test ne
    l'avait jamais rendu. Une face non parcourue est une face non écrite."""
    doc = cd.valider(doc_avec_verso(), EV)
    assert set(doc["faces"]) == {"recto", "verso"}
    perso = cr.personnaliser(doc, "verso", INVITE, "fr", UN_LIEU)
    assert "Salle Le Baobab" in perso["faces"]["verso"]["objets"][0]["contenu"]


def test_le_bloc_d_acces_ne_contraint_que_sa_face():
    """Le QR vit sur le recto : la zone interdite ne doit pas interdire au
    verso d'occuper les mêmes coordonnées."""
    doc = doc_avec_verso()
    doc["faces"]["verso"]["objets"][0].update({"x": 39.5, "y": 100,
                                               "largeur": 26, "hauteur": 26})
    assert cd.valider(doc, EV)


def test_le_verso_ne_recoit_pas_le_tampon_du_recto():
    doc = cd.valider(doc_avec_verso(), EV)
    assert doc["acces"]["face"] == "recto"


# --- L'empreinte du bloc d'accès, qui n'était pas celle qu'on croyait -------

def test_l_empreinte_du_bloc_vaut_bien_plus_que_sa_taille():
    """`acces.taille` n'est PAS l'encombrement du bloc.

    Trois couches s'ajoutent, dont aucune n'apparaît dans le document : le code
    écrit sous le QR, la zone de silence, puis le cartouche clair. Un auteur de
    structure qui raisonne avec 21 mm se trompe d'un tiers.
    """
    acces = {"x": 52.5, "y": 100, "taille": 21, "ancrage": "centre"}
    x1, y1, x2, y2 = cd.rect_acces(acces)
    assert (y2 - y1) == pytest.approx(21 * 1.344, abs=0.01)


def test_le_cartouche_est_compte_par_le_validateur():
    """Le défaut du 2026-08-08, et la raison pour laquelle il était invisible.

    `CARTOUCHE_MARGE` vivait dans `carte_tampon` — le module qui PEINT le
    cartouche. Le validateur ne la connaissait donc pas : il garantissait la
    place du bloc sans le cartouche, et le tampon peignait 1,5 mm de plus tout
    autour. Ces 1,5 mm n'étaient vus par rien — ni la marge de sécurité (le
    massicot), ni la zone interdite (le texte d'à côté), ni le contrôle « hors
    carte ».

    Constaté sur l'habillage « nuit et or », où le cartouche est visible : il
    s'arrêtait à 139,11 mm quand l'intérieur du cadre commence à 138,26, et il
    mordait de onze centièmes sur la ligne de la ville.

    Un chiffre qui décide d'une géométrie appartient au module qui valide la
    géométrie.
    """
    import carte_tampon as ct

    assert ct.CARTOUCHE_MARGE is cd.CARTOUCHE_MARGE, (
        "deux constantes de même nom finissent par diverger d'un centième, "
        "et ce centième-là s'imprime")

    acces = {"x": 52.5, "y": 100, "taille": 21, "ancrage": "centre"}
    sans = 21 * 1.2                      # taille + zone de silence seule
    avec = cd.rect_acces(acces)[3] - cd.rect_acces(acces)[1]
    assert avec > sans, "le cartouche n'est toujours pas compté"


def test_un_bloc_dont_le_cartouche_deborde_est_refuse():
    """Le cas réel, rejoué. Un QR qui « tient » de justesse sans son cartouche
    doit être refusé — parce que ce qui s'imprime, c'est le cartouche."""
    doc = doc_deux_colonnes()
    # 21 mm de QR, posé pour que le carré nu tienne dans la marge de 6 mm mais
    # que le cartouche la franchisse.
    doc["acces"] = {"face": "recto", "x": 52.5, "y": 135.5, "taille": 21,
                    "ancrage": "centre", "fond": "#FAF3E9", "encre": "#23190F"}
    with pytest.raises(cd.DocumentInvalide, match="marge de sécurité"):
        cd.valider(doc, EV)


def test_le_cartouche_prend_la_teinte_de_la_carte_et_reste_lisible():
    """Sur une carte nuit, un cartouche blanc pur est le point le plus clair de
    l'image : l'œil y va avant d'aller aux prénoms. On garde donc la teinte de
    la carte, portée très haut en clarté — mais jamais au prix du QR, qui est
    registre A.
    """
    import carte_tampon as ct

    for fond in ("#10141A", "#0F172A", "#161616", "#000000", "#7B1020",
                 "#0B3D2E", "#FFFFFF", "#FBF7F0"):
        r, v, b = ct.teinte_pale(fond)
        luminance = (0.299 * r + 0.587 * v + 0.114 * b) / 255
        assert luminance >= 0.90, f"{fond} → cartouche trop sombre ({luminance:.2f})"
        assert (r, v, b) != (255, 255, 255) or fond == "#FFFFFF", (
            f"{fond} → blanc pur : la teinte de la carte est perdue")
