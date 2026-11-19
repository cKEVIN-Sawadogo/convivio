"""Aucun module importé en tête de fichier ne doit être ré-importé dans une fonction.

POURQUOI (défaut trouvé le 2026-11-19, en production depuis le lot 1 de
l'ADR-009) : `modifier_evenement` avait reçu un `import journal` local, dans
la branche « la règle de la porte a changé ». Python rend alors `journal`
LOCAL à toute la fonction. Dans l'autre branche — un compte non approuvé qui
allume sa cagnotte sans toucher à la porte — `journal.noter(...)` levait
UnboundLocalError : réponse 500, et l'admin jamais prévenu. Aucun test du
lot ne passait par ce chemin ; seul `test_cagnottes_console` le voyait, et la
suite complète du lot avait été interrompue.

Un import local d'un nom qui n'est PAS importé en tête reste permis (c'est
l'usage du dépôt pour les modules lourds ou optionnels) : il ne masque rien.
"""
import ast
import glob
import os

ICI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _propres(fn):
    """Les nœuds de la portée de `fn`, sans les fonctions ni classes imbriquées."""
    pile = list(ast.iter_child_nodes(fn))
    while pile:
        n = pile.pop()
        yield n
        if not isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda, ast.ClassDef)):
            pile.extend(ast.iter_child_nodes(n))


def _noms(noeud):
    return {(a.asname or a.name).split(".")[0] for a in noeud.names}


def ombres(source):
    """[(ligne, nom, fonction)] : chaque ré-import local d'un nom du module."""
    arbre = ast.parse(source)
    globaux = set()
    for n in arbre.body:
        if isinstance(n, (ast.Import, ast.ImportFrom)):
            globaux |= _noms(n)
    trouves = []
    for fn in ast.walk(arbre):
        if isinstance(fn, (ast.FunctionDef, ast.AsyncFunctionDef)):
            for n in _propres(fn):
                if isinstance(n, (ast.Import, ast.ImportFrom)):
                    trouves += [(n.lineno, nom, fn.name) for nom in _noms(n) & globaux]
    return trouves


def test_le_detecteur_voit_le_defaut_du_lot_1():
    """Le cas réel, réduit : sans ce test, le garde-fou ci-dessous pourrait
    ne rien garder."""
    source = (
        "import journal\n"
        "def modifier(regle_change):\n"
        "    if regle_change:\n"
        "        import journal\n"
        "        journal.noter('regle')\n"
        "    journal.noter('cagnotte')\n"
    )
    assert ombres(source) == [(4, "journal", "modifier")]
    assert ombres(source.replace("        import journal\n", "")) == []


def test_aucun_module_du_backend_ne_masque_un_import_de_tete():
    fautes = []
    for chemin in sorted(glob.glob(os.path.join(ICI, "*.py"))):
        with open(chemin, encoding="utf-8") as f:
            for ligne, nom, fn in ombres(f.read()):
                fautes.append(f"{os.path.basename(chemin)}:{ligne} « {nom} » dans {fn}")
    assert not fautes, "imports locaux qui masquent un import de tête :\n" + "\n".join(fautes)
