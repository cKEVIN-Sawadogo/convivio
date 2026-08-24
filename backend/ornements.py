"""
Les ornements — registre, et surtout contrôle du contenu SVG.

Pourquoi un contrôle, alors que les fichiers sont les nôtres
-------------------------------------------------------------
**Un SVG est un document exécutable.** Il peut porter du script, des
références externes qui font sortir notre serveur sur le réseau, des entités
qui explosent en mémoire (« billion laughs »), une feuille de style qui
contourne le recolorage.

Aujourd'hui les neuf fichiers sont dessinés ici. Mais l'ADR-004 §9 prévoit des
collections commandées à des graphistes de la diaspora : le jour où un SVG
arrive de l'extérieur, la discipline doit déjà exister. Une protection écrite
après le premier fichier tiers n'est plus une protection, c'est un rattrapage.

Le contrôle se fait **à l'entrée** (un test sur la bibliothèque), pas à chaque
rendu : un ornement validé une fois n'a pas à l'être trois cents fois par
événement.

La règle qui fait le recolorage
--------------------------------
Un ornement ne déclare **aucune couleur** : `fill` et `stroke` ne valent que
`none` ou `currentColor`. Le rendu applique ensuite la couleur du document à
tout. Le recolorage est donc total et prévisible, et un ornement ne peut pas
faire entrer une couleur en fraude.
"""

import json
import os
import re
import xml.etree.ElementTree as ET

CHEMIN_REGISTRE = os.environ.get(
    "CHEMIN_REGISTRE_ORNEMENTS",
    os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                 "ornements", "registre.json"))

SVG_NS = "http://www.w3.org/2000/svg"

# Sous-ensemble autorisé. Tout ce qui n'y est pas est refusé — liste blanche,
# jamais liste noire : une liste noire oublie toujours le prochain vecteur.
BALISES = {"svg", "g", "path", "rect", "circle", "ellipse", "line",
           "polyline", "polygon", "title", "desc"}

ATTRIBUTS = {
    "viewBox", "xmlns", "d", "x", "y", "width", "height", "cx", "cy", "r",
    "rx", "ry", "x1", "y1", "x2", "y2", "points", "transform", "opacity",
    "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin",
    "stroke-dasharray", "fill-rule", "stroke-miterlimit",
}

# Seules valeurs de couleur admises. Voir l'en-tête : c'est ce qui rend le
# recolorage total.
COULEURS = {"none", "currentColor"}

# `defs` et `style` sont exclus des balises : ils portent dégradés et feuilles
# de style, qui échapperaient au recolorage et rouvriraient `url(...)`.
_INTERDITS = re.compile(
    r"<!DOCTYPE|<!ENTITY|<\s*script|<\s*foreignObject|<\s*image|<\s*use\b"
    r"|<\s*style\b|<\s*iframe|<\s*embed|<\s*object\b|<\s*a\b"
    r"|xlink:href|\bhref\s*=|\bon\w+\s*=|url\s*\(", re.I)

MAX_OCTETS = 64 * 1024
MAX_ELEMENTS = 400


class OrnementInvalide(ValueError):
    """Le fichier est refusé. Message destiné à qui ajoute l'ornement."""


def _local(balise):
    return balise.split("}")[-1]


def verifier_svg(texte, nom="<svg>"):
    """Refuse tout ce qui sort du sous-ensemble. Renvoie le viewBox."""
    if len(texte.encode("utf-8")) > MAX_OCTETS:
        raise OrnementInvalide(f"{nom} : fichier trop volumineux")

    interdit = _INTERDITS.search(texte)
    if interdit:
        raise OrnementInvalide(
            f"{nom} : construction interdite « {interdit.group(0).strip()} » — "
            "un SVG d'ornement ne contient que des formes")

    try:
        racine = ET.fromstring(texte)
    except ET.ParseError as e:
        raise OrnementInvalide(f"{nom} : XML illisible ({e})") from e

    if _local(racine.tag) != "svg":
        raise OrnementInvalide(f"{nom} : la racine doit être <svg>")
    viewbox = racine.get("viewBox")
    if not viewbox or len(viewbox.split()) != 4:
        raise OrnementInvalide(f"{nom} : viewBox absent ou mal formé")

    elements = 0
    for noeud in racine.iter():
        elements += 1
        if elements > MAX_ELEMENTS:
            raise OrnementInvalide(f"{nom} : trop d'éléments (> {MAX_ELEMENTS})")
        balise = _local(noeud.tag)
        if balise not in BALISES:
            raise OrnementInvalide(f"{nom} : balise <{balise}> non autorisée")
        for attribut, valeur in noeud.attrib.items():
            court = _local(attribut)
            if court not in ATTRIBUTS:
                raise OrnementInvalide(
                    f"{nom} : attribut « {court} » non autorisé sur <{balise}>")
            if court in ("fill", "stroke") and valeur not in COULEURS:
                raise OrnementInvalide(
                    f"{nom} : {court}=\"{valeur}\" — un ornement ne déclare "
                    "aucune couleur (none ou currentColor uniquement), sinon "
                    "le recolorage ne serait pas total")
    return viewbox


def charger_registre(chemin=None):
    with open(chemin or CHEMIN_REGISTRE, encoding="utf-8") as f:
        return json.load(f)


def _identifiants():
    try:
        return set(charger_registre()["ornements"])
    except (OSError, ValueError, KeyError) as e:
        raise RuntimeError(
            f"registre des ornements illisible ({CHEMIN_REGISTRE}) : {e}. "
            "Voir ornements/README.md.") from e


IDENTIFIANTS = _identifiants()


def chemin_fichier(identifiant):
    entree = charger_registre()["ornements"][identifiant]
    return os.path.join(os.path.dirname(CHEMIN_REGISTRE), entree["fichier"])
