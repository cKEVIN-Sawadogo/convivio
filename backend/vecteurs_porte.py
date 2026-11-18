"""
Vecteurs communs de la règle de la porte — Python est la référence (ADR-009).

POURQUOI CE FICHIER EXISTE
--------------------------
Hors ligne, le scanner décide SANS le serveur : avec la liste et la règle
qu'il a gardées (`/api/scan/<ev>/codes` et `/porte`). La règle est donc écrite
deux fois : `porte.py` et `frontend/src/scan/porte.js`. Une porte qui dit
« entrez » hors ligne et « refusé » en ligne pour la même personne, c'est
exactement le défaut que le registre A interdit.

    python -m vecteurs_porte --ecrire

produit `tests/vecteurs_porte.json` à partir des cas ci-dessous, passés dans
les fonctions Python RÉELLES. Deux tests lisent ce fichier :
  · `tests/test_vecteurs_porte.py` vérifie qu'il est À JOUR ;
  · `frontend/tests/porte.test.mjs` vérifie que le JavaScript donne les
    MÊMES sorties.
Une modification commence côté Python, puis on régénère, puis le JavaScript
suit jusqu'à ce que `npm test` repasse.

`porte` est importé DANS les fonctions (piège noté dans CLAUDE.md) : importé
au ramassage des tests, un module qui lit la configuration la figerait.
"""
import json
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
CHEMIN = os.path.join(ICI, "tests", "vecteurs_porte.json")

_M = [
    {"id": "cere", "nom": "Cérémonie", "date": "", "heure": "14:00", "ordre": 1, "groupes": ["famille"]},
    {"id": "vin", "nom": "Vin d'honneur", "date": "", "heure": "17:30", "ordre": 2, "groupes": []},
    {"id": "diner", "nom": "Dîner", "date": "", "heure": "19:00", "ordre": 3, "groupes": []},
]
_JOURS = [
    {"id": "j2", "nom": "Fête", "date": "2026-12-12", "heure": "00:30", "ordre": 1, "groupes": []},
    {"id": "j1", "nom": "Dot", "date": "2026-12-11", "heure": "10:00", "ordre": 2, "groupes": []},
]

# (raison, reponse, moments_invite, moment, regle, deja)
DECIDER = [
    ("un oui à son moment entre", "present", ["diner"], "diner", "refuser", False),
    ("sans réponse, avertir", "", ["diner"], "diner", "avertir", False),
    ("sans réponse, refuser : forçable", "", ["diner"], "diner", "refuser", False),
    ("a décliné, avertir", "absent", ["diner"], "diner", "avertir", False),
    ("a décliné, refuser", "absent", ["diner"], "diner", "refuser", False),
    ("hors moment, avertir", "present", ["diner"], "cere", "avertir", False),
    ("hors moment, refuser", "present", ["diner"], "cere", "refuser", False),
    ("déjà entré : jamais forçable", "present", ["diner"], "diner", "avertir", True),
    ("déjà entré prime sur a décliné", "absent", [], "diner", "refuser", True),
    ("a décliné prime sur hors moment", "absent", ["diner"], "cere", "refuser", False),
    ("fête sans moment", "present", [], "", "refuser", False),
    ("règle inconnue : avertir", "", [], "", "ouvrir", False),
    ("règle vide : avertir", "absent", [], "", "", False),
]

# (raison, moments, groupe, reponse, choisis)
MOMENTS_INVITE = [
    ("le groupe ouvre la cérémonie", _M, "famille", "", []),
    ("sans le groupe, pas de cérémonie", _M, "amis", "present", []),
    ("sans groupe du tout", _M, "", "", []),
    ("les choix d'un oui restreignent", _M, "famille", "present", ["vin"]),
    ("les choix ne valent que pour un oui", _M, "famille", "absent", ["vin"]),
    ("des choix périmés ne vident rien", _M, "famille", "present", ["disparu"]),
    ("un choix hors de ses moments est ignoré", _M, "amis", "present", ["cere", "diner"]),
    ("aucun moment", [], "famille", "present", []),
]

# (raison, moments, date_fete, maintenant_local)
COURANT = [
    ("tôt le matin : le premier", _M, "2026-12-12", "2026-12-12 07:00"),
    ("une heure avant la cérémonie", _M, "2026-12-12", "2026-12-12 13:00"),
    ("pendant le vin d'honneur", _M, "2026-12-12", "2026-12-12 17:00"),
    ("18 h 00 pile : le dîner", _M, "2026-12-12", "2026-12-12 18:00"),
    ("après minuit : le dernier", _M, "2026-12-12", "2026-12-13 01:00"),
    ("plusieurs jours, la veille au soir", _JOURS, "", "2026-12-11 23:00"),
    ("plusieurs jours, 00:30 ne déborde pas sur la veille", _JOURS, "", "2026-12-12 00:00"),
    ("sans moment", [], "2026-12-12", "2026-12-12 10:00"),
    ("heure vide : minuit", [{"id": "x", "nom": "X", "date": "", "heure": "", "ordre": 0, "groupes": []}],
     "2026-12-12", "2026-12-12 00:00"),
]


def produire():
    import porte
    return {
        "decider": [{"raison": r, "entree": [rep, mi, mo, reg, d],
                     "attendu": porte.decider(rep, mi, mo, reg, d)}
                    for r, rep, mi, mo, reg, d in DECIDER],
        "moments_invite": [{"raison": r, "entree": [ms, g, rep, ch],
                            "attendu": porte.moments_de_l_invite(ms, g, rep, ch)}
                           for r, ms, g, rep, ch in MOMENTS_INVITE],
        "moment_courant": [{"raison": r, "entree": [ms, d, mt],
                            "attendu": porte.moment_courant(ms, d, mt)}
                           for r, ms, d, mt in COURANT],
    }


def serialiser(donnees):
    return json.dumps(donnees, ensure_ascii=False, indent=1, sort_keys=True) + "\n"


if __name__ == "__main__":
    texte = serialiser(produire())
    if "--ecrire" in sys.argv:
        with open(CHEMIN, "w", encoding="utf-8", newline="\n") as f:
            f.write(texte)
        print(f"écrit : {CHEMIN}")
    else:
        sys.stdout.write(texte)
