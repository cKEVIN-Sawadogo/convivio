"""Ce que chaque formule permet (ADR-007, décision 21 ; 2026-11-12).

La page Tarifs distinguait les formules (scan à l'entrée, plan de table, mur
de souvenirs dès Signature ; deux langues en Signature, toutes en Prestige ;
plusieurs jours en Prestige) mais le serveur n'en appliquait AUCUNE : une
fête Essentielle avait tout. Une grille qui ne distingue rien ne fait monter
personne de formule, et une promesse de page de prix que le produit ne tient
pas n'en est pas une. Ce module est la seule source de ces règles ; la page
Tarifs les décrit, `test_droits.py` les tient ensemble.

Les règles :
- AVANT le paiement, tout s'essaie (« créez gratuitement ») : une fête qui
  n'a pas payé ne peut rien envoyer (quota 0), l'essai ne coûte rien ;
- APRÈS, la formule payée (ou offerte) décide ;
- les fêtes qui existaient avant cette décision gardent TOUT
  (`Evenement.droits_complets`, posé à vrai par la migration 0054) : les
  anciennes conditions promettaient « toutes fonctionnalités incluses », on
  ne reprend pas une promesse ;
- un compte abonné (Pro) a tout ;
- on ne retire jamais une donnée : une fonction hors formule devient en
  lecture seule (le plan déjà fait se lit, il ne se modifie plus).

Ce qui touche la carte elle-même (langues, plusieurs jours) se vérifie aussi
AU PAIEMENT : on ne peut pas payer Essentiel pour une carte en trois langues
(`requis`). Le reste (scan, plan, souvenirs) se verrouille, sans bloquer le
paiement : l'hôte choisit en connaissance de cause, l'écran le lui dit.
"""
from flask import jsonify

NIVEAU = {"essentiel": 1, "signature": 2, "prestige": 3}
FORMULES = ("essentiel", "signature", "prestige")

# Fonction -> plus petite formule qui la comprend.
REQUIS = {
    "scan": "signature",
    "plan_de_table": "signature",
    "souvenirs": "signature",
    "plusieurs_jours": "prestige",
}
LANGUES_MAX = {"essentiel": 1, "signature": 2, "prestige": None}

NOMS = {"essentiel": "Essentiel", "signature": "Signature", "prestige": "Prestige"}
MESSAGES = {
    "scan": "Le scan à l'entrée est compris dès la formule Signature.",
    "plan_de_table": "Le plan de table est compris dès la formule Signature.",
    "souvenirs": "Le mur de souvenirs est compris dès la formule Signature.",
    "plusieurs_jours": "Une fête sur plusieurs jours est comprise dans la formule Prestige.",
    "langues": "Votre formule comprend {n} langue(s) sur la carte. Davantage : dès la formule {requis}.",
}


def complet(ev, compte=None):
    """Tout est permis : essai avant paiement, fête d'avant la grille, abonné."""
    if getattr(ev, "droits_complets", False):
        return True
    if compte is not None and getattr(compte, "abonnement_actif", False):
        return True
    return (ev.statut_paiement or "") not in ("paye", "offert")


def formule(ev):
    return ev.plan if ev.plan in NIVEAU else "essentiel"


def couvre(f, requis):
    return NIVEAU.get(f, 0) >= NIVEAU[requis]


def permis(ev, fonction, compte=None):
    return complet(ev, compte) or couvre(formule(ev), REQUIS[fonction])


def langues_max(ev, compte=None):
    return None if complet(ev, compte) else LANGUES_MAX[formule(ev)]


def requis_langues(n):
    for f in FORMULES:
        m = LANGUES_MAX[f]
        if m is None or n <= m:
            return f
    return "prestige"


def requis_usage(nb_langues, nb_jours):
    """La plus petite formule que la CARTE exige (langues, jours)."""
    r = requis_langues(max(1, nb_langues))
    if nb_jours > 1 and not couvre(r, REQUIS["plusieurs_jours"]):
        r = REQUIS["plusieurs_jours"]
    return r


def refus(fonction, requis=None, **valeurs):
    """La réponse 402 commune : un code stable que les écrans reconnaissent."""
    requis = requis or REQUIS.get(fonction, "signature")
    message = MESSAGES[fonction].format(requis=NOMS[requis], **valeurs)
    return jsonify({"erreur": message, "code": "formule", "fonction": fonction,
                    "requis": requis}), 402


def resume(ev, nb_langues=1, nb_jours=1, compte=None):
    """Ce que les écrans de l'hôte doivent savoir."""
    return {
        "formule": formule(ev),
        "complet": complet(ev, compte),
        "fonctions": {f: permis(ev, f, compte) for f in REQUIS},
        "langues_max": langues_max(ev, compte),
        "requis": requis_usage(nb_langues, nb_jours),
    }
