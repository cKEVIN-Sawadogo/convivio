"""
LE PUSH WEB — la notification qui arrive sur le téléphone de l'organisateur
(ADR-011, 2026-11-24). Registre A : chiffrement, signature, adresse appelée.

Pourquoi l'écrire plutôt que prendre `pywebpush` : la bibliothèque tire douze
paquets (dont aiohttp, et une source à compiler) pour deux opérations
normalisées que `cryptography` fait seule :

- **le chiffrement du message** (RFC 8291, codage « aes128gcm » de la
  RFC 8188) : seul le navigateur abonné peut le lire — le service de push
  (Google, Mozilla, Apple) transporte un message qu'il ne lit pas ;
- **la signature VAPID** (RFC 8292) : un jeton ES256 qui prouve au service
  de push que c'est bien Convivio qui écrit.

Le chiffrement est prouvé contre le vecteur de test de la RFC 8291
(annexe A), octet pour octet : `tests/test_push_web.py`.

Et une garde que la bibliothèque n'a pas : **l'adresse d'abonnement vient du
navigateur**, donc de n'importe qui. Le serveur y fait un POST : sans liste
fermée des services de push, c'est une porte vers le réseau interne du
serveur (SSRF). `adresse_valide` refuse tout ce qui n'est pas un service de
push connu, en https, sur le port standard.
"""
import base64
import hashlib
import hmac
import json
import os
import struct
import time
from urllib.parse import urlsplit

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

# Taille d'enregistrement annoncée (RFC 8188) ; un seul enregistrement suffit :
# le message tient bien en dessous (MAX_CLAIR).
_RS = 4096
# Les services de push acceptent ~4 Ko chiffrés ; on garde de la marge.
MAX_CLAIR = 3000

# Les services de push des navigateurs. Une adresse hors de cette liste n'est
# jamais appelée. (Chrome, Edge Android, Samsung → FCM ; Firefox → Mozilla ;
# Safari macOS et iOS 16.4+ → Apple ; Edge Windows → WNS.)
_HOTES_EXACTS = {"fcm.googleapis.com", "updates.push.services.mozilla.com",
                 "push.services.mozilla.com", "web.push.apple.com"}
_SUFFIXES = (".push.apple.com", ".notify.windows.com")


def b64(octets):
    return base64.urlsafe_b64encode(octets).rstrip(b"=").decode("ascii")


def deb64(texte):
    texte = str(texte or "")
    return base64.urlsafe_b64decode(texte + "=" * (-len(texte) % 4))


def adresse_valide(endpoint):
    """True si `endpoint` est un service de push connu (https, port 443,
    sans identifiants dans l'adresse)."""
    try:
        u = urlsplit(str(endpoint or ""))
        port = u.port
    except ValueError:
        return False
    if u.scheme != "https" or u.username or u.password or port not in (None, 443):
        return False
    hote = (u.hostname or "").lower()
    return hote in _HOTES_EXACTS or any(hote.endswith(s) and len(hote) > len(s) for s in _SUFFIXES)


def _hmac(cle, donnees):
    return hmac.new(cle, donnees, hashlib.sha256).digest()


def _publique_brute(cle_publique):
    return cle_publique.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)


def chiffrer(clair, p256dh, auth, sel=None, cle_serveur=None):
    """Chiffre `clair` (octets) pour un abonné (RFC 8291). `p256dh` et `auth`
    viennent de l'abonnement du navigateur (base64url). `sel` et
    `cle_serveur` ne se fixent que pour le vecteur de test : en service, ils
    sont NEUFS à chaque message (une clé éphémère, un sel aléatoire)."""
    if len(clair) > MAX_CLAIR:
        raise ValueError("message trop long pour une notification")
    ua_public_brut = deb64(p256dh)
    secret_auth = deb64(auth)
    if len(ua_public_brut) != 65 or len(secret_auth) != 16:
        raise ValueError("abonnement invalide")
    ua_public = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), ua_public_brut)
    cle_serveur = cle_serveur or ec.generate_private_key(ec.SECP256R1())
    as_public_brut = _publique_brute(cle_serveur.public_key())
    sel = sel if sel is not None else os.urandom(16)

    secret_ecdh = cle_serveur.exchange(ec.ECDH(), ua_public)
    # HKDF(auth, ecdh, "WebPush: info" ‖ 0 ‖ ua_public ‖ as_public) → IKM (RFC 8291 §3.4)
    prk_cle = _hmac(secret_auth, secret_ecdh)
    ikm = _hmac(prk_cle, b"WebPush: info\x00" + ua_public_brut + as_public_brut + b"\x01")
    # RFC 8188 §2.2-2.3 : clé de contenu et nonce.
    prk = _hmac(sel, ikm)
    cek = _hmac(prk, b"Content-Encoding: aes128gcm\x00\x01")[:16]
    nonce = _hmac(prk, b"Content-Encoding: nonce\x00\x01")[:12]
    # Un seul enregistrement, donc le dernier : délimiteur 0x02, sans bourrage.
    chiffre = AESGCM(cek).encrypt(nonce, clair + b"\x02", None)
    entete = sel + struct.pack("!IB", _RS, len(as_public_brut)) + as_public_brut
    return entete + chiffre


