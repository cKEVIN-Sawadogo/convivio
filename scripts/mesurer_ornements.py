"""
Où un ornement laisse-t-il vraiment la place ?

    python scripts/mesurer_ornements.py --ecrire

Le problème
-----------
Le cadre est l'ornement le plus courant de la papeterie de mariage. Sa boîte
englobante couvre toute la carte — QR compris — alors qu'il n'y a rien au
milieu. Une zone interdite calculée sur les boîtes le refuserait donc, et
refuserait avec lui le cas le plus normal du métier. Une règle qui interdit le
cas normal finit désactivée : c'est ce qui la rend dangereuse.

Ce qu'on mesure
---------------
`zone_libre` : le plus grand rectangle CENTRÉ sans une goutte d'encre, exprimé
en proportions du viewBox. Pour un cadre, c'est presque tout l'intérieur ; pour
un losange plein, c'est rien.

Le calcul de la zone interdite s'appuie ensuite dessus : un ornement ne
recouvre le bloc d'accès que si le bloc sort de sa zone libre.

Pourquoi une mesure et pas une déclaration
-------------------------------------------
Même raison que `corps_min_pt` pour les polices. Un chiffre saisi à la main
dérive au premier trait déplacé, et l'erreur est silencieuse : un QR posé sur
un ornement ne se voit pas à l'écran, il se voit à la porte.

Dépendance
----------
Ce script rastérise le SVG et exige **ImageMagick** (`convert`) ou
**rsvg-convert**. C'est un outil de bibliothèque, lancé à la main quand on
ajoute un ornement — il n'entre ni dans les tests, ni dans un build, ni dans
`requirements.lock`.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile

from PIL import Image

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOSSIER = os.path.join(RACINE, "ornements")
COTE = 400          # rastérisation carrée : assez fin, assez rapide
SEUIL_ENCRE = 250   # tout ce qui n'est pas franchement blanc est de l'encre


def rasteriser(chemin_svg, cible):
    """SVG vers PNG. On remplace `currentColor`, que les rastériseurs ne
    savent pas résoudre hors contexte."""
    texte = open(chemin_svg, encoding="utf-8").read().replace("currentColor", "#000000")
    with tempfile.NamedTemporaryFile("w", suffix=".svg", delete=False,
                                     encoding="utf-8") as f:
        f.write(texte)
        temporaire = f.name
    try:
        if shutil.which("rsvg-convert"):
            cmd = ["rsvg-convert", "-w", str(COTE), "-h", str(COTE),
                   "-b", "white", temporaire, "-o", cible]
        elif shutil.which("convert"):
            cmd = ["convert", "-background", "white", "-density", "300",
                   temporaire, "-resize", f"{COTE}x{COTE}!", cible]
        else:
            raise RuntimeError(
                "ni rsvg-convert ni ImageMagick : impossible de mesurer.\n"
                "  Debian : apt-get install librsvg2-bin\n"
                "  Windows : winget install ImageMagick.ImageMagick")
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL)
    finally:
        os.unlink(temporaire)


def zone_libre(chemin_png):
    """Le plus grand rectangle centré sans encre, en proportions (0..1).

    On part du centre et on écarte les bords tant qu'aucun pixel encré n'entre
    dans le rectangle. Simple, et suffisant : les ornements sont symétriques
    ou presque, et on cherche une garantie, pas un optimum.
    """
    img = Image.open(chemin_png).convert("L")
    l, h = img.size
    px = img.load()
    encre = [[px[x, y] < SEUIL_ENCRE for x in range(l)] for y in range(h)]

    cx, cy = l // 2, h // 2
    if encre[cy][cx]:
        return {"x": 0.5, "y": 0.5, "largeur": 0.0, "hauteur": 0.0}

    gauche, droite, haut, bas = cx, cx, cy, cy
    progresse = True
    while progresse:
        progresse = False
        if gauche > 0 and not any(encre[y][gauche - 1] for y in range(haut, bas + 1)):
            gauche -= 1; progresse = True
        if droite < l - 1 and not any(encre[y][droite + 1] for y in range(haut, bas + 1)):
            droite += 1; progresse = True
        if haut > 0 and not any(encre[haut - 1][x] for x in range(gauche, droite + 1)):
            haut -= 1; progresse = True
        if bas < h - 1 and not any(encre[bas + 1][x] for x in range(gauche, droite + 1)):
            bas += 1; progresse = True

    return {"x": round(gauche / l, 4), "y": round(haut / h, 4),
            "largeur": round((droite - gauche) / l, 4),
            "hauteur": round((bas - haut) / h, 4)}


def main():
    ecrire = "--ecrire" in sys.argv
    chemin_registre = os.path.join(DOSSIER, "registre.json")
    registre = json.load(open(chemin_registre, encoding="utf-8"))

    print(f"{'ornement':<22}{'type':<12}{'zone libre (x, y, l, h)':>34}")
    print("-" * 68)
    with tempfile.TemporaryDirectory() as tmp:
        for ident, e in registre["ornements"].items():
            svg = os.path.join(DOSSIER, e["fichier"])
            png = os.path.join(tmp, ident + ".png")
            try:
                rasteriser(svg, png)
                zone = zone_libre(png)
            except Exception as exc:
                print(f"{ident:<22}{e['type']:<12}   ÉCHEC : {exc}")
                return 1
            print(f"{ident:<22}{e['type']:<12}"
                  f"{zone['x']:>9.3f}{zone['y']:>8.3f}"
                  f"{zone['largeur']:>9.3f}{zone['hauteur']:>8.3f}")
            if ecrire:
                e["zone_libre"] = zone

    if ecrire:
        json.dump(registre, open(chemin_registre, "w", encoding="utf-8"),
                  ensure_ascii=False, indent=2)
        print("\n→ mesures inscrites dans ornements/registre.json")
    print("\nUne zone libre nulle veut dire « cet ornement encre son centre » :")
    print("le bloc d'accès ne peut alors pas être posé dessus, et c'est juste.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
