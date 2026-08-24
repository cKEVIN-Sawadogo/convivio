"""
Récupère les polices libres du registre, en instances STATIQUES.

    cd backend
    .\\.venv\\Scripts\\python.exe -m pip install fonttools
    .\\.venv\\Scripts\\python.exe ..\\scripts\\telecharger_polices.py

À lancer UNE FOIS, à la main. Jamais depuis un build : les fichiers sont
versionnés dans le dépôt pour que deux images construites à un mois d'écart
rendent exactement la même carte (polices/README.md).

Pourquoi ce script est en Python et non en PowerShell
------------------------------------------------------
Il a besoin de `fonttools`, qui est en Python ; et Windows PowerShell 5.1 lit
les `.ps1` en ANSI, ce qui a déjà coûté une session de débogage sur une
apostrophe innocente. Un seul langage, celui qui fait déjà tourner le projet.

Le problème que ce script résout, et qu'un simple téléchargement ne résout pas
-------------------------------------------------------------------------------
Les familles de `google/fonts` sont aujourd'hui des **fontes variables** :
un seul fichier `EBGaramond[wght].ttf` porte toutes les graisses. Or
`registerFont` (node-canvas) enregistre une fonte variable **à son instance
par défaut** et n'expose aucun moyen d'en choisir une autre.

Télécharger le même fichier sous deux noms donnerait donc deux Regular. Une
carte composée en Bold sortirait en Regular, **sans erreur, sans avertissement,
sans test rouge** — on ne s'en apercevrait qu'en comparant deux cartes côte à
côte. On découpe donc les instances statiques ici, une fois, et ce sont elles
qui sont versionnées.

Deux principes
--------------
1. **Découvrir, pas deviner.** Les noms de fichiers de `google/fonts` changent
   (le dossier `static/` a disparu de la plupart des familles). On liste le
   répertoire par l'API, on choisit, on télécharge. Une URL devinée est une
   panne différée.
2. **Échouer en nommant.** Chaque manque est signalé avec sa famille et sa
   raison. Un script qui échoue en bloc oblige à tout recommencer à l'aveugle.
"""

import json
import os
import sys
import urllib.error
import urllib.request

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOSSIER = os.path.join(RACINE, "polices")
LICENCES = os.path.join(DOSSIER, "licences")
API = "https://api.github.com/repos/google/fonts/contents/ofl"

# (fichier attendu par le registre, dossier de la famille, italique ?, graisse)
CIBLES = [
    ("Cormorant-Regular.ttf",       "cormorant",       False, 400),
    ("Cormorant-Bold.ttf",          "cormorant",       False, 700),
    ("Cormorant-Italic.ttf",        "cormorant",       True,  400),
    ("EBGaramond-Regular.ttf",      "ebgaramond",      False, 400),
    ("EBGaramond-Italic.ttf",       "ebgaramond",      True,  400),
    ("PlayfairDisplay-Regular.ttf", "playfairdisplay", False, 400),
    ("PlayfairDisplay-Bold.ttf",    "playfairdisplay", False, 700),
    ("Inter-Regular.ttf",           "inter",           False, 400),
    ("Inter-Bold.ttf",              "inter",           False, 700),
    ("Jost-Regular.ttf",            "jost",            False, 400),
    ("Nunito-Regular.ttf",          "nunito",          False, 400),
    ("Montserrat-Regular.ttf",      "montserrat",      False, 400),
    ("BebasNeue-Regular.ttf",       "bebasneue",       False, 400),
    ("NotoNaskhArabic-Regular.ttf", "notonaskharabic", False, 400),
    ("NotoNaskhArabic-Bold.ttf",    "notonaskharabic", False, 700),
    ("NotoSansSC-Regular.ttf",      "notosanssc",      False, 400),
    # Calligraphies. Ajoutées le 2026-08-07 après examen de cartes réelles :
    # les prénoms en script sont la signature de la papeterie de mariage, et
    # le registre n'en contenait aucune. Voir scripts/mesurer_polices.py — une
    # script à déliés trop fins ne survit pas à la recompression WhatsApp.
    ("GreatVibes-Regular.ttf",      "greatvibes",      False, 400),
    ("DancingScript-Regular.ttf",   "dancingscript",   False, 400),
]

_cache_listing = {}


def lister(famille):
    """Les fichiers .ttf d'une famille, découverts par l'API GitHub."""
    if famille in _cache_listing:
        return _cache_listing[famille]
    requete = urllib.request.Request(
        f"{API}/{famille}",
        headers={"Accept": "application/vnd.github+json",
                 "User-Agent": "convivio-polices"})
    with urllib.request.urlopen(requete, timeout=30) as r:
        entrees = json.load(r)
    fichiers = {e["name"]: e["download_url"] for e in entrees
                if e["type"] == "file" and e["name"].lower().endswith(".ttf")}
    # Certaines familles gardent un dossier `static/` (obligatoire seulement
    # si les statiques sont hintées à la main). S'il existe, il est meilleur
    # que tout découpage que nous ferions.
    if any(e["name"] == "static" and e["type"] == "dir" for e in entrees):
        req2 = urllib.request.Request(
            f"{API}/{famille}/static",
            headers={"Accept": "application/vnd.github+json",
                     "User-Agent": "convivio-polices"})
        try:
            with urllib.request.urlopen(req2, timeout=30) as r:
                for e in json.load(r):
                    if e["type"] == "file" and e["name"].lower().endswith(".ttf"):
                        fichiers.setdefault("static/" + e["name"], e["download_url"])
        except urllib.error.URLError:
            pass
    _cache_listing[famille] = fichiers
    return fichiers


