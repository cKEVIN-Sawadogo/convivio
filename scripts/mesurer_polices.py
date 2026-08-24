"""
Une police survit-elle au voyage jusqu'à l'invité ?

    cd backend
    .\\.venv\\Scripts\\python.exe ..\\scripts\\mesurer_polices.py

Pourquoi cette mesure existe
----------------------------
Choisir une calligraphie « parce qu'elle est belle » est un jugement de
studio. Or une carte Convivio ne se regarde presque jamais dans un studio :
**neuf invités sur dix la voient dans WhatsApp**, qui la redimensionne et la
recompresse en JPEG. Une script à déliés fins y perd ses traits — le nom
devient une suite de taches.

Le même trait décide de l'impression : sous ~0,25 mm, un imprimeur ne rend
plus rien.

On mesure donc deux choses, et ce sont des faits, pas des opinions :

  1. **La finesse** — l'épaisseur du trait le plus mince, en millimètres, au
     corps où le nom sera composé.
  2. **La survie** — la proportion d'encre qui subsiste après un traitement
     imitant WhatsApp (réduction + JPEG qualité 50).

Une police dont la survie s'effondre est éliminée, quelle que soit son
élégance. Ce n'est pas une préférence : c'est la différence entre un nom lu et
un nom deviné.

Note d'honnêteté : ce traitement APPROCHE WhatsApp, il ne le reproduit pas.
Les paramètres exacts sont privés et changent. Il sert à COMPARER des polices
entre elles, pas à prédire un rendu au pixel près.
"""

import io
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOSSIER = os.path.join(RACINE, "polices")

# Le nom le plus long qu'on ait rencontré : c'est LUI qui décide du corps
# réellement employé, pas « Jean Dupont ».
NOM_TEST = "Marie-Christine"
CORPS_PT = 28.0          # corps typique d'un nom sur une carte A6
PPP_RENDU = 150          # résolution d'envoi
LARGEUR_WHATSAPP = 800   # ordre de grandeur du redimensionnement
QUALITE_WHATSAPP = 50

# La finesse se mesure à HAUTE résolution, jamais à celle de l'envoi.
#
# Le défaut corrigé (2026-08-07) : la première version mesurait à 150 ppp et
# ignorait les suites d'un pixel « pour écarter le bruit ». Résultat, toutes
# les polices sortaient à 0,339 mm — soit exactement 2 pixels à 150 ppp. La
# colonne mesurait le SEUIL, pas les polices. À 150 ppp un délié fait un ou
# deux pixels : il n'y a physiquement pas de quoi distinguer une garalde d'une
# linéale grasse. À 600 ppp, un délié en fait quatre et une hampe vingt.
PPP_MESURE = 600

MM_PAR_POUCE = 25.4
MM_PAR_POINT = 25.4 / 72.0

# Seuils. Volontairement explicites : un seuil caché dans une comparaison est
# un seuil que personne ne rediscute.
FINESSE_MM_MIN = 0.18    # en deçà, l'imprimeur ne rend plus le trait
SURVIE_MIN = 0.55        # part du trait PLEIN conservée après recompression

# Encre « pleine » : un pixel franchement noir. Le seuil est bas exprès — un
# trait qui a viré au gris moyen n'est plus un trait, c'est une ombre. C'est
# précisément ce qui arrive à un délié après recompression.
SEUIL_PLEIN = 80


def _px(pt, ppp):
    return pt * MM_PAR_POINT / MM_PAR_POUCE * ppp


def rendre(chemin, texte, ppp, marge=60):
    police = ImageFont.truetype(chemin, int(_px(CORPS_PT, ppp)))
    largeur = int(8.0 * _px(CORPS_PT, ppp)) + 2 * marge
    hauteur = int(3.0 * _px(CORPS_PT, ppp)) + 2 * marge
    img = Image.new("L", (largeur, hauteur), 255)
    ImageDraw.Draw(img).text((marge, marge), texte, font=police, fill=0)
    return img


def encre(img, seuil):
    h = img.histogram()
    return sum(h[:seuil]) / max(1, sum(h))


def finesse_mm(img, ppp):
    """Épaisseur des traits les plus fins, en millimètres.

    On balaie les lignes horizontales, on relève toutes les suites continues
    de pixels encrés, et on retient le **5ᵉ centile** — pas le minimum strict.

    Pourquoi pas le minimum : un seul pixel d'anticrénelage à l'extrémité
    d'une courbe le ramènerait à zéro pour n'importe quelle police. Le centile
    décrit les déliés réels ; le minimum décrit un accident.
    """
    largeur, hauteur = img.size
    px = img.load()
    suites = []
    for y in range(0, hauteur, 3):
        n = 0
        for x in range(largeur):
            if px[x, y] < SEUIL_PLEIN:
                n += 1
            elif n:
                suites.append(n)
                n = 0
        if n:
            suites.append(n)
    if not suites:
        return 0.0
    suites.sort()
    centile = suites[max(0, int(len(suites) * 0.05))]
    return centile / ppp * MM_PAR_POUCE


def passer_par_whatsapp(img):
    """Réduction puis JPEG de qualité médiocre : le voyage réel de la carte."""
    couleur = img.convert("RGB")
    ratio = LARGEUR_WHATSAPP / couleur.width
    reduite = couleur.resize(
        (LARGEUR_WHATSAPP, max(1, int(couleur.height * ratio))), Image.LANCZOS)
    tampon = io.BytesIO()
    reduite.save(tampon, format="JPEG", quality=QUALITE_WHATSAPP)
    tampon.seek(0)
    return Image.open(tampon).convert("L")


