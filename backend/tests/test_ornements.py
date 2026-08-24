"""
Un SVG est un document exécutable.

Ces tests ne protègent pas contre les neuf fichiers d'aujourd'hui — ils sont
dessinés ici. Ils protègent contre le dixième, qui viendra d'un graphiste
externe (collections Signature, ADR-004 §9). Une protection écrite après le
premier fichier tiers n'est plus une protection, c'est un rattrapage.

Le contrôle est une **liste blanche**, jamais une liste noire : une liste
noire oublie toujours le prochain vecteur.
"""

import os

import pytest

import carte_document as cd
import ornements as orn

REGISTRE = orn.charger_registre()
DOSSIER = os.path.dirname(orn.CHEMIN_REGISTRE)


# --- La bibliothèque livrée --------------------------------------------------

def test_le_registre_se_charge():
    assert REGISTRE["version"] == 1
    assert REGISTRE["ornements"]


def test_la_liste_blanche_vient_du_registre():
    """`carte_document.ORNEMENTS` n'est jamais écrite à la main."""
    assert cd.ORNEMENTS == set(REGISTRE["ornements"])


def test_chaque_ornement_a_son_fichier():
    for ident, e in REGISTRE["ornements"].items():
        chemin = os.path.join(DOSSIER, e["fichier"])
        assert os.path.exists(chemin), f"{ident} : {e['fichier']} absent"


def test_chaque_ornement_passe_le_controle():
    """La bibliothèque se valide elle-même. Si ce test tombe, un fichier a été
    modifié à la main sans repasser par la règle."""
    for ident, e in REGISTRE["ornements"].items():
        texte = open(os.path.join(DOSSIER, e["fichier"]), encoding="utf-8").read()
        viewbox = orn.verifier_svg(texte, ident)
        assert viewbox == e["viewBox"], (
            f"{ident} : le registre annonce « {e['viewBox'] }», "
            f"le fichier dit « {viewbox} »")


def test_chaque_ornement_declare_licence_type_et_usage():
    for ident, e in REGISTRE["ornements"].items():
        assert e.get("licence"), f"{ident} : licence manquante"
        assert e.get("source"), f"{ident} : provenance manquante"
        assert e.get("type") in ("cadre", "angle", "figure", "separateur", "bande"), \
            f"{ident} : type inconnu ({e.get('type')})"
        assert len(e.get("usage", "")) > 30, \
            f"{ident} : usage non décrit — un ornement sans emploi écrit finira posé au hasard"


def test_aucun_nom_ne_revendique_une_culture():
    """La règle apprise le 2026-08-07.

    Une première version portait « bande_kente » et « losange_adinkra ». Ni
    l'un ni l'autre ne ressemblait à un kente ou à un adinkra — qui sont des
    motifs précis, l'un tissé, l'autre un système de glyphes porteurs de sens.
    Nommer un motif d'après une culture qu'il n'imite pas est un pastiche, et
    un pastiche se voit d'abord par ceux à qui il prétend s'adresser.

    De vrais motifs ouest-africains viendront de graphistes qui les
    connaissent. D'ici là, les noms décrivent la forme, pas une origine.
    """
    revendications = ("kente", "adinkra", "aso", "bogolan", "wax", "ankara",
                      "celtic", "maori", "aztec")
    for ident in REGISTRE["ornements"]:
        for mot in revendications:
            assert mot not in ident.lower(), (
                f"« {ident} » revendique une culture. Soit le motif en est "
                "vraiment un et il doit être dessiné par quelqu'un qui la "
                "connaît, soit le nom décrit la forme.")


# --- Ce qui doit être refusé -------------------------------------------------

def _svg(interieur, viewbox="0 0 10 10"):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{viewbox}">'
            f'{interieur}</svg>')


@pytest.mark.parametrize("nom,texte", [
    ("script",           _svg("<script>alert(1)</script>")),
    ("image distante",   _svg('<image href="http://exemple.test/x.png"/>')),
    ("use externe",      _svg('<use xlink:href="#a"/>')),
    ("objet incorporé",  _svg('<foreignObject><b>x</b></foreignObject>')),
    ("gestionnaire",     _svg('<path d="M0,0" onload="x()"/>')),
    ("feuille de style", _svg('<style>path{fill:red}</style>')),
    ("url()",            _svg('<path fill="url(#g)" d="M0,0"/>')),
    ("animation",        _svg('<animate attributeName="x"/>')),
    ("lien",             _svg('<a href="http://x"><path d="M0,0"/></a>')),
])
def test_constructions_dangereuses_refusees(nom, texte):
    with pytest.raises(orn.OrnementInvalide):
        orn.verifier_svg(texte, nom)