def cle_privee(texte_b64):
    """La clé VAPID du serveur (VAPID_CLE_PRIVEE : 32 octets en base64url)."""
    brut = deb64(texte_b64)
    if len(brut) != 32:
        raise ValueError("VAPID_CLE_PRIVEE : 32 octets en base64url attendus")
    return ec.derive_private_key(int.from_bytes(brut, "big"), ec.SECP256R1())


def cle_publique_b64(cle):
    """Ce que le navigateur reçoit pour s'abonner (applicationServerKey)."""
    return b64(_publique_brute(cle.public_key()))


def entete_vapid(endpoint, cle, sujet, maintenant=None):
    """L'en-tête Authorization (RFC 8292) : un jeton ES256 limité à ce
    service de push (`aud`) et à 12 heures (`exp` ; 24 h au plus)."""
    u = urlsplit(endpoint)
    revendications = {"aud": f"{u.scheme}://{u.netloc}",
                      "exp": int(maintenant if maintenant is not None else time.time()) + 12 * 3600,
                      "sub": sujet}
    tete = b64(json.dumps({"typ": "JWT", "alg": "ES256"}, separators=(",", ":")).encode())
    corps = b64(json.dumps(revendications, separators=(",", ":")).encode())
    signe = f"{tete}.{corps}".encode()
    r, s = decode_dss_signature(cle.sign(signe, ec.ECDSA(hashes.SHA256())))
    signature = b64(r.to_bytes(32, "big") + s.to_bytes(32, "big"))
    return f"vapid t={tete}.{corps}.{signature}, k={cle_publique_b64(cle)}"


def envoyer(abonnement, message, cle, sujet, ttl=86400, urgence="high", session_http=None):
    """Envoie `message` (dict, mis en JSON) à un abonnement
    ({endpoint, p256dh, auth}). Renvoie le code HTTP du service de push :
    201 = accepté ; 404/410 = abonnement mort (à oublier).
    Lève ValueError si l'adresse n'est pas un service de push connu."""
    import requests
    endpoint = abonnement["endpoint"]
    if not adresse_valide(endpoint):
        raise ValueError("adresse de push refusée")
    corps = chiffrer(json.dumps(message, ensure_ascii=False, separators=(",", ":")).encode("utf-8"),
                     abonnement["p256dh"], abonnement["auth"])
    r = (session_http or requests).post(endpoint, data=corps, timeout=10, allow_redirects=False, headers={
        "Authorization": entete_vapid(endpoint, cle, sujet),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        "TTL": str(int(ttl)),
        "Urgency": urgence,
    })
    return r.status_code


def generer_cle():
    """Une nouvelle clé VAPID, à mettre dans le .env du serveur."""
    cle = ec.generate_private_key(ec.SECP256R1())
    return b64(cle.private_numbers().private_value.to_bytes(32, "big"))


if __name__ == "__main__":
    import sys
    if "--generer-cle" in sys.argv:
        # Écrit la ligne à ajouter au .env DU SERVEUR. Ne pas la copier
        # ailleurs (ni dépôt, ni conversation) : c'est un secret.
        print(f"VAPID_CLE_PRIVEE={generer_cle()}")
    else:
        print("python -m push_web --generer-cle")