def mesurer(chemin):
    """Deux mesures, à deux résolutions, pour deux questions différentes."""
    haute = rendre(chemin, NOM_TEST, PPP_MESURE)

    # La survie se mesure au corps d'ENVOI : c'est ce format-là qui part.
    envoi = rendre(chemin, NOM_TEST, PPP_RENDU)
    avant = encre(envoi, SEUIL_PLEIN)
    apres = encre(passer_par_whatsapp(envoi), SEUIL_PLEIN)

    finesse = finesse_mm(haute, PPP_MESURE)
    return {
        "finesse_mm": finesse,
        # LE chiffre utile. La finesse d'un trait est proportionnelle au corps :
        # si une police tient 0,127 mm à 28 pt, elle atteint le plancher
        # d'impression à 28 × 0,18 / 0,127 ≈ 40 pt.
        #
        # Pourquoi ce n'est pas un verdict binaire (corrigé le 2026-08-07) :
        # une première version refusait Cormorant Italic comme « trop fine ».
        # C'est faux — Cormorant est une police de TITRAGE, ses déliés sont
        # fins par dessein, et elle s'imprime parfaitement à 40 pt. Ce qui est
        # vrai, c'est qu'elle a une taille plancher. Un outil qui interdit une
        # police au lieu d'indiquer sa limite se trompe de service.
        "corps_min_pt": (CORPS_PT * FINESSE_MM_MIN / finesse) if finesse else None,
        "encre": avant,
        "survie": (apres / avant) if avant else 0.0,
    }


def main():
    # `--ecrire` inscrit les mesures DANS le registre. C'est la seule façon
    # d'être sûr que `corps_min_pt` reste une mesure et ne devienne pas un
    # chiffre recopié à la main, qui dériverait au premier changement de
    # fichier de police sans que rien ne le dise.
    ecrire = "--ecrire" in sys.argv
    chemin_registre = os.path.join(DOSSIER, "registre.json")
    registre = json.load(open(chemin_registre, encoding="utf-8"))
    lignes, refuses = [], []

    for jeton, e in registre["polices"].items():
        if "latin" not in (e.get("scripts") or []):
            continue
        chemin = os.path.join(DOSSIER, e["fichier"])
        if not os.path.exists(chemin):
            print(f"  absent : {e['fichier']} — lancer telecharger_polices.py")
            continue
        m = mesurer(chemin)
        # Le SEUL motif de refus : ne pas survivre au voyage. C'est un fait
        # sur le canal de distribution, pas un jugement de goût. La finesse,
        # elle, n'interdit rien : elle fixe une taille plancher.
        verdict = "ok" if m["survie"] >= SURVIE_MIN else "NE SURVIT PAS"
        if verdict != "ok":
            refuses.append((jeton, m))
        lignes.append((jeton, e["genre"], m, verdict))
        if ecrire:
            e["corps_min_pt"] = round(m["corps_min_pt"], 1) if m["corps_min_pt"] else None
            e["survie_whatsapp"] = round(m["survie"], 3)

    lignes.sort(key=lambda l: (l[1], l[2]["corps_min_pt"] or 0))
    print(f"\nNom d'essai : « {NOM_TEST} » — corps {CORPS_PT:g} pt")
    print(f"Finesse mesurée à {PPP_MESURE} ppp ; survie mesurée à {PPP_RENDU} ppp")
    print(f"Plancher d'impression {FINESSE_MM_MIN} mm ; survie minimale {SURVIE_MIN:.0%}\n")
    print(f"{'police':<20}{'genre':<10}{'finesse mm':>11}{'corps min':>11}"
          f"{'survie':>9}   verdict")
    print("-" * 76)
    for jeton, genre, m, verdict in lignes:
        corps = f"{m['corps_min_pt']:.0f} pt" if m["corps_min_pt"] else "—"
        print(f"{jeton:<20}{genre:<10}{m['finesse_mm']:>11.3f}{corps:>11}"
              f"{m['survie']:>8.0%}   {verdict}")

    print()
    print("« corps min » = taille en deçà de laquelle les déliés passent sous le")
    print("plancher d'impression. Ce n'est pas une interdiction : c'est la limite")
    print("d'emploi de la police. Une garalde de titrage a le droit d'être fine —")
    print("elle n'a pas le droit d'être posée en corps de texte.")
    if ecrire:
        manquantes = [j for j, e in registre["polices"].items()
                      if "latin" in (e.get("scripts") or [])
                      and "corps_min_pt" not in e]
        if manquantes:
            print(f"REFUS D'ÉCRIRE : {len(manquantes)} police(s) non mesurée(s) — "
                  f"{', '.join(manquantes)}")
            print("Un registre à moitié mesuré serait pire qu'un registre non mesuré :")
            print("on ne saurait plus quels chiffres sont des faits.")
            return 1
        json.dump(registre, open(chemin_registre, "w", encoding="utf-8"),
                  ensure_ascii=False, indent=2)
        print("→ mesures inscrites dans polices/registre.json")

    print()
    if refuses:
        print("À NE PAS employer pour un nom :")
        for jeton, m in refuses:
            print(f"  {jeton} — survie {m['survie']:.0%} : le trait disparaît "
                  "dans la recompression")
        print("\nUne police écartée ici n'est pas laide : elle est illisible")
        print("là où l'invité la regardera. Ce n'est pas la même chose.")
        return 1
    print("Toutes les polices latines du registre survivent au voyage.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
