"""
L'identité Convivio côté serveur (ADR-006 §6).

Les courriels et les pages de la liste d'attente ne peuvent pas lire le thème
de l'application : ils recopient les couleurs. Une recopie qui dérive, c'est
une marque à deux visages — un courriel bleu ardoise sous un site prune et
champagne. Ces tests comparent les recopies à la SOURCE UNIQUE :
frontend/src/identite/jetons.json.
"""

import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import liste_attente   # noqa: E402
import mailer          # noqa: E402

RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
JETONS = json.load(open(os.path.join(RACINE, "frontend", "src", "identite", "jetons.json"),
                        encoding="utf-8"))
ANCIENNES = ("#2563eb", "#0f172a", "#c8a24b", "playfair", "#f6f8fb")


def test_le_courriel_porte_les_couleurs_de_la_marque():
    html = mailer.gabarit_html("Titre", ["Un paragraphe."], bouton=("Ouvrir", "https://x.test/a"),
                               pied="Une note.").lower()
    for valeur in (JETONS["nuit"]["fond"], JETONS["nuit"]["champagne"], JETONS["jour"]["fond"],
                   JETONS["jour"]["encre"], JETONS["jour"]["or_profond"]):
        assert valeur in html, valeur
    assert JETONS["polices"]["titres"].lower() in html
    for vieux in ANCIENNES:
        assert vieux not in html, f"ancienne identité encore présente : {vieux}"


def test_les_pages_de_la_liste_d_attente_portent_la_marque():
    html = liste_attente.page_confirme().lower()
    for valeur in (JETONS["nuit"]["fond"], JETONS["nuit"]["champagne"], JETONS["nuit"]["texte"]):
        assert valeur in html, valeur
    assert "cormorant+garamond" in html and "outfit" in html
    for vieux in ANCIENNES:
        assert vieux not in html, f"ancienne identité encore présente : {vieux}"
