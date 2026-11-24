"""
Signature et verification des QR codes (HMAC-SHA256), version multi-tenant.

Logique reprise du systeme d'origine (l'ancien prototype, sorti du depot le 2026-11-24),
isolee de toute configuration : la cle est TOUJOURS passee en argument
(elle provient de evenement.cle_hmac). C'est ce qui garantit qu'un QR
d'un evenement ne peut etre valide sur un autre.
"""

import base64
import hashlib
import hmac
import json

# ===========================================================================
# LA CHARGE COURTE — « CV1.<code>.<signature> » (2026-10-28)
# ===========================================================================
#
# Pourquoi elle remplace le JSON
# ------------------------------
# L'ancienne charge était `{"d":{"c":…,"n":…,"p":…,"acc":…},"s":<64 hex>}` :
# 117 à 163 octets. Le nom et le prénom de l'invité y voyageaient en clair.
# Or le scanner du produit n'en lit QUE le code (`Scanner.jsx`, `p.d.c`) : le
# nom affiché à la porte vient du serveur en ligne, ou de la liste mise en
# cache hors ligne. Le reste n'avait aucun lecteur.
#
# Il avait en revanche un coût, et c'est un coût de registre A. Plus la charge
# est longue, plus la grille a de modules : 53 à 61 au lieu de 33 à 37. À la
# même taille sur le carton, chaque module devient deux fois plus petit — 0,29
# mm au lieu de 0,49 à 0,59 mm à 260 ppp. Une simulation de la caméra du
# scanner (flux 720 px, pénombre) a donné une lecture fiable sous 10 cm pour
# l'ancienne charge, vers 18 cm pour la nouvelle (`planche_qr`,
# RUNBOOK_STUDIO « test de pénombre »).
#
# Ce que la nouvelle charge garde, et ce qu'elle ne perd pas
# -----------------------------------------------------------
#   · L'ATTESTATION : HMAC-SHA256 avec la clé propre à l'événement, tronqué à
#     80 bits. Forger la signature d'un code donné demande 2^80 essais, contre
#     une route limitée en débit — hors de portée. La troncature est une
#     pratique admise pour un MAC vérifié en ligne ; 80 bits laissent une
#     marge très large au-dessus des 64 usuels.
#   · L'ISOLEMENT ENTRE ÉVÉNEMENTS : la clé reste celle de l'événement, un QR
#     ne vaut que chez lui.
#   · LA SÉPARATION DES FORMATS : le message signé est préfixé « CV1| ». Une
#     signature de l'ancien format ne peut pas être recyclée dans le nouveau,
#     ni l'inverse.
#
# Pourquoi le code n'est pas mis en capitales
# --------------------------------------------
# Un QR en capitales seules passe en mode alphanumérique et gagne quatre
# modules (33 au lieu de 37). Mais le code EST l'identité de l'invité, la base
# le compare tel quel, et les codes importés peuvent ne différer que par la
# casse. On ne réécrit pas une identité pour gagner 0,1 mm.
#
# L'ANCIEN FORMAT RESTE ACCEPTÉ, et c'est non négociable : des cartons portant
# le JSON sont déjà dans des boîtes aux lettres et des téléphones. `decoder_qr`
# lit les deux. Seule l'ÉMISSION change.

PREFIXE = "CV1."
_DOMAINE = b"CV1|"
OCTETS_SIGNATURE = 10                      # 80 bits
LONGUEUR_SIGNATURE = 16                    # base32 de 10 octets, sans « = »
_ALPHABET_B32 = set("ABCDEFGHIJKLMNOPQRSTUVWXYZ234567")


def _signature_courte(code: str, cle: str) -> str:
    mac = hmac.new(cle.encode("utf-8"), _DOMAINE + code.encode("utf-8"),
                   hashlib.sha256).digest()[:OCTETS_SIGNATURE]
    return base64.b32encode(mac).decode("ascii")


def charge_invite(code: str, cle: str) -> str:
    """LA charge utile du QR d'un invité. Le seul endroit qui la fabrique.

    La carte d'entrée à l'écran (`rsvp_qr`), le passe imprimable
    (`passe_entree.py`) et la planche d'essai passent tous par ici. Les
    cartons du studio et du moteur historique aussi, jusqu'à leur retrait
    (ADR-010, 2026-11-19). Chacun la reconstruisait de son côté jusqu'au
    2026-10-28 — quatre copies d'une même règle de registre A, et rien ne
    les obligeait à rester d'accord.
    """
    if not isinstance(code, str) or not code:
        raise ValueError("code d'invité vide")
    return f"{PREFIXE}{code}.{_signature_courte(code, cle)}"


