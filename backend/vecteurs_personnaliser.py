"""
Vecteurs communs de la personnalisation — Python est la référence (ADR-005).

POURQUOI CE FICHIER EXISTE
--------------------------
Le studio plein écran dessine la carte dans le navigateur. Avant de la
dessiner, il doit la PERSONNALISER comme le fait `carte_rendu.personnaliser` :
substituer les marqueurs, faire disparaître les lignes vides et les objets
dont `depend_de` est vide, remplacer la police qui n'a pas les glyphes de la
langue, et abaisser le plancher en conséquence. Sans quoi l'écran montrerait
« {{ table }} » là où la carte imprimée n'a rien — ou une police latine là où
l'invité lira de l'arabe.

Cette logique est donc écrite DEUX fois : ici, et dans
`frontend/src/studio/personnaliser.js`. C'est exactement le risque que
l'ADR-005 refuse pour le moteur de rendu. On ne peut pas l'éviter (le
navigateur n'exécute pas Python, et la génération ne passera pas par le
navigateur) ; on le TIENT :

    python -m vecteurs_personnaliser --ecrire

produit `tests/vecteurs_personnaliser.json` à partir des cas ci-dessous,
passés dans la fonction Python RÉELLE. Deux tests lisent ce fichier :

  · `tests/test_vecteurs_personnaliser.py` vérifie qu'il est À JOUR — si la
    fonction Python change, il tombe tant qu'on n'a pas régénéré ;
  · `frontend/tests/personnaliser.test.mjs` vérifie que le JavaScript donne
    les MÊMES sorties — après régénération, il tombe tant que le JavaScript
    n'a pas suivi.

Aucune des deux implémentations ne peut donc changer seule sans qu'un test
le dise. Le registre embarqué dans le fichier est la projection du vrai
registre que reçoit le navigateur (la palette), pas une invention de test.
"""

import copy
import json
import os
import sys

import carte_document as cd

ICI = os.path.dirname(os.path.abspath(__file__))
CHEMIN = os.path.join(ICI, "tests", "vecteurs_personnaliser.json")

_BASE = {
    "v": 1,
    "format": {"largeur": 105, "hauteur": 148, "fond_perdu": 3, "marge": 6},
    "fond": {"couleur": "#FBF7F0"},
    "acces": {"face": "recto", "ancrage": "centre", "x": 52.5, "y": 121.5,
              "taille": 21},
}


def _texte(contenu, police="cormorant", corps=14, **autres):
    o = {"t": "texte", "contenu": contenu, "police": police, "corps": corps,
         "x": 10, "y": 10, "largeur": 85, "hauteur": 20, "couleur": "#2B2118",
         "depend_de": []}
    o.update(autres)
    return o


def _doc(*objets):
    d = copy.deepcopy(_BASE)
    d["faces"] = {"recto": {"objets": list(objets)}}
    return d


_PLEIN = {"prenom": "Marie-Christine", "nom": "Ouédraogo-Kaboré",
          "code": "SPECIMEN", "table": "12", "cote": "", "accompagnants": "2",
          "date": "samedi 12 décembre 2026", "lieu": "Cathédrale",
          "ville": "Ouagadougou", "lieu_reception": "", "ville_reception": ""}

