"""
Le lien personnel d'un invité, SIGNÉ (audit de sécurité du 2026-11-22, H1).
Registre A.

LE DÉFAUT QUE CE MODULE FERME
-----------------------------
Le lien était `/i/<fête>-<code>`. L'identifiant de la fête est le même pour
tous les invités : quiconque a reçu UN lien le connaît. Il ne restait que le
code — et un code saisi à la main ou importé d'Excel (« G001 », « 12 ») se
devine en quelques minutes. On voyait alors les noms et les réponses des
autres, on répondait à leur place, et un « oui » donnait leur carte d'entrée.

LA RÈGLE
--------
Le lien porte une signature : `/i/<fête>-<code>~<signature>`, 80 bits de
HMAC-SHA256 avec la clé de la fête (la même famille que le QR d'entrée, mais
un domaine distinct : une signature de lien n'est jamais une signature de QR,
et l'inverse). Le CODE reste ce que l'agent tape à la porte ; la signature ne
sert qu'au lien.

LES LIENS DÉJÀ ENVOYÉS (sans signature) restent acceptés jusqu'à
`config.LIENS_NON_SIGNES_JUSQU_AU`, et SEULEMENT pour un code fort (le code
automatique de Convivio : 8 caractères hexadécimaux, 32 bits — avec la
limitation de débit, des années d'essais). Un code faible non signé est
refusé (`lien_a_renouveler`) : l'invité demande un nouveau lien.

Le séparateur « ~ » : ni la base 32 de la signature ni les codes ne
l'emploient ; on coupe au DERNIER « ~ » (un code importé qui en contiendrait
un resterait lisible).
"""
import base64
import hashlib
import hmac
import re
from datetime import date
from urllib.parse import quote

import config

SEP = "~"
OCTETS = 10  # 80 bits, comme le QR
_DOMAINE = b"convivio-lien:"
_CODE_AUTO = re.compile(r"[0-9a-f]{8,}")


def signature(code, cle):
    mac = hmac.new(cle.encode("utf-8"), _DOMAINE + code.encode("utf-8"), hashlib.sha256).digest()[:OCTETS]
    return base64.b32encode(mac).decode("ascii")


def code_signe(code, cle):
    """« <code>~<signature> » : ce que porte le lien après « <fête>- »."""
    return f"{code}{SEP}{signature(code, cle)}"


def jeton(ev, code):
    return f"{ev.id}-{quote(code_signe(code, ev.cle_hmac), safe='~')}"


def url(ev, code, section=""):
    return f"{config.PUBLIC_BASE_URL}/i/{jeton(ev, code)}" + (f"/{section}" if section else "")


def separer(brut):
    """(code, signature | None) depuis « code » ou « code~signature »."""
    brut = (brut or "").strip()
    if SEP in brut:
        code, sig = brut.rsplit(SEP, 1)
        return code, sig
    return brut, None


def code_fort(code):
    return bool(_CODE_AUTO.fullmatch(code or ""))


def _fenetre_ouverte(aujourd_hui=None):
    fin = getattr(config, "LIENS_NON_SIGNES_JUSQU_AU", "") or ""
    if not fin:
        return False
    try:
        return (aujourd_hui or date.today()) <= date.fromisoformat(fin)
    except ValueError:
        return False


def verifier(ev, brut, aujourd_hui=None):
    """(code, None) si le lien ouvre ; (None, raison) sinon.

    raison : « signature » (signature fausse) | « lien_a_renouveler » (ancien
    lien sans signature, code faible ou fenêtre fermée)."""
    code, sig = separer(brut)
    if not code:
        return None, "signature"
    if sig is not None:
        if hmac.compare_digest(sig.upper(), signature(code, ev.cle_hmac)):
            return code, None
        return None, "signature"
    if code_fort(code) and _fenetre_ouverte(aujourd_hui):
        return code, None
    return None, "lien_a_renouveler"
