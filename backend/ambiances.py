"""
La carte, c'est la page de l'invité (ADR-010, D4 et D5). Registre B.

Ce module tient trois choses, toutes lues dans `ambiances/ambiances.json`
(à la racine du dépôt, comme `valeurs/`, parce que le site le lit aussi) :

  · les AMBIANCES — couleurs, paire de polices, ornement d'en-tête ;
  · les OUVERTURES — l'animation propre à chaque fête (validées par
    Christian le 2026-11-19 ; le genre prime sur le type : un hommage est
    rangé sous « conference » mais ne lève pas de rideau) ;
  · les FORMULES d'accueil proposées, SANS GENRE, en six langues.

Ce que l'organisateur règle (colonnes de `evenements`, migration 0057) :
  · `ambiance`   — l'identifiant d'une fiche ; vide = celle de son type ;
  · `tete`       — « ornement » | « photo » (« importee » viendra au lot 4) ;
  · `formule`    — JSON : {"mode": "proposee", "cle": "voici"} |
                   {"mode": "libre", "textes": {"fr": "…", "en": "…"}} |
                   {"mode": "aucune"} ; vide = la formule « voici » ;
  · `ouverture`  — « auto » (celle de la fête) | « directe ».

La formule est RENDUE ICI, côté serveur, pour chaque invité : la page invité
et l'aperçu de l'organisateur (« Voir comme ») affichent ce que le serveur a
calculé. Une seule écriture de la règle, pas deux qui divergent.
"""
import json
import os
import re

_ICI = os.path.dirname(os.path.abspath(__file__))
CHEMIN = os.environ.get("AMBIANCES_JSON") or os.path.join(_ICI, "..", "ambiances", "ambiances.json")

LANGUES = ("fr", "en", "es", "pt", "ar", "zh")
TETES = ("ornement", "photo", "importee")
OUVERTURES_REGLAGE = ("auto", "directe")
FORMULE_MAX = 140
COULEURS = ("fond", "encre", "accent", "papier", "pli")
_HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
# {prénom} tel que l'organisateur l'écrit, ou {prenom} sans accent.
_PRENOM = re.compile(r"\{\s*pr[ée]nom\s*\}", re.IGNORECASE)


class ReglageInvalide(ValueError):
    """Un réglage de la carte refusé (message pour l'organisateur)."""


def _charger():
    with open(CHEMIN, encoding="utf-8") as f:
        return json.load(f)


_REGISTRE = _charger()
AMBIANCES = _REGISTRE["ambiances"]
PAR_DEFAUT = {k: v for k, v in _REGISTRE["par_defaut"].items() if not k.startswith("_")}
OUVERTURES = {k: v for k, v in _REGISTRE["ouvertures"].items() if not k.startswith("_")}
FORMULES = {k: v for k, v in _REGISTRE["formules"].items() if not k.startswith("_")}
FORMULE_DEFAUT = "voici"


# --- Contraste (WCAG 2.x) ----------------------------------------------------

def _lineaire(c):
    c = c / 255
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4


def luminance(hexa):
    r, v, b = (int(hexa[i:i + 2], 16) for i in (1, 3, 5))
    return 0.2126 * _lineaire(r) + 0.7152 * _lineaire(v) + 0.0722 * _lineaire(b)