# Chaque cas dit CE QU'IL PROTÈGE. Un vecteur sans raison est un vecteur qu'on
# supprime le jour où il gêne.
CAS = [
    ("substitution simple, espaces tolérés dans l'accolade",
     _doc(_texte("{{prenom}} & {{ nom }}")), _PLEIN, "fr"),
    ("une ligne dont TOUS les marqueurs sont vides disparaît, pas les autres",
     _doc(_texte("{{prenom}}\nTable : {{cote}}\nCôté {{cote}} {{table}}")),
     _PLEIN, "fr"),
    ("une ligne sans marqueur reste, même si elle suit une ligne retirée",
     _doc(_texte("Réception\n{{lieu_reception}}\nÀ bientôt")), _PLEIN, "fr"),
    ("un marqueur inconnu vaut le vide — seul sur sa ligne, il l'emporte",
     _doc(_texte("A{{inconnu}}B\nA{{inconnu}}B {{prenom}}")), _PLEIN, "fr"),
    ("le contenu devenu vide retire l'objet entier",
     _doc(_texte("{{lieu_reception}}"), _texte("{{ville}}")), _PLEIN, "fr"),
    ("un contenu fait d'espaces (au sens Python) retire l'objet",
     _doc(_texte("\u2003\u00a0"), _texte(" \x1c\x85 "), _texte("\ufeff")),
     _PLEIN, "fr"),
    ("depend_de vide retire l'objet quel que soit son type",
     _doc(
         _texte("RÉCEPTION", depend_de=["lieu_reception"]),
         {"t": "forme", "forme": "filet", "x": 52, "y": 30, "largeur": 0,
          "hauteur": 40, "remplissage": None, "trait": "#B08D57",
          "epaisseur": 0.3, "depend_de": ["lieu_reception", "ville_reception"]},
         {"t": "ornement", "id": "cadre_coins", "couleur": "#B08D57", "x": 6,
          "y": 6, "largeur": 93, "hauteur": 136, "depend_de": ["lieu"]},
     ), _PLEIN, "fr"),
    ("arabe : la police sans glyphes arabes cède au repli, le plancher suit",
     _doc(_texte("{{prenom}}", police="great_vibes", corps=34, corps_min=30),
          _texte("Bienvenue", police="cormorant_bold", corps=12)),
     _PLEIN, "ar"),
    ("chinois : même règle, autre repli",
     _doc(_texte("{{nom}}", police="cormorant", corps=16)),
     _PLEIN, "zh"),
    ("arabe : une police qui a déjà les glyphes arabes est gardée",
     _doc(_texte("{{prenom}}", police="noto_naskh_ar_bold", corps=20, corps_min=12)),
     _PLEIN, "ar"),
    ("une langue sans repli ne touche pas aux polices",
     _doc(_texte("{{nom}}", police="great_vibes", corps=34, corps_min=30)),
     _PLEIN, "es"),
    ("tout vide : la carte garde ses formes, perd ses textes",
     _doc(_texte("{{prenom}}"),
          {"t": "forme", "forme": "rect", "x": 0, "y": 0, "largeur": 105,
           "hauteur": 40, "remplissage": "#2B2118", "trait": None,
           "depend_de": []}),
     {}, "fr"),
]


def registre_navigateur():
    """La partie du registre que le navigateur reçoit par la palette."""
    reg = cd.charger_registre()
    return {
        "polices": {j: {"scripts": e.get("scripts") or [],
                        "graisse": e.get("graisse", "normal"),
                        "corps_min_pt": e.get("corps_min_pt")}
                    for j, e in sorted(reg["polices"].items())},
        "replis": reg.get("replis") or {},
        "corps_pt_min": cd.CORPS_PT_MIN,
    }


def produire():
    sorties = []
    for raison, doc, valeurs, langue in CAS:
        # `valeurs_invite` n'est PAS appelée : les valeurs sont données telles
        # quelles, parce que c'est ce que le navigateur reçoit (`etat`).
        original = copy.deepcopy(doc)
        attendu = _personnaliser_avec(doc, valeurs, langue)
        assert doc == original, "personnaliser a modifié le document reçu"
        sorties.append({"raison": raison, "langue": langue, "valeurs": valeurs,
                        "document": doc, "attendu": attendu})
    return {"registre": registre_navigateur(), "cas": sorties}


def _personnaliser_avec(doc, valeurs, langue, face="recto"):
    """La fonction RÉELLE, avec des valeurs imposées au lieu d'un invité."""
    # Import tardif : `carte_rendu` charge la configuration. Importé au
    # ramassage des tests, il la figerait avant que les modules de test qui
    # fixent `DATABASE_URL` l'aient fait (constaté le 2026-11-01).
    import carte_rendu
    origine = carte_rendu.valeurs_invite
    carte_rendu.valeurs_invite = lambda *a, **k: dict(valeurs)
    try:
        return carte_rendu.personnaliser(doc, face, {}, langue)
    finally:
        carte_rendu.valeurs_invite = origine


def serialiser(donnees):
    return json.dumps(donnees, ensure_ascii=False, indent=1, sort_keys=True) + "\n"


if __name__ == "__main__":
    if sys.argv[1:] != ["--ecrire"]:
        sys.exit("usage : python -m vecteurs_personnaliser --ecrire")
    with open(CHEMIN, "w", encoding="utf-8", newline="\n") as f:
        f.write(serialiser(produire()))
    print(f"écrit : {CHEMIN} ({len(CAS)} cas)")
