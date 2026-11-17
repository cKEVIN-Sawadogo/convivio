"""Se connecter avec Google (ADR-007, 2026-11-13). Registre A : un accès.

LE PARCOURS, et pourquoi il est fait ainsi :

1. `GET /api/auth/google/debut` envoie le navigateur chez Google. Ce que le
   retour devra retrouver (state, nonce, vérificateur PKCE, suite, langue,
   cadeau) part dans un cookie SIGNÉ, de 10 minutes, limité à
   /api/auth/google. Rien en base, rien dans la session.
2. Google renvoie sur `GET /api/auth/google/retour?code=…&state=…`. Le
   serveur échange le code contre le jeton d'identité, DIRECTEMENT auprès de
   Google, en TLS, avec le secret du client et le vérificateur PKCE.
3. Le compte est trouvé (ou créé), puis le serveur fabrique un LIEN DE
   CONNEXION ordinaire (liens_connexion.creer) et redirige vers
   /connexion/lien?jeton=…. C'est exactement le lien du courriel : usage
   unique, 15 minutes, empreinte seule en base, consommé par un POST de la
   page. Aucune nouvelle façon d'ouvrir une session : on réutilise celle qui
   est déjà éprouvée et testée.

Aucun script Google dans la page : la CSP (`script-src 'self'`) reste
intacte, et rien de Google ne s'exécute chez nos visiteurs.

LA SIGNATURE DU JETON D'IDENTITÉ n'est pas vérifiée, et c'est voulu : il est
reçu directement du point d'échange de Google, en TLS, en réponse à une
demande authentifiée par notre secret (OpenID Connect Core 1.0, §3.1.3.7 :
la validation TLS du serveur tient alors lieu de vérification de signature).
L'émetteur, le destinataire (notre client), l'expiration, le nonce et
`email_verified` sont, eux, vérifiés.

LE COMPTE EST RETROUVÉ PAR L'ADRESSE, et seulement si Google la déclare
vérifiée : c'est la même preuve que le lien par courriel (posséder la boîte).
"""
import base64
import hashlib
import hmac
import json
import secrets
import time
from urllib.parse import urlencode

import config

AUTORISATION = "https://accounts.google.com/o/oauth2/v2/auth"
ECHANGE = "https://oauth2.googleapis.com/token"
EMETTEURS = ("accounts.google.com", "https://accounts.google.com")
COOKIE = "convivio_google"
CHEMIN_COOKIE = "/api/auth/google"
DUREE = 600  # secondes : le temps de choisir son compte Google


class RefusGoogle(Exception):
    """Le retour de Google est refusé. `raison` va au journal et choisit le
    message de la page de connexion ; jamais de détail technique à l'écran."""

    def __init__(self, raison):
        super().__init__(raison)
        self.raison = raison


def actif() -> bool:
    return bool(config.GOOGLE_CLIENT_ID and config.GOOGLE_CLIENT_SECRET)


def adresse_retour() -> str:
    # Doit être, au caractère près, l'une des « URI de redirection
    # autorisées » du client dans Google Cloud.
    return f"{config.PUBLIC_BASE_URL}/api/auth/google/retour"


def _signeur():
    from itsdangerous import URLSafeTimedSerializer
    return URLSafeTimedSerializer(config.SECRET_KEY, salt="connexion-google")


def _b64(octets: bytes) -> str:
    return base64.urlsafe_b64encode(octets).rstrip(b"=").decode("ascii")


def debut(suite="", langue="fr", don=""):
    """Renvoie (adresse Google où envoyer le navigateur, valeur du cookie)."""
    etat = secrets.token_urlsafe(24)
    nonce = secrets.token_urlsafe(24)
    verificateur = secrets.token_urlsafe(48)
    defi = _b64(hashlib.sha256(verificateur.encode("ascii")).digest())
    cookie = _signeur().dumps({"e": etat, "n": nonce, "v": verificateur,
                               "s": suite[:300], "l": (langue or "fr")[:5], "d": don[:200]})
    adresse = AUTORISATION + "?" + urlencode({
        "client_id": config.GOOGLE_CLIENT_ID,
        "redirect_uri": adresse_retour(),
        "response_type": "code",
        "scope": "openid email profile",
        "state": etat,
        "nonce": nonce,
        "code_challenge": defi,
        "code_challenge_method": "S256",
        "prompt": "select_account",
    })
    return adresse, cookie


def lire_cookie(valeur):
    """Le contenu du cookie, ou RefusGoogle (absent, altéré, trop vieux)."""
    from itsdangerous import BadSignature, SignatureExpired
    if not valeur:
        raise RefusGoogle("sans_cookie")
    try:
        return _signeur().loads(valeur, max_age=DUREE)
    except SignatureExpired:
        raise RefusGoogle("cookie_expire")
    except BadSignature:
        raise RefusGoogle("cookie_altere")


def _charge_utile(jeton_id: str) -> dict:
    try:
        milieu = jeton_id.split(".")[1]
        return json.loads(base64.urlsafe_b64decode(milieu + "=" * (-len(milieu) % 4)))
    except Exception:
        raise RefusGoogle("jeton_illisible")


def identite(code: str, etat: str, memo: dict, maintenant: float = None) -> dict:
    """Échange le code et renvoie {email, prenom, sub} — ou RefusGoogle."""
    import requests
    # Le state prouve que CE navigateur a commencé CE parcours : sans lui, un
    # tiers pourrait faire atterrir quelqu'un dans le compte Google du tiers.
    if not etat or not hmac.compare_digest(str(etat), str(memo.get("e", ""))):
        raise RefusGoogle("state")
    if not code or len(code) > 2000:
        raise RefusGoogle("sans_code")
    try:
        r = requests.post(ECHANGE, timeout=10, data={
            "code": code,
            "client_id": config.GOOGLE_CLIENT_ID,
            "client_secret": config.GOOGLE_CLIENT_SECRET,
            "redirect_uri": adresse_retour(),
            "grant_type": "authorization_code",
            "code_verifier": memo.get("v", ""),
        })
    except Exception:
        raise RefusGoogle("google_injoignable")
    if r.status_code != 200:
        raise RefusGoogle(f"echange_{r.status_code}")
    try:
        jeton_id = r.json().get("id_token") or ""
    except ValueError:
        raise RefusGoogle("echange_illisible")
    c = _charge_utile(jeton_id)
    maintenant = time.time() if maintenant is None else maintenant
    if c.get("iss") not in EMETTEURS:
        raise RefusGoogle("emetteur")
    if c.get("aud") != config.GOOGLE_CLIENT_ID:
        raise RefusGoogle("destinataire")
    if not isinstance(c.get("exp"), (int, float)) or c["exp"] <= maintenant:
        raise RefusGoogle("expire")
    if not hmac.compare_digest(str(c.get("nonce", "")), str(memo.get("n", ""))):
        raise RefusGoogle("nonce")
    email = str(c.get("email") or "").strip().lower()
    # Google renvoie un booléen ; certains anciens jetons une chaîne « true ».
    if not email or c.get("email_verified") not in (True, "true"):
        raise RefusGoogle("courriel_non_verifie")
    return {"email": email[:255], "prenom": str(c.get("given_name") or "")[:120],
            "sub": str(c.get("sub") or "")}