def contraste(a, b):
    la, lb = sorted((luminance(a), luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


# --- Ce que voit l'invité ----------------------------------------------------

def cle_fete(ev):
    """Le genre s'il y en a un (dot, hommage…), sinon le type."""
    return (getattr(ev, "genre", "") or "") or (getattr(ev, "type", "") or "")


def ambiance_id(ev):
    choisie = getattr(ev, "ambiance", "") or ""
    if choisie in AMBIANCES:
        return choisie
    return PAR_DEFAUT.get(cle_fete(ev)) or PAR_DEFAUT.get(getattr(ev, "type", "") or "") or "jardin"


def ouverture(ev):
    if (getattr(ev, "ouverture", "") or "auto") == "directe":
        return "directe"
    return OUVERTURES.get(cle_fete(ev)) or OUVERTURES.get(getattr(ev, "type", "") or "") or "directe"


def lire_formule(ev):
    """Le réglage tel qu'enregistré, toujours sous une forme valide."""
    try:
        cfg = json.loads(getattr(ev, "formule", "") or "{}")
    except (TypeError, ValueError):
        cfg = {}
    if not isinstance(cfg, dict) or cfg.get("mode") not in ("proposee", "libre", "aucune"):
        return {"mode": "proposee", "cle": FORMULE_DEFAUT}
    return cfg


def formule(ev, langue, prenom, nom=""):
    """La formule d'accueil de CET invité, dans SA langue. "" s'il n'y en a pas.

    Sans prénom ni nom, une formule qui en attend un n'est pas écrite :
    « , voici votre invitation » serait pire que rien.
    """
    cfg = lire_formule(ev)
    if cfg["mode"] == "aucune":
        return ""
    l = langue if langue in LANGUES else "fr"
    if cfg["mode"] == "libre":
        textes = cfg.get("textes") or {}
        # La langue de l'invité, sinon la première écrite par l'organisateur.
        modele = textes.get(l) or next((textes[x] for x in LANGUES if textes.get(x)), "")
    else:
        bloc = FORMULES.get(cfg.get("cle")) or FORMULES[FORMULE_DEFAUT]
        modele = bloc.get(l) or bloc["fr"]
    qui = (prenom or "").strip() or (nom or "").strip()
    if _PRENOM.search(modele) and not qui:
        return ""
    return _PRENOM.sub(qui, modele).strip()


def carte(ev, inv, langue, photo_existe, importee=None):
    """Le bloc « carte » de /api/rsvp : ce qu'il faut pour dessiner la page.
    `importee` : les faces publiques de « Ma propre carte » (carte_importee.public)."""
    aid = ambiance_id(ev)
    tete = getattr(ev, "tete", "") or "ornement"
    if tete == "photo" and not photo_existe:
        tete = "ornement"   # la photo retirée ne laisse pas un trou en tête
    if tete == "importee" and not importee:
        tete = "ornement"   # carte retirée : idem
    return {
        "importee": importee if tete == "importee" else None,
        "ambiance": {"id": aid, **{k: AMBIANCES[aid][k] for k in (*COULEURS, "titre", "texte", "ornement")}},
        "tete": tete,
        "formule": formule(ev, langue, inv.prenom, inv.nom),
        "ouverture": ouverture(ev),
    }


# --- Ce que l'organisateur règle --------------------------------------------

def valider(data):
    """Les champs de carte d'un PATCH, nettoyés. Lève ReglageInvalide."""
    sortie = {}
    if "ambiance" in data:
        v = data["ambiance"] or ""
        if v and v not in AMBIANCES:
            raise ReglageInvalide("Ambiance inconnue.")
        sortie["ambiance"] = v
    if "tete" in data:
        if data["tete"] not in TETES:
            raise ReglageInvalide("Tête de carte inconnue.")
        sortie["tete"] = data["tete"]
    if "ouverture" in data:
        if data["ouverture"] not in OUVERTURES_REGLAGE:
            raise ReglageInvalide("Ouverture inconnue.")
        sortie["ouverture"] = data["ouverture"]
    if "formule" in data:
        sortie["formule"] = json.dumps(_valider_formule(data["formule"]), ensure_ascii=False)
    return sortie


def _valider_formule(f):
    if not isinstance(f, dict):
        raise ReglageInvalide("Formule invalide.")
    mode = f.get("mode")
    if mode == "aucune":
        return {"mode": "aucune"}
    if mode == "proposee":
        if f.get("cle") not in FORMULES:
            raise ReglageInvalide("Formule proposée inconnue.")
        return {"mode": "proposee", "cle": f["cle"]}
    if mode == "libre":
        textes = f.get("textes")
        if not isinstance(textes, dict):
            raise ReglageInvalide("Formule libre invalide.")
        propres = {}
        for l, t in textes.items():
            if l not in LANGUES or not isinstance(t, str):
                raise ReglageInvalide("Formule libre invalide.")
            t = " ".join(t.split())
            if len(t) > FORMULE_MAX:
                raise ReglageInvalide(f"Formule trop longue ({FORMULE_MAX} caractères au plus).")
            if t:
                propres[l] = t
        if not propres:
            raise ReglageInvalide("Écrivez la formule dans au moins une langue.")
        return {"mode": "libre", "textes": propres}
    raise ReglageInvalide("Formule invalide.")


def reglages(ev):
    """Ce que l'étape 2 relit : les réglages bruts et les choix possibles."""
    return {
        "ambiance": getattr(ev, "ambiance", "") or "",
        "ambiance_effective": ambiance_id(ev),
        "tete": getattr(ev, "tete", "") or "ornement",
        "formule": lire_formule(ev),
        "ouverture": getattr(ev, "ouverture", "") or "auto",
        "ouverture_fete": OUVERTURES.get(cle_fete(ev)) or OUVERTURES.get(getattr(ev, "type", "") or "") or "directe",
    }
