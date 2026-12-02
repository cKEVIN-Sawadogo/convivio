"""Le code Python reste lisible par Python 3.11 (2026-12-02).

La CI et l'image Docker tournent en Python 3.11. Le poste de développement,
lui, peut être en 3.12 ou plus, où une f-string peut en contenir une autre
avec les MÊMES guillemets (PEP 701) :

    f"/api/{c.get(f'/x/{ev['id']}')}"

En 3.12 cela passe ; en 3.11, c'est une erreur de syntaxe, et TOUT le fichier
refuse de se charger. C'est arrivé : `tests/test_fil.py` (22 tests) ne
tournait plus en CI sans que personne le voie sur le poste.

Ce test le rattrape sur n'importe quel interpréteur :
  · avant 3.12, il compile chaque fichier (l'interpréteur refuse lui-même) ;
  · à partir de 3.12, il relit les jetons des f-strings et refuse une chaîne
    qui réemploie un guillemet d'une f-string qui l'entoure.
"""
import io
import os
import sys
import tokenize

import pytest

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(ICI)


def _fichiers():
    # Seulement là où vit le code : parcourir `storage/` (photos, fichiers
    # générés) prenait près de deux minutes pour n'y trouver aucun .py.
    for dossier in (RACINE, ICI, os.path.join(RACINE, "migrations"), os.path.join(RACINE, "migrations", "versions")):
        if os.path.isdir(dossier):
            for n in sorted(os.listdir(dossier)):
                if n.endswith(".py"):
                    yield os.path.join(dossier, n)


def _guillemet(jeton):
    """Le guillemet d'ouverture d'un jeton de chaîne (préfixes f, r, b… ôtés)."""
    t = jeton.lstrip("rRbBuUfF")
    return t[:3] if t[:3] in ('"""', "'''") else t[:1]


def fautes_311(source):
    """Les lignes où une chaîne réemploie le guillemet d'une f-string englobante."""
    if sys.version_info < (3, 12):
        try:
            compile(source, "<fichier>", "exec")
        except SyntaxError as e:
            return [e.lineno]
        return []
    pile, fautes = [], []
    for j in tokenize.generate_tokens(io.StringIO(source).readline):
        nom = tokenize.tok_name[j.type]
        if nom in ("STRING", "FSTRING_START") and pile and _guillemet(j.string) in pile:
            fautes.append(j.start[0])
        if nom == "FSTRING_START":
            pile.append(_guillemet(j.string))
        elif nom == "FSTRING_END":
            pile.pop()
    return fautes


@pytest.mark.parametrize("chemin", sorted(_fichiers()), ids=lambda p: os.path.relpath(p, RACINE))
def test_le_fichier_se_charge_en_python_311(chemin):
    with open(chemin, encoding="utf-8") as f:
        assert fautes_311(f.read()) == [], "f-string imbriquée avec les mêmes guillemets : Python 3.12+ seulement"


def test_le_detecteur_voit_le_piege_et_laisse_passer_le_correct():
    piege = "x = f\"/a/{c.get(f'/b/{ev['id']}')}\"\n"
    assert fautes_311(piege) != []
    # Trois écritures VALIDES en Python 3.11. (Défaut de ce test, trouvé par
    # Christian en Python 3.13 le 2026-12-02 : l'exemple « correct » d'origine
    # réemployait lui-même le guillemet extérieur — c'était un second piège, et
    # le bac, en Python 3.10, ne pouvait pas le voir.)
    for correct in (
        "x = f\"/a/{d['k']}\"\n",          # guillemets différents dedans
        "x = f\"{f'{y}'}\"\n",             # f-string imbriquée, autre guillemet
        'x = f"""{d["k"]}"""\n',           # triple guillemet dehors, simple dedans
    ):
        compile(correct, "<exemple>", "exec")  # valide pour l'interpréteur courant aussi
        assert fautes_311(correct) == [], correct
