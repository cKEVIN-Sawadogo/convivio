"""L'ordre de passage des groupes (lot V2 de la vitrine, 2026-11-23).

La vitrine (« Autres fêtes », la dot) promettait : « Les deux familles, les
délégations, l'ordre de passage : chaque invité sait où il se place. » Rien
ne le faisait. Pour une dot, un mariage coutumier, une cérémonie à
délégations : les GROUPES d'invités (`Invite.cote`, déjà là) reçoivent un
ordre, et chaque invité lit sur sa page sa délégation, son rang et qui passe
juste avant lui.

Rien de personnel : une liste de noms de groupes (`evenements.ordre_passage`,
JSON, migration 0062). Une liste vide = pas d'ordre de passage (rien ne
s'affiche). Un groupe renommé ou vidé de ses invités disparaît simplement de
ce qui est montré : seul compte ce qui existe encore.
"""
import json

MAX_GROUPES = 30
LONGUEUR = 20   # comme Invite.cote


class OrdreInvalide(ValueError):
    pass


def normaliser(brut):
    """La liste envoyée par l'organisateur → la liste gardée. Lève OrdreInvalide."""
    if brut in (None, ""):
        return []
    if not isinstance(brut, list):
        raise OrdreInvalide("L'ordre de passage est une liste de groupes")
    vus, propre = set(), []
    for g in brut:
        if not isinstance(g, str):
            raise OrdreInvalide("Un groupe est un nom")
        nom = g.strip()[:LONGUEUR]
        if nom and nom.lower() not in vus:
            vus.add(nom.lower())
            propre.append(nom)
    if len(propre) > MAX_GROUPES:
        raise OrdreInvalide(f"{MAX_GROUPES} groupes au plus")
    return propre


def lire(texte):
    try:
        v = json.loads(texte or "[]")
        return [g for g in v if isinstance(g, str)] if isinstance(v, list) else []
    except (TypeError, ValueError):
        return []


def place(ordre, groupes_existants, cote):
    """Ce que voit l'invité de ce groupe, ou None (pas d'ordre, ou pas dans l'ordre).

    `groupes_existants` : les groupes qui ont encore des invités — un groupe
    vidé ne compte plus dans le rang (sinon « vous passez 3e » après un
    groupe qui n'existe plus)."""
    existants = {g.lower() for g in groupes_existants}
    effectif = [g for g in ordre if g.lower() in existants]
    cote = (cote or "").strip().lower()
    rangs = [i for i, g in enumerate(effectif) if g.lower() == cote]
    if len(effectif) < 2 or not rangs:
        return None
    i = rangs[0]
    return {"groupe": effectif[i], "rang": i + 1, "total": len(effectif),
            "avant": effectif[i - 1] if i > 0 else "", "apres": effectif[i + 1] if i + 1 < len(effectif) else ""}
