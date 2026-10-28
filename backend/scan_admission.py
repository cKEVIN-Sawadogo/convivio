"""
Comment une personne franchit la porte — et comment on le sait (SCAN-01).

Le défaut réparé
----------------
La saisie manuelle du code existe depuis toujours dans le scanner
(`Scanner.jsx`, « repli si le QR est illisible ») et ne fonctionnait
**qu'hors-ligne**. En ligne, le front transmettait la chaîne brute au serveur,
qui tentait de la lire comme un payload signé : `json.loads("A7F3K2")` échoue,
la réponse était « Refusé — JSON invalide ».

Autrement dit : le repli prévu pour l'écran fissuré, l'impression abîmée ou la
mauvaise lumière était inopérant exactement quand le réseau marchait — le cas
normal. Un invité légitime refoulé, avec une trace technique à l'écran.

Pourquoi accepter un code nu n'affaiblit rien
----------------------------------------------
Le mode hors-ligne admet **déjà** sur « jeton scanner + code » : le scanner
télécharge toute la liste des codes (`/api/scan/<ev>/codes`) et laisse entrer
sur simple correspondance. Le chemin dégradé était donc plus permissif que le
chemin nominal. On aligne le second sur le premier ; on n'ouvre pas une porte,
on ferme une incohérence.

Ce qui reste, en revanche, une vraie différence
------------------------------------------------
Un QR signé est **attesté cryptographiquement** : personne n'a pu le forger ni
le rejouer depuis un autre événement. Un code tapé est **affirmé par un
agent** : il prouve seulement que quelqu'un connaissait le code.

Ce n'est pas la même preuve, et le produit vend précisément la première. Elle
doit donc survivre à la soirée : chaque arrivée porte son mode. Finalité
écrite, comme pour `cle_id` dans `trousseau.py` — **attribution, jamais
surveillance.** Aucun écran de « taux de scan par agent » ne doit naître de
cette colonne.

La règle qui ne se négocie pas
-------------------------------
Une signature INVALIDE ne retombe jamais sur le chemin « code nu ». Ce qui se
présente comme un QR signé et ne l'est pas est une tentative de forge : on
refuse, on ne dégrade pas. Sans cette règle, la vérification de signature
deviendrait contournable en abîmant volontairement la signature.
"""

import json

import qr_signing

# Les deux façons d'établir une identité à la porte.
SCANNE = "scanne"   # payload signé, signature vérifiée par le serveur
SAISI = "saisi"     # code nu, tapé par l'agent — le QR était illisible

# `Invite.code` est un String(40). On borne l'entrée à la même longueur : au
# delà, ce n'est pas un code, c'est autre chose.
CODE_MAX = 40

# Un QR ne PEUT pas porter plus de 2 953 octets (version 40, correction L).
# Au-delà, l'entrée ne vient pas d'un QR : on la refuse avant de la parser,
# plutôt que d'analyser jusqu'à 12 Mo de JSON sur une route publique.
QR_MAX = 4096


class AdmissionRefusee(Exception):
    """Refus explicite. `raison` est destinée à l'agent, en langage humain."""

    def __init__(self, raison):
        super().__init__(raison)
        self.raison = raison


def _ressemble_a_un_payload(brut):
    """Un payload signé est un objet JSON. Un code nu n'en est jamais un.

    On teste la forme AVANT la signature pour pouvoir distinguer « code tapé »
    de « signature fausse » — deux situations qui n'appellent pas la même
    réponse.
    """
    texte = brut.strip()
    if not texte.startswith("{"):
        return None
    try:
        payload = json.loads(texte)
    except (ValueError, TypeError):
        # Commence par « { » mais ne se lit pas : c'est un QR abîmé ou tronqué,
        # pas un code. On ne le prend pas pour un code de 200 caractères.
        raise AdmissionRefusee("QR illisible")
    if not isinstance(payload, dict) or "d" not in payload or "s" not in payload:
        raise AdmissionRefusee("QR illisible")
    # Ceinture et bretelles avec le contrôle de types de `qr_signing` : ce
    # module est la frontière, et une frontière ne suppose rien de ce qu'il y a
    # derrière elle.
    if not isinstance(payload["d"], dict) or not isinstance(payload["s"], str):
        raise AdmissionRefusee("QR illisible")
    return payload