def est_charge_courte(texte) -> bool:
    return isinstance(texte, str) and texte.startswith(PREFIXE)


def _decoder_court(texte: str, cle: str) -> dict:
    corps = texte[len(PREFIXE):]
    # `rpartition` : le code peut contenir des points (codes importés), la
    # signature jamais. On coupe donc au DERNIER point.
    code, point, signature = corps.rpartition(".")
    if not point or not code:
        return {"valide": False, "donnees": None, "erreur": "Format QR invalide"}
    if (len(signature) != LONGUEUR_SIGNATURE
            or not set(signature) <= _ALPHABET_B32):
        return {"valide": False, "donnees": None, "erreur": "Format QR invalide"}
    if not hmac.compare_digest(signature, _signature_courte(code, cle)):
        return {"valide": False, "donnees": None, "erreur": "Signature invalide"}
    return {
        "valide": True, "erreur": None,
        # Mêmes clés que l'ancien format, pour les appelants. Le nom n'y est
        # plus : il n'a jamais été lu que depuis la base.
        "donnees": {"code": code, "nom": "", "prenom": "", "accompagnants": None},
    }


# ===========================================================================
# L'ANCIEN FORMAT JSON — accepté à la lecture, plus émis par le produit
# ===========================================================================


def signer(donnees: dict, cle: str) -> str:
    donnees_str = json.dumps(donnees, sort_keys=True, ensure_ascii=False)
    return hmac.new(cle.encode("utf-8"), donnees_str.encode("utf-8"), hashlib.sha256).hexdigest()


def verifier_signature(donnees: dict, signature: str, cle: str) -> bool:
    attendue = signer(donnees, cle)
    # EN OCTETS, pas en chaînes. `hmac.compare_digest` sur deux `str` lève
    # TypeError dès qu'un caractère n'est pas ASCII. Un QR forgé
    # `{"d":{…},"s":"é"}` traversait donc jusqu'ici et faisait répondre 500 aux
    # routes de pointage, au lieu d'un refus. Trouvé en revue le 2026-10-28 ;
    # le défaut datait de l'origine du module.
    return hmac.compare_digest(signature.encode("utf-8"), attendue.encode("utf-8"))


def encoder_qr(invite_donnees: dict, cle: str) -> str:
    """L'ANCIEN format : `{"d": …, "s": …}`. Plus émis par le produit.

    Conservé pour une seule raison : fabriquer, dans les tests, les QR que
    portent les cartons déjà envoyés, et vérifier qu'ils ouvrent toujours la
    porte. Tout nouveau QR passe par `charge_invite`.
    """
    signature = signer(invite_donnees, cle)
    payload = {"d": invite_donnees, "s": signature}
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":"))


def decoder_qr(qr_string: str, cle: str) -> dict:
    """Décode et vérifie LES DEUX formats. Retourne {valide, donnees, erreur}.

    Ne lève jamais : les deux routes de pointage l'appellent sur une entrée
    publique, et une exception y serait un 500 là où un refus est attendu.
    """
    if est_charge_courte(qr_string):
        return _decoder_court(qr_string, cle)
    try:
        payload = json.loads(qr_string)
    except (json.JSONDecodeError, TypeError):
        return {"valide": False, "donnees": None, "erreur": "JSON invalide"}

    if not isinstance(payload, dict) or "d" not in payload or "s" not in payload:
        return {"valide": False, "donnees": None, "erreur": "Format QR invalide"}

    donnees, signature = payload["d"], payload["s"]
    # Les TYPES, pas seulement la présence des clés. Sans ce contrôle,
    # `{"d": 1, "s": 2}` traverse jusqu'à `hmac.compare_digest(2, "...")` qui
    # lève un TypeError — donc un 500 la ou un refus propre etait attendu.
    # Trouvé le 2026-08-06 par les tests de SCAN-01 : les deux endpoints de
    # pointage appellent cette fonction directement, sur une entrée publique.
    if not isinstance(donnees, dict) or not isinstance(signature, str):
        return {"valide": False, "donnees": None, "erreur": "Format QR invalide"}

    if verifier_signature(donnees, signature, cle):
        return {
            "valide": True,
            "erreur": None,
            "donnees": {
                "code": donnees.get("c", ""),
                "nom": donnees.get("n", ""),
                "prenom": donnees.get("p", ""),
                "accompagnants": donnees.get("acc", []),
            },
        }
    return {"valide": False, "donnees": None, "erreur": "Signature invalide"}
