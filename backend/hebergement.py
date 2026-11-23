"""Venir de loin : l'hébergement recommandé et le covoiturage (lot V2 de la
vitrine, 2026-11-23).

La vitrine promettait « Hébergement et covoiturage proposés aux invités qui
viennent de loin » (mariage), « l'hébergement et le covoiturage se règlent
dans la carte » (réunion de famille) et « Covoiturages entre invités » (le
fil). Rien ne le faisait.

  · L'hébergement : quelques adresses recommandées par les hôtes (nom,
    adresse, lien de réservation, code de réduction, un mot), montrées dans
    le Programme de chaque invité. `evenements.hebergements`, JSON
    (migration 0064). Convivio ne réserve rien : il montre.
  · Le covoiturage : un salon « covoiturage » de plus dans le fil
    (salons.py), ouvert à tous les invités quand les hôtes l'activent
    (`evenements.covoiturage`). Pas de message privé, comme les autres
    salons : on se propose une place en public, on échange ses coordonnées
    si on le souhaite.

Le lien de réservation vient de l'organisateur et s'affiche chez tous ses
invités : seul un lien http(s) est accepté (jamais « javascript: » ni
« data: »).
"""
import json
from urllib.parse import urlparse

MAX = 8
LIMITES = {"nom": 80, "adresse": 200, "lien": 300, "code": 40, "note": 200}


class HebergementInvalide(ValueError):
    pass


def _lien_sur(v):
    v = (v or "").strip()
    if not v:
        return ""
    u = urlparse(v)
    if u.scheme not in ("http", "https") or not u.netloc:
        raise HebergementInvalide("Le lien de réservation doit commencer par https://")
    return v


def normaliser(brut):
    if brut in (None, ""):
        return []
    if not isinstance(brut, list):
        raise HebergementInvalide("L'hébergement est une liste d'adresses")
    propre = []
    for x in brut:
        if not isinstance(x, dict):
            raise HebergementInvalide("Une adresse est une fiche")
        fiche = {k: str(x.get(k) or "").strip()[:n] for k, n in LIMITES.items()}
        if not fiche["nom"]:
            raise HebergementInvalide("Chaque hébergement a un nom")
        fiche["lien"] = _lien_sur(fiche["lien"])
        propre.append(fiche)
    if len(propre) > MAX:
        raise HebergementInvalide(f"{MAX} hébergements au plus")
    return propre


def lire(texte):
    try:
        v = json.loads(texte or "[]")
    except (TypeError, ValueError):
        return []
    return [x for x in v if isinstance(x, dict) and x.get("nom")] if isinstance(v, list) else []
