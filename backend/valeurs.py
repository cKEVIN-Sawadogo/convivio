"""Les valeurs pas encore décidées de la refonte (valeurs/valeurs.json, ADR-007).

Christian remplit ce fichier ; le code ne recopie jamais ces valeurs. Une
valeur vide (null) veut dire « pas encore décidée » : le site affiche alors son
emplacement entre crochets, et le serveur applique le réglage de sécurité
documenté ici quand il lui en faut un.
"""
import json
import os
from functools import lru_cache

_ICI = os.path.dirname(os.path.abspath(__file__))
# Dans le dépôt : ../valeurs ; dans l'image Docker : /app/valeurs (même place
# relative, voir backend/Dockerfile).
CHEMIN = os.environ.get("VALEURS_JSON") or os.path.join(_ICI, "..", "valeurs", "valeurs.json")

# Décision 13 : un lien de connexion sans expiration serait une faille. Tant
# que la durée n'est pas décidée, il vaut 15 minutes (la valeur de la
# maquette Connexion).
LIEN_CONNEXION_MINUTES_DEFAUT = 15


@lru_cache(maxsize=1)
def tout() -> dict:
    try:
        with open(CHEMIN, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return {}


def lire(chemin: str, defaut=None):
    """`lire("durees.lien_connexion_minutes")` ; `defaut` si absent ou null."""
    v = tout()
    for morceau in chemin.split("."):
        if not isinstance(v, dict) or morceau not in v:
            return defaut
        v = v[morceau]
    return defaut if v is None else v


def lien_connexion_minutes() -> int:
    v = lire("durees.lien_connexion_minutes")
    try:
        v = int(v)
    except (TypeError, ValueError):
        return LIEN_CONNEXION_MINUTES_DEFAUT
    # Une durée absurde (0, négative, plus d'un jour) ne doit pas ouvrir de
    # faille par une faute de frappe : on retombe sur le défaut sûr.
    return v if 1 <= v <= 24 * 60 else LIEN_CONNEXION_MINUTES_DEFAUT