def test_entites_xml_refusees():
    """« Billion laughs » : quelques lignes d'entités imbriquées suffisent à
    faire exploser la mémoire d'un analyseur XML."""
    texte = ('<!DOCTYPE svg [<!ENTITY a "aaaaaaaaaa">]>'
             '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>')
    with pytest.raises(orn.OrnementInvalide, match="interdite"):
        orn.verifier_svg(texte)


def test_couleur_en_dur_refusee():
    """LA règle qui rend le recolorage total. Un ornement qui déclare sa
    couleur ne se recolorerait pas, et le modèle mentirait sur sa palette."""
    with pytest.raises(orn.OrnementInvalide, match="aucune couleur"):
        orn.verifier_svg(_svg('<path stroke="#FF0000" d="M0,0"/>'))
    with pytest.raises(orn.OrnementInvalide, match="aucune couleur"):
        orn.verifier_svg(_svg('<path fill="gold" d="M0,0"/>'))


def test_currentcolor_et_none_acceptes():
    assert orn.verifier_svg(_svg('<path stroke="currentColor" fill="none" d="M0,0"/>'))


def test_viewbox_obligatoire():
    texte = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0,0"/></svg>'
    with pytest.raises(orn.OrnementInvalide, match="viewBox"):
        orn.verifier_svg(texte)


def test_fichier_trop_volumineux_refuse():
    gros = _svg('<path d="M0,0"/>' * 1) + " " * (orn.MAX_OCTETS + 1)
    with pytest.raises(orn.OrnementInvalide, match="volumineux"):
        orn.verifier_svg(gros)


def test_trop_d_elements_refuse():
    with pytest.raises(orn.OrnementInvalide, match="trop d'éléments"):
        orn.verifier_svg(_svg('<path d="M0,0"/>' * (orn.MAX_ELEMENTS + 1)))


def test_xml_illisible_refuse():
    with pytest.raises(orn.OrnementInvalide, match="illisible"):
        orn.verifier_svg('<svg viewBox="0 0 1 1"><path')


# --- Intégration avec le document -------------------------------------------

def test_un_ornement_du_registre_est_accepte_dans_un_document():
    doc = {
        "v": 1,
        "format": {"largeur": 105, "hauteur": 148, "fond_perdu": 3, "marge": 6},
        "fond": {"couleur": "#FAF3E9"},
        "faces": {"recto": {"objets": [
            {"t": "ornement", "id": "cadre_double", "x": 6, "y": 6,
             "largeur": 93, "hauteur": 136, "couleur": "#C9A96E"}]}},
        "acces": {"face": "recto", "x": 52.5, "y": 118, "taille": 24,
                  "ancrage": "centre"},
    }
    assert cd.valider(doc, "evt_1")


def test_un_ornement_dense_ne_peut_pas_porter_le_qr():
    """La symétrie du test précédent, et ce qui rend la règle utile.

    `losange_orne` encre son centre : sa zone libre mesurée est nulle. Poser
    le bloc d'accès dessus ferait un QR sur une croix — illisible à la porte.
    """
    assert REGISTRE["ornements"]["losange_orne"]["zone_libre"]["largeur"] == 0
    doc = {
        "v": 1,
        "format": {"largeur": 105, "hauteur": 148, "fond_perdu": 3, "marge": 6},
        "fond": {"couleur": "#FAF3E9"},
        "faces": {"recto": {"objets": [
            {"t": "ornement", "id": "losange_orne", "x": 25, "y": 95,
             "largeur": 55, "hauteur": 45, "couleur": "#C9A96E"}]}},
        "acces": {"face": "recto", "x": 52.5, "y": 118, "taille": 24,
                  "ancrage": "centre"},
    }
    with pytest.raises(cd.DocumentInvalide, match="recouvre le QR"):
        cd.valider(doc, "evt_1")