def resoudre(brut, cle_hmac):
    """Résout une entrée de scanner en `(code, mode)`.

    `brut` est soit le contenu d'un QR (payload signé), soit un code tapé.
    Lève `AdmissionRefusee` si l'entrée est vide, illisible, ou mal signée.

    Ne touche PAS la base : la résolution d'identité et la recherche de
    l'invité restent deux gestes séparés, testables séparément.
    """
    if not isinstance(brut, str) or not brut.strip():
        raise AdmissionRefusee("Aucun code reçu")

    texte = brut.strip()
    if len(texte) > QR_MAX:
        raise AdmissionRefusee("QR illisible")

    # LA CHARGE COURTE « CV1.<code>.<signature> » (2026-10-28).
    #
    # Elle passe AVANT le test de longueur du code nu, et ce n'est pas un
    # détail : sans cette branche, « CV1.a3f91c0d.PQ4H… » (29 caractères, moins
    # que CODE_MAX) aurait été pris pour un code TAPÉ. Il n'aurait correspondu
    # à aucun invité, et chaque carte du nouveau format aurait été refusée à la
    # porte — le jour même du changement.
    #
    # Même règle que pour le JSON : une signature fausse ne retombe JAMAIS sur
    # le chemin « code nu ». Un code saisi à la main qui commencerait par
    # « CV1. » est donc traité comme un QR, et refusé s'il n'est pas signé —
    # c'est le prix, voulu, de l'impossibilité de contourner la signature en
    # l'abîmant.
    if qr_signing.est_charge_courte(texte):
        res = qr_signing.decoder_qr(texte, cle_hmac)
        if not res["valide"]:
            raise AdmissionRefusee(res["erreur"] or "Signature invalide")
        return res["donnees"]["code"], SCANNE

    if _ressemble_a_un_payload(texte) is not None:
        res = qr_signing.decoder_qr(texte, cle_hmac)
        if not res["valide"]:
            # Signature fausse, ou QR d'un AUTRE événement : c'est exactement
            # ce que la signature par événement existe pour attraper. On ne
            # dégrade jamais vers le chemin « code nu ».
            raise AdmissionRefusee(res["erreur"] or "Signature invalide")
        code = (res["donnees"].get("code") or "").strip()
        if not code:
            raise AdmissionRefusee("QR sans code")
        return code, SCANNE

    if len(texte) > CODE_MAX:
        raise AdmissionRefusee("Code trop long")

    return texte, SAISI


def mode_de_confirmation(brut, code_attendu, cle_hmac):
    """Le mode à consigner sur l'arrivée, DÉDUIT de ce que le client sait produire.

    Pourquoi déduire plutôt que demander
    -------------------------------------
    Un champ `mode` envoyé par le client serait une déclaration : n'importe
    quel appelant écrirait « scanné ». Ici, seul celui qui présente un payload
    correctement signé obtient `SCANNE` — il l'a donc prouvé, il ne l'a pas
    affirmé. Tout le reste est `SAISI`, y compris l'absence d'information.

    Le mode par défaut est volontairement le plus faible des deux : en cas de
    doute, on inscrit la preuve la moins forte.
    """
    if not brut:
        return SAISI
    try:
        code, mode = resoudre(brut, cle_hmac)
    except Exception:
        # Volontairement large. À ce stade, la personne est DÉJÀ autorisée à
        # entrer : consigner comment ne doit jamais pouvoir la bloquer. Une
        # entrée inattendue vaut « saisi », la preuve la plus faible.
        return SAISI
    # Un payload valide pour QUELQU'UN D'AUTRE ne prouve rien sur cette
    # personne-ci : les deux doivent désigner le même invité.
    if mode == SCANNE and code == code_attendu:
        return SCANNE
    return SAISI
