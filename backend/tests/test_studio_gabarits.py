"""Les gabarits du studio passent-ils le VRAI validateur ?

Le studio plein écran (ADR-005, P1) fabrique des objets dans le navigateur —
un texte ajouté part de `frontend/src/studio/texte-neuf.json`. Un champ que
le validateur ne connaît pas, ou une valeur hors bornes, ferait refuser la
carte à l'ENREGISTREMENT, après le travail fait. Ce test le fait tomber ici.
"""
import copy
import json
import os

import pytest

import carte_document as cd

RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
GABARIT = os.path.join(RACINE, "frontend", "src", "studio", "texte-neuf.json")

# Dans l'image du backend, `frontend/` n'existe pas : le test n'a rien à
# vérifier là. En CI (dépôt complet), il tourne toujours.
pytestmark = pytest.mark.skipif(not os.path.exists(GABARIT),
                                reason="frontend/ absent (image du backend)")

DOC = {
    "v": cd.VERSION,
    "format": {"largeur": 105, "hauteur": 148, "fond_perdu": 3, "marge": 6},
    "fond": {"couleur": "#FFFFFF"},
    "faces": {"recto": {"objets": []}},
    "acces": {"face": "recto", "ancrage": "centre", "x": 52.5, "y": 125, "taille": 21},
}


def _gabarit():
    with open(GABARIT, encoding="utf-8") as f:
        return json.load(f)


def _texte_comme_le_studio(**autres):
    # Ce que `operations.ajouterTexte` ajoute au gabarit : police, couleur,
    # géométrie, plancher. Le reste vient du fichier, tel quel.
    o = _gabarit()
    o.update({"police": sorted(cd.POLICES)[0], "couleur": "#2B2118",
              "x": 6, "y": 60, "largeur": 93, "hauteur": 9, "corps_min": 4})
    o.update(autres)
    return o


def test_le_gabarit_ne_porte_que_des_champs_connus():
    inconnus = set(_gabarit()) - cd.CHAMPS_COMMUNS - cd.CHAMPS_PAR_TYPE["texte"]
    assert not inconnus, f"champs que le validateur refuserait : {inconnus}"


def test_un_texte_ajoute_par_le_studio_est_accepte_tel_quel():
    doc = copy.deepcopy(DOC)
    o = _texte_comme_le_studio()
    doc["faces"]["recto"]["objets"].append(o)
    propre = cd.valider(doc, "ev1")
    rendu = propre["faces"]["recto"]["objets"][0]
    # Accepté ET inchangé : une normalisation qui réécrirait une valeur
    # ferait diverger ce que l'organisateur voit de ce qui est enregistré.
    for cle, valeur in o.items():
        assert rendu[cle] == valeur, cle


def test_l_ajustement_du_gabarit_est_explicite():
    # Le format n'en donne pas de valeur par défaut (FORMAT §4.1) : le gabarit
    # doit choisir, sinon chaque texte ajouté serait refusé.
    assert _gabarit()["ajustement"] in cd.AJUSTEMENTS


def test_chaque_champ_du_serveur_a_un_libelle_dans_le_studio():
    # Le panneau « Textes » propose les champs publiés par la palette. Un
    # champ ajouté ici sans libellé s'afficherait « studio.champ.xxx ».
    fr = os.path.join(RACINE, "frontend", "src", "i18n", "locales", "fr.js")
    with open(fr, encoding="utf-8") as f:
        source = f.read()
    manquants = [m for m in sorted(cd.MARQUEURS) if f'"studio.champ.{m}"' not in source]
    assert not manquants, f"libellés manquants : {manquants}"