def _doc_avec_angle(**surcharges):
    """Un angle de feuillage posé en bas à GAUCHE, et le QR à sa droite.

    `angle_feuillage` encre son coin haut-gauche et laisse le bas-droit libre
    (zone_libre x=0,427 y=0,427). Posé tel quel en bas de carte, son encre est
    en haut à gauche de sa boîte.
    """
    ornement = {"t": "ornement", "id": "angle_feuillage", "x": 8, "y": 84,
                "largeur": 52, "hauteur": 52, "couleur": "#C9A96E"}
    ornement.update(surcharges)
    return {
        "v": 1,
        "format": {"largeur": 105, "hauteur": 148, "fond_perdu": 3, "marge": 6},
        "fond": {"couleur": "#FAF3E9"},
        "faces": {"recto": {"objets": [ornement]}},
        # Le QR tombe dans le QUART BAS-DROIT de la boîte de l'ornement.
        #
        # Recalé le 2026-08-08, et l'ornement a dû GRANDIR. `rect_acces` compte
        # désormais le cartouche : l'empreinte d'un QR de 20 mm est passée de
        # 24 à 26,9 mm, alors que le vide de `angle_feuillage` à 44 mm n'en
        # mesure que 22,7. Aucune position ne pouvait plus le loger — le test
        # ne tenait que parce que la mesure était incomplète.
        #
        # À 52 mm, le vide mesure 29,5 mm et le bloc y entre avec 1,3 mm de
        # part et d'autre. Toujours de justesse : un test qui laisse dix
        # millimètres de marge ne teste plus la frontière.
        "acces": {"face": "recto", "x": 45, "y": 121, "taille": 20,
                  "ancrage": "centre"},
    }


def test_le_miroir_deplace_la_zone_libre():
    """Le défaut trouvé le 2026-08-07 en plaçant les quatre coins d'une carte.

    `couvre()` lisait la zone libre mesurée sans jamais regarder le miroir. Or
    refléter un ornement retourne son vide : un angle qui laisse son bas-droit
    libre, reflété horizontalement, laisse son bas-GAUCHE.

    Conséquence, si on l'ignore : le validateur autorise un QR posé sur
    l'encre d'un ornement retourné, et le refuse sur son vide. L'inverse exact
    de ce qu'il doit faire — et personne ne s'en aperçoit avant la porte.
    """
    # Sans miroir : le QR est dans le vide de l'ornement → accepté.
    assert cd.valider(_doc_avec_angle(), "evt_1")

    # Reflété horizontalement : ce même endroit porte maintenant l'encre.
    with pytest.raises(cd.DocumentInvalide, match="recouvre le QR"):
        cd.valider(_doc_avec_angle(miroir_x=True), "evt_1")


def test_le_double_miroir_ramene_l_encre_dans_le_coin_oppose():
    """Reflété sur les deux axes, le vide passe en haut-gauche : le QR, qui
    est en bas-droit, se retrouve sur l'encre."""
    with pytest.raises(cd.DocumentInvalide, match="recouvre le QR"):
        cd.valider(_doc_avec_angle(miroir_x=True, miroir_y=True), "evt_1")


def test_chaque_ornement_declare_sa_zone_libre_mesuree():
    """`zone_libre` vient de `mesurer_ornements.py --ecrire`, jamais de la
    main. Un chiffre saisi dériverait au premier trait déplacé, et l'erreur
    serait silencieuse : un QR posé sur un ornement ne se voit pas à l'écran,
    il se voit à la porte."""
    for ident, e in REGISTRE["ornements"].items():
        zone = e.get("zone_libre")
        assert zone is not None, (
            f"{ident} : zone libre non mesurée — "
            "lancer scripts/mesurer_ornements.py --ecrire")
        for cle in ("x", "y", "largeur", "hauteur"):
            assert 0 <= zone[cle] <= 1, f"{ident}.{cle} hors de [0, 1]"
        assert zone["x"] + zone["largeur"] <= 1.001
        assert zone["y"] + zone["hauteur"] <= 1.001


def test_les_cadres_laissent_leur_interieur_libre():
    """Un cadre qui n'aurait pas d'intérieur libre ne serait pas un cadre.
    Ce test relie le `type` déclaré à la géométrie mesurée."""
    for ident, e in REGISTRE["ornements"].items():
        if e["type"] != "cadre":
            continue
        zone = e["zone_libre"]
        assert zone["largeur"] > 0.7 and zone["hauteur"] > 0.7, (
            f"{ident} est déclaré « cadre » mais n'ouvre que "
            f"{zone['largeur']:.0%} × {zone['hauteur']:.0%} de son intérieur")


def test_un_ornement_inconnu_est_refuse_dans_un_document():
    doc = {
        "v": 1,
        "format": {"largeur": 105, "hauteur": 148, "fond_perdu": 3, "marge": 6},
        "fond": {"couleur": "#FAF3E9"},
        "faces": {"recto": {"objets": [
            {"t": "ornement", "id": "<svg onload=alert(1)>", "x": 6, "y": 6,
             "largeur": 20, "hauteur": 20, "couleur": "#C9A96E"}]}},
        "acces": {"face": "recto", "x": 52.5, "y": 118, "taille": 24,
                  "ancrage": "centre"},
    }
    with pytest.raises(cd.DocumentInvalide, match="id"):
        cd.valider(doc, "evt_1")
