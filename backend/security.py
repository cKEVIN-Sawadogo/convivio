"""
Securite : hachage des mots de passe, jetons d'authentification,
et garde multi-tenant.

- Mots de passe : werkzeug (PBKDF2) — pas de dependance externe.
- Jetons : itsdangerous (signe + horodate) — fourni avec Flask.
- tenant_required : decorateur qui authentifie le compte ET verifie
  que l'evenement demande lui appartient.
"""

from functools import wraps

from flask import request, jsonify, g
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from werkzeug.security import generate_password_hash, check_password_hash

import config
from db import get_session
from models import Compte, Evenement

_serializer = URLSafeTimedSerializer(config.SECRET_KEY, salt="auth-token")
_reset_serializer = URLSafeTimedSerializer(config.SECRET_KEY, salt="reset-token")
_scanner_serializer = URLSafeTimedSerializer(config.SECRET_KEY, salt="scanner-token")


# --- Mots de passe ---
def hacher_mot_de_passe(mdp: str) -> str:
    return generate_password_hash(mdp)


def verifier_mot_de_passe(mdp: str, mdp_hash: str) -> bool:
    return check_password_hash(mdp_hash, mdp)


# --- Jetons ---
def generer_jeton(compte_id: str, version: int = 0) -> str:
    # "v" = version de jeton du compte (SEC-01) : si le compte incrémente
    # sa version (déconnexion globale, reset mot de passe), les jetons
    # émis avec l'ancienne version deviennent invalides.
    return _serializer.dumps({"compte_id": compte_id, "v": int(version)})


def lire_jeton(jeton: str):
    """Retourne (compte_id, version) ou (None, None) si invalide/expiré.

    Les jetons émis avant SEC-01 (sans champ "v") valent version 0.
    """
    try:
        data = _serializer.loads(jeton, max_age=config.TOKEN_TTL)
        return data.get("compte_id"), int(data.get("v", 0))
    except (BadSignature, SignatureExpired):
        return None, None


def generer_jeton_reset(compte_id: str) -> str:
    return _reset_serializer.dumps({"compte_id": compte_id})


def lire_jeton_reset(jeton: str):
    try:
        data = _reset_serializer.loads(jeton, max_age=config.TOKEN_RESET_TTL)
        return data.get("compte_id")
    except (BadSignature, SignatureExpired):
        return None


# --- Jeton « scanner délégué » : limité à un événement, fonction pointage ---
def generer_jeton_scanner(evenement_id: str) -> str:
    return _scanner_serializer.dumps({"ev": evenement_id})


def lire_jeton_scanner(jeton: str):
    try:
        data = _scanner_serializer.loads(jeton, max_age=config.TOKEN_SCANNER_TTL)
        return data.get("ev")
    except (BadSignature, SignatureExpired):
        return None


def _extraire_jeton():
    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        return auth[7:]
    return None


# --- Decorateurs ---
def auth_required(fn):
    """Authentifie le compte ; place le Compte dans g.compte."""
    @wraps(fn)
    def wrapper(*args, **kwargs):
        jeton = _extraire_jeton()
        compte_id, version = lire_jeton(jeton) if jeton else (None, None)
        if not compte_id:
            return jsonify({"erreur": "Authentification requise"}), 401
        session = get_session()
        compte = session.get(Compte, compte_id)
        if not compte:
            return jsonify({"erreur": "Compte introuvable"}), 401
        # SEC-01 : jeton émis avant une révocation (déconnexion globale,
        # reset mot de passe) -> rejeté, même s'il n'a pas encore expiré.
        if int(version or 0) != int(getattr(compte, "jeton_version", 0) or 0):
            return jsonify({"erreur": "Session expirée, reconnectez-vous"}), 401
        g.compte = compte
        return fn(*args, **kwargs)
    return wrapper


def tenant_required(fn):
    """
    Comme auth_required, et verifie que l'evenement (route param
    <evenement_id>) appartient bien au compte connecte.
    Place l'Evenement dans g.evenement.
    """
    @wraps(fn)
    @auth_required
    def wrapper(*args, **kwargs):
        evenement_id = kwargs.get("evenement_id")
        session = get_session()
        evenement = session.get(Evenement, evenement_id)
        if not evenement or evenement.compte_id != g.compte.id:
            # Meme reponse pour "inexistant" et "pas a moi" : pas de fuite d'info.
            return jsonify({"erreur": "Événement introuvable"}), 404
        g.evenement = evenement
        return fn(*args, **kwargs)
    return wrapper
