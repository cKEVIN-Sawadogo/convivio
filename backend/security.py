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
#
# Hygiène de porte (2026-07-29) : le jeton ne vivait que sur une durée fixe de
# 16 h, sans rapport avec l'événement. Un code de porte qui fuite trois mois
# avant la noce ouvrait donc une session pleine et entière, n'importe quand.
# Désormais le jeton porte aussi une échéance calée sur la fête elle-même :
# il meurt à la fin de la nuit, et pas plus tard.
#
# Depuis la migration 0025, `Evenement.fuseau` permet de caler cette échéance
# sur la nuit LOCALE de la fête plutôt que sur une marge forfaitaire. Sans
# fuseau (événements antérieurs), on garde la marge large d'origine.
#
# On ne borne PAS l'ouverture anticipée : un organisateur teste son matériel
# des semaines avant, et la durée fixe de TOKEN_SCANNER_TTL depuis l'émission
# suffit déjà à tuer un jeton ouvert trop tôt. Mieux vaut un jeton qui vit
# quelques heures de trop qu'un agent bloqué à la porte — règle d'or du
# registre A.
_MARGE_APRES_H = 12   # la fête déborde sur la nuit, jamais sur le lendemain


def _echeance_evenement(date_ceremonie, fuseau=""):
    """Horodatage (epoch) de fin de validité d'après la date de l'événement.

    Retourne None si la date est absente ou illisible : on retombe alors sur
    le comportement historique (durée fixe), jamais sur un refus.
    """
    import fuseaux
    _, fin = fuseaux.fenetre_journee(date_ceremonie, fuseau,
                                     marge_apres_h=_MARGE_APRES_H)
    return fin.timestamp() if fin else None


def generer_jeton_scanner(evenement_id: str, date_ceremonie: str = "",
                          cle_id: str = "", cle_version: int = 0,
                          fuseau: str = "") -> str:
    """Jeton de pointage. `cle_id` est renseigné quand il vient du trousseau.

    Un jeton SANS clé reste parfaitement valide : c'est le chemin du PIN
    historique, et il ne doit jamais cesser de fonctionner (une clé qui tombe
    ne ferme pas la porte).
    """
    charge = {"ev": evenement_id}
    fin = _echeance_evenement(date_ceremonie, fuseau)
    if fin is not None:
        charge["fin"] = int(fin)
    if cle_id:
        charge["cle"] = cle_id
        charge["cv"] = int(cle_version or 0)
    return _scanner_serializer.dumps(charge)


def _charge_jeton_scanner(jeton: str):
    """Contenu vérifié du jeton, ou None. Usage interne."""
    from datetime import datetime, timezone
    try:
        data = _scanner_serializer.loads(jeton, max_age=config.TOKEN_SCANNER_TTL)
    except (BadSignature, SignatureExpired):
        return None
    # Deux bornes cumulatives : la durée depuis l'émission (ci-dessus) ET la
    # fenêtre de l'événement (ci-dessous). La plus courte gagne.
    fin = data.get("fin")
    if fin and datetime.now(timezone.utc).timestamp() > float(fin):
        return None
    return data


def lire_jeton_scanner(jeton: str):
    data = _charge_jeton_scanner(jeton)
    return data.get("ev") if data else None


def lire_cle_scanner(jeton: str):
    """(cle_id, cle_version) porté par le jeton, ou ("", 0) s'il vient d'un PIN."""
    data = _charge_jeton_scanner(jeton)
    if not data:
        return "", 0
    return data.get("cle", ""), int(data.get("cv", 0))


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
        # Console (ADR-006 §2.4) : un compte suspendu ou banni est refusé à
        # CHAQUE requête, pas seulement à la connexion. La suspension change
        # aussi `jeton_version`, mais ce contrôle ne dépend pas de cet oubli
        # possible : c'est le statut qui fait foi.
        if (getattr(compte, "statut", "actif") or "actif") != "actif":
            return jsonify({"erreur": MESSAGE_COMPTE_NON_ACTIF,
                            "code": "compte_non_actif"}), 403
        g.compte = compte
        return fn(*args, **kwargs)
    return wrapper


MESSAGE_COMPTE_NON_ACTIF = ("Ce compte est suspendu. Pour en savoir plus, écrivez à "
                            "contact@conviviotech.com.")


def admin_required(fn):
    """Réservé au rôle « admin » (console de contrôle, ADR-006 §2.4).

    Un compte non admin reçoit 404, pas 403 : la console n'a pas à révéler
    qu'elle existe. Le rôle ne s'accorde que par `python -m console promouvoir`
    sur le serveur — aucune route ne le modifie.
    """
    @wraps(fn)
    @auth_required
    def wrapper(*args, **kwargs):
        if (getattr(g.compte, "role", "client") or "client") != "admin":
            return jsonify({"erreur": "Introuvable"}), 404
        return fn(*args, **kwargs)
    return wrapper


def est_proprietaire(evenement_id):
    """L'appelant est-il le propriétaire de cet événement ? Sans jamais échouer.

    Variante SILENCIEUSE de `tenant_required`, pour les routes PUBLIQUES qui
    doivent servir plus de choses au propriétaire qu'aux invités — la galerie
    en est le cas type : un invité ne voit que les photos publiées, tandis que
    l'organisateur, responsable de traitement, doit pouvoir consulter ce que le
    filtre a écarté pour arbitrer.

    Retourne un booléen et n'interrompt jamais la requête : un jeton absent,
    expiré ou étranger vaut simplement « non », sans 401. Une route publique
    qui répondrait 401 à un invité anonyme serait cassée.
    """
    try:
        jeton = _extraire_jeton()
        if not jeton:
            return False
        compte_id, version = lire_jeton(jeton)
        if not compte_id:
            return False
        session = get_session()
        compte = session.get(Compte, compte_id)
        if not compte:
            return False
        if int(version or 0) != int(getattr(compte, "jeton_version", 0) or 0):
            return False
        # Même règle que auth_required : un compte suspendu n'est plus
        # propriétaire de rien, il redevient un visiteur anonyme.
        if (getattr(compte, "statut", "actif") or "actif") != "actif":
            return False
        evenement = session.get(Evenement, evenement_id)
        return bool(evenement and evenement.compte_id == compte.id)
    except Exception:
        # En cas de doute, on n'accorde rien de plus qu'à un anonyme.
        return False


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
        # Le créateur, ou un co-organisateur qui a ACCEPTÉ (coorganisation.py,
        # lot V2 de la vitrine, 2026-11-23).
        import coorganisation
        role = coorganisation.role(session, evenement, g.compte)
        if not role:
            # Meme reponse pour "inexistant" et "pas a moi" : pas de fuite d'info.
            return jsonify({"erreur": "Événement introuvable"}), 404
        g.evenement = evenement
        g.role_fete = role
        # Les droits de la FORMULE sont ceux du créateur (droits.py) : une
        # agence abonnée co-organisatrice ne débloque rien sans paiement.
        g.proprietaire = g.compte if role == "proprietaire" else session.get(Compte, evenement.compte_id)
        return fn(*args, **kwargs)
    return wrapper


def proprietaire_required(fn):
    """Après tenant_required : réservé au CRÉATEUR de la fête (supprimer,
    payer, gérer les co-organisateurs). Un co-organisateur reçoit 403 — il
    voit la fête, il sait donc qu'elle existe : 404 ne cacherait rien."""
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if getattr(g, "role_fete", None) != "proprietaire":
            return jsonify({"erreur": "Réservé à la personne qui a créé la fête", "code": "proprietaire"}), 403
        return fn(*args, **kwargs)
    return wrapper