def choisir(fichiers, cible, italique, poids):
    """Le fichier source le plus proche de ce qu'on veut.

    Ordre de préférence : une statique exacte (rien à découper), puis la
    variable correspondante (à instancier).
    """
    souhait = cible[:-4].lower()          # « ebgaramond-bold »
    exact = [n for n in fichiers if n.split("/")[-1][:-4].lower() == souhait]
    if exact:
        return sorted(exact, key=lambda n: 0 if n.startswith("static/") else 1)[0]

    variables = [n for n in fichiers if "[" in n]
    ital = [n for n in variables if "italic" in n.lower()]
    droit = [n for n in variables if "italic" not in n.lower()]
    candidats = ital if italique else droit
    if candidats:
        return sorted(candidats)[0]

    # Ni statique exacte ni variable : dernier recours, une statique du bon
    # style, qu'on prendra telle quelle.
    autres = [n for n in fichiers
              if ("italic" in n.lower()) == italique and "[" not in n]
    return sorted(autres)[0] if autres else None


def telecharger(url, chemin):
    requete = urllib.request.Request(
        url, headers={"User-Agent": "convivio-polices"})
    with urllib.request.urlopen(requete, timeout=120) as r, \
            open(chemin, "wb") as f:
        f.write(r.read())


def instancier(source, destination, poids):
    """Découpe une instance statique d'une fonte variable, à la graisse voulue."""
    from fontTools import ttLib
    from fontTools.varLib import instancer

    police = ttLib.TTFont(source)
    if "fvar" not in police:
        police.close()
        return False
    axes = {a.axisTag for a in police["fvar"].axes}
    if "wght" not in axes:
        police.close()
        raise RuntimeError(f"{os.path.basename(source)} : pas d'axe wght "
                           f"(axes : {sorted(axes)})")
    statique = instancer.instantiateVariableFont(police, {"wght": poids},
                                                 inplace=False, updateFontNames=True)
    statique.save(destination)
    statique.close()
    police.close()
    return True


def main():
    os.makedirs(DOSSIER, exist_ok=True)
    os.makedirs(LICENCES, exist_ok=True)

    try:
        import fontTools  # noqa: F401
    except ImportError:
        print("fonttools est requis pour découper les instances statiques :\n"
              "    python -m pip install fonttools", file=sys.stderr)
        return 1

    temporaire = os.path.join(DOSSIER, "_source.ttf")
    manques = []

    for cible, famille, italique, poids in CIBLES:
        final = os.path.join(DOSSIER, cible)
        if os.path.exists(final):
            print(f"  déjà là    {cible}")
            continue
        try:
            fichiers = lister(famille)
        except urllib.error.URLError as e:
            manques.append((cible, f"listing de « {famille} » : {e}"))
            continue

        choix = choisir(fichiers, cible, italique, poids)
        if not choix:
            manques.append((cible, f"aucun .ttf convenable dans « {famille} » "
                                   f"(vu : {', '.join(sorted(fichiers))[:120]})"))
            continue

        try:
            telecharger(fichiers[choix], temporaire)
            if instancier(temporaire, final, poids):
                origine = f"{choix} → instance wght={poids}"
            else:
                os.replace(temporaire, final)
                origine = choix
            taille = os.path.getsize(final) // 1024
            print(f"  récupéré   {cible}  ({taille} Ko)  [{origine}]")
        except Exception as e:
            manques.append((cible, f"{choix} : {type(e).__name__}: {e}"))
        finally:
            if os.path.exists(temporaire):
                os.remove(temporaire)

    ofl = os.path.join(LICENCES, "OFL-1.1.txt")
    if not os.path.exists(ofl):
        try:
            telecharger("https://raw.githubusercontent.com/google/fonts/"
                        "main/ofl/inter/OFL.txt", ofl)
            print("  récupéré   licences/OFL-1.1.txt")
        except urllib.error.URLError as e:
            manques.append(("licences/OFL-1.1.txt", str(e)))

    print()
    if manques:
        print(f"{len(manques)} fichier(s) non récupéré(s) :")
        for quoi, pourquoi in manques:
            print(f"    {quoi}\n        {pourquoi}")
        return 1

    print("Toutes les polices du registre sont présentes.")
    print("Vérification : depuis backend/, "
          "python -m pytest tests/test_polices.py -q")
    return 0


if __name__ == "__main__":
    sys.exit(main())
