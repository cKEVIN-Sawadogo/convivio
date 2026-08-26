"""
Le formulaire de contact de la page d'accueil.

Ce que ce module décide, et pourquoi
--------------------------------------
RIEN N'EST ENREGISTRÉ. Le message part par courriel et disparaît. Un formulaire
public qui écrit en base donne deux choses dont personne ne veut : une table
qui se remplit de pourriel, et un stock de données personnelles (un nom, une
adresse, parfois un numéro) à déclarer, à protéger et à purger. Le courriel
seul est la réponse la plus légère qui fasse le travail — et l'organisateur
répond depuis sa boîte, là où il répond déjà à tout le monde.

L'EXPÉDITEUR RESTE `MAIL_FROM`. Mettre l'adresse du visiteur en `From` ferait
tomber le message dans les indésirables — SPF et DKIM authentifient notre
domaine, pas le sien. C'est `Reply-To` qui porte son adresse : on clique
« Répondre », et ça part chez lui.

L'ANTI-POURRIEL EST UN PIÈGE, PAS UN CAPTCHA. Un champ caché que les humains ne
voient jamais et que les robots remplissent presque toujours. Zéro dépendance,
zéro tiers, zéro gêne pour le visiteur — et surtout aucune énigme à résoudre
pour quelqu'un qui utilise un lecteur d'écran. Couplé à une limite de débit
dédiée, ça suffit à cette échelle.

Ce module ne fait pas d'envoi lui-même : il valide et compose. L'envoi est à
l'appelant, qui sait déjà gérer une panne de courriel.
"""

import re

# Bornes. Larges pour un humain, étroites pour un robot qui colle un catalogue.
NOM_MAX = 120
SUJET_MAX = 160
MESSAGE_MIN = 10
MESSAGE_MAX = 4000
EMAIL_MAX = 200

# Volontairement permissif : valider une adresse par expression régulière est
# un piège connu (les adresses réelles sont plus étranges que les règles qu'on
# leur invente). On refuse l'absurde, et c'est l'envoi qui tranchera le reste.
_EMAIL = re.compile(r"^[^@\s]+@[^@\s.]+\.[^@\s]+$")

# Les motifs de contact. La valeur voyage jusqu'au sujet du courriel : un
# regard sur la boîte de réception suffit à trier sans ouvrir.
MOTIFS = {
    "question": "Question",
    "demo": "Démonstration",
    "agence": "Agence / partenariat",
    "autre": "Autre",
}


class ContactRefuse(ValueError):
    """Le message ne part pas. Le texte est destiné au visiteur."""


class ContactIgnore(Exception):
    """Le piège a fonctionné.

    On ne le dit PAS au visiteur : un robot qui apprend qu'il est repéré change
    de méthode. Côté appelant, on répond comme si tout s'était bien passé et on
    n'envoie rien.
    """


def _texte(valeur, champ, maxi, mini=1):
    v = (valeur or "").strip()
    if len(v) < mini:
        raise ContactRefuse(f"Le champ « {champ} » est trop court.")
    if len(v) > maxi:
        raise ContactRefuse(f"Le champ « {champ} » dépasse {maxi} caractères.")
    return v


def valider(brut):
    """Renvoie un message propre, ou lève. `brut` vient d'un navigateur."""
    if not isinstance(brut, dict):
        raise ContactRefuse("Formulaire illisible.")

    # Le piège, en premier : inutile de valider ce qu'on ne postera pas.
    if (brut.get("site") or "").strip():
        raise ContactIgnore()

    email = _texte(brut.get("email"), "courriel", EMAIL_MAX, 5)
    if not _EMAIL.match(email):
        raise ContactRefuse("Cette adresse de courriel ne semble pas valide.")

    motif = brut.get("motif") or "question"
    if motif not in MOTIFS:
        motif = "autre"

    return {
        "nom": _texte(brut.get("nom"), "nom", NOM_MAX, 2),
        "email": email,
        "motif": motif,
        "sujet": (brut.get("sujet") or "").strip()[:SUJET_MAX],
        "message": _texte(brut.get("message"), "message", MESSAGE_MAX, MESSAGE_MIN),
    }


def composer(m):
    """Le courriel tel qu'il arrivera. Renvoie `(sujet, corps, repondre_a)`.

    Le sujet porte le motif : la boîte de réception se trie d'un coup d'œil.
    Le corps commence par l'adresse du visiteur, pour qu'elle soit lisible même
    dans un client qui masque les en-têtes.
    """
    sujet = f"[Convivio · {MOTIFS[m['motif']]}] {m['sujet'] or m['nom']}"
    corps = (
        f"De      : {m['nom']} <{m['email']}>\n"
        f"Motif   : {MOTIFS[m['motif']]}\n"
        + (f"Sujet   : {m['sujet']}\n" if m["sujet"] else "")
        + "\n"
        f"{m['message']}\n"
        "\n"
        "— \n"
        "Envoyé depuis le formulaire de contact de conviviotech.com.\n"
        "Répondez à ce message : la réponse partira directement au visiteur.\n"
    )
    return sujet, corps, m["email"]
