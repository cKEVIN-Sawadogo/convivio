"""
Application Flask multi-tenant (API REST consommee par le front React).

Lancement dev :   python app.py
Production :      gunicorn "app:create_app()" -b 0.0.0.0:$PORT

Toutes les routes de donnees sont protegees par tenant_required, qui
garantit l'isolation entre comptes.
"""

from html import escape as _html_echap  # courriels : toute donnée saisie est échappée
import io as _io
import json
import logging

from PIL import Image

from flask import Flask, request, jsonify, g, send_file
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from werkzeug.middleware.proxy_fix import ProxyFix
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError

import config
from db import engine, get_session, init_db
import journal
from models import (Compte, Evenement, Invite, Arrivee, Paiement, Table,
                    Contribution, PrintOrder, ClePorte, Don, CommandeCarton,
                    LivraisonPro)
import security as sec
import payments
import qr_signing
import storage
import types_evenement
import surprise   # le mode surprise (lot V2 de la vitrine)
import hebergement as _hebergement   # venir de loin (lot V2)
import mailer
import notif_i18n
import pin_porte
import fuseaux
import images_sures
import ambiances as _ambiances


def create_app():
    # Observabilité : Sentry (alertes d'erreurs) — activé seulement si un DSN est fourni.
    if config.SENTRY_DSN:
        try:
            import sentry_sdk
            from sentry_sdk.integrations.flask import FlaskIntegration
            sentry_sdk.init(
                dsn=config.SENTRY_DSN,
                integrations=[FlaskIntegration()],
                environment=config.ENV,
                traces_sample_rate=0.0,   # pas de tracing de perf (gratuit, léger)
                send_default_pii=False,   # ne pas envoyer d'infos personnelles
            )
        except Exception:
            logging.getLogger(__name__).exception("Echec initialisation Sentry")

    app = Flask(__name__)
    # Derriere nginx : recuperer la vraie IP client (X-Forwarded-For) pour
    # que le rate limiting et les logs ne voient pas tous la meme IP proxy.
    #
    # ⚠ Corrigé le 2026-11-08 (ADR-006, lot 2) : en production il y a DEUX
    # relais, Caddy puis nginx. Caddy écrit `X-Forwarded-For: <client>`, nginx
    # y ajoute l'adresse de Caddy : « <client>, <caddy> ». Avec `x_for=1`,
    # ProxyFix prenait la DERNIÈRE valeur — l'adresse de Caddy — pour celle du
    # visiteur. Tous les visiteurs partageaient donc une seule limite de débit,
    # et le journal des connexions aurait affiché la même IP interne pour tout
    # le monde. Le nombre de relais dépend du déploiement : PROXY_RELAIS.
    # Le mettre trop haut serait pire que trop bas : le client pourrait alors
    # choisir son IP en envoyant lui-même un X-Forwarded-For.
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=config.PROXY_RELAIS, x_proto=1, x_host=1)
    # CORS restreint : "*" en dev, domaine(s) du front en prod.
    origins = [o.strip() for o in config.CORS_ORIGINS.split(",")] if config.CORS_ORIGINS != "*" else "*"
    CORS(app, origins=origins)
    # Taille maximale des televersements (photo / import).
    app.config["MAX_CONTENT_LENGTH"] = config.MAX_UPLOAD

    # SECU : un plafond global de 12 Mo protège tous les endpoints publics,
    # mais il rejetterait les fichiers d'un photographe professionnel (un
    # export JPEG de reflex pèse couramment 8 à 20 Mo). Plutôt que de relever
    # le plafond POUR TOUT LE MONDE — ce qui rouvrirait l'abus sur la galerie
    # invités et l'import de fichiers — on l'élargit uniquement sur le chemin
    # de livraison professionnelle, qui est par ailleurs borné en nombre de
    # photos et fermable d'un clic par l'organisateur.
    @app.before_request
    def _plafond_par_chemin():
        if request.path.startswith("/api/livraison/") and request.path.endswith("/photo"):
            request.max_content_length = config.LIVRAISON_MAX_UPLOAD
    # Rate limiting (anti-bruteforce / anti-abus).
    # Si RATE_LIMIT_STORAGE_URI (ex. redis://redis:6379) est défini, les limites
    # sont partagées entre tous les workers ; sinon repli mémoire (par worker).
    limiter = Limiter(
        key_func=get_remote_address, app=app,
        default_limits=[config.RATE_LIMIT_DEFAUT],
        storage_uri=config.RATE_LIMIT_STORAGE_URI or "memory://",
    )
    if config.ENV == "test":
        limiter.enabled = False  # ne pas gêner la suite de tests

    # --- Entrées des routes d'authentification (revue externe, 2026-11-12) ---
    # Défaut signalé : un `email` envoyé en tableau ou en objet atteignait
    # `.strip()` et faisait tomber la route en 500 ; un corps JSON qui est une
    # liste, pareil. Une entrée mal formée doit s'arrêter à la porte, en 400.
    class ChampInvalide(Exception):
        def __init__(self, champ):
            super().__init__(champ)
            self.champ = champ

    def _corps_json():
        d = request.get_json(force=True, silent=True)
        return d if isinstance(d, dict) else {}

    def _texte(data, cle, defaut=""):
        v = data.get(cle)
        if v is None:
            return defaut
        if not isinstance(v, str):
            raise ChampInvalide(cle)
        return v

    @app.errorhandler(ChampInvalide)
    def _champ_invalide(e):
        return jsonify({"erreur": "Requête invalide", "code": "requete_invalide", "champ": e.champ}), 400

    def _cle_courriel():
        """La limite PAR ADRESSE, en plus de celle par IP (revue externe) :
        un réseau partagé (campus, café) ne bloque plus ses voisins, et un
        attaquant réparti sur plusieurs IP ne peut ni bombarder une adresse
        de liens ni essayer mille mots de passe sur un même compte. Elle
        s'applique aussi aux adresses sans compte : elle ne révèle rien."""
        d = request.get_json(force=True, silent=True)
        e = d.get("email") if isinstance(d, dict) else None
        if isinstance(e, str) and e.strip():
            return "courriel:" + e.strip().lower()[:255]
        return "ip:" + (get_remote_address() or "")
    # En production, le schéma est piloté UNIQUEMENT par Alembic (migrations).
    # En dev/test, on crée les tables automatiquement pour simplifier.
    if config.ENV != "production":
        init_db()

    # SEC-05 : en-têtes de sécurité au niveau de l'application elle-même.
    # Caddy les pose déjà en production, mais si l'API est un jour exposée
    # sans lui (autre reverse proxy, debug...), la défense reste en place.
    @app.after_request
    def _entetes_securite(resp):
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        # Les réponses de l'API portent des données privées (page d'un invité,
        # liste des invités, compte) : rien ne doit les garder, ni un
        # navigateur partagé ni un proxy. Signalé par ZAP le 2026-11-23
        # (10015/10049) : elles partaient SANS Cache-Control. Une route qui
        # choisit son cache (image publique, carte, passe) garde le sien.
        if request.path.startswith("/api/"):
            resp.headers.setdefault("Cache-Control", "no-store")
        if config.ENV == "production":
            resp.headers.setdefault("Strict-Transport-Security",
                                    "max-age=31536000; includeSubDomains")
        return resp

    @app.teardown_appcontext
    def _cleanup(exc=None):
        get_session().remove()

    def db():
        return get_session()

    def _charger_json_sur(brut, defaut=None):
        """Une colonne JSON stockée en texte, en tolérant vide et corrompu."""
        try:
            return json.loads(brut) if brut else (defaut if defaut is not None else {})
        except (ValueError, TypeError):
            return defaut if defaut is not None else {}

    # ---------------------------------------------------------------
    # Sante
    # ---------------------------------------------------------------
    @app.get("/api/sante")
    def sante():
        # Sonde de santé pour la surveillance (UptimeRobot, etc.) : vérifie aussi
        # que la base répond. Renvoie 503 si la base est inaccessible, pour
        # déclencher une alerte même quand le serveur web, lui, répond encore.
        from sqlalchemy import text
        try:
            db().execute(text("SELECT 1"))
        except Exception:
            return jsonify({"statut": "degrade", "base": "ko", "env": config.ENV}), 503
        return {"statut": "ok", "base": "ok", "env": config.ENV}

    # ---------------------------------------------------------------
    # Tarifs
    # ---------------------------------------------------------------
    @app.get("/api/tarifs")
    def tarifs_publics():
        """La grille tarifaire, telle que le serveur la facture RÉELLEMENT.

        POURQUOI CETTE ROUTE EXISTE
        ----------------------------
        Les prix vivaient à trois endroits : `config.TARIFS_PAR_DEVISE` (la
        vérité, celle qui débite la carte), un couple de nombres écrits en dur
        dans la page d'accueil, et deux tables dans la page d'événement. Les
        quotas, eux, étaient recopiés en toutes lettres dans les traductions
        des six langues.

        Une grille recopiée ne reste pas synchronisée : elle dérive au premier
        ajustement, et le jour où elle dérive, c'est une page PUBLIQUE qui
        annonce un prix que le serveur ne pratique pas. Ce n'est plus un défaut
        d'affichage, c'est un litige.

        Publique et sans authentification : on décide d'un prix AVANT d'avoir
        un compte. Aucune donnée personnelle n'y transite, et rien ici n'est
        secret — c'est déjà écrit sur la page d'accueil.
        """
        devises = sorted(config.TARIFS_PAR_DEVISE.keys())
        return jsonify({
            "devise_defaut": config.DEVISE,
            "devises": devises,
            # Ordre volontaire : c'est celui de lecture d'une grille de prix,
            # et le client n'a pas à le reconstituer.
            "plans": [
                {
                    "id": plan,
                    "quota": config.QUOTAS[plan],
                    "prix": {d: config.tarif(plan, d) for d in devises},
                }
                for plan in config.FORMULES
            ],
        })

    # ---------------------------------------------------------------
    # Authentification
    # ---------------------------------------------------------------
    @app.post("/api/auth/inscription")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def inscription():
        data = _corps_json()
        email = _texte(data, "email").strip().lower()
        mdp = _texte(data, "mot_de_passe")
        if not email or len(mdp) < 8:
            return jsonify({"erreur": "Une adresse e-mail valide et un mot de passe d'au moins 8 caractères sont requis"}), 400
        # Les mots de passe les plus employés (audit de sécurité F1).
        import mots_de_passe
        refus = mots_de_passe.motif(mdp, email)
        if refus:
            return jsonify({"erreur": mots_de_passe.MESSAGES[refus], "champ": "mot_de_passe"}), 400
        s = db()
        if s.scalar(select(Compte).where(Compte.email == email)):
            return jsonify({"erreur": "Un compte existe déjà avec cette adresse e-mail"}), 409
        compte = Compte(
            email=email,
            mot_de_passe_hash=sec.hacher_mot_de_passe(mdp),
            nom=_texte(data, "nom")[:255],
            type=_texte(data, "type", "particulier")[:20] or "particulier",
        )
        s.add(compte)
        s.commit()
        # « À ton tour » : si le filleul arrive avec un cadeau, on le rattache
        # ici mais on ne le CONSOMME pas — il se pose sur son premier
        # événement (dons.appliquer). Quelqu'un qui s'inscrit sans jamais
        # organiser n'a rien coûté, et le chiffre d'attribution ne doit
        # compter que les vraies fêtes.
        if _texte(data, "don"):
            import dons
            dons.reclamer(s, _texte(data, "don"), compte)
        journal.noter(s, "inscription", compte)
        return jsonify({"jeton": sec.generer_jeton(compte.id, compte.jeton_version),
                        "compte": compte.to_dict()}), 201

    @app.post("/api/auth/connexion")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    # Verrou par compte (revue externe) : seuls les ÉCHECS comptent ; au-delà,
    # l'adresse est refusée un moment, même avec le bon mot de passe. Le lien
    # par courriel reste ouvert : l'attaquant ne peut pas enfermer dehors le
    # vrai titulaire.
    @limiter.limit(lambda: config.RATE_LIMIT_ECHECS_COMPTE, key_func=_cle_courriel,
                   deduct_when=lambda r: r.status_code == 401)
    def connexion():
        data = _corps_json()
        email = _texte(data, "email").strip().lower()
        mdp = _texte(data, "mot_de_passe")
        s = db()
        compte = s.scalar(select(Compte).where(Compte.email == email))
        if not compte or not sec.verifier_mot_de_passe(mdp, compte.mot_de_passe_hash):
            # L'adresse tentée est notée même si aucun compte ne la porte : une
            # rafale d'échecs sur des adresses inventées, c'est le signe d'un
            # robot qui essaie des listes volées ailleurs.
            journal.noter(s, "connexion_echec", compte, email=email[:255])
            return jsonify({"erreur": "Identifiants invalides"}), 401
        # Le statut est vérifié APRÈS le mot de passe : sinon le formulaire
        # dirait à n'importe qui qu'une adresse appartient à un compte suspendu.
        if (compte.statut or "actif") != "actif":
            journal.noter(s, "connexion_refusee", compte)
            return jsonify({"erreur": sec.MESSAGE_COMPTE_NON_ACTIF,
                            "code": "compte_non_actif"}), 403
        journal.noter(s, "connexion", compte)
        return jsonify({"jeton": sec.generer_jeton(compte.id, compte.jeton_version),
                        "compte": compte.to_dict()})

    @app.post("/api/auth/mot-de-passe-oublie")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    @limiter.limit(lambda: config.RATE_LIMIT_PAR_COURRIEL, key_func=_cle_courriel)
    def mot_de_passe_oublie():
        data = _corps_json()
        email = _texte(data, "email").strip().lower()
        s = db()
        compte = s.scalar(select(Compte).where(Compte.email == email)) if email else None
        # On répond toujours pareil pour ne pas révéler si le compte existe.
        if compte:
            journal.noter(s, "mdp_oublie", compte)
            jeton = sec.generer_jeton_reset(compte.id)
            lien = f"{config.PUBLIC_BASE_URL}/reinitialiser?token={jeton}"
            corps = ("Bonjour,\n\nVous avez demandé à réinitialiser votre mot de passe.\n"
                     f"Ouvrez ce lien (valable 1 h) :\n{lien}\n\n"
                     "Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.")
            html = mailer.gabarit_html(
                "Réinitialisation de votre mot de passe",
                ["Bonjour,",
                 "Vous avez demandé à réinitialiser votre mot de passe Convivio. "
                 "Cliquez sur le bouton ci-dessous pour en choisir un nouveau."],
                bouton=("Réinitialiser mon mot de passe", lien),
                pied="Ce lien est valable 1 heure. Si vous n'êtes pas à l'origine de cette "
                     "demande, ignorez simplement cet e-mail — votre mot de passe reste inchangé.")
            try:
                mailer.get_mailer().envoyer(
                    compte.email, "Réinitialisation de votre mot de passe", corps, html=html)
            except Exception:
                app.logger.exception("Echec envoi e-mail de réinitialisation")
        return jsonify({"ok": True})

    @app.post("/api/auth/reinitialiser")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def reinitialiser():
        data = _corps_json()
        jeton = _texte(data, "token")
        mdp = _texte(data, "mot_de_passe")
        import mots_de_passe   # audit de sécurité F1
        refus = mots_de_passe.motif(mdp)
        if refus:
            return jsonify({"erreur": mots_de_passe.MESSAGES[refus]}), 400
        compte_id = sec.lire_jeton_reset(jeton)
        if not compte_id:
            return jsonify({"erreur": "Lien invalide ou expiré"}), 400
        s = db()
        compte = s.get(Compte, compte_id)
        if not compte:
            return jsonify({"erreur": "Compte introuvable"}), 404
        compte.mot_de_passe_hash = sec.hacher_mot_de_passe(mdp)
        # SEC-01 : un reset de mot de passe révoque toutes les sessions
        # existantes (si le mot de passe a fuité, le voleur est déconnecté).
        compte.jeton_version = (compte.jeton_version or 0) + 1
        s.commit()
        journal.noter(s, "mdp_reinitialise", compte)
        return jsonify({"ok": True})

    # --- Connexion par lien (refonte, ADR-007 1·c ; liens_connexion.py) ---
    @app.post("/api/auth/lien")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    @limiter.limit(lambda: config.RATE_LIMIT_PAR_COURRIEL, key_func=_cle_courriel)
    def demander_lien():
        """Envoie un lien de connexion. Avec `creer`, ouvre le compte s'il n'existe pas.

        La réponse est la MÊME qu'un compte existe ou non : sinon ce formulaire
        dirait à n'importe qui quelles adresses sont clientes de Convivio.
        """
        import re
        import secrets as _secrets
        import liens_connexion
        import valeurs
        data = _corps_json()
        email = _texte(data, "email").strip().lower()
        if len(email) > 255 or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
            return jsonify({"erreur": "Adresse courriel invalide", "code": "courriel_invalide",
                            "champ": "email"}), 400
        langue = (_texte(data, "langue") or "fr")[:5]
        prenom = _texte(data, "prenom").strip()[:120]
        suite = _texte(data, "suite")
        don = _texte(data, "don")
        # Rideau baissé (Caddyfile, `@rideau_api`) : personne ne crée de compte
        # sur un site fermé. Caddy ferme `/api/auth/inscription` à lui seul,
        # mais ne lit pas le corps JSON, donc pas `creer` : il pose l'en-tête
        # (après avoir effacé celui d'un client) et c'est ici qu'on refuse.
        # Défaut trouvé le 2026-11-13 : la création par lien de la refonte
        # restait ouverte, rideau baissé. Le refus vaut que le compte existe
        # ou non (sinon un 503 dirait quelles adresses sont clientes) ; la
        # simple connexion d'un compte existant, elle, reste ouverte.
        if data.get("creer") and request.headers.get("X-Convivio-Rideau") == "1":
            return jsonify({"erreur": "Inscriptions fermées pendant la refonte. Elles rouvrent très bientôt.",
                            "code": "inscriptions_fermees"}), 503
        s = db()
        compte = s.scalar(select(Compte).where(Compte.email == email))
        if not compte and data.get("creer"):
            # Un compte né d'un lien n'a pas de mot de passe : on pose
            # l'empreinte d'un secret aléatoire, jeté aussitôt. Personne ne
            # peut la deviner, et « mot de passe oublié » permet d'en choisir un.
            compte = Compte(email=email, mot_de_passe_hash=sec.hacher_mot_de_passe(_secrets.token_urlsafe(32)),
                            prenom=prenom, langue=langue)
            s.add(compte)
            s.commit()
            journal.noter(s, "inscription", compte, details={"par": "lien"})
            # « À ton tour » : comme à l'inscription par mot de passe, le
            # cadeau se rattache sans se consommer (dons.reclamer). Oublié
            # quand la connexion par lien est arrivée ; corrigé le 2026-11-12.
            if don:
                import dons
                dons.reclamer(s, don, compte)
        if compte and (compte.statut or "actif") == "actif":
            if not liens_connexion.envoyer(s, compte, langue=langue, suite=suite,
                                           ip=request.remote_addr or ""):
                app.logger.error("Echec envoi du lien de connexion")
            journal.noter(s, "lien_connexion_envoye", compte)
        elif compte:
            # Compte suspendu ou banni : aucun lien, et la même réponse.
            journal.noter(s, "connexion_refusee", compte, details={"par": "lien"})
        return jsonify({"ok": True, "minutes": valeurs.lien_connexion_minutes()})

    @app.post("/api/auth/lien/verifier")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def verifier_lien():
        import liens_connexion
        data = _corps_json()
        s = db()
        compte, raison = liens_connexion.consommer(s, _texte(data, "jeton").strip())
        if not compte:
            journal.noter(s, "lien_connexion_refuse", None, details={"raison": raison})
            return jsonify({"erreur": "Ce lien n'est plus valable", "code": "lien_expire", "raison": raison}), 410
        if (compte.statut or "actif") != "actif":
            journal.noter(s, "connexion_refusee", compte, details={"par": "lien"})
            return jsonify({"erreur": sec.MESSAGE_COMPTE_NON_ACTIF, "code": "compte_non_actif"}), 403
        journal.noter(s, "connexion", compte, details={"par": "lien"})
        return jsonify({"jeton": sec.generer_jeton(compte.id, compte.jeton_version),
                        "compte": compte.to_dict()})

    # --- Se connecter avec Google (connexion_google.py, 2026-11-13) ---
    @app.get("/api/auth/fournisseurs")
    def fournisseurs_connexion():
        """Les boutons de connexion à montrer : seulement ce qui est configuré."""
        import connexion_google
        return jsonify({"google": connexion_google.actif()})

    @app.get("/api/auth/google/debut")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def google_debut():
        from flask import redirect
        import connexion_google
        if not connexion_google.actif():
            return redirect("/connexion?erreur=google", 302)
        adresse, cookie = connexion_google.debut(
            suite=request.args.get("suite", ""), langue=request.args.get("langue", "fr"),
            don=request.args.get("don", ""))
        r = redirect(adresse, 302)
        # SameSite=Lax : le retour de Google est une navigation de premier
        # niveau, le cookie l'accompagne ; une requête tierce cachée, non.
        r.set_cookie(connexion_google.COOKIE, cookie, max_age=connexion_google.DUREE,
                     path=connexion_google.CHEMIN_COOKIE, httponly=True,
                     secure=config.ENV == "production", samesite="Lax")
        r.headers["Cache-Control"] = "no-store"
        return r

    @app.get("/api/auth/google/retour")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def google_retour():
        from flask import redirect
        from urllib.parse import quote
        import connexion_google
        import liens_connexion
        import secrets as _secrets

        def vers(chemin):
            r = redirect(chemin, 302)
            # Le cookie ne sert qu'une fois, réussite ou échec.
            r.delete_cookie(connexion_google.COOKIE, path=connexion_google.CHEMIN_COOKIE)
            r.headers["Cache-Control"] = "no-store"
            return r

        s = db()
        if request.args.get("error"):
            # La personne a fermé la fenêtre de Google, ou refusé : rien à dire.
            return vers("/connexion")
        try:
            if not connexion_google.actif():
                raise connexion_google.RefusGoogle("non_configure")
            memo = connexion_google.lire_cookie(request.cookies.get(connexion_google.COOKIE))
            qui = connexion_google.identite(request.args.get("code", ""), request.args.get("state", ""), memo)
        except connexion_google.RefusGoogle as refus:
            journal.noter(s, "connexion_google_refusee", None, details={"raison": refus.raison})
            code = "google_courriel" if refus.raison == "courriel_non_verifie" else "google"
            return vers(f"/connexion?erreur={code}")
        compte = s.scalar(select(Compte).where(Compte.email == qui["email"]))
        if not compte:
            # Même règle que le lien par courriel : rideau baissé, aucune
            # création (Caddy pose l'en-tête, voir demander_lien).
            if request.headers.get("X-Convivio-Rideau") == "1":
                return vers("/connexion?erreur=inscriptions_fermees")
            compte = Compte(email=qui["email"], prenom=qui["prenom"], langue=memo.get("l") or "fr",
                            mot_de_passe_hash=sec.hacher_mot_de_passe(_secrets.token_urlsafe(32)))
            s.add(compte)
            s.commit()
            journal.noter(s, "inscription", compte, details={"par": "google"})
            if memo.get("d"):
                import dons
                dons.reclamer(s, memo["d"], compte)
        if (compte.statut or "actif") != "actif":
            journal.noter(s, "connexion_refusee", compte, details={"par": "google"})
            return vers("/connexion?erreur=compte_non_actif")
        jeton = liens_connexion.creer(s, compte, ip=request.remote_addr or "")
        journal.noter(s, "connexion_google", compte)
        suite = memo.get("s") or ""
        if not (suite.startswith("/") and not suite.startswith("//") and "\\" not in suite):
            suite = ""  # jamais de redirection ouverte (même règle que le courriel)
        return vers(f"/connexion/lien?jeton={jeton}" + (f"&suite={quote(suite)}" if suite else ""))

    @app.post("/api/auth/deconnexion-globale")
    @sec.auth_required
    def deconnexion_globale():
        """Révoque tous les jetons du compte (tous appareils) — SEC-01.

        Renvoie un jeton neuf pour que l'appareil courant reste connecté.
        """
        s = db()
        g.compte.jeton_version = (g.compte.jeton_version or 0) + 1
        s.commit()
        journal.noter(s, "deconnexion_globale", g.compte)
        return jsonify({"ok": True,
                        "jeton": sec.generer_jeton(g.compte.id, g.compte.jeton_version)})

    # ---------------------------------------------------------------
    # Compte : droits RGPD / loi 25 (export et suppression des données)
    # ---------------------------------------------------------------
    @app.get("/api/compte/export")
    @sec.auth_required
    def exporter_compte():
        """Export complet des données personnelles du compte (portabilité)."""
        s = db()
        compte = g.compte
        evs = s.scalars(select(Evenement).where(Evenement.compte_id == compte.id)).all()
        donnees = {"compte": compte.to_dict(), "evenements": []}
        for ev in evs:
            invs = s.scalars(select(Invite).where(Invite.evenement_id == ev.id)).all()
            tables = s.scalars(select(Table).where(Table.evenement_id == ev.id)).all()
            paiements = s.scalars(select(Paiement).where(Paiement.evenement_id == ev.id)).all()
            contribs = s.scalars(select(Contribution).where(Contribution.evenement_id == ev.id)).all()
            donnees["evenements"].append({
                **ev.to_dict(),
                "invites": [i.to_dict() for i in invs],
                "tables": [t.to_dict() for t in tables],
                "paiements": [p.to_dict() for p in paiements],
                "contributions": [c.to_dict(public=False) for c in contribs],
            })
        resp = jsonify(donnees)
        resp.headers["Content-Disposition"] = "attachment; filename=convivio-mes-donnees.json"
        return resp

    @app.patch("/api/compte/email")
    @sec.auth_required
    def changer_email():
        """Change l'adresse e-mail du compte (confirmée par le mot de passe)."""
        data = request.get_json(force=True, silent=True) or {}
        nouvel = (data.get("email") or "").strip().lower()
        mdp = data.get("mot_de_passe") or ""
        if "@" not in nouvel or "." not in nouvel:
            return jsonify({"erreur": "Adresse e-mail invalide"}), 400
        if not sec.verifier_mot_de_passe(mdp, g.compte.mot_de_passe_hash):
            return jsonify({"erreur": "Mot de passe incorrect"}), 403
        s = db()
        if s.scalar(select(Compte).where(Compte.email == nouvel, Compte.id != g.compte.id)):
            return jsonify({"erreur": "Cette adresse est déjà utilisée"}), 409
        g.compte.email = nouvel
        s.commit()
        return jsonify(g.compte.to_dict())

    @app.get("/api/compte")
    @sec.auth_required
    def voir_compte():
        return jsonify(g.compte.to_dict())

    @app.post("/api/abonnement/souscrire")
    @sec.auth_required
    def souscrire():
        """Démarre un abonnement Agence (Stripe Checkout récurrent)."""
        data = request.get_json(force=True, silent=True) or {}
        periode = data.get("periode", "mois")
        if not config.STRIPE_SECRET_KEY:
            return jsonify({"erreur": "Abonnement indisponible (paiement non configuré)"}), 503
        price = config.STRIPE_PRICE_AN if periode == "an" else config.STRIPE_PRICE_MOIS
        if not price:
            return jsonify({"erreur": "Tarif d'abonnement non configuré"}), 503
        try:
            init = payments.StripeProvider().creer_abonnement(
                price, g.compte.id, f"{config.PUBLIC_BASE_URL}/compte")
        except Exception as e:
            app.logger.exception("Echec création abonnement")
            return jsonify({"erreur": f"Abonnement impossible : {e}"}), 502
        return jsonify({"url_paiement": init["url"]})

    @app.patch("/api/compte")
    @sec.auth_required
    def modifier_compte():
        """Prénom, nom, langue de l'interface (refonte, phase 5, maquette Compte)."""
        data = request.get_json(force=True, silent=True) or {}
        if "prenom" in data:
            g.compte.prenom = str(data["prenom"] or "").strip()[:120]
        if "nom" in data:
            g.compte.nom = str(data["nom"] or "").strip()[:120]
        if "langue" in data:
            langue = str(data["langue"] or "").strip().lower()[:5]
            if langue and langue not in ("fr", "en", "es", "pt", "ar", "zh"):
                return jsonify({"erreur": "Langue inconnue"}), 400
            g.compte.langue = langue
        # La facture au nom de l'entreprise (lot V1, facture.py).
        if "facturation_nom" in data:
            g.compte.facturation_nom = str(data["facturation_nom"] or "").strip()[:160]
        if "facturation_adresse" in data:
            g.compte.facturation_adresse = str(data["facturation_adresse"] or "").strip()[:400]
        db().commit()
        return jsonify(g.compte.to_dict())

    def _paiements_du_compte(s):
        """Les paiements RÉUSSIS des fêtes de ce compte, les plus récents d'abord."""
        return s.execute(
            select(Paiement, Evenement).join(Evenement, Evenement.id == Paiement.evenement_id)
            .where(Evenement.compte_id == g.compte.id, Paiement.statut == "reussi")
            .order_by(Paiement.cree_le.desc())).all()

    @app.get("/api/compte/factures")
    @sec.auth_required
    def mes_factures():
        import facture
        from mes_fetes import titre_affiche
        return jsonify([{"id": p.id, "numero": facture.numero(p), "date": p.cree_le.date().isoformat() if p.cree_le else "",
                         "montant": float(p.montant or 0), "devise": p.devise, "plan": p.plan,
                         "fete": titre_affiche(ev) or ""}
                        for p, ev in _paiements_du_compte(db())])

    @app.get("/api/compte/factures/<paiement_id>.pdf")
    @sec.auth_required
    def ma_facture(paiement_id):
        """Registre A : la facture d'un paiement réussi d'UNE de ses fêtes ;
        celle d'un autre compte n'existe pas pour lui (404, pas 403)."""
        import facture
        from flask import Response
        from mes_fetes import titre_affiche
        trouve = [(p, ev) for p, ev in _paiements_du_compte(db()) if p.id == paiement_id]
        if not trouve:
            return jsonify({"erreur": "Facture introuvable"}), 404
        p, ev = trouve[0]
        try:
            c = facture.contenu(p, ev, g.compte, titre_affiche(ev), g.compte.langue or ev.langue or "fr")
        except facture.FactureIndisponible:
            return jsonify({"erreur": "Facture indisponible"}), 404
        return Response(facture.fabriquer(c), mimetype="application/pdf", headers={
            "Content-Disposition": f'attachment; filename="facture-{c["numero"]}.pdf"',
            "Cache-Control": "no-store"})

    # La suppression du compte se confirme par un lien envoyé au courriel du
    # compte (refonte, phase 5). Depuis la connexion par lien (phase 1), un
    # compte n'a souvent AUCUN mot de passe connu : l'ancienne confirmation
    # par mot de passe le laissait sans moyen de partir. Le lien prouve
    # l'accès à la boîte ; la session prouve qu'on est bien connecté.
    _SEL_SUPPRESSION = "suppression-compte"

    @app.post("/api/compte/suppression")
    @sec.auth_required
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def demander_suppression_compte():
        from itsdangerous import URLSafeTimedSerializer
        jeton = URLSafeTimedSerializer(config.SECRET_KEY, salt=_SEL_SUPPRESSION).dumps(g.compte.id)
        lien = f"{config.PUBLIC_BASE_URL}/compte?supprimer={jeton}"
        sujet = "Convivio : confirmer la suppression de votre compte"
        paragraphes = ["Vous avez demandé la suppression de votre compte Convivio et de toutes vos fêtes.",
                       "Si c'est bien vous, ouvrez ce lien dans les 30 minutes, depuis la session où vous êtes connecté. Sinon, ignorez ce courriel : rien ne sera supprimé."]
        html = mailer.gabarit_html(sujet, paragraphes, bouton=("Confirmer la suppression", lien))
        try:
            mailer.get_mailer().envoyer(g.compte.email, sujet, (chr(10) * 2).join(paragraphes + [lien]), html=html)
        except Exception:
            app.logger.exception("Echec envoi du lien de suppression")
            return jsonify({"erreur": "Le courriel n'a pas pu partir. Réessayez."}), 502
        return jsonify({"ok": True})

    @app.delete("/api/compte")
    @sec.auth_required
    def supprimer_compte():
        """Supprime définitivement le compte et toutes ses données (droit à l'effacement).
        Confirmation : le mot de passe, OU le jeton du lien envoyé par courriel."""
        data = request.get_json(force=True, silent=True) or {}
        mdp = data.get("mot_de_passe") or ""
        jeton = str(data.get("jeton") or "")
        confirme = bool(mdp) and sec.verifier_mot_de_passe(mdp, g.compte.mot_de_passe_hash)
        if not confirme and jeton:
            from itsdangerous import BadSignature, URLSafeTimedSerializer
            try:
                confirme = URLSafeTimedSerializer(config.SECRET_KEY, salt=_SEL_SUPPRESSION).loads(jeton, max_age=30 * 60) == g.compte.id
            except BadSignature:
                confirme = False
        if not confirme:
            return jsonify({"erreur": "Confirmation invalide ou expirée"}), 403
        s = db()
        evs = s.scalars(select(Evenement).where(Evenement.compte_id == g.compte.id)).all()
        # Nettoie les fichiers stockés (invitations, photos, galerie) de chaque événement.
        for ev in evs:
            try:
                storage.get_storage().delete_prefix(f"{ev.id}/")
            except Exception:
                app.logger.exception("Echec nettoyage stockage à la suppression du compte")
        # Le journal de ce compte part avec lui (droit à l'effacement) : il
        # n'a pas de clé étrangère, c'est donc écrit ici (models.EntreeJournal).
        # Phase 9 : un compte d'artisan emporte ses pièces (fichiers chiffrés
        # compris) — la cascade de la base ne touche pas au stockage.
        import artisans as _artisans
        _art = _artisans.de_compte(s, g.compte)
        if _art:
            _artisans.supprimer_pieces(s, _art, storage.get_storage())
        from models import EntreeJournal
        s.query(EntreeJournal).filter(EntreeJournal.compte_id == g.compte.id).delete()
        s.delete(g.compte)  # cascade ORM -> événements -> invités/tables/paiements/contributions
        s.commit()
        return jsonify({"ok": True})

    # ---------------------------------------------------------------
    # Evenements (rattaches au compte connecte)
    # ---------------------------------------------------------------
    @app.get("/api/evenements")
    @sec.auth_required
    def lister_evenements():
        s = db()
        evs = s.scalars(select(Evenement).where(Evenement.compte_id == g.compte.id)).all()
        return jsonify([e.to_dict() for e in evs])

    @app.post("/api/evenements")
    @sec.auth_required
    def creer_evenement():
        data = request.get_json(force=True, silent=True) or {}
        # Refonte (phase 3) : un genre de fête (fiançailles, hommage…) repose
        # sur un type de base et apporte sa phrase d'invitation (genres.py).
        import genres as _genres
        import porte as _porte
        type_ev, genre_ev = _genres.resoudre(data.get("type", "mariage"), data.get("genre"))
        dsg = types_evenement.design(type_ev)
        ev = Evenement(
            compte_id=g.compte.id,
            type=type_ev,
            titre=data.get("titre", ""),
            sous_titre=data.get("sous_titre", ""),
            nom_marie=data.get("nom_marie", ""),
            nom_mariee=data.get("nom_mariee", ""),
            date_ceremonie=data.get("date_ceremonie", ""),
            heure_ceremonie=data.get("heure_ceremonie", ""),
            lieu_ceremonie=data.get("lieu_ceremonie", ""),
            heure_reception=data.get("heure_reception", ""),
            lieu_reception=data.get("lieu_reception", ""),
            theme_id=data.get("theme_id") or dsg["theme"],
            langue=(data.get("langue") or "fr"),
            genre=genre_ev,
            ville=(data.get("ville") or "").strip()[:120],
            texte_intro=(data.get("texte_intro") or _genres.phrase(genre_ev, (data.get("langue") or "fr")[:2])),
            # Le navigateur connaît le fuseau de l'organisateur : on le prend
            # plutôt que de le deviner. Refusé s'il n'est pas un nom IANA
            # valide — mieux vaut vide qu'approximatif (fuseaux.py).
            fuseau=fuseaux.normaliser(data.get("fuseau")),
            couleur_primaire=data.get("couleur_primaire") or dsg["primaire"],
            couleur_secondaire=data.get("couleur_secondaire") or dsg["secondaire"],
            # Le vrai correctif de l'hygiène de porte : on ne donne JAMAIS la
            # valeur d'usine. Plutôt que d'espérer que l'organisateur remplace
            # `0000`, il reçoit d'emblée un code tiré au sort (pin_porte.py).
            pin_orga=(data.get("pin_orga") or pin_porte.generer()),
            # ADR-009 : la règle de la porte, choisie à la création. Une
            # valeur inconnue retombe sur « avertir » (porte.regle_valide).
            porte_sans_oui=_porte.regle_valide(data.get("porte_sans_oui")),
            devise=(data.get("devise") or config.DEVISE).upper(),
            cle_hmac=config.cle_hmac_nouvelle(),  # cle UNIQUE par evenement
            plan="gratuit",
            quota_invites=config.TARIFS["gratuit"]["quota_invites"],
        )
        s = db()
        s.add(ev)
        s.commit()
        # Le cadeau des mariés se pose sur le PREMIER événement du filleul.
        import dons
        dons.appliquer(s, g.compte, ev)
        return jsonify(ev.to_dict(avec_secrets=True)), 201

    @app.get("/api/evenements/<evenement_id>")
    @sec.tenant_required
    def voir_evenement(evenement_id):
        # `mon_role` : l'écran cache ce que le serveur refuserait (supprimer,
        # payer, la cagnotte) à un co-organisateur.
        return jsonify({**g.evenement.to_dict(avec_secrets=True), "mon_role": g.role_fete})

    # --- Les co-organisateurs (lot V2 de la vitrine ; coorganisation.py) ---
    @app.get("/api/evenements/<evenement_id>/coorganisateurs")
    @sec.tenant_required
    def coorganisateurs_lister(evenement_id):
        import coorganisation
        return jsonify({"mon_role": g.role_fete, "coorganisateurs": coorganisation.lister(db(), g.evenement)})

    @app.post("/api/evenements/<evenement_id>/coorganisateurs")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    @sec.tenant_required
    @sec.proprietaire_required
    def coorganisateurs_inviter(evenement_id):
        import coorganisation
        from html import escape
        from mes_fetes import titre_affiche
        s = db()
        try:
            c = coorganisation.inviter(s, g.evenement, g.compte, (request.get_json(silent=True) or {}).get("courriel"))
        except coorganisation.CoorgErreur as e:
            return jsonify({"erreur": str(e), "champ": "courriel"}), e.statut
        lien = f"{config.PUBLIC_BASE_URL}/rejoindre/{coorganisation.jeton(c)}"
        titre = titre_affiche(g.evenement) or "Convivio"
        qui = f"{g.compte.prenom or ''} {g.compte.nom or ''}".strip() or g.compte.email
        sujet = f"{qui} vous invite à organiser {titre}"
        para = [f"{qui} vous invite à organiser {titre} avec lui ou elle sur Convivio.",
                f"Ouvrez ce lien, connecté avec cette adresse ({c.courriel}). Il est valable 14 jours."]
        try:
            mailer.get_mailer().envoyer(c.courriel, sujet, "\n\n".join(para + [lien]),
                                        html=mailer.gabarit_html(escape(sujet), [escape(p) for p in para], bouton=("Rejoindre la fête", lien)))
        except Exception:
            app.logger.exception("Échec de l'envoi de l'invitation de co-organisateur")
        journal.noter(s, "coorganisateur_invite", g.compte, commit=False, details={"evenement": g.evenement.id})
        s.commit()
        return jsonify({"coorganisateurs": coorganisation.lister(s, g.evenement)}), 201

    @app.delete("/api/evenements/<evenement_id>/coorganisateurs/<cid>")
    @sec.tenant_required
    def coorganisateurs_retirer(evenement_id, cid):
        """Le créateur retire qui il veut ; un co-organisateur peut se retirer
        lui-même, jamais un autre."""
        import coorganisation
        from models import CoOrganisateur
        s = db()
        c = s.get(CoOrganisateur, cid)
        lui_meme = c is not None and c.compte_id == g.compte.id
        if g.role_fete != "proprietaire" and not lui_meme:
            return jsonify({"erreur": "Réservé à la personne qui a créé la fête", "code": "proprietaire"}), 403
        try:
            coorganisation.retirer(s, g.evenement, cid)
        except coorganisation.CoorgErreur as e:
            return jsonify({"erreur": str(e)}), e.statut
        journal.noter(s, "coorganisateur_retire", g.compte, commit=False, details={"evenement": g.evenement.id})
        s.commit()
        return jsonify({"coorganisateurs": coorganisation.lister(s, g.evenement)})

    @app.post("/api/coorganisation/accepter")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    @sec.auth_required
    def coorganisation_accepter():
        import coorganisation
        s = db()
        try:
            c = coorganisation.accepter(s, (request.get_json(silent=True) or {}).get("jeton"), g.compte)
        except coorganisation.CoorgErreur as e:
            return jsonify({"erreur": str(e)}), e.statut
        journal.noter(s, "coorganisateur_accepte", g.compte, commit=False, details={"evenement": c.evenement_id})
        s.commit()
        return jsonify({"evenement_id": c.evenement_id})

    # --- Refonte, phase 3 : moments, qui est convié à quoi, Mes fêtes ---
    @app.get("/api/evenements/<evenement_id>/moments")
    @sec.tenant_required
    def lister_moments(evenement_id):
        import moments as _moments
        return jsonify({"moments": _moments.lister(db(), evenement_id)})

    @app.put("/api/evenements/<evenement_id>/moments")
    @sec.tenant_required
    def remplacer_moments(evenement_id):
        import moments as _moments
        data = request.get_json(force=True, silent=True) or {}
        try:
            liste = _moments.normaliser(data.get("moments"))
        except _moments.MomentInvalide as e:
            return jsonify({"erreur": str(e), "champ": "moments"}), 400
        if len({m.get("date") for m in liste if m.get("date")}) > 1:
            refus = _exiger("plusieurs_jours")
            if refus:
                return refus
        import mises_a_jour as _maj
        infos_avant = _maj.instantane(g.evenement, _moments.lister(db(), g.evenement.id))
        sortie = _moments.remplacer(db(), g.evenement, liste)
        change = _maj.noter_modification(g.evenement, infos_avant,
                                         _maj.instantane(g.evenement, _moments.lister(db(), g.evenement.id)))
        db().commit()
        if change:
            # Les invités abonnés l'apprennent sur leur téléphone (ADR-012).
            import notifications as _notif
            _notif.prevenir_invites(db(), g.evenement, "changement", cle=g.evenement.infos_changees_le.isoformat())
        return jsonify({"moments": sortie})

    @app.post("/api/evenements/<evenement_id>/envoi/courriels")
    @sec.tenant_required
    @limiter.limit("30 per minute")
    def envoyer_courriels(evenement_id):
        """Un lot d'invitations par courriel (envoi_courriel.py). La page
        enchaîne les appels tant qu'il en reste. Le quota de la formule
        s'applique : on n'envoie pas plus d'invitations que la formule n'en
        couvre."""
        import envoi_courriel
        s = db()
        if not _liste_couverte(s, g.evenement):
            return jsonify({"erreur": "Votre liste dépasse le nombre d'invités de votre formule.",
                            "code": "quota", "quota": g.evenement.quota_invites}), 402
        return jsonify(envoi_courriel.envoyer_lot(s, g.evenement))

    # --- Les notifications du téléphone (ADR-011 ; notifications.py) ------
    @app.get("/api/push/cle")
    def push_cle():
        import notifications as _notif
        return jsonify({"actif": _notif.actif(), "cle": _notif.cle_publique()})

    @app.post("/api/push/abonnements")
    @sec.auth_required
    @limiter.limit("30 per hour")
    def push_abonner():
        import notifications as _notif
        if not _notif.actif():
            return jsonify({"erreur": "Les notifications ne sont pas encore disponibles."}), 503
        d = request.get_json(force=True, silent=True) or {}
        cles = d.get("keys") if isinstance(d.get("keys"), dict) else {}
        s = db()
        try:
            _notif.abonner(s, g.compte, d.get("endpoint"), cles.get("p256dh"), cles.get("auth"))
        except ValueError as e:
            s.rollback()
            return jsonify({"erreur": str(e) if "navigateur" in str(e) else "Abonnement invalide."}), 400
        s.commit()
        return jsonify({"ok": True}), 201

    @app.delete("/api/push/abonnements")
    @sec.auth_required
    def push_desabonner():
        import notifications as _notif
        s = db()
        retire = _notif.desabonner(s, g.compte, (request.get_json(force=True, silent=True) or {}).get("endpoint"))
        s.commit()
        return jsonify({"retire": retire})

    @app.post("/api/push/essai")
    @sec.auth_required
    @limiter.limit("10 per hour")
    def push_essai():
        import notifications as _notif
        return jsonify({"appareils": _notif.essai(db(), g.compte)})

    @app.post("/api/push/action")
    @limiter.limit("60 per minute")
    def push_action():
        """Les boutons de la notification (service worker, sans session) :
        le jeton signé fait foi, et l'accès à la fête est revérifié."""
        import notifications as _notif
        d = request.get_json(force=True, silent=True) or {}
        code, message = _notif.agir(db(), d.get("jeton"), d.get("decision"))
        return jsonify({"resultat": message} if code == 200 else {"erreur": message}), code

    @app.get("/api/mes-fetes")
    @sec.auth_required
    def mes_fetes_route():
        import mes_fetes as _mes_fetes
        return jsonify(_mes_fetes.pour_compte(db(), g.compte))

    @app.patch("/api/evenements/<evenement_id>")
    @sec.tenant_required
    def modifier_evenement(evenement_id):
        data = request.get_json(force=True, silent=True) or {}
        if g.role_fete != "proprietaire" and any(str(k).startswith("cagnotte") for k in data):
            # Co-organisateur (coorganisation.py) : la cagnotte reste au créateur.
            return jsonify({"erreur": "La cagnotte se règle par la personne qui a créé la fête", "code": "proprietaire"}), 403
        import mises_a_jour as _maj
        import moments as _moments_maj
        infos_avant = _maj.instantane(g.evenement, _moments_maj.lister(db(), g.evenement.id))
        cagnotte_avant = bool(g.evenement.cagnotte_active)
        # Code de porte : on refuse les codes triviaux AVANT l'événement, avec
        # un message qui explique pourquoi (un refus incompris se contourne).
        # Jamais de blocage le jour J — voir pin_porte.py.
        if "fuseau" in data:
            data["fuseau"] = fuseaux.normaliser(data["fuseau"])
        if "pin_orga" in data:
            ok, message = pin_porte.valider(data["pin_orga"])
            if not ok:
                return jsonify({"erreur": message}), 400
        # ADR-009 : la règle de la porte. Une valeur inconnue est REFUSÉE ici
        # (à la création, elle retombe sur le défaut) : un organisateur qui
        # change sa règle doit savoir si elle a été prise.
        regle_avant = g.evenement.porte_sans_oui or "avertir"
        if "porte_sans_oui" in data:
            import porte as _porte_m
            if data["porte_sans_oui"] not in _porte_m.REGLES:
                return jsonify({"erreur": "Règle de la porte inconnue", "champ": "porte_sans_oui"}), 400
        if "creation_etape" in data and data["creation_etape"] not in ("fete", "carte", "invites", "envoi", ""):
            return jsonify({"erreur": "Étape inconnue"}), 400
        if "ville" in data:
            data["ville"] = str(data["ville"] or "").strip()[:120]
        # Les langues de la carte et les rappels : des listes fermées.
        if "langues" in data:
            langues = [l for l in (data["langues"] or []) if l in ("fr", "en", "es", "pt", "ar", "zh")]
            if not langues:
                return jsonify({"erreur": "Choisissez au moins une langue", "champ": "langues"}), 400
            data["langues"] = ",".join(dict.fromkeys(langues))
            data["langue"] = langues[0]
            import droits
            maxi = droits.langues_max(g.evenement, g.proprietaire)
            if maxi is not None and len(dict.fromkeys(langues)) > maxi:
                return droits.refus("langues", droits.requis_langues(len(dict.fromkeys(langues))), n=maxi)
        # Le mode surprise (surprise.py) : seuls de vrais booléens. Passer en
        # surprise cache d'office la liste « Qui vient » ; l'organisateur peut
        # la rouvrir ensuite, explicitement.
        if "hebergements" in data:
            # Module importé en tête (piège des imports locaux, CLAUDE.md).
            try:
                data["hebergements"] = json.dumps(_hebergement.normaliser(data["hebergements"]), ensure_ascii=False)
            except _hebergement.HebergementInvalide as e:
                return jsonify({"erreur": str(e), "champ": "hebergements"}), 400
        for _b in ("surprise", "qui_vient_visible", "covoiturage"):
            if _b in data:
                data[_b] = data[_b] is True
        if data.get("surprise") is True and not g.evenement.surprise and "qui_vient_visible" not in data:
            data["qui_vient_visible"] = False
        if "ordre_passage" in data:
            import ordre_passage as _ordre
            try:
                data["ordre_passage"] = json.dumps(_ordre.normaliser(data["ordre_passage"]), ensure_ascii=False)
            except _ordre.OrdreInvalide as e:
                return jsonify({"erreur": str(e), "champ": "ordre_passage"}), 400
        if "rappels" in data:
            data["rappels"] = ",".join(r for r in dict.fromkeys(data["rappels"] or []) if r in ("relance", "veille", "lendemain", "etapes"))
        if "invites_prevus" in data:
            try:
                data["invites_prevus"] = max(0, min(100000, int(data["invites_prevus"] or 0)))
            except (TypeError, ValueError):
                return jsonify({"erreur": "Nombre d'invités invalide"}), 400
        if "date_limite_reponse" in data:
            import messages_fete
            d = messages_fete.date_valide(data["date_limite_reponse"])
            if d is None:
                return jsonify({"erreur": "Date limite invalide"}), 400
            data["date_limite_reponse"] = d
        for champ in ("type", "titre", "sous_titre",
                     "nom_marie", "nom_mariee", "date_ceremonie", "heure_ceremonie",
                     "lieu_ceremonie", "heure_reception", "lieu_reception", "theme_id", "police",
                     "langue", "fuseau",
                     "couleur_primaire", "couleur_secondaire", "devise",
                     "texte_intro", "texte_familles", "message_verso",
                     "photo_offset", "photo_zoom", "pin_orga",
                     "cagnotte_active", "cagnotte_titre", "cagnotte_message",
                     "cagnotte_objectif", "cagnotte_frais_donateur",
                     "galerie_active", "conservation_etendue", "date_limite_reponse",
                     "invites_prevus", "ville", "creation_etape", "langues", "rappels",
                     "fil_validation", "porte_sans_oui", "ordre_passage", "surprise", "qui_vient_visible",
                     "hebergements", "covoiturage"):
            if champ in data:
                setattr(g.evenement, champ, data[champ])
        # La carte (ADR-010, D4) : ambiance, tête, formule, ouverture. Validées
        # par ambiances.py ; un réglage inconnu est refusé, jamais ignoré.
        try:
            for champ, valeur in _ambiances.valider(data).items():
                setattr(g.evenement, champ, valeur)
        except _ambiances.ReglageInvalide as e:
            db().rollback()
            return jsonify({"erreur": str(e)}), 400
        if data.get("tete") == "importee":
            import carte_importee as _ci
            if not _ci.lire(g.evenement).get("confirmee_le"):
                db().rollback()
                return jsonify({"erreur": "Importez puis confirmez votre carte avant de la montrer à vos invités.",
                                "code": "carte_non_confirmee"}), 409
        if g.evenement.porte_sans_oui != regle_avant:
            # Le changement de règle est une décision sur la porte : il se
            # retrouve au journal, avec l'avant et l'après.
            #
            # PAS d'`import journal` ici (défaut du lot 1, trouvé le
            # 2026-11-19) : un import local fait de `journal` une variable
            # LOCALE de toute la fonction, et la note « cagnotte_demandee »
            # plus bas levait UnboundLocalError (500, admin jamais prévenu)
            # dès que la règle ne changeait pas. Le module est importé en
            # tête de fichier. Gardé par test_cagnottes_console.
            journal.noter(db(), "regle_porte_modifiee", g.compte, commit=False, details={
                "evenement": g.evenement.id, "avant": regle_avant,
                "apres": g.evenement.porte_sans_oui})
        # Cagnotte activée par un compte pas encore approuvé (lot 2·b) : la
        # demande est notée et l'admin prévenu. On ne prévient qu'au passage
        # éteinte → allumée, pas à chaque enregistrement du formulaire.
        demande_cagnotte = (bool(data.get("cagnotte_active")) and not cagnotte_avant
                            and not g.proprietaire.cagnotte_confiance)
        # Le mode « mon visuel » (`gabarit_config`) est SUPPRIMÉ — ADR-004 §11,
        # étape 4 franchie le 2026-08-11 : le studio l'a remplacé, et la mesure
        # (`python -m mesure_gabarit`) n'a trouvé aucun organisateur à prévenir.
        # Le champ n'est plus accepté, même pour l'éteindre : un client qui
        # l'envoie encore est un client à mettre à jour, pas une entrée à
        # traiter en silence.
        if "gabarit_config" in data:
            return jsonify({"erreur": (
                "Le mode « mon visuel » n'existe plus.")}), 410
        # Questions RSVP personnalisées : on normalise et on stocke en JSON.
        if "questions_rsvp" in data:
            g.evenement.questions_rsvp = json.dumps(
                _normaliser_questions(data["questions_rsvp"]), ensure_ascii=False)
        # Une date, une heure, un lieu changés APRÈS l'envoi : la page des
        # invités le dira (bandeau, ADR-010 D5).
        change = _maj.noter_modification(g.evenement, infos_avant,
                                         _maj.instantane(g.evenement, _moments_maj.lister(db(), g.evenement.id)))
        db().commit()
        if change:
            # Les invités abonnés l'apprennent sur leur téléphone (ADR-012).
            import notifications as _notif_maj
            _notif_maj.prevenir_invites(db(), g.evenement, "changement", cle=g.evenement.infos_changees_le.isoformat())
        if demande_cagnotte:
            journal.noter(db(), "cagnotte_demandee", g.compte,
                          details={"evenement_id": g.evenement.id})
            _prevenir_admin_cagnotte(g.compte, g.evenement)
        return jsonify(g.evenement.to_dict(avec_secrets=True))

    @app.delete("/api/evenements/<evenement_id>")
    @sec.tenant_required
    @sec.proprietaire_required
    def supprimer_evenement(evenement_id):
        s = db()
        s.delete(g.evenement)
        s.commit()
        # Nettoie aussi les fichiers stockés (invitations, photo).
        try:
            storage.get_storage().delete_prefix(f"{evenement_id}/")
        except Exception:
            app.logger.warning("Nettoyage stockage incomplet pour %s", evenement_id)
        return jsonify({"supprime": True})

    # ---------------------------------------------------------------
    # Invites
    # ---------------------------------------------------------------
    @app.get("/api/evenements/<evenement_id>/invites")
    @sec.tenant_required
    def lister_invites(evenement_id):
        s = db()
        invs = s.scalars(select(Invite).where(Invite.evenement_id == evenement_id)).all()
        # Le lien SIGNÉ de chaque invité (audit H1) : l'organisateur le copie
        # ou l'ouvre ; il ne le reconstruit jamais avec le code seul.
        import liens_invite
        return jsonify([{**i.to_dict(), "jeton": liens_invite.jeton(g.evenement, i.code)} for i in invs])

    @app.post("/api/evenements/<evenement_id>/invites")
    @sec.tenant_required
    def ajouter_invite(evenement_id):
        data = request.get_json(force=True, silent=True) or {}
        s = db()
        nb = s.scalar(select(func.count()).select_from(Invite)
                      .where(Invite.evenement_id == evenement_id)) or 0
        # Décision 15 (refonte) : la liste se construit librement, le quota de
        # la formule ne limite que l'envoi (voir _liste_couverte). Seul le
        # plafond technique LISTE_MAX arrête l'ajout.
        if nb >= config.LISTE_MAX:
            return jsonify({"erreur": "La liste a atteint sa taille maximale.", "code": "liste_max"}), 402
        code = (data.get("code") or "").strip() or _code_auto(s, evenement_id)
        try:
            acc_max = max(0, int(data.get("accompagnants_max", 0) or 0))
        except (TypeError, ValueError):
            acc_max = 0
        inv = Invite(
            evenement_id=evenement_id,
            code=code,
            nom=data.get("nom", ""),
            prenom=data.get("prenom", ""),
            cote=data.get("cote", ""),
            telephone=data.get("telephone", ""),
            courriel=str(data.get("courriel") or "").strip().lower()[:255],
            langue=str(data.get("langue") or "").strip().lower()[:5],
            accompagnants=json.dumps(data.get("accompagnants", []), ensure_ascii=False),
            accompagnants_max=acc_max,
        )
        s.add(inv)
        s.commit()
        return jsonify(inv.to_dict()), 201

    @app.delete("/api/evenements/<evenement_id>/invites/<invite_id>")
    @sec.tenant_required
    def supprimer_invite(evenement_id, invite_id):
        s = db()
        inv = s.scalar(select(Invite).where(
            Invite.id == invite_id, Invite.evenement_id == evenement_id))
        if not inv:
            return jsonify({"erreur": "Invité introuvable"}), 404
        code = inv.code
        s.delete(inv)
        s.commit()
        # Supprime aussi les images générées de cet invité.
        try:
            storage.get_storage().delete_prefix(f"{evenement_id}/{code}/")
        except Exception:
            pass
        return jsonify({"supprime": True})

    # ---------------------------------------------------------------
    # Suivi des invités (ADR-006, lot 6·b ; suivi_invites.py)
    # ---------------------------------------------------------------
    def _invite_de(s, evenement_id, invite_id):
        return s.scalar(select(Invite).where(
            Invite.id == invite_id, Invite.evenement_id == evenement_id))

    @app.patch("/api/evenements/<evenement_id>/invites/<invite_id>")
    @sec.tenant_required
    def modifier_invite(evenement_id, invite_id):
        import suivi_invites
        s = db()
        inv = _invite_de(s, evenement_id, invite_id)
        if not inv:
            return jsonify({"erreur": "Invité introuvable"}), 404
        erreur = suivi_invites.modifier(inv, request.get_json(force=True, silent=True) or {})
        if erreur:
            s.rollback()
            return jsonify({"erreur": erreur}), 400
        s.commit()
        return jsonify(inv.to_dict())

    @app.post("/api/evenements/<evenement_id>/invites/groupe")
    @sec.tenant_required
    def changer_groupe(evenement_id):
        # « Changer de groupe » sur une sélection. Les identifiants qui ne sont
        # pas de CETTE fête sont ignorés, jamais modifiés.
        data = request.get_json(force=True, silent=True) or {}
        ids = [str(x) for x in (data.get("ids") or [])][:2000]
        cote = str(data.get("cote") or "").strip()[:20]
        s = db()
        invs = s.scalars(select(Invite).where(
            Invite.evenement_id == evenement_id, Invite.id.in_(ids))).all() if ids else []
        for inv in invs:
            inv.cote = cote
        s.commit()
        return jsonify({"modifies": len(invs)})

    @app.post("/api/evenements/<evenement_id>/invites/<invite_id>/reponse")
    @sec.tenant_required
    def noter_reponse(evenement_id, invite_id):
        import suivi_invites
        data = request.get_json(force=True, silent=True) or {}
        s = db()
        inv = _invite_de(s, evenement_id, invite_id)
        if not inv:
            return jsonify({"erreur": "Invité introuvable"}), 404
        try:
            suivi_invites.noter_reponse(inv, data.get("reponse", ""), data.get("nb", 0))
        except ValueError:
            return jsonify({"erreur": "Réponse invalide"}), 400
        s.commit()
        return jsonify(inv.to_dict())

    def _liste_couverte(s, ev):
        """La formule couvre-t-elle toute la liste ? (décision 15 : c'est à
        l'envoi que le quota compte, pas à la construction de la liste)."""
        if g.compte.abonnement_actif:
            return True
        nb = s.scalar(select(func.count()).select_from(Invite).where(Invite.evenement_id == ev.id)) or 0
        return nb <= (ev.quota_invites or 0)

    @app.post("/api/evenements/<evenement_id>/invites/<invite_id>/envoi")
    @sec.tenant_required
    def noter_envoi(evenement_id, invite_id):
        import suivi_invites
        data = request.get_json(force=True, silent=True) or {}
        s = db()
        inv = _invite_de(s, evenement_id, invite_id)
        if not inv:
            return jsonify({"erreur": "Invité introuvable"}), 404
        if not _liste_couverte(s, g.evenement):
            return jsonify({"erreur": "Votre liste dépasse le nombre d'invités de votre formule.", "code": "quota"}), 402
        try:
            suivi_invites.noter_envoi(inv, data.get("canal"))
        except ValueError:
            return jsonify({"erreur": "Canal inconnu"}), 400
        s.commit()
        return jsonify(inv.to_dict())

    # ---------------------------------------------------------------
    # Photo de l'evenement
    # ---------------------------------------------------------------
    @app.post("/api/evenements/<evenement_id>/photo")
    @sec.tenant_required
    def televerser_photo(evenement_id):
        import os
        fichier = request.files.get("photo")
        if not fichier:
            return jsonify({"erreur": "Aucune photo reçue"}), 400
        try:
            img = images_sures.ouvrir(fichier.stream).convert("RGB")
        except Exception:
            return jsonify({"erreur": "Cette image n'a pas pu être lue. Formats acceptés : JPG ou PNG."}), 400
        buf = _io.BytesIO()
        img.save(buf, format="JPEG", quality=90)
        storage.get_storage().save(f"{evenement_id}/photo.jpg", buf.getvalue(), "image/jpeg")
        return jsonify({"televersee": True})

    @app.get("/api/evenements/<evenement_id>/photo")
    @sec.tenant_required
    def voir_photo(evenement_id):
        data = storage.get_storage().read(f"{evenement_id}/photo.jpg")
        if data is None:
            return jsonify({"erreur": "Aucune photo"}), 404
        return send_file(_io.BytesIO(data), mimetype="image/jpeg")


    # ---------------------------------------------------------------
    # « Ma propre carte » (ADR-010, D7 ; lot 4) — voir carte_importee.py
    # ---------------------------------------------------------------
    def _carte_importee_etat(ev):
        import carte_importee as _ci
        import mises_a_jour as _maj
        import moments as _mo
        ms = _mo.lister(db(), ev.id)
        return _ci.etat_organisateur(ev, ms, _maj.instantane(ev, ms))

    @app.get("/api/evenements/<evenement_id>/carte-importee")
    @sec.tenant_required
    def carte_importee_lire(evenement_id):
        return jsonify(_carte_importee_etat(g.evenement))

    @app.post("/api/evenements/<evenement_id>/carte-importee/<face>")
    @limiter.limit(config.RATE_LIMIT_UPLOAD)
    @sec.tenant_required
    def carte_importee_deposer(evenement_id, face):
        """Importe le recto ou le verso. Réencodé, jamais servi tel quel.

        Remplacer une face annule la confirmation : la nouvelle carte peut
        dire autre chose, l'organisateur doit la confirmer à nouveau (D7)."""
        import carte_importee as _ci
        if face not in _ci.FACES:
            return jsonify({"erreur": "Face inconnue"}), 404
        fichier = request.files.get("fichier")
        if not fichier:
            return jsonify({"erreur": "Aucun fichier reçu"}), 400
        octets = fichier.read()
        try:
            r = _ci.preparer(octets, request.form.get("page"))
        except _ci.ImportRefuse as e:
            return jsonify({"erreur": str(e)}), 400
        # La modération existante (souvenirs) s'applique aussi à la carte.
        if config.MODERATION_IMAGES:
            import moderation_provider
            prov = moderation_provider.get_moderation_provider()
            if prov and not prov.verifier(r["jpeg"]).get("ok"):
                return jsonify({"erreur": "Cette image a été refusée par la modération."}), 400
        st = storage.get_storage()
        ev = g.evenement
        etat = _ci.lire(ev)
        ancienne = etat.get(face)
        st.save(_ci.cle(ev.id, face, r["empreinte"]), r["jpeg"], "image/jpeg")
        if ancienne and ancienne.get("empreinte") != r["empreinte"]:
            st.delete_prefix(ancienne["cle"])
        etat[face] = {"cle": _ci.cle(ev.id, face, r["empreinte"]), "largeur": r["largeur"],
                      "hauteur": r["hauteur"], "empreinte": r["empreinte"]}
        etat.setdefault("avertissements", {})[face] = r["avertissements"]
        etat["confirmee_le"] = None
        etat["infos_confirmees"] = None
        _ci.ecrire(ev, etat)
        if (ev.tete or "") == "importee":
            ev.tete = "ornement"   # pas de carte non confirmée sous les yeux des invités
        db().commit()
        return jsonify({**_carte_importee_etat(ev), "pages": r["pages"]})

    @app.delete("/api/evenements/<evenement_id>/carte-importee/<face>")
    @sec.tenant_required
    def carte_importee_retirer(evenement_id, face):
        import carte_importee as _ci
        if face not in _ci.FACES:
            return jsonify({"erreur": "Face inconnue"}), 404
        ev = g.evenement
        etat = _ci.lire(ev)
        if etat.get(face):
            storage.get_storage().delete_prefix(etat[face]["cle"])
            etat[face] = None
            (etat.get("avertissements") or {}).pop(face, None)
        if face == "recto":
            etat["confirmee_le"] = None
            etat["infos_confirmees"] = None
            if (ev.tete or "") == "importee":
                ev.tete = "ornement"
        _ci.ecrire(ev, etat)
        db().commit()
        return jsonify(_carte_importee_etat(ev))

    @app.post("/api/evenements/<evenement_id>/carte-importee/confirmer")
    @sec.tenant_required
    def carte_importee_confirmer(evenement_id):
        """D7 : « votre carte dit-elle bien … ? ». On garde la date et une
        COPIE des date/heure/lieux : s'ils changent ensuite, l'organisateur
        est alerté (carte_importee.perimee)."""
        import carte_importee as _ci
        import mises_a_jour as _maj
        import moments as _mo
        ev = g.evenement
        try:
            _ci.confirmer(ev, _maj.instantane(ev, _mo.lister(db(), ev.id)))
        except _ci.ImportRefuse as e:
            return jsonify({"erreur": str(e)}), 400
        db().commit()
        return jsonify(_carte_importee_etat(ev))

    @app.put("/api/evenements/<evenement_id>/carte-importee/cadrage")
    @sec.tenant_required
    def carte_importee_cadrage(evenement_id):
        import carte_importee as _ci
        try:
            v = max(0, min(100, int((request.get_json(silent=True) or {}).get("cadrage"))))
        except (TypeError, ValueError):
            return jsonify({"erreur": "Cadrage invalide"}), 400
        etat = _ci.lire(g.evenement)
        etat["cadrage"] = v
        _ci.ecrire(g.evenement, etat)
        db().commit()
        return jsonify(_carte_importee_etat(g.evenement))

    @app.post("/api/evenements/<evenement_id>/carte-importee/lire")
    # Audit de sécurité M2 : une lecture occupe un worker plusieurs secondes,
    # et la production en a trois. Limites propres : par fête, et pour tout
    # le serveur (un plafond que même mille adresses ne franchissent pas).
    @limiter.limit(config.RATE_LIMIT_LECTURE)
    @limiter.limit(config.RATE_LIMIT_LECTURE_FETE, key_func=lambda: f"lire:{request.view_args.get('evenement_id', '')}")
    @limiter.limit(config.RATE_LIMIT_LECTURE_TOUS, key_func=lambda: "lire:tous")
    @sec.tenant_required
    def carte_importee_lire_texte(evenement_id):
        """L'ASSISTANT de lecture (lecture_carte.py) : ce que dit la carte,
        en regard de ce que sait Convivio. Il propose, l'organisateur décide ;
        le texte lu n'est pas enregistré. 503 si Tesseract est absent : la
        confirmation reste possible à la main."""
        import carte_importee as _ci
        import lecture_carte as _lc
        import moments as _mo
        ev = g.evenement
        etat = _ci.lire(ev)
        if not etat.get("recto"):
            return jsonify({"erreur": "Importez d'abord votre carte."}), 400
        st = storage.get_storage()
        langues = [l for l in (ev.langues or ev.langue or "fr").split(",") if l] or ["fr"]
        textes = []
        try:
            for face in _ci.FACES:
                if etat.get(face):
                    octets = st.read(etat[face]["cle"])
                    if octets:
                        textes.append(_lc.lire_texte(octets, langues))
        except _lc.LectureImpossible as e:
            return jsonify({"erreur": str(e), "disponible": False}), 503
        texte = "\n".join(textes)
        try:
            annee = int((ev.date_ceremonie or "")[:4])
        except ValueError:
            annee = None
        trouve = _lc.extraire(texte, annee)
        return jsonify({"disponible": True, "texte": texte, "trouve": trouve,
                        "comparaison": _lc.comparer(ev, _mo.lister(db(), ev.id), trouve)})

    @app.get("/api/public/evenement/<evenement_id>/carte/<face>")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def carte_importee_publique(evenement_id, face):
        """L'image de la carte importée, pour la page de l'invité et WhatsApp.

        PUBLIQUE comme la page elle-même (l'organisateur en est averti à
        l'import : toute personne qui a le lien la voit). Servie seulement
        quand elle est la tête CONFIRMÉE de la carte. `noindex` : aucun
        moteur de recherche n'a à la ranger."""
        import carte_importee as _ci
        ev = db().get(Evenement, evenement_id)
        etat = _ci.lire(ev) if ev else {}
        if not ev or (ev.tete or "") != "importee" or not etat.get("confirmee_le"):
            return jsonify({"erreur": "Aucune carte"}), 404
        st = storage.get_storage()
        if face == "og":
            cadrage = etat.get("cadrage", 30)
            cle_og = _ci.cle_og(ev.id, etat["recto"]["empreinte"], cadrage)
            donnees = st.read(cle_og)
            if donnees is None:
                source = st.read(etat["recto"]["cle"])
                if source is None:
                    return jsonify({"erreur": "Aucune carte"}), 404
                donnees = _ci.recadrer_og(source, cadrage)
                st.save(cle_og, donnees, "image/jpeg")
        elif face in _ci.FACES and etat.get(face):
            donnees = st.read(etat[face]["cle"])
        else:
            donnees = None
        if donnees is None:
            return jsonify({"erreur": "Aucune carte"}), 404
        r = send_file(_io.BytesIO(donnees), mimetype="image/jpeg")
        r.headers["X-Robots-Tag"] = "noindex"
        # L'adresse porte l'empreinte (?v=) : le contenu d'une adresse ne change pas.
        r.headers["Cache-Control"] = "public, max-age=86400"
        return r

    # ---------------------------------------------------------------
    # Gabarit personnel — SUPPRIMÉ (ADR-004 §11, étape 4, le 2026-08-11).
    #
    # Les deux routes de dépôt et de lecture du visuel vivaient ici. Elles
    # partent avec le mode : le studio l'a remplacé, et `mesure_gabarit` n'a
    # trouvé aucun organisateur à prévenir — l'étape 3 de §11.1 était sans
    # objet.
    #
    # Ce qu'on gagne à les retirer plutôt qu'à les laisser dormir : un second
    # moteur de rendu en moins, donc un second jeu d'invariants en moins pour
    # le QR qui ouvre la porte. C'est la raison n°1 de la suppression (§11), et
    # elle ne se réalise que le jour où le code s'en va vraiment.
    #
    # Les octets déjà déposés sous `{evenement}/gabarit/` sont emportés par la
    # purge RGPD (§11.1 étape 5, voir purge_rgpd.py), pas par un script à part.
    # ---------------------------------------------------------------
    # Studio de cartes — RETIRÉ le 2026-11-19 (ADR-010, D3).
    #
    # Les routes /api/studio/* et /api/evenements/<id>/carte* vivaient ici,
    # avec /api/modeles/vitrine (la galerie publique). Elles servaient l'image
    # par invité qui portait le QR ; l'invitation n'étant plus un titre
    # d'accès (ADR-009), cette image n'a plus d'objet, et la carte devient la
    # page de l'invité (lot 3). Le code entier reste sous l'étiquette git
    # `studio-v1`. Une route retirée répond 404, comme toute adresse inconnue.
    # ---------------------------------------------------------------
    # Import de liste d'invites (Excel / CSV / PDF) avec confirmation
    # ---------------------------------------------------------------
    @app.post("/api/evenements/<evenement_id>/invites/importer")
    @sec.tenant_required
    def importer_apercu(evenement_id):
        """Etape 1 : analyse le fichier et renvoie un APERCU. N'enregistre rien."""
        import imports
        fichier = request.files.get("fichier")
        if not fichier:
            return jsonify({"erreur": "Aucun fichier reçu"}), 400
        try:
            invites = imports.parser_fichier(fichier.filename, fichier.read())
        except ValueError as e:
            return jsonify({"erreur": str(e)}), 400
        except Exception:
            return jsonify({"erreur": "Impossible de lire ce fichier"}), 400
        return jsonify(imports.valider(invites))

    @app.post("/api/evenements/<evenement_id>/invites/importer/confirmer")
    @sec.tenant_required
    def importer_confirmer(evenement_id):
        """Etape 2 : enregistre les invites valides confirmes par l'organisateur."""
        data = request.get_json(force=True, silent=True) or {}
        liste = data.get("invites") or []
        s = db()
        deja = s.scalar(select(func.count()).select_from(Invite)
                        .where(Invite.evenement_id == evenement_id)) or 0
        quota = float("inf") if g.compte.abonnement_actif else g.evenement.quota_invites
        ajoutes, ignores_quota = 0, 0
        for inv in liste:
            # Décision 15 : l'import n'est borné que par le plafond technique.
            if deja + ajoutes >= config.LISTE_MAX:
                ignores_quota += 1
                continue
            if not (inv.get("nom") or inv.get("prenom")):
                continue
            s.add(Invite(
                evenement_id=evenement_id,
                code=(inv.get("code") or "").strip() or _code_auto(s, evenement_id),
                nom=inv.get("nom", ""), prenom=inv.get("prenom", ""),
                cote=inv.get("cote", ""), telephone=inv.get("telephone", ""),
                accompagnants=json.dumps(inv.get("accompagnants", []), ensure_ascii=False),
            ))
            ajoutes += 1
        s.commit()
        return jsonify({"ajoutes": ajoutes, "ignores_quota": ignores_quota})

    # ---------------------------------------------------------------
    # Carnet de reprise : repartir d'un événement précédent du même compte
    # (« Ceux qui sont venus »). Troisième source d'import, à côté d'Excel
    # et du PDF — même écran de confirmation, même geste. Voir carnet.py.
    # ---------------------------------------------------------------
    @app.get("/api/evenements/<evenement_id>/carnet/sources")
    @sec.tenant_required
    def carnet_sources(evenement_id):
        """Les autres événements du compte dans lesquels il reste des invités.

        Lecture pure, intra-purge : on ne voit que ce qui est déjà en base,
        sous le même responsable de traitement. Rien de nouveau n'est stocké.
        """
        import carnet
        return jsonify(carnet.sources_reprise(db(), g.compte.id, exclure_id=evenement_id))

    @app.post("/api/evenements/<evenement_id>/carnet/<source_id>/apercu")
    @sec.tenant_required
    def carnet_apercu(evenement_id, source_id):
        """Aperçu d'une reprise. N'enregistre rien (comme l'import fichier).

        La sortie a exactement la forme de `imports.valider()` : l'écran
        d'aperçu-avant-confirmation existant l'affiche sans modification, et
        c'est `/invites/importer/confirmer` qui enregistre ensuite.
        """
        import carnet
        import imports
        s = db()
        source = s.get(Evenement, source_id)
        # Isolation multi-tenant : on ne reprend que dans SES propres
        # événements. Même réponse pour « inexistant » et « pas à moi ».
        if not source or source.compte_id != g.compte.id or source.id == evenement_id:
            return jsonify({"erreur": "Événement introuvable"}), 404
        data = request.get_json(force=True, silent=True) or {}
        filtre = data.get("filtre") or "venus"
        rapport = imports.valider(carnet.invites_reprises(s, source_id, filtre))
        # Le compliment qu'on fait à quelqu'un sur sa propre vie : « 142 sont
        # venues ». Ce n'est pas une statistique, c'est ce qui donne son sens
        # à l'écran — donc il voyage avec l'aperçu.
        rapport["source"] = {"id": source.id, "titre": carnet._titre(source),
                             "date": source.date_ceremonie or "",
                             **carnet._stats_source(s, source_id)}
        rapport["filtre"] = filtre
        return jsonify(rapport)
    # « Aux couleurs des tiens » (parure de groupe, pagne) : retiré le
    # 2026-11-12 (ADR-007, décision 20). Les colonnes restent en base.
    # ---------------------------------------------------------------
    # ---------------------------------------------------------------
    # « À ton tour » : le cadeau des mariés. Voir dons.py.
    # ---------------------------------------------------------------
    @app.get("/api/evenements/<evenement_id>/dons")
    @sec.tenant_required
    def lister_dons(evenement_id):
        """Les cadeaux offerts et ce qu'ils ont semé.

        On dit qu'un cadeau a été accepté, jamais PAR QUI : les mariés ont
        offert, ils n'ont pas acheté un carnet d'adresses.
        """
        import dons
        s = db()
        return jsonify({"dons": dons.lister(s, evenement_id),
                        "restants": dons.restants(s, evenement_id),
                        "max": dons.DONS_MAX})

    @app.post("/api/evenements/<evenement_id>/dons")
    @sec.tenant_required
    def creer_don(evenement_id):
        import dons
        data = request.get_json(force=True, silent=True) or {}
        don, erreur = dons.creer(db(), evenement_id, data.get("pour"))
        if erreur:
            return jsonify({"erreur": erreur}), 409
        return jsonify({"id": don.id, "pour": don.pour,
                        "lien": dons.lien(don)}), 201

    @app.get("/api/don/<jeton>")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def voir_don(jeton):
        """Ce que voit le filleul avant même d'avoir un compte.

        Public par nécessité. On ne montre que les noms des mariés et le
        prénom visé : un don n'ouvre pas une fenêtre sur la vie des autres.
        """
        import dons
        infos, erreur = dons.presenter(db(), jeton)
        if erreur:
            return jsonify({"erreur": erreur}), 404
        return jsonify(infos)
    # ---------------------------------------------------------------
    # Le carton d'honneur : le seul carton imprimé qui OUVRE une porte.
    # Voir carton_honneur.py. Inerte tant que la marge n'est pas chiffrée.
    # ---------------------------------------------------------------
    @app.get("/api/evenements/<evenement_id>/cartons")
    @sec.tenant_required
    def carton_etat(evenement_id):
        """État de la vente + invités éligibles + commandes passées.

        `raison` accompagne toujours un bouton éteint : « indisponible »,
        « date_manquante », « trop_tard ». Un bouton grisé sans explication
        est une insulte polie.
        """
        import carton_honneur
        s = db()
        etat = carton_honneur.etat(s, g.evenement)
        commandes = s.scalars(select(CommandeCarton).where(
            CommandeCarton.evenement_id == evenement_id)
            .order_by(CommandeCarton.cree_le)).all()
        return jsonify({**etat,
                        "invites": carton_honneur.invites_eligibles(s, evenement_id),
                        "commandes": [c.to_dict() for c in commandes]})

    @app.post("/api/evenements/<evenement_id>/cartons")
    @sec.tenant_required
    def carton_commander(evenement_id):
        """Prépare la commande. N'encaisse rien : le paiement est une étape à part.

        Trois refus possibles, tous explicites — on ne prend jamais l'argent
        de quelqu'un qu'on ne pourra pas servir (esprit PAY-02 / EXCELLENCE §4).
        """
        import carton_honneur
        s = db()
        etat = carton_honneur.etat(s, g.evenement)
        if not etat["ouvert"]:
            return jsonify({"erreur": "commande_fermee", "raison": etat["raison"],
                            "date_pivot": etat.get("date_pivot")}), 409

        data = request.get_json(force=True, silent=True) or {}
        codes, erreur = carton_honneur.valider_selection(
            s, evenement_id, data.get("codes"))
        if erreur:
            return jsonify({"erreur": erreur}), 400
        adresse, erreur = carton_honneur.adresse_depuis(data.get("adresse") or {})
        if erreur:
            return jsonify({"erreur": erreur}), 400

        total = carton_honneur.montant(codes, g.evenement.devise)
        if total <= 0:
            # Ceinture et bretelles : jamais de commande à zéro, même si un
            # réglage a été mal renseigné.
            return jsonify({"erreur": "commande_fermee", "raison": "prix_absent"}), 409

        commande = CommandeCarton(
            evenement_id=evenement_id,
            codes=json.dumps(codes, ensure_ascii=False),
            montant=total, devise=g.evenement.devise, **adresse)
        s.add(commande)
        s.commit()
        return jsonify(commande.to_dict()), 201

    # ---------------------------------------------------------------
    # Livraison professionnelle : « on ne livre pas à une personne, on livre
    # à une salle ». Voir livraison_pro.py. Éteinte par défaut.
    # ---------------------------------------------------------------
    @app.get("/api/evenements/<evenement_id>/livraisons")
    @sec.tenant_required
    def lister_livraisons(evenement_id):
        import livraison_pro
        s = db()
        return jsonify({
            "ouvert": livraison_pro.disponible(),
            "livraisons": livraison_pro.lister(s, evenement_id),
            "plafond": livraison_pro.MAX_PHOTOS,
            # Le nombre d'invités VENUS : c'est le chiffre qui donne son sens
            # au geste (« vous livrez à 142 personnes »), et la seule chose
            # qu'aucun Pixieset ne peut afficher.
            "venus": len(livraison_pro.diffusion(s, evenement_id)),
        })

    @app.post("/api/evenements/<evenement_id>/livraisons")
    @sec.tenant_required
    def creer_livraison(evenement_id):
        import livraison_pro
        if not livraison_pro.disponible():
            return jsonify({"erreur": "Fonction non disponible"}), 404
        data = request.get_json(force=True, silent=True) or {}
        nom = str(data.get("nom") or "").strip()
        if not nom:
            return jsonify({"erreur": "Indiquez le nom du professionnel : "
                                      "c'est lui qui sera crédité."}), 400
        livraison = livraison_pro.creer(db(), evenement_id, nom)
        return jsonify({"id": livraison.id, "nom": livraison.nom,
                        "lien": livraison_pro.lien(livraison)}), 201

    @app.post("/api/evenements/<evenement_id>/livraisons/<livraison_id>/fermer")
    @sec.tenant_required
    def fermer_livraison(evenement_id, livraison_id):
        """Ferme le lien. Les photos déjà déposées RESTENT, avec leur crédit."""
        import livraison_pro
        s = db()
        livraison = s.get(LivraisonPro, livraison_id)
        if not livraison or livraison.evenement_id != evenement_id:
            return jsonify({"erreur": "Livraison introuvable"}), 404
        livraison_pro.reprendre(s, livraison)
        return jsonify({"ok": True})

    @app.get("/api/evenements/<evenement_id>/diffusion")
    @sec.tenant_required
    def livraison_diffusion(evenement_id):
        """La liste prête à partir : les invités VENUS et leur lien signé.

        Pas d'envoi automatique — `Invite` n'a pas d'e-mail, et on n'en
        collecte pas des centaines pour un confort d'expédition. C'est le même
        geste que l'envoi groupé des invitations, que l'organisateur connaît.
        """
        import livraison_pro
        return jsonify(livraison_pro.diffusion(db(), evenement_id))

    @app.get("/api/livraison/<jeton>")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def voir_livraison(jeton):
        """Ce que voit le professionnel. Public : il n'a pas de compte.

        On ne lui montre ni la liste d'invités, ni les réponses, ni quoi que
        ce soit de la vie des gens — seulement de quoi savoir qu'il est au bon
        endroit, et combien de personnes verront son travail.
        """
        import livraison_pro
        s = db()
        livraison, erreur = livraison_pro.lire(s, jeton)
        if erreur:
            return jsonify({"erreur": erreur}), 404
        ev = s.get(Evenement, livraison.evenement_id)
        if not ev:
            return jsonify({"erreur": "Événement introuvable"}), 404
        return jsonify({
            "nom": livraison.nom,
            "evenement": types_evenement.titre_evenement(ev.to_dict()),
            "date": ev.date_ceremonie,
            "deposees": int(livraison.photos_deposees or 0),
            "restantes": livraison_pro.place_restante(livraison),
            "venus": len(livraison_pro.diffusion(s, livraison.evenement_id)),
        })

    @app.post("/api/livraison/<jeton>/photo")
    @limiter.limit(config.RATE_LIMIT_UPLOAD)
    def deposer_livraison(jeton):
        """Le dépôt professionnel — couloir SÉPARÉ de celui des invités.

        On ne relève pas `GALERIE_MAX_PHOTOS` : ce plafond protège tous les
        endpoints publics (SEC-04). Le pro a son propre couloir, borné par
        `LIVRAISON_MAX_PHOTOS` et compté sur sa propre ligne — pour que le
        coût marginal reste lisible.

        On ne stocke pas non plus le fichier brut : `COTE_MAX_PX` borne la
        taille. Assez bon pour un livre 21×21, sans faire de nous un service
        d'archivage dont l'egress R2 se paierait en silence.
        """
        import uuid as _uuid
        import livraison_pro
        from models import Media
        s = db()
        livraison, erreur = livraison_pro.lire(s, jeton)
        if erreur:
            return jsonify({"erreur": erreur}), 403
        if livraison_pro.place_restante(livraison) <= 0:
            return jsonify({"erreur": "Vous avez atteint le nombre maximum de "
                                      "photos pour cette livraison."}), 429

        evt = s.get(Evenement, livraison.evenement_id)
        if not evt or (evt.galerie_active is not None and not evt.galerie_active):
            return jsonify({"erreur": "La galerie de cet événement est fermée."}), 403

        fichier = request.files.get("photo")
        if not fichier:
            return jsonify({"erreur": "Aucune photo reçue"}), 400
        try:
            img = images_sures.ouvrir(fichier.stream).convert("RGB")
        except Exception:
            return jsonify({"erreur": "Cette image n'a pas pu être lue. "
                                      "Formats acceptés : JPG ou PNG."}), 400
        img.thumbnail((livraison_pro.COTE_MAX_PX, livraison_pro.COTE_MAX_PX))
        buf = _io.BytesIO()
        img.save(buf, format="JPEG", quality=livraison_pro.QUALITE_JPEG)
        nom_fichier = f"{_uuid.uuid4().hex}.jpg"
        storage.get_storage().save(
            f"{livraison.evenement_id}/galerie/{nom_fichier}",
            buf.getvalue(), "image/jpeg")

        # Le champ du crédit attendait son occupant depuis la Phase 1.
        media = Media(evenement_id=livraison.evenement_id, nom_fichier=nom_fichier,
                      auteur_nom=livraison.nom,
                      largeur=img.width, hauteur=img.height)
        s.add(media)
        livraison_pro.enregistrer_depot(s, livraison)
        return jsonify({"ok": True,
                        "restantes": livraison_pro.place_restante(livraison)}), 201

    # ---------------------------------------------------------------
    # Types d'evenement (les themes historiques sont partis avec DesignPanel)
    # ---------------------------------------------------------------
    @app.get("/api/types")
    @sec.auth_required
    def lister_types():
        return jsonify(types_evenement.liste())

    # ---------------------------------------------------------------
    # Formulaire de contact (page d'accueil) — PUBLIC
    # ---------------------------------------------------------------
    @app.post("/api/contact")
    @limiter.limit(config.RATE_LIMIT_CONTACT)
    def contact_envoyer():
        """Un message de la page d'accueil vers la boîte de l'organisateur.

        RIEN N'EST ENREGISTRÉ. Le message part et disparaît. Un formulaire
        public qui écrit en base donne une table qui se remplit de pourriel et
        un stock de données personnelles à déclarer, protéger et purger — pour
        un besoin qu'une boîte de réception couvre déjà.

        C'est le SEUL endpoint public qui déclenche un envoi de courriel, d'où
        une limite de débit dédiée et volontairement basse (RATE_LIMIT_CONTACT).
        Sans elle, un lien partagé suffit à brûler un quota d'envoi en une nuit,
        ou à faire de Convivio un relais de pourriel.
        """
        import contact
        try:
            message = contact.valider(request.get_json(silent=True) or {})
        except contact.ContactIgnore:
            # Le piège a fonctionné. On répond comme si tout allait bien : un
            # robot qui apprend qu'il est repéré change de méthode.
            return jsonify({"envoye": True})
        except contact.ContactRefuse as e:
            return jsonify({"erreur": str(e)}), 400

        destinataire = config.CONTACT_EMAIL
        if not destinataire:
            logging.getLogger(__name__).error(
                "CONTACT_EMAIL vide : un message du formulaire est perdu.")
            return jsonify({"erreur": (
                "Le formulaire n'est pas encore relié à une boîte de réception. "
                "Écrivez-nous directement à contact@conviviotech.com.")}), 503

        sujet, corps, repondre_a = contact.composer(message)
        try:
            mailer.get_mailer().envoyer(destinataire, sujet, corps,
                                        repondre_a=repondre_a)
        except Exception:
            # Le détail part aux journaux : il porte l'adresse du visiteur et
            # la réponse du fournisseur d'envoi.
            logging.getLogger(__name__).exception("Envoi du formulaire de contact")
            return jsonify({"erreur": (
                "Le message n'a pas pu être envoyé. Réessayez, ou écrivez-nous "
                "directement à contact@conviviotech.com.")}), 502
        return jsonify({"envoye": True})

    # ---------------------------------------------------------------
    # Console de contrôle (ADR-006 §2.4, lot 2) — ADMIN SEULEMENT
    # ---------------------------------------------------------------
    import console
    console.installer(app, db, limiter)
    import pilote as _pilote
    _pilote.installer(app, db)

    def _prevenir_admin_cagnotte(compte, ev):
        """Un courriel à l'admin : une cagnotte attend son approbation.

        Ne fait jamais échouer la requête de l'organisateur : la demande est
        déjà dans le journal et dans la console, le courriel n'est qu'un rappel.
        """
        if not config.ADMIN_EMAIL:
            return
        try:
            mailer.get_mailer().envoyer(
                config.ADMIN_EMAIL,
                "Convivio · une cagnotte attend ton approbation",
                "\n".join([
                    f"Le compte {compte.email} vient d'activer la cagnotte de "
                    f"« {ev.titre or ev.nom_marie or ev.id} ».",
                    "",
                    "Elle n'est PAS visible des invités tant que tu ne l'as pas "
                    "approuvée : Console → Cagnottes.",
                    f"{config.PUBLIC_BASE_URL}/console",
                ]))
        except Exception:
            app.logger.exception("Courriel d'approbation de cagnotte non envoyé")

    # Les fêtes d'un compte BANNI ne sont plus servies (décision de Christian,
    # 2026-11-08, ADR-006 §3 bis). Un seul contrôle, ici, plutôt qu'un dans
    # chaque route : toutes les routes d'une fête — invitation, réponse, galerie,
    # scan, clé de porte, cagnotte, aperçu de partage — portent `evenement_id`.
    # Une route ajoutée demain sera couverte sans qu'on y pense.
    #
    # BANNI seulement : une suspension est une mesure d'attente, elle ne doit pas
    # gâcher la fête de quelqu'un qui n'a peut-être rien fait. RIEN n'est
    # effacé : réactiver le compte rend la fête telle quelle.
    # 410 (« n'existe plus ») et non 404 : le front l'affiche tel quel, et un
    # moteur de recherche comprend qu'il ne faut pas revenir.
    @app.before_request
    def _fete_d_un_compte_banni():
        eid = (request.view_args or {}).get("evenement_id")
        # La console doit pouvoir agir sur la fête d'un compte banni (bloquer
        # ses versements, par exemple) : elle n'est pas un invité.
        if not eid or request.path.startswith("/api/console/"):
            return None
        statut = db().scalar(select(Compte.statut).join(Evenement, Evenement.compte_id == Compte.id)
                             .where(Evenement.id == eid))
        if statut == "banni":
            return jsonify({"erreur": console.MESSAGE_FETE_INDISPONIBLE,
                            "code": "evenement_indisponible"}), 410
        return None

    # ---------------------------------------------------------------
    # Liste d'attente de la refonte (ADR-006, lot 1·b) — PUBLIC
    # ---------------------------------------------------------------
    # Appelée par le formulaire SANS script de la page d'attente : on répond
    # par des pages HTML complètes. Les règles (double confirmation, bouton et
    # non lien, jeton haché, pas d'énumération) sont dans liste_attente.py.
    def _page_html(contenu, code=200):
        from flask import Response
        r = Response(contenu, status=code, mimetype="text/html")
        r.headers["Cache-Control"] = "no-store"
        return r

    @app.post("/api/liste-attente")
    @limiter.limit(config.RATE_LIMIT_LISTE_ATTENTE)
    def liste_attente_inscrire():
        import liste_attente as la
        from models import InscriptionAttente
        try:
            email = la.valider(request.form)
        except la.InscriptionIgnoree:
            return _page_html(la.page_merci_inscription())
        except la.InscriptionRefusee as e:
            return _page_html(la.page_refus(str(e)), 400)

        s = db()
        ligne = s.query(InscriptionAttente).filter_by(email=email).one_or_none()
        if ligne is not None and ligne.confirme_le is not None:
            # Déjà inscrite : même réponse, aucun envoi (pas d'énumération).
            return _page_html(la.page_merci_inscription())
        if ligne is not None and not la.peut_renvoyer(ligne.envoye_le):
            return _page_html(la.page_merci_inscription())

        jeton = la.nouveau_jeton()
        a = la.maintenant()
        if ligne is None:
            ligne = InscriptionAttente(email=email)
            s.add(ligne)
        ligne.langue = la.langue_preferee(request.headers.get("Accept-Language"))
        ligne.consentement_version = la.CONSENTEMENT_VERSION
        ligne.consenti_le = a
        ligne.jeton_hash = la.empreinte(jeton)
        ligne.envoye_le = a
        try:
            s.commit()
        except IntegrityError:
            # Deux envois simultanés de la même adresse : l'autre a gagné.
            s.rollback()
            return _page_html(la.page_merci_inscription())

        sujet, corps = la.composer_confirmation(config.PUBLIC_BASE_URL, jeton)
        try:
            mailer.get_mailer().envoyer(email, sujet, corps)
        except Exception:
            # L'adresse reste en attente ; un nouvel essai après DELAI_RENVOI
            # renverra le courriel. On ne promet pas un envoi qui n'a pas eu lieu.
            logging.getLogger(__name__).exception("Envoi de la confirmation de liste d'attente")
            ligne.envoye_le = None
            s.commit()
            return _page_html(la.page(
                "L'envoi a échoué.", "Réessayez dans un instant.",
                "Sending failed.", "Please try again in a moment."), 502)
        return _page_html(la.page_merci_inscription())

    def _ligne_par_jeton(jeton):
        from models import InscriptionAttente
        import liste_attente as la
        if not jeton or len(jeton) > 100:
            return None
        return db().query(InscriptionAttente).filter_by(
            jeton_hash=la.empreinte(jeton)).one_or_none()

    @app.get("/api/liste-attente/confirmer")
    def liste_attente_page_confirmer():
        # GET n'ÉCRIT RIEN : les passerelles de messagerie ouvrent les liens.
        import liste_attente as la
        jeton = request.args.get("j", "")
        if _ligne_par_jeton(jeton) is None:
            return _page_html(la.page_lien_invalide(), 404)
        return _page_html(la.page_confirmer(jeton))

    @app.post("/api/liste-attente/confirmer")
    @limiter.limit(config.RATE_LIMIT_LISTE_ATTENTE)
    def liste_attente_confirmer():
        import liste_attente as la
        ligne = _ligne_par_jeton(request.form.get("j", ""))
        if ligne is None:
            return _page_html(la.page_lien_invalide(), 404)
        if ligne.confirme_le is None:
            ligne.confirme_le = la.maintenant()
            db().commit()
        return _page_html(la.page_confirme())

    @app.get("/api/liste-attente/retrait")
    def liste_attente_page_retrait():
        import liste_attente as la
        jeton = request.args.get("j", "")
        if _ligne_par_jeton(jeton) is None:
            return _page_html(la.page_lien_invalide(), 404)
        return _page_html(la.page_retirer(jeton))

    @app.post("/api/liste-attente/retrait")
    @limiter.limit(config.RATE_LIMIT_LISTE_ATTENTE)
    def liste_attente_retirer():
        import liste_attente as la
        ligne = _ligne_par_jeton(request.form.get("j", ""))
        if ligne is None:
            return _page_html(la.page_lien_invalide(), 404)
        db().delete(ligne)
        db().commit()
        return _page_html(la.page_retire())

    # ---------------------------------------------------------------
    # Scanner délégué : accès par PIN, limité au pointage d'UN événement
    # (la personne à l'entrée n'a pas accès au compte organisateur).
    # ---------------------------------------------------------------
    def _jeton_scanner_recu():
        """Le jeton de scanner présenté par la requête courante.

        SEC-03 : il se transmet par en-tête X-Scanner-Token (ou corps JSON).
        Le paramètre d'URL ?token= reste accepté par rétrocompatibilité mais
        est déprécié : une URL finit dans les logs serveur/proxy et
        l'historique du navigateur.
        """
        data = request.get_json(force=True, silent=True) or {}
        return (request.headers.get("X-Scanner-Token", "")
                or data.get("token") or request.args.get("token", ""))

    def _compte_de(ev):
        return db().get(Compte, ev.compte_id) if ev is not None and ev.compte_id else None

    def _exiger(fonction, ev=None):
        """None si la formule de la fête comprend la fonction, sinon le 402
        commun (droits.py, décision 21)."""
        import droits
        ev = ev if ev is not None else g.evenement
        # Les droits de la formule sont ceux du CRÉATEUR, jamais ceux d'un
        # co-organisateur (coorganisation.py).
        compte = (getattr(g, "proprietaire", None) or getattr(g, "compte", None)) if ev is getattr(g, "evenement", None) else _compte_de(ev)
        return None if droits.permis(ev, fonction, compte) else droits.refus(fonction)

    def _ev_via_scanner(evenement_id):
        """Valide le jeton de scanner et renvoie l'événement, sinon None.

        Trousseau : si le jeton porte une clé, celle-ci doit être encore
        valable — c'est ce qui rend la révocation immédiate (en ligne). Un
        jeton SANS clé reste accepté : c'est le chemin du PIN historique, et
        il ne doit jamais cesser de fonctionner. Une clé qui tombe ne ferme
        pas la porte.
        """
        # LA RAISON DU REFUS (2026-12-02). Toutes les causes répondaient
        # « Accès scanner invalide », et l'écran de l'agent l'affichait comme
        # une INVITATION non valide : vu à l'essai en production, une clé
        # reprise par l'organisateur faisait croire à l'agent que l'invité
        # devant lui était en cause. La raison part désormais avec le refus
        # (`_refus_scanner`) : `cle_reprise`, `jeton` (absent ou expiré),
        # `formule` (le scan n'est pas compris dans la formule payée).
        g.refus_scanner = "jeton"
        token = _jeton_scanner_recu()
        ev_id = sec.lire_jeton_scanner(token) if token else None
        if ev_id != evenement_id:
            return None
        cle_id, cle_version = sec.lire_cle_scanner(token)
        if cle_id:
            import trousseau
            if not trousseau.valider_porteur(db(), cle_id, cle_version):
                g.refus_scanner = "cle_reprise"
                return None
        ev = db().get(Evenement, evenement_id)
        if ev is not None and _exiger("scan", ev):
            g.refus_scanner = "formule"
            return None
        return ev

    def _refus_scanner():
        return jsonify({"erreur": "Accès scanner invalide",
                        "raison": getattr(g, "refus_scanner", "jeton")}), 403

    def _cle_du_scanner():
        """Identifiant de la clé qui pointe, ou "" si c'est le PIN historique."""
        cle_id, _ = sec.lire_cle_scanner(_jeton_scanner_recu())
        return cle_id or ""

    # ---------------------------------------------------------------
    # Le trousseau : confier la porte sans donner un code partagé.
    # Voir trousseau.py.
    # ---------------------------------------------------------------
    @app.get("/api/evenements/<evenement_id>/cles")
    @sec.tenant_required
    def lister_cles(evenement_id):
        """Qui tient quelle clé, laquelle scanne en ce moment."""
        import trousseau
        return jsonify(trousseau.lister(db(), evenement_id))

    @app.post("/api/evenements/<evenement_id>/cles")
    @sec.tenant_required
    def creer_cle(evenement_id):
        """Crée une clé et renvoie le QR à tendre — affiché sur l'écran de l'organisateur."""
        refus = _exiger("scan")
        if refus:
            return refus
        import trousseau
        data = request.get_json(force=True, silent=True) or {}
        cle = trousseau.creer(db(), evenement_id, data.get("nom"))
        return jsonify({**cle.to_dict(),
                        "invitation": trousseau.invitation(
                            cle, g.evenement.date_ceremonie,
                            g.evenement.fuseau)}), 201

    @app.get("/api/evenements/<evenement_id>/cles/<cle_id>/qr.png")
    @sec.tenant_required
    def cle_qr(evenement_id, cle_id):
        """Le QR à tendre, affiché sur l'écran de l'organisateur.

        Rendu côté serveur : `qrcode` est déjà là (c'est la brique du produit),
        et le front n'a pas de générateur — zéro dépendance de plus, comme
        l'exige la charte. La route est protégée par `tenant_required` : seul
        l'organisateur peut afficher la clé qu'il s'apprête à confier.
        """
        import qrcode
        import trousseau
        s = db()
        cle = s.get(ClePorte, cle_id)
        if not cle or cle.evenement_id != evenement_id:
            return jsonify({"erreur": "Clé introuvable"}), 404
        # Le QR encode une URL, pas un jeton nu : l'agent le scanne avec
        # l'appareil photo de son téléphone, la page s'ouvre, le scanner
        # démarre — déjà nommé. Aucune application à installer, aucune
        # explication à donner à 19h15 dans un hall bondé.
        jeton = trousseau.invitation(cle, g.evenement.date_ceremonie,
                                     g.evenement.fuseau)
        url = f"{config.PUBLIC_BASE_URL}/cle/{evenement_id}?i={jeton}"
        img = qrcode.make(url, box_size=8, border=2)
        buf = _io.BytesIO()
        img.save(buf, format="PNG")
        buf.seek(0)
        reponse = send_file(buf, mimetype="image/png")
        # Jamais en cache : l'invitation ne vit que quelques minutes.
        reponse.headers["Cache-Control"] = "no-store"
        return reponse

    @app.post("/api/evenements/<evenement_id>/cles/<cle_id>/reprendre")
    @sec.tenant_required
    def reprendre_cle(evenement_id, cle_id):
        """« Reprendre la clé » — silencieux, personnel, sans vexer personne."""
        import trousseau
        s = db()
        cle = s.get(ClePorte, cle_id)
        if not cle or cle.evenement_id != evenement_id:
            return jsonify({"erreur": "Clé introuvable"}), 404
        trousseau.reprendre(s, cle)
        return jsonify(cle.to_dict())

    @app.patch("/api/evenements/<evenement_id>/cles/<cle_id>")
    @sec.tenant_required
    def modifier_cle(evenement_id, cle_id):
        """« Peut laisser passer » (ADR-009) : seul réglage modifiable d'une
        clé. Le droit de forcer un passage que la règle refuse se donne clé
        par clé, et se reprend aussi silencieusement que la clé elle-même."""
        data = request.get_json(force=True, silent=True) or {}
        s = db()
        cle = s.get(ClePorte, cle_id)
        if not cle or cle.evenement_id != evenement_id:
            return jsonify({"erreur": "Clé introuvable"}), 404
        if not isinstance(data.get("peut_forcer"), bool):
            return jsonify({"erreur": "Réglage illisible", "champ": "peut_forcer"}), 400
        cle.peut_forcer = data["peut_forcer"]
        s.commit()
        return jsonify(cle.to_dict())

    @app.post("/api/cle/<evenement_id>/reclamer")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def reclamer_cle(evenement_id):
        """L'agent scanne le QR de l'organisateur : la clé adopte son téléphone.

        Public par nécessité — l'agent n'a pas de compte, c'est tout l'intérêt.
        Ce qui protège, c'est la signature du QR, sa durée de cinq minutes, et
        la liaison à l'appareil au premier usage.
        """
        import trousseau
        data = request.get_json(force=True, silent=True) or {}
        s = db()
        cle, erreur = trousseau.reclamer(s, data.get("invitation"),
                                         data.get("empreinte"))
        if erreur:
            return jsonify({"erreur": erreur}), 403
        if cle.evenement_id != evenement_id:
            return jsonify({"erreur": "Clé introuvable"}), 403
        ev = s.get(Evenement, evenement_id)
        refus = _exiger("scan", ev)
        if refus:
            return refus
        total = s.scalar(select(func.count()).select_from(Invite)
                         .where(Invite.evenement_id == evenement_id)) or 0
        return jsonify({"token": trousseau.jeton_scanner(cle, ev.date_ceremonie,
                                                          ev.fuseau),
                        "nom": cle.nom,
                        "titre": types_evenement.titre_evenement(ev.to_dict()),
                        "total": total})

    @app.post("/api/scan/<evenement_id>/ouvrir")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def scan_ouvrir(evenement_id):
        """Échange le code PIN de l'événement contre un jeton de scanner."""
        data = request.get_json(force=True, silent=True) or {}
        pin = str(data.get("pin", "")).strip()
        s = db()
        ev = s.get(Evenement, evenement_id)
        if not ev:
            return jsonify({"erreur": "Événement introuvable"}), 404
        if not ev.pin_orga or pin != str(ev.pin_orga):
            return jsonify({"erreur": "Code PIN incorrect"}), 403
        refus = _exiger("scan", ev)
        if refus:
            return refus
        total = s.scalar(select(func.count()).select_from(Invite)
                         .where(Invite.evenement_id == evenement_id)) or 0
        # Le jeton meurt à la fin de la nuit de l'événement, et au plus tard
        # TOKEN_SCANNER_TTL après son émission : un code de porte qui fuite
        # trois mois avant n'ouvre plus une session pleine et entière.
        return jsonify({"token": sec.generer_jeton_scanner(evenement_id,
                                                           ev.date_ceremonie,
                                                           fuseau=ev.fuseau),
                        "titre": types_evenement.titre_evenement(ev.to_dict()),
                        "total": total})

    @app.get("/api/scan/<evenement_id>/codes")
    @limiter.limit(config.RATE_LIMIT_CODES)
    def scan_codes(evenement_id):
        ev = _ev_via_scanner(evenement_id)
        if not ev:
            return _refus_scanner()
        # Refonte, phase 6 : l'accueil accueille par le NOM, même hors ligne, et
        # cherche un invité dont le QR ne passe pas. Il reçoit donc le nom, la
        # table et les places — rien d'autre : ni contact, ni réponse
        # détaillée, ni allergie (données de santé).
        # ADR-009 : et sa réponse et ses moments, pour que la règle de la
        # porte s'applique aussi sans réseau (porte_base.codes).
        import porte_base
        return jsonify(porte_base.codes(db(), ev))

    @app.get("/api/scan/<evenement_id>/porte")
    @limiter.limit(config.RATE_LIMIT_CODES)
    def scan_porte(evenement_id):
        """La règle, les moments et les entrées déjà faites (ADR-009) : ce que
        le scanner rafraîchit pendant la soirée pour décider hors ligne."""
        ev = _ev_via_scanner(evenement_id)
        if not ev:
            return _refus_scanner()
        import porte_base
        s = db()
        return jsonify(porte_base.infos(s, ev, porte_base.peut_forcer(s, _cle_du_scanner())))

    @app.post("/api/scan/<evenement_id>/verifier")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def scan_verifier(evenement_id):
        ev = _ev_via_scanner(evenement_id)
        if not ev:
            return _refus_scanner()
        data = request.get_json(force=True, silent=True) or {}
        # SCAN-01 : accepte un QR signé OU un code tapé à la main. La saisie
        # manuelle est le repli quand le QR est illisible — écran fissuré,
        # impression abîmée, mauvaise lumière. Elle ne fonctionnait
        # qu'hors-ligne. Voir scan_admission.py pour le raisonnement complet.
        import scan_admission
        try:
            code_invite, mode = scan_admission.resoudre(data.get("qr", ""), ev.cle_hmac)
        except scan_admission.AdmissionRefusee as refus:
            return jsonify({"autorise": False, "raison": refus.raison})
        s = db()
        inv, raison = _invite_a_la_porte(s, evenement_id, code_invite)
        if not inv:
            return jsonify({"autorise": False, "raison": raison})
        table = s.get(Table, inv.table_id) if inv.table_id else None
        # ADR-009 : la règle de la porte (sans « oui », moments, usage unique)
        # est tranchée par porte.decider, la même pour les quatre routes.
        # Vue « porte » : ni téléphone, ni message RSVP, ni réponses aux
        # questions personnalisées. L'agent voit ce qu'il lui faut pour
        # faire entrer et placer — rien de plus. L'organisateur connecté,
        # lui, garde la fiche complète (route /verifier-qr).
        # `mode` : l'agent voit d'où vient l'autorisation. Un code tapé n'est
        # pas un QR vérifié, et l'interface ne doit pas les confondre.
        import porte_base
        v = porte_base.verdict(s, ev, inv, str(data.get("moment") or ""))
        return jsonify(porte_base.reponse_verifier(
            v, inv, inv.to_dict_porte(), table.nom if table else None, mode,
            porte_base.peut_forcer(s, _cle_du_scanner())))

    @app.post("/api/scan/<evenement_id>/confirmer")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def scan_confirmer(evenement_id):
        ev = _ev_via_scanner(evenement_id)
        if not ev:
            return _refus_scanner()
        data = request.get_json(force=True, silent=True) or {}
        s = db()
        inv, raison = _invite_a_la_porte(s, evenement_id, data.get("code", ""))
        if not inv:
            return jsonify({"erreur": raison}), 404
        # Chaque arrivée porte la clé qui l'a laissée entrer. Le lendemain,
        # « qui a fait entrer les 14 personnes hors liste ? » a une réponse.
        # Finalité écrite : attribution, JAMAIS surveillance — aucun écran de
        # « productivité par agent » ne doit naître de cette colonne.
        #
        # SCAN-01 : elle porte aussi COMMENT. Le mode est DÉDUIT de ce que le
        # client sait produire — seul un payload correctement signé pour CET
        # invité vaut « scanné ». Un champ déclaratif aurait suffi à n'importe
        # quel appelant pour s'attribuer la preuve forte.
        #
        # ADR-009 : la règle de la porte et le passage forcé (porte_base).
        import porte_base
        import scan_admission
        cle_id = _cle_du_scanner()
        corps, statut = porte_base.confirmer(
            s, ev, inv, data, cle_id, porte_base.peut_forcer(s, cle_id),
            scan_admission.mode_de_confirmation(data.get("qr"), inv.code, ev.cle_hmac),
            compte=ev.compte)
        return jsonify(corps), statut

    # La CONFIGURATION historique de la carte a ete retiree le 2026-08-24 :
    # /api/evenements/<id>/palette (couleurs deduites de la photo) et
    # /api/evenements/<id>/apercu-design (apercu live du theme). Elles ne
    # servaient qu'a DesignPanel, remplace par le studio.
    #
    # Le moteur historique (`invitations.generer_images`) est parti à son tour
    # le 2026-11-19 (ADR-010) : plus aucune image de carte n'est générée.

    # ---------------------------------------------------------------
    # QR : verification (le jour J, par le scanner)
    # ---------------------------------------------------------------
    @app.post("/api/evenements/<evenement_id>/verifier-qr")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    @sec.tenant_required
    def verifier_qr(evenement_id):
        refus = _exiger("scan")
        if refus:
            return refus
        data = request.get_json(force=True, silent=True) or {}
        qr = data.get("qr", "")
        # La cle HMAC est celle de CET evenement : un QR d'un autre evenement
        # est rejete. SCAN-01 : un code tape a la main est accepte aussi — mais
        # une signature FAUSSE ne degrade jamais vers ce chemin.
        import scan_admission
        try:
            code_invite, mode = scan_admission.resoudre(qr, g.evenement.cle_hmac)
        except scan_admission.AdmissionRefusee as refus:
            return jsonify({"autorise": False, "raison": refus.raison}), 200
        s = db()
        inv, raison = _invite_a_la_porte(s, evenement_id, code_invite)
        if not inv:
            return jsonify({"autorise": False, "raison": raison}), 200
        table = s.get(Table, inv.table_id) if inv.table_id else None
        # ADR-009 : même règle que le scanner délégué ; l'organisateur peut
        # toujours forcer un passage (c'est sa porte).
        import porte_base
        v = porte_base.verdict(s, g.evenement, inv, str(data.get("moment") or ""))
        return jsonify(porte_base.reponse_verifier(
            v, inv, inv.to_dict(), table.nom if table else None, mode, True)), 200

    @app.post("/api/evenements/<evenement_id>/confirmer-arrivee")
    @sec.tenant_required
    def confirmer_arrivee(evenement_id):
        refus = _exiger("scan")
        if refus:
            return refus
        data = request.get_json(force=True, silent=True) or {}
        s = db()
        inv, raison = _invite_a_la_porte(s, evenement_id, data.get("code", ""))
        if not inv:
            return jsonify({"erreur": raison}), 404
        # SCAN-01 : le mode est déduit, jamais déclaré. Voir scan_admission.py.
        # ADR-009 : la règle de la porte ; l'organisateur peut forcer.
        import porte_base
        import scan_admission
        mode = scan_admission.mode_de_confirmation(data.get("qr"), inv.code, g.evenement.cle_hmac)
        corps, statut = porte_base.confirmer(s, g.evenement, inv, data, "", True, mode,
                                             compte=g.compte)
        if corps.get("confirme"):
            inv.statut = "arrive"
            s.commit()
        return jsonify(corps), statut

    @app.get("/api/evenements/<evenement_id>/porte")
    @sec.tenant_required
    def porte_organisateur(evenement_id):
        """La règle, les moments et les entrées (ADR-009), pour le scanner de
        l'organisateur — le même que celui de l'équipe d'accueil."""
        import porte_base
        return jsonify(porte_base.infos(db(), g.evenement, True))

    @app.get("/api/evenements/<evenement_id>/porte/codes")
    @sec.tenant_required
    def porte_codes_organisateur(evenement_id):
        """La liste hors ligne du scanner de l'organisateur : la même que
        celle de l'équipe d'accueil (porte_base.codes)."""
        refus = _exiger("scan")
        if refus:
            return refus
        import porte_base
        return jsonify(porte_base.codes(db(), g.evenement))

    @app.get("/api/evenements/<evenement_id>/invites/<invite_id>/passe.pdf")
    @sec.tenant_required
    def passe_invite(evenement_id, invite_id):
        """Le passe imprimable d'un invité sans téléphone (ADR-009, décision 4).
        Seulement après un « oui » : le papier ne contourne pas la règle."""
        refus = _exiger("scan")
        if refus:
            return refus
        import moments as _moments
        import passe_entree
        import porte
        from flask import Response
        from models import ReponseMoment
        s = db()
        inv = s.get(Invite, invite_id)
        if not inv or inv.evenement_id != evenement_id:
            return jsonify({"erreur": "Invité introuvable"}), 404
        tous = _moments.lister(s, evenement_id)
        choisis = s.scalars(select(ReponseMoment.moment_id).where(ReponseMoment.invite_id == inv.id)).all()
        noms = {m["id"]: m["nom"] for m in tous}
        siens = [noms[i] for i in porte.moments_de_l_invite(tous, inv.cote, inv.rsvp_reponse or "", choisis)]
        ev = g.evenement
        try:
            octets = passe_entree.fabriquer(ev, inv, types_evenement.titre_evenement(ev.to_dict()), siens,
                                            inv.langue or ev.langue or "fr")
        except passe_entree.PasseRefuse as r:
            return jsonify({"erreur": "Le passe suit le « oui » de l'invité.", "raison": r.raison}), 409
        return Response(octets, mimetype="application/pdf", headers={
            # Le code de l'invité, jamais son nom, dans le nom du fichier.
            "Content-Disposition": f'attachment; filename="carte-entree-{inv.code}.pdf"',
            "Cache-Control": "no-store"})

    @app.get("/api/evenements/<evenement_id>/statistiques")
    @sec.tenant_required
    def statistiques(evenement_id):
        s = db()
        # N4 : après la purge RGPD, les lignes nominatives n'existent plus —
        # on sert les statistiques agrégées figées juste avant la purge.
        if g.evenement.purge_invites_le and g.evenement.stats_archive:
            archive = json.loads(g.evenement.stats_archive)
            archive["donnees_purgees"] = True
            return jsonify(archive)
        invs = s.scalars(select(Invite).where(Invite.evenement_id == evenement_id)).all()
        total = len(invs)
        # ADR-009 : une arrivée PAR MOMENT ; on compte des INVITÉS, pas des lignes.
        arrives = s.scalar(select(func.count(func.distinct(Arrivee.invite_id)))
                           .where(Arrivee.evenement_id == evenement_id)) or 0
        confirmes = sum(1 for i in invs if i.rsvp_reponse == "present")
        absents = sum(1 for i in invs if i.rsvp_reponse == "absent")
        sans_reponse = total - confirmes - absents
        # Personnes attendues = invités confirmés + leurs accompagnants confirmés
        personnes_attendues = sum(1 + (i.rsvp_nb or 0) for i in invs if i.rsvp_reponse == "present")
        return jsonify({
            "total_invites": total,
            "confirmes": confirmes,
            "absents": absents,
            "sans_reponse": sans_reponse,
            "personnes_attendues": personnes_attendues,
            "arrives": arrives,
            "taux_presence": (arrives / total) if total else 0,
            "taux_reponse": ((confirmes + absents) / total) if total else 0,
        })

    @app.get("/api/evenements/<evenement_id>/tableau-de-bord")
    @sec.tenant_required
    def tableau_de_bord(evenement_id):
        # ADR-006, lot 6·a : la première page de l'espace de la fête. Le calcul
        # vit dans tableau_bord.py (fonction pure, testée) ; ici on ne fait que
        # lire. Après la purge RGPD, les invités n'existent plus : le résumé
        # le dit (`donnees_purgees`) au lieu d'afficher des zéros trompeurs.
        import tableau_bord
        s = db()
        invs = s.scalars(select(Invite).where(Invite.evenement_id == evenement_id)).all()
        nb_tables = s.scalar(select(func.count()).select_from(Table)
                             .where(Table.evenement_id == evenement_id)) or 0
        cles = s.scalar(select(func.count()).select_from(ClePorte).where(
            ClePorte.evenement_id == evenement_id, ClePorte.revoquee_le.is_(None))) or 0
        import messages_fete
        jour = fuseaux.aujourdhui(g.evenement.fuseau)
        du_jour = messages_fete.du_jour(_messages_vus(s, g.evenement)[0], jour)
        resume = tableau_bord.resume(g.evenement, invs, nb_tables, cles, aujourdhui=jour,
                                     messages_du_jour=du_jour)
        # « Voir la carte comme un invité » : le premier invité de la liste.
        premier = min(invs, key=lambda i: (i.nom or "", i.prenom or ""), default=None)
        resume["apercu_code"] = premier.code if premier else None
        # Le lien SIGNÉ de cet invité (audit H1) : « Voir la carte » l'ouvre.
        import liens_invite
        resume["apercu_jeton"] = liens_invite.jeton(g.evenement, premier.code) if premier else None
        return jsonify(resume)

    @app.get("/api/evenements/<evenement_id>/export-invites.csv")
    @sec.tenant_required
    def export_invites_csv(evenement_id):
        import csv as _csv
        from flask import Response
        s = db()
        invs = s.scalars(select(Invite).where(Invite.evenement_id == evenement_id)).all()
        arrivees = {a.invite_id for a in s.scalars(
            select(Arrivee).where(Arrivee.evenement_id == evenement_id)).all()}
        buf = _io.StringIO()
        w = _csv.writer(buf)
        # La bénédiction fait partie de l'export : elle vit sur l'invité et
        # part donc avec la purge des 6 mois. Plutôt que d'étendre la
        # conservation (changement de finalité), on donne aux mariés le moyen
        # d'emporter ces mots avant l'échéance. Voir benedictions.py.
        w.writerow(["Nom", "Prénom", "Côté", "Téléphone", "Code", "Réponse RSVP",
                    "Accompagnants confirmés", "Arrivé", "Message", "Vœu de l'absent"])
        for i in invs:
            w.writerow([i.nom, i.prenom, i.cote, i.telephone, i.code,
                        {"present": "Présent", "absent": "Absent"}.get(i.rsvp_reponse, "En attente"),
                        i.rsvp_nb or 0, "Oui" if i.id in arrivees else "Non",
                        (i.rsvp_message or "").replace("\n", " "),
                        (i.benediction or "").replace("\n", " ")])
        sortie = buf.getvalue()
        return Response(sortie, mimetype="text/csv", headers={
            "Content-Disposition": f'attachment; filename="invites_{evenement_id}.csv"'})

    # ---------------------------------------------------------------
    # Le fil de la fête (refonte, phase 7·a ; fil.py). Jamais public :
    # l'invité y entre par son lien personnel, les hôtes par leur session.
    # ---------------------------------------------------------------
    def _fil_invite(jeton):
        import fil as _fil
        ev, inv = _fil.invite_par_jeton(db(), jeton)
        return ev, inv

    def _fil_erreur(e):
        return jsonify({"erreur": str(e)}), getattr(e, "statut", 400)

    @app.get("/api/fil/<jeton>")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def fil_lire(jeton):
        import fil as _fil
        s = db()
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Fil introuvable"}), 404
        p = _fil.profil(s, ev, inv)
        avant = None
        if request.args.get("avant"):
            from datetime import datetime as _dt
            try:
                avant = _dt.fromisoformat(request.args["avant"])
            except ValueError:
                return jsonify({"erreur": "Date invalide"}), 400
        pubs = _fil.lister(s, ev, inv, avant=avant)
        s.commit()
        return jsonify({"profil": _fil.vue_profil(p),
                        "publications": pubs, "photos_actives": ev.galerie_active is not False,
                        "validation": ev.fil_validation is not False and not p.confiance})

    @app.put("/api/fil/<jeton>/profil")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def fil_profil(jeton):
        import fil as _fil
        s = db()
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Fil introuvable"}), 404
        try:
            _fil.modifier_profil(_fil.profil(s, ev, inv), request.get_json(force=True, silent=True) or {})
        except _fil.FilErreur as e:
            s.rollback()
            return _fil_erreur(e)
        s.commit()
        return jsonify({"ok": True})

    @app.post("/api/fil/<jeton>/publications")
    @limiter.limit(config.RATE_LIMIT_UPLOAD)
    def fil_publier(jeton):
        import fil as _fil
        s = db()
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Fil introuvable"}), 404
        try:
            pub = _fil.publier(s, ev, inv, request.form.get("texte"), request.files.getlist("photos"),
                               storage.get_storage(), lambda f: images_sures.ouvrir(f.stream))
        except _fil.FilErreur as e:
            s.rollback()
            return _fil_erreur(e)
        s.commit()
        if pub.etat == "attente":
            # L'organisateur doit valider : il est prévenu sur son téléphone,
            # avec les boutons Publier / Retirer (ADR-011).
            import notifications as _notif
            _notif.prevenir(s, ev, "publication_attente", ids=[pub.id], nom=_fil.profil(s, ev, inv).nom_affiche,
                            extrait=pub.texte, n=len([f for f in request.files.getlist("photos") if f]))
        else:
            # Parue tout de suite : les autres invités abonnés sont prévenus (ADR-012).
            import notifications as _notif
            _notif.publication_parue(s, ev, pub)
        return jsonify(_fil.vue(s, ev, pub, inv.id)), 201

    @app.delete("/api/fil/<jeton>/publications/<pid>")
    def fil_supprimer(jeton, pid):
        import fil as _fil
        s = db()
        ev, inv = _fil_invite(jeton)
        pub = _fil.publication(s, ev, pid) if inv else None
        if not pub or pub.invite_id != inv.id:
            return jsonify({"erreur": "Publication introuvable"}), 404
        pub.etat = "retiree"
        s.commit()
        return jsonify({"ok": True})

    @app.post("/api/fil/<jeton>/publications/<pid>/reaction")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def fil_reagir(jeton, pid):
        """Une des six réactions (ADR-013) ; la même une seconde fois l'enlève."""
        import fil as _fil
        s = db()
        ev, inv = _fil_invite(jeton)
        pub = _fil.publication(s, ev, pid) if inv else None
        if not pub or pub.etat != "publiee":
            return jsonify({"erreur": "Publication introuvable"}), 404
        try:
            _fil.reagir(s, pub, inv, (request.get_json(force=True, silent=True) or {}).get("reaction"))
        except _fil.FilErreur as e:
            s.rollback()
            return _fil_erreur(e)
        s.commit()
        return jsonify(_fil.vue(s, ev, pub, inv.id))

    @app.post("/api/fil/<jeton>/publications/<pid>/aime")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def fil_aime(jeton, pid):
        import fil as _fil
        s = db()
        ev, inv = _fil_invite(jeton)
        pub = _fil.publication(s, ev, pid) if inv else None
        if not pub or pub.etat != "publiee":
            return jsonify({"erreur": "Publication introuvable"}), 404
        aime = _fil.basculer_aime(s, pub, inv)
        s.commit()
        return jsonify({"aime": aime})

    @app.get("/api/fil/<jeton>/publications/<pid>/commentaires")
    def fil_commentaires(jeton, pid):
        import fil as _fil
        s = db()
        ev, inv = _fil_invite(jeton)
        pub = _fil.publication(s, ev, pid) if inv else None
        if not pub or not _fil.visible_pour(pub, inv):
            return jsonify({"erreur": "Publication introuvable"}), 404
        return jsonify(_fil.commentaires(s, ev, pub))

    @app.post("/api/fil/<jeton>/publications/<pid>/commentaires")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def fil_commenter(jeton, pid):
        import fil as _fil
        s = db()
        ev, inv = _fil_invite(jeton)
        pub = _fil.publication(s, ev, pid) if inv else None
        if not pub or pub.etat != "publiee":
            return jsonify({"erreur": "Publication introuvable"}), 404
        try:
            _fil.profil(s, ev, inv)
            _fil.commenter(s, pub, inv, (request.get_json(force=True, silent=True) or {}).get("texte"))
        except _fil.FilErreur as e:
            s.rollback()
            return _fil_erreur(e)
        s.commit()
        return jsonify(_fil.commentaires(s, ev, pub)), 201

    @app.post("/api/fil/<jeton>/publications/<pid>/signaler")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def fil_signaler(jeton, pid):
        import fil as _fil
        s = db()
        ev, inv = _fil_invite(jeton)
        pub = _fil.publication(s, ev, pid) if inv else None
        if not pub or pub.etat != "publiee":
            return jsonify({"erreur": "Publication introuvable"}), 404
        try:
            nouveau = _fil.signaler(s, pub, inv, (request.get_json(force=True, silent=True) or {}).get("motif"))
        except _fil.FilErreur as e:
            s.rollback()
            return _fil_erreur(e)
        s.commit()
        if nouveau:
            # Sans jamais dire QUI a signalé (comme l'écran de modération).
            import notifications as _notif
            _notif.prevenir(s, ev, "publication_signalee", ids=[pub.id], cle=inv.id)
        return jsonify({"ok": True})

    @app.get("/api/fil/<jeton>/photo/<media_id>")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def fil_photo(jeton, media_id):
        import fil as _fil
        s = db()
        ev, inv = _fil_invite(jeton)
        m = _fil.media_visible(s, ev, media_id, inv=inv) if inv else None
        if not m:
            return jsonify({"erreur": "Photo introuvable"}), 404
        return _servir_photo_fil(ev.id, m.nom_fichier)

    def _servir_photo_fil(evenement_id, nom):
        try:
            donnees = storage.get_storage().read(f"{evenement_id}/fil/{nom}")
        except Exception:
            donnees = None
        if donnees is None:
            return jsonify({"erreur": "Photo introuvable"}), 404
        r = send_file(_io.BytesIO(donnees), mimetype="image/jpeg")
        # Jamais en cache partagé : la photo n'est pas publique.
        r.headers["Cache-Control"] = "private, max-age=3600"
        return r

    @app.get("/api/evenements/<evenement_id>/fil/moderation")
    @sec.tenant_required
    def fil_moderation(evenement_id):
        import fil as _fil
        return jsonify(_fil.moderation(db(), g.evenement))

    @app.post("/api/evenements/<evenement_id>/fil/publications/<pid>/decision")
    @sec.tenant_required
    def fil_decider(evenement_id, pid):
        import fil as _fil
        s = db()
        pub = _fil.publication(s, g.evenement, pid)
        if not pub:
            return jsonify({"erreur": "Publication introuvable"}), 404
        data = request.get_json(force=True, silent=True) or {}
        avant = pub.etat
        try:
            _fil.decider(s, g.evenement, pub, data.get("decision"), bool(data.get("confiance")))
        except _fil.FilErreur as e:
            s.rollback()
            return _fil_erreur(e)
        s.commit()
        if avant == "attente" and pub.etat == "publiee":
            # Elle PARAÎT : les autres invités abonnés sont prévenus (ADR-012).
            import notifications as _notif
            _notif.publication_parue(s, g.evenement, pub)
        return jsonify(_fil.moderation(s, g.evenement))

    @app.post("/api/evenements/<evenement_id>/fil/annonces")
    @sec.tenant_required
    def fil_annoncer(evenement_id):
        import fil as _fil
        s = db()
        try:
            pub = _fil.annoncer(s, g.evenement, (request.get_json(force=True, silent=True) or {}).get("texte"))
        except _fil.FilErreur as e:
            s.rollback()
            return _fil_erreur(e)
        s.commit()
        import notifications as _notif
        _notif.prevenir_invites(s, g.evenement, "annonce", texte=pub.texte, cle=pub.id)
        return jsonify(_fil.vue(s, g.evenement, pub)), 201

    # « Qui vient », un profil, « quitter le fil » (refonte, phase 7·c).
    @app.get("/api/fil/<jeton>/invites")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def fil_qui_vient(jeton):
        import fil as _fil
        s = db()
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Fil introuvable"}), 404
        return jsonify(_fil.qui_vient(s, ev, inv))

    @app.get("/api/fil/<jeton>/invites/<profil_id>")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def fil_profil_invite(jeton, profil_id):
        import fil as _fil
        s = db()
        ev, inv = _fil_invite(jeton)
        d = _fil.profil_public(s, ev, inv, profil_id) if inv else None
        if not d:
            return jsonify({"erreur": "Invité introuvable"}), 404
        return jsonify(d)

    # --- Les notifications du téléphone de l'INVITÉ (ADR-012) ---------------
    @app.post("/api/fil/<jeton>/push")
    @limiter.limit("30 per hour")
    def push_invite_abonner(jeton):
        import notifications as _notif
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Invitation introuvable"}), 404
        if not _notif.actif():
            return jsonify({"erreur": "Les notifications ne sont pas encore disponibles."}), 503
        d = request.get_json(force=True, silent=True) or {}
        cles = d.get("keys") if isinstance(d.get("keys"), dict) else {}
        s = db()
        try:
            prefs = _notif.abonner_invite(s, ev, inv, d.get("endpoint"), cles.get("p256dh"), cles.get("auth"),
                                          d.get("langue"), d.get("preferences") if isinstance(d.get("preferences"), dict) else None)
        except ValueError as e:
            s.rollback()
            return jsonify({"erreur": str(e) if "navigateur" in str(e) else "Abonnement invalide."}), 400
        s.commit()
        return jsonify({"preferences": prefs}), 201

    @app.post("/api/fil/<jeton>/push/lire")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def push_invite_lire(jeton):
        """POST et non GET : l'adresse de l'appareil ne va pas dans les journaux."""
        import notifications as _notif
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Invitation introuvable"}), 404
        return jsonify({"preferences": _notif.lire_invite(db(), inv, (request.get_json(force=True, silent=True) or {}).get("endpoint"))})

    @app.delete("/api/fil/<jeton>/push")
    def push_invite_desabonner(jeton):
        import notifications as _notif
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Invitation introuvable"}), 404
        s = db()
        retire = _notif.desabonner_invite(s, inv, (request.get_json(force=True, silent=True) or {}).get("endpoint"))
        s.commit()
        return jsonify({"retire": retire})

    @app.post("/api/fil/<jeton>/push/essai")
    @limiter.limit("10 per hour")
    def push_invite_essai(jeton):
        import notifications as _notif
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Invitation introuvable"}), 404
        return jsonify({"appareils": _notif.essai_invite(db(), ev, inv)})

    @app.get("/api/fil/<jeton>/manifeste.webmanifest")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def push_invite_manifeste(jeton):
        """Le manifeste de l'invité (ADR-012) : ajoutée à l'écran d'accueil
        (iPhone : condition des notifications), l'icône rouvre SA page — et
        non l'espace des organisateurs, comme le manifeste du site."""
        import notifications as _notif
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Invitation introuvable"}), 404
        lien = _notif._lien_invite(ev, inv)
        corps = {"name": _notif._nom_fete(ev)[:45], "short_name": _notif._nom_fete(ev)[:12],
                 "id": lien, "start_url": lien, "scope": "/", "display": "standalone",
                 "background_color": "#0d0a12", "theme_color": "#0d0a12",
                 "icons": [{"src": "/icone-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any maskable"},
                           {"src": "/icone-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}]}
        r = app.response_class(json.dumps(corps, ensure_ascii=False), mimetype="application/manifest+json")
        r.headers["Cache-Control"] = "private, no-store"
        r.headers["X-Robots-Tag"] = "noindex"
        return r

    @app.post("/api/fil/<jeton>/quitter")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def fil_quitter(jeton):
        import fil as _fil
        s = db()
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Fil introuvable"}), 404
        n = _fil.quitter(s, ev, inv, storage.get_storage())
        import notifications as _notif
        _notif.oublier_invite(s, inv)
        s.commit()
        return jsonify({"ok": True, "publications_effacees": n})

    # Les salons (refonte, phase 7·b ; salons.py).
    @app.get("/api/fil/<jeton>/salons")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def salons_invite(jeton):
        import salons as _salons
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Fil introuvable"}), 404
        return jsonify(_salons.salons_de(db(), ev, inv))

    @app.get("/api/fil/<jeton>/salons/<cle>")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def salon_lire(jeton, cle):
        import salons as _salons
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Fil introuvable"}), 404
        try:
            return jsonify(_salons.messages(db(), ev, cle, inv=inv))
        except _salons.SalonErreur as e:
            return _fil_erreur(e)

    @app.post("/api/fil/<jeton>/salons/<cle>")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def salon_ecrire(jeton, cle):
        import fil as _fil
        import salons as _salons
        s = db()
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Fil introuvable"}), 404
        d = request.get_json(force=True, silent=True) or {}
        try:
            _fil.profil(s, ev, inv)
            _salons.ecrire(s, ev, cle, d.get("texte"), inv=inv, repond_a=d.get("repond_a"))
        except _salons.SalonErreur as e:
            s.rollback()
            return _fil_erreur(e)
        s.commit()
        return jsonify(_salons.messages(s, ev, cle, inv=inv)), 201

    # Le menu des messages (ADR-013) : réagir, supprimer le sien, signaler.
    @app.post("/api/fil/<jeton>/salons/<cle>/messages/<mid>/reaction")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def salon_reagir(jeton, cle, mid):
        import salons as _salons
        s = db()
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Fil introuvable"}), 404
        try:
            _salons.reagir(s, ev, cle, mid, inv, (request.get_json(force=True, silent=True) or {}).get("reaction"))
        except _salons.SalonErreur as e:
            s.rollback()
            return _fil_erreur(e)
        s.commit()
        return jsonify(_salons.messages(s, ev, cle, inv=inv))

    @app.delete("/api/fil/<jeton>/salons/<cle>/messages/<mid>")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def salon_supprimer_le_mien(jeton, cle, mid):
        import salons as _salons
        s = db()
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Fil introuvable"}), 404
        try:
            _salons.supprimer_le_mien(s, ev, cle, mid, inv)
        except _salons.SalonErreur as e:
            s.rollback()
            return _fil_erreur(e)
        s.commit()
        return jsonify(_salons.messages(s, ev, cle, inv=inv))

    @app.post("/api/fil/<jeton>/salons/<cle>/messages/<mid>/signaler")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def salon_signaler(jeton, cle, mid):
        import salons as _salons
        s = db()
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Fil introuvable"}), 404
        try:
            nouveau = _salons.signaler(s, ev, cle, mid, inv, (request.get_json(force=True, silent=True) or {}).get("motif"))
        except _salons.SalonErreur as e:
            s.rollback()
            return _fil_erreur(e)
        s.commit()
        if nouveau:
            # Les organisateurs sont prévenus sur leur téléphone, sans le nom
            # de celui qui signale (ADR-011, ADR-013).
            import notifications as _notif
            _notif.prevenir(s, ev, "message_signale", ids=[mid], cle=inv.id, salon=cle)
        return jsonify({"ok": True})

    @app.get("/api/evenements/<evenement_id>/salons")
    @sec.tenant_required
    def salons_hotes(evenement_id):
        import salons as _salons
        return jsonify(_salons.salons_de(db(), g.evenement, hotes=True))

    @app.get("/api/evenements/<evenement_id>/salons/<cle>")
    @sec.tenant_required
    def salon_lire_hotes(evenement_id, cle):
        import salons as _salons
        try:
            return jsonify(_salons.messages(db(), g.evenement, cle, hotes=True))
        except _salons.SalonErreur as e:
            return _fil_erreur(e)

    @app.post("/api/evenements/<evenement_id>/salons/<cle>")
    @sec.tenant_required
    def salon_ecrire_hotes(evenement_id, cle):
        import salons as _salons
        s = db()
        d = request.get_json(force=True, silent=True) or {}
        try:
            _salons.ecrire(s, g.evenement, cle, d.get("texte"), hotes=True, repond_a=d.get("repond_a"))
        except _salons.SalonErreur as e:
            s.rollback()
            return _fil_erreur(e)
        s.commit()
        return jsonify(_salons.messages(s, g.evenement, cle, hotes=True)), 201

    @app.delete("/api/evenements/<evenement_id>/salons/messages/<mid>")
    @sec.tenant_required
    def salon_retirer(evenement_id, mid):
        import salons as _salons
        s = db()
        try:
            _salons.retirer(s, g.evenement, mid)
        except _salons.SalonErreur as e:
            return _fil_erreur(e)
        s.commit()
        return jsonify({"ok": True})

    @app.get("/api/evenements/<evenement_id>/fil/mur")
    @sec.tenant_required
    def fil_mur(evenement_id):
        """Le mur de la salle : derrière la session des hôtes, sur l'ordinateur
        relié à l'écran. Jamais une adresse publique."""
        import fil as _fil
        return jsonify(_fil.mur(db(), g.evenement))

    # Les souvenirs (refonte, phase 8 ; souvenirs.py). Jamais publics.
    def _servir_souvenir(chemin):
        try:
            donnees = storage.get_storage().read(chemin)
        except Exception:
            donnees = None
        if donnees is None:
            return jsonify({"erreur": "Photo introuvable"}), 404
        r = send_file(_io.BytesIO(donnees), mimetype="image/jpeg")
        r.headers["Cache-Control"] = "private, max-age=3600"
        return r

    @app.get("/api/fil/<jeton>/souvenirs")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def souvenirs_invite(jeton):
        import souvenirs as _souv
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Souvenirs introuvables"}), 404
        return jsonify(_souv.lister(db(), ev, inv=inv))

    @app.post("/api/fil/<jeton>/souvenirs")
    @limiter.limit(config.RATE_LIMIT_UPLOAD)
    def souvenirs_deposer(jeton):
        import fil as _fil
        import souvenirs as _souv
        s = db()
        ev, inv = _fil_invite(jeton)
        if not inv:
            return jsonify({"erreur": "Souvenirs introuvables"}), 404
        refus = _exiger("souvenirs", ev)
        if refus:
            return refus
        try:
            p = _fil.profil(s, ev, inv)
            ms = _souv.deposer(s, ev, inv, p.nom_affiche, request.files.getlist("photos"), storage.get_storage(),
                               lambda f: images_sures.ouvrir(f.stream))
        except _souv.SouvenirErreur as e:
            s.rollback()
            return _fil_erreur(e)
        s.commit()
        attente = [m.id for m in ms if m.statut == "attente"]
        parues = [m for m in ms if m.statut == "publie"]
        if parues:
            import notifications as _notif_souv
            _notif_souv.souvenirs_parus(s, ev, inv.id, len(parues), parues[0].id)
        if attente:
            # Le besoin d'origine (ADR-011) : la photo attend l'organisateur,
            # qui n'est pas sur son portail pendant la fête.
            import notifications as _notif
            _notif.prevenir(s, ev, "photo_attente", ids=attente, nom=p.nom_affiche, n=len(attente))
        return jsonify({"deposees": len(ms), "attente": bool(attente)}), 201

    @app.get("/api/fil/<jeton>/souvenirs/photo/<media_id>")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def souvenir_photo(jeton, media_id):
        import souvenirs as _souv
        s = db()
        ev, inv = _fil_invite(jeton)
        m, chemin = _souv.media_visible(s, ev, media_id, inv=inv) if inv else (None, None)
        if not m:
            return jsonify({"erreur": "Photo introuvable"}), 404
        return _servir_souvenir(chemin)

    @app.get("/api/evenements/<evenement_id>/souvenirs")
    @sec.tenant_required
    def souvenirs_hotes(evenement_id):
        import souvenirs as _souv
        return jsonify(_souv.lister(db(), g.evenement, hotes=True))

    @app.get("/api/evenements/<evenement_id>/souvenirs/photo/<media_id>")
    @sec.tenant_required
    def souvenir_photo_hotes(evenement_id, media_id):
        import souvenirs as _souv
        m, chemin = _souv.media_visible(db(), g.evenement, media_id, hotes=True)
        if not m:
            return jsonify({"erreur": "Photo introuvable"}), 404
        return _servir_souvenir(chemin)

    @app.post("/api/evenements/<evenement_id>/souvenirs/<media_id>/decision")
    @sec.tenant_required
    def souvenir_decider(evenement_id, media_id):
        import souvenirs as _souv
        from models import Media as _Media
        s = db()
        m = s.get(_Media, media_id)
        avant = m.statut if m is not None else None
        try:
            _souv.decider(s, g.evenement, media_id, (request.get_json(force=True, silent=True) or {}).get("decision"))
        except _souv.SouvenirErreur as e:
            return _fil_erreur(e)
        s.commit()
        if avant == "attente" and m.statut == "publie":
            import notifications as _notif
            _notif.souvenirs_parus(s, g.evenement, m.invite_id, 1, m.id)
        return jsonify(_souv.lister(s, g.evenement, hotes=True))

    @app.get("/api/evenements/<evenement_id>/souvenirs.zip")
    @sec.tenant_required
    def souvenirs_zip(evenement_id):
        """« Tout télécharger » : les photos publiées, en un fichier."""
        import zipfile
        import souvenirs as _souv
        s = db()
        d = _souv.lister(s, g.evenement, hotes=True)
        buf = _io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_STORED) as z:
            for k, p in enumerate(x for x in d["photos"] if x["statut"] in ("publie", "fil")):
                m, chemin = _souv.media_visible(s, g.evenement, p["id"], hotes=True)
                try:
                    donnees = storage.get_storage().read(chemin) if m else None
                except Exception:
                    donnees = None
                if donnees:
                    z.writestr(f"souvenir-{k + 1:04d}.jpg", donnees)
        buf.seek(0)
        return send_file(buf, mimetype="application/zip", as_attachment=True,
                         download_name=f"souvenirs_{evenement_id}.zip")

    @app.get("/api/evenements/<evenement_id>/fil/photo/<media_id>")
    @sec.tenant_required
    def fil_photo_hotes(evenement_id, media_id):
        import fil as _fil
        m = _fil.media_visible(db(), g.evenement, media_id, hotes=True)
        if not m:
            return jsonify({"erreur": "Photo introuvable"}), 404
        return _servir_photo_fil(evenement_id, m.nom_fichier)

    # ---------------------------------------------------------------
    # Les artisans (refonte, phase 9 ; artisans.py ; décision 16).
    # ---------------------------------------------------------------
    def _artisan_erreur(e):
        return jsonify({"erreur": str(e)}), getattr(e, "statut", 400)

    @app.get("/api/artisan/moi")
    @sec.auth_required
    def artisan_moi():
        import artisans as _a
        s = db()
        a = _a.de_compte(s, g.compte)
        if not a:
            return jsonify({"artisan": None})
        pieces = [{"id": p["id"], "type": p["type"], "cree_le": p["cree_le"]} for p in _a.pieces_admin(s, a)]
        return jsonify({"artisan": _a.vue(a), "pieces": pieces})

    @app.post("/api/artisan/moi")
    @sec.auth_required
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def artisan_creer():
        import artisans as _a
        s = db()
        try:
            a = _a.creer(s, g.compte, request.get_json(force=True, silent=True) or {})
        except _a.ArtisanErreur as e:
            s.rollback()
            return _artisan_erreur(e)
        s.commit()
        return jsonify({"artisan": _a.vue(a), "pieces": []}), 201

    @app.patch("/api/artisan/moi")
    @sec.auth_required
    def artisan_modifier():
        import artisans as _a
        s = db()
        a = _a.de_compte(s, g.compte)
        if not a:
            return jsonify({"erreur": "Pas de fiche d'artisan"}), 404
        try:
            _a.modifier(a, request.get_json(force=True, silent=True) or {})
        except _a.ArtisanErreur as e:
            s.rollback()
            return _artisan_erreur(e)
        s.commit()
        return jsonify({"artisan": _a.vue(a)})

    @app.post("/api/artisan/moi/verification")
    @sec.auth_required
    @limiter.limit(config.RATE_LIMIT_UPLOAD)
    def artisan_soumettre():
        import artisans as _a
        s = db()
        a = _a.de_compte(s, g.compte)
        if not a:
            return jsonify({"erreur": "Pas de fiche d'artisan"}), 404
        try:
            _a.soumettre(s, a, request.form, request.files.get("fichier"), storage.get_storage())
        except _a.ArtisanErreur as e:
            s.rollback()
            return _artisan_erreur(e)
        journal.noter(s, "artisan_soumis", g.compte, details={"artisan_id": a.id}, commit=False)
        s.commit()
        return jsonify({"artisan": _a.vue(a)})

    @app.delete("/api/artisan/moi/pieces")
    @sec.auth_required
    def artisan_supprimer_pieces():
        import artisans as _a
        s = db()
        a = _a.de_compte(s, g.compte)
        if not a:
            return jsonify({"erreur": "Pas de fiche d'artisan"}), 404
        n = _a.supprimer_pieces(s, a, storage.get_storage())
        journal.noter(s, "artisan_pieces_supprimees", g.compte, details={"artisan_id": a.id, "pieces": n}, commit=False)
        s.commit()
        return jsonify({"supprimees": n, "artisan": _a.vue(a)})

    @app.get("/api/artisans")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def artisans_annuaire():
        import artisans as _a
        return jsonify(_a.annuaire(db(), request.args.get("metier") or None, request.args.get("ville") or None))

    @app.get("/api/artisans/<slug>")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def artisan_fiche(slug):
        import artisans as _a
        from models import Artisan
        a = db().scalar(select(Artisan).where(Artisan.slug == slug, Artisan.etat == "verifie"))
        if not a:
            return jsonify({"erreur": "Artisan introuvable"}), 404
        return jsonify(_a.vue(a, public=True))

    # Les demandes des hôtes aux artisans (refonte, phase 9·b ; demandes.py).
    def _prevenir_demande(s, d, cote, sujet, texte):
        """Prévient l'autre côté, sans jamais lui donner le courriel de celui
        qui écrit. Ne bloque pas la demande si l'envoi échoue."""
        import demandes as _d
        try:
            from html import escape as _echap
            dest = _d.destinataire(s, d, cote)
            if not dest:
                return
            lien = f"{config.PUBLIC_BASE_URL}" + ("/artisan/demandes" if cote == "hote" else f"/f/{d.evenement_id}/artisans")
            mailer.get_mailer().envoyer(dest.email, sujet, texte + (chr(10) * 2) + lien,
                                        html=mailer.gabarit_html(_echap(sujet), [_echap(texte)], bouton=("Ouvrir", lien)))
        except Exception:
            app.logger.exception("Echec du courriel de demande artisan")

    @app.post("/api/artisans/<slug>/demande")
    @sec.auth_required
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def demande_creer(slug):
        import demandes as _d
        from models import Artisan
        s = db()
        a = s.scalar(select(Artisan).where(Artisan.slug == slug))
        if not a:
            return jsonify({"erreur": "Artisan introuvable"}), 404
        data = request.get_json(force=True, silent=True) or {}
        try:
            d = _d.creer(s, g.compte, a, data.get("evenement_id"), data.get("besoin"))
        except _d.DemandeErreur as e:
            s.rollback()
            return jsonify({"erreur": str(e)}), e.statut
        s.commit()
        _prevenir_demande(s, d, "hote", "Convivio : une nouvelle demande", "Un hôte vous écrit pour sa fête. La demande vous attend dans votre espace.")
        return jsonify(_d.vue(s, d, "hote")), 201

    @app.get("/api/evenements/<evenement_id>/artisans")
    @sec.tenant_required
    def demandes_de_la_fete(evenement_id):
        import demandes as _d
        from models import DemandeArtisan
        s = db()
        ds = s.scalars(select(DemandeArtisan).where(DemandeArtisan.evenement_id == evenement_id).order_by(DemandeArtisan.cree_le.desc())).all()
        return jsonify([_d.vue(s, d, "hote") for d in ds])

    @app.get("/api/artisan/demandes")
    @sec.auth_required
    def demandes_de_l_artisan():
        import artisans as _a
        import demandes as _d
        from models import DemandeArtisan
        s = db()
        a = _a.de_compte(s, g.compte)
        if not a:
            return jsonify([])
        ds = s.scalars(select(DemandeArtisan).where(DemandeArtisan.artisan_id == a.id).order_by(DemandeArtisan.cree_le.desc())).all()
        return jsonify([_d.vue(s, d, "artisan") for d in ds])

    @app.post("/api/demandes/<demande_id>/messages")
    @sec.auth_required
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def demande_ecrire(demande_id):
        import demandes as _d
        s = db()
        d, cote = _d.du_cote(s, g.compte, demande_id)
        if not d:
            return jsonify({"erreur": "Demande introuvable"}), 404
        try:
            _d.ecrire(s, d, cote, (request.get_json(force=True, silent=True) or {}).get("texte"))
        except _d.DemandeErreur as e:
            s.rollback()
            return jsonify({"erreur": str(e)}), e.statut
        s.commit()
        _prevenir_demande(s, d, cote, "Convivio : un nouveau message", "Vous avez un nouveau message au sujet d'une demande.")
        return jsonify(_d.vue(s, d, cote)), 201

    @app.post("/api/artisan/demandes/<demande_id>/reponse")
    @sec.auth_required
    def demande_repondre(demande_id):
        import demandes as _d
        s = db()
        d, cote = _d.du_cote(s, g.compte, demande_id)
        if not d or cote != "artisan":
            return jsonify({"erreur": "Demande introuvable"}), 404
        data = request.get_json(force=True, silent=True) or {}
        try:
            _d.repondre(s, d, bool(data.get("disponible")), data.get("texte"))
        except _d.DemandeErreur as e:
            s.rollback()
            return jsonify({"erreur": str(e)}), e.statut
        s.commit()
        _prevenir_demande(s, d, "artisan", "Convivio : l'artisan vous a répondu",
                          "L'artisan est disponible pour votre fête." if d.etat == "disponible" else "L'artisan n'est pas disponible pour votre fête.")
        return jsonify(_d.vue(s, d, "artisan"))

    @app.post("/api/demandes/<demande_id>/clore")
    @sec.auth_required
    def demande_clore(demande_id):
        import demandes as _d
        s = db()
        d, cote = _d.du_cote(s, g.compte, demande_id)
        if not d:
            return jsonify({"erreur": "Demande introuvable"}), 404
        _d.clore(d)
        s.commit()
        return jsonify(_d.vue(s, d, cote))

    # Le support (refonte, phase 10·c ; support.py).
    @app.get("/api/admin/support")
    @sec.admin_required
    def admin_support_chercher():
        import support as _sup
        return jsonify(_sup.chercher(db(), request.args.get("q", "")))

    @app.get("/api/admin/support/comptes/<compte_id>")
    @sec.admin_required
    def admin_support_fiche(compte_id):
        import support as _sup
        d = _sup.fiche(db(), compte_id)
        if not d:
            return jsonify({"erreur": "Compte introuvable"}), 404
        return jsonify(d)

    @app.post("/api/admin/support/comptes/<compte_id>/lien")
    @sec.admin_required
    def admin_support_lien(compte_id):
        import support as _sup
        s = db()
        c = s.get(Compte, compte_id)
        if not c:
            return jsonify({"erreur": "Compte introuvable"}), 404
        try:
            envoye = _sup.renvoyer_lien(s, c)
        except _sup.SupportRefuse as e:
            return jsonify({"erreur": str(e)}), 409
        journal.noter(s, "support_lien_renvoye", c, acteur=g.compte, details={"envoye": envoye})
        if not envoye:
            return jsonify({"erreur": "Le courriel n'est pas parti. Réessayez plus tard."}), 502
        return jsonify(_sup.fiche(s, compte_id))

    @app.post("/api/admin/support/comptes/<compte_id>/deconnexion")
    @sec.admin_required
    def admin_support_deconnexion(compte_id):
        import support as _sup
        s = db()
        c = s.get(Compte, compte_id)
        if not c:
            return jsonify({"erreur": "Compte introuvable"}), 404
        _sup.deconnecter(s, c)
        journal.noter(s, "support_deconnexion", c, acteur=g.compte, commit=False)
        s.commit()
        return jsonify(_sup.fiche(s, compte_id))

    def _proprio(s, evenement_id):
        ev = s.get(Evenement, evenement_id)
        return s.get(Compte, ev.compte_id) if ev else None

    # Les signalements confiés à l'équipe (refonte, phase 10·b ; escalade.py).
    @app.post("/api/evenements/<evenement_id>/fil/publications/<pid>/aide")
    @sec.tenant_required
    def fil_demander_aide(evenement_id, pid):
        import escalade as _esc
        import fil as _fil
        s = db()
        pub = _fil.publication(s, g.evenement, pid)
        if not pub:
            return jsonify({"erreur": "Publication introuvable"}), 404
        try:
            _esc.demander_aide(s, g.evenement, pub)
        except _esc.EscaladeErreur as e:
            return jsonify({"erreur": str(e)}), e.statut
        journal.noter(s, "signalement_aide_demandee", g.compte, details={"publication_id": pub.id}, commit=False)
        s.commit()
        return jsonify(_fil.moderation(s, g.evenement))

    @app.get("/api/admin/signalements")
    @sec.admin_required
    def admin_signalements():
        import escalade as _esc
        return jsonify(_esc.lister(db(), ouverts=request.args.get("etat", "ouverts") != "traites"))

    @app.get("/api/admin/signalements/<pid>")
    @sec.admin_required
    def admin_signalement(pid):
        import escalade as _esc
        d = _esc.detail(db(), pid)
        if not d:
            return jsonify({"erreur": "Signalement introuvable"}), 404
        return jsonify(d)

    @app.get("/api/admin/signalements/<pid>/photo/<media_id>")
    @sec.admin_required
    def admin_signalement_photo(pid, media_id):
        """La photo NETTE : seulement à la demande, journalisée, sans cache.
        L'écran la montre d'abord floutée."""
        import escalade as _esc
        s = db()
        m = _esc.photo(s, pid, media_id)
        if not m:
            return jsonify({"erreur": "Photo introuvable"}), 404
        try:
            donnees = storage.get_storage().read(f"{m.evenement_id}/fil/{m.nom_fichier}")
        except Exception:
            donnees = None
        if not donnees:
            return jsonify({"erreur": "Photo introuvable"}), 404
        # Le compte CONCERNÉ (les hôtes) et l'admin comme acteur, comme la
        # console : sinon le journal d'un compte, au support, ne montrerait
        # pas ce que l'équipe a fait chez lui (corrigé le 2026-11-12, 10·c).
        journal.noter(s, "signalement_photo_vue", _proprio(s, m.evenement_id), acteur=g.compte,
                      details={"publication_id": pid, "media_id": media_id})
        r = send_file(_io.BytesIO(donnees), mimetype="image/jpeg")
        r.headers["Cache-Control"] = "no-store"
        return r

    @app.post("/api/admin/signalements/<pid>/decision")
    @sec.admin_required
    def admin_signalement_decider(pid):
        import escalade as _esc
        s = db()
        decision = (request.get_json(force=True, silent=True) or {}).get("decision")
        try:
            pub = _esc.decider(s, pid, decision)
        except _esc.EscaladeErreur as e:
            s.rollback()
            return jsonify({"erreur": str(e)}), e.statut
        action = {"retirer": "signalement_retire", "garder": "signalement_garde", "suspendre": "signalement_suspendu"}[decision]
        journal.noter(s, action, _proprio(s, pub.evenement_id), acteur=g.compte,
                      details={"publication_id": pub.id, "evenement_id": pub.evenement_id}, commit=False)
        s.commit()
        return jsonify(_esc.detail(s, pid))

    @app.get("/api/admin/artisans")
    @sec.admin_required
    def admin_artisans():
        import artisans as _a
        from models import Artisan
        etat = request.args.get("etat") or "a_verifier"
        rows = db().scalars(select(Artisan).where(Artisan.etat == etat).order_by(Artisan.consentement_le)).all()
        return jsonify([_a.vue(a) for a in rows])

    @app.get("/api/admin/artisans/<artisan_id>")
    @sec.admin_required
    def admin_artisan(artisan_id):
        import artisans as _a
        from models import Artisan
        s = db()
        a = s.get(Artisan, artisan_id)
        if not a:
            return jsonify({"erreur": "Artisan introuvable"}), 404
        return jsonify({"artisan": _a.vue(a), "pieces": _a.pieces_admin(s, a)})

    @app.get("/api/admin/artisans/<artisan_id>/pieces/<piece_id>")
    @sec.admin_required
    def admin_artisan_piece(artisan_id, piece_id):
        """La pièce, déchiffrée pour l'administration seulement ; chaque
        lecture est journalisée ; jamais mise en cache."""
        import artisans as _a
        from models import Artisan
        s = db()
        a = s.get(Artisan, artisan_id)
        donnees, type_mime = _a.fichier_admin(s, a, piece_id, storage.get_storage()) if a else (None, None)
        if not donnees:
            return jsonify({"erreur": "Pièce introuvable"}), 404
        # L'artisan concerné, l'admin comme acteur (corrigé le 2026-11-12, 10·c :
        # l'admin était noté comme compte concerné).
        journal.noter(s, "artisan_piece_lue", s.get(Compte, a.compte_id), acteur=g.compte,
                      details={"artisan_id": a.id, "piece_id": piece_id})
        r = send_file(_io.BytesIO(donnees), mimetype=type_mime)
        r.headers["Cache-Control"] = "no-store"
        return r

    @app.post("/api/admin/artisans/<artisan_id>/decision")
    @sec.admin_required
    def admin_artisan_decider(artisan_id):
        import artisans as _a
        from models import Artisan
        s = db()
        a = s.get(Artisan, artisan_id)
        if not a:
            return jsonify({"erreur": "Artisan introuvable"}), 404
        data = request.get_json(force=True, silent=True) or {}
        try:
            _a.decider(a, data.get("decision"), data.get("motif"))
        except _a.ArtisanErreur as e:
            s.rollback()
            return _artisan_erreur(e)
        action = {"verifie": "artisan_verifie", "precisions": "artisan_precisions", "refuse": "artisan_refuse"}[a.etat]
        journal.noter(s, action, s.get(Compte, a.compte_id), acteur=g.compte,
                      details={"artisan_id": a.id, "motif": a.motif}, commit=False)
        s.commit()
        # La page de l'artisan promet un courriel « dans tous les cas » : il
        # part ici, sans bloquer la décision si l'envoi échoue.
        try:
            from html import escape as _echap
            compte_artisan = s.get(Compte, a.compte_id)
            sujets = {"verifie": "Convivio : votre fiche est vérifiée",
                      "precisions": "Convivio : nous avons besoin de précisions",
                      "refuse": "Convivio : votre fiche n'a pas été retenue"}
            textes = {"verifie": "Votre fiche est vérifiée : elle paraît maintenant dans l'annuaire des artisans.",
                      "precisions": "Nous avons besoin de précisions pour vérifier votre fiche.",
                      "refuse": "Votre fiche n'a pas été retenue."}
            paragraphes = [textes[a.etat]] + ([f"Notre message : {a.motif}"] if a.motif else [])
            lien = f"{config.PUBLIC_BASE_URL}/artisan/fiche"
            mailer.get_mailer().envoyer(compte_artisan.email, sujets[a.etat], (chr(10) * 2).join(paragraphes + [lien]),
                                        html=mailer.gabarit_html(sujets[a.etat], [_echap(x) for x in paragraphes], bouton=("Ouvrir mon espace", lien)))
        except Exception:
            app.logger.exception("Echec du courriel de decision artisan")
        return jsonify({"artisan": _a.vue(a)})

    # L'ancienne galerie PUBLIQUE (/api/galerie/…) a été retirée le
    # 2026-11-12 (ADR-007, décision 17) : les photos ne sont jamais
    # publiques. Les souvenirs (souvenirs.py) passent par le lien de
    # l'invité ou la session des hôtes, avec les mêmes filtres.

    @app.get("/api/evenements/<evenement_id>/export-traiteur.csv")
    @sec.tenant_required
    def export_traiteur_csv(evenement_id):
        """La liste du traiteur (refonte, phase 5) : une ligne par PERSONNE
        qui vient, son menu, et les allergies du foyer — seulement celles
        données avec l'accord de l'invité (reponse_invite.py)."""
        import csv as _csv
        from flask import Response
        s = db()
        invs = s.scalars(select(Invite).where(Invite.evenement_id == evenement_id,
                                              Invite.rsvp_reponse == "present")).all()
        buf = _io.StringIO()
        w = _csv.writer(buf)
        w.writerow(["Foyer", "Personne", "Menu", "Allergies ou régime (avec accord)", "Table"])
        tables = {t.id: t.nom for t in s.scalars(select(Table).where(Table.evenement_id == evenement_id)).all()}
        for i in sorted(invs, key=lambda x: (x.nom or "", x.prenom or "")):
            extra = json.loads(i.rsvp_extra or "{}")
            menus = extra.get("_menus") if isinstance(extra.get("_menus"), list) else []
            noms = [f"{i.prenom} {i.nom}".strip()] + json.loads(i.accompagnants or "[]")
            for k in range(1 + (i.rsvp_nb or 0)):
                w.writerow([f"{i.prenom} {i.nom}".strip(), noms[k] if k < len(noms) else f"+{k}",
                            menus[k] if k < len(menus) else "", (i.allergies or "") if k == 0 else "",
                            tables.get(i.table_id, "")])
        return Response(buf.getvalue(), mimetype="text/csv", headers={
            "Content-Disposition": f'attachment; filename="traiteur_{evenement_id}.csv"'})

    @app.get("/api/evenements/<evenement_id>/export-accueil.csv")
    @sec.tenant_required
    def export_accueil_csv(evenement_id):
        """La liste de l'accueil (refonte, phase 5, maquette Exports) : ceux qui
        viennent, leur table et leurs places. Ni contact ni réponse détaillée :
        l'accueil n'en a pas besoin."""
        import csv as _csv
        import plan_table
        from flask import Response
        s = db()
        invs = s.scalars(select(Invite).where(Invite.evenement_id == evenement_id,
                                              Invite.rsvp_reponse == "present")).all()
        tables = {t.id: t.nom for t in s.scalars(select(Table).where(Table.evenement_id == evenement_id)).all()}
        buf = _io.StringIO()
        w = _csv.writer(buf)
        w.writerow(["Nom", "Prénom", "Table", "Places"])
        for i in sorted(invs, key=lambda x: (x.nom or "", x.prenom or "")):
            w.writerow([i.nom, i.prenom, tables.get(i.table_id, ""), plan_table.places(i)])
        return Response(buf.getvalue(), mimetype="text/csv", headers={
            "Content-Disposition": f'attachment; filename="accueil_{evenement_id}.csv"'})

    @app.get("/api/evenements/<evenement_id>/rapport.pdf")
    @sec.tenant_required
    def rapport_pdf(evenement_id):
        from fpdf import FPDF
        from fpdf.enums import XPos, YPos
        from flask import Response
        SAUT = {"new_x": XPos.LMARGIN, "new_y": YPos.NEXT}  # remplace l'ancien ln=1

        def lat(t):  # core fonts = latin-1 ; on remplace les caractères hors plage
            return str(t or "").encode("latin-1", "replace").decode("latin-1")

        s = db()
        ev = g.evenement
        invs = s.scalars(select(Invite).where(Invite.evenement_id == evenement_id)).all()
        arrivees = {a.invite_id for a in s.scalars(
            select(Arrivee).where(Arrivee.evenement_id == evenement_id)).all()}
        titre = types_evenement.titre_evenement(ev.to_dict())
        nb_arrives = len(arrivees)

        pdf = FPDF()
        pdf.add_page()
        pdf.set_font("Helvetica", "B", 18)
        pdf.cell(0, 12, lat(titre), **SAUT)
        pdf.set_font("Helvetica", "", 11)
        pdf.cell(0, 7, lat(f"Rapport de présence — {ev.date_ceremonie or ''}  {ev.heure_ceremonie or ''}"), **SAUT)
        pdf.cell(0, 7, lat(f"Invités : {len(invs)}   |   Arrivés : {nb_arrives}   |   "
                           f"Taux de présence : {round(100*nb_arrives/len(invs)) if invs else 0}%"), **SAUT)
        pdf.ln(3)

        pdf.set_font("Helvetica", "B", 10)
        pdf.cell(70, 8, "Invité", border=1)
        pdf.cell(45, 8, "RSVP", border=1)
        pdf.cell(30, 8, "Arrivé", border=1, **SAUT)
        pdf.set_font("Helvetica", "", 10)
        for i in invs:
            rsvp = {"present": "Présent", "absent": "Absent"}.get(i.rsvp_reponse, "En attente")
            pdf.cell(70, 7, lat(f"{i.prenom} {i.nom}".strip()), border=1)
            pdf.cell(45, 7, lat(rsvp), border=1)
            pdf.cell(30, 7, "Oui" if i.id in arrivees else "Non", border=1, **SAUT)

        sortie = bytes(pdf.output())
        return Response(sortie, mimetype="application/pdf", headers={
            "Content-Disposition": f'attachment; filename="rapport_{evenement_id}.pdf"'})

    # ---------------------------------------------------------------
    # Génération des invitations (recto/verso + QR) — RETIRÉE le 2026-11-19
    # (ADR-010). Partent avec elle : /generer, /cartes.zip et les images
    # /invites/<code>/apercu|recto|verso. Le QR signé ne sort plus que par la
    # carte d'entrée (rsvp_qr, après un « oui ») et le passe imprimable.
    # ---------------------------------------------------------------
    # Paiement
    # ---------------------------------------------------------------
    def _devis(ev, plan):
        """Ce que coûte une formule pour CETTE fête : (devis, None) ou (None, réponse d'erreur).

        Monter de formule ne fait payer que la DIFFÉRENCE (2026-11-12) : avec
        trois formules, passer d'Essentiel à Signature devient courant, et la
        route débitait jusqu'ici le plein prix une seconde fois. Redescendre,
        ou repayer la même formule, n'a pas de sens : refusé. Le même calcul
        sert l'écran (GET devis) et le débit (POST payer) : ce que la page
        annonce est ce que la carte paie."""
        if plan not in config.FORMULES:
            return None, (jsonify({"erreur": "Plan invalide"}), 400)
        import droits
        requis = ev.to_dict()["droits"]["requis"]
        if not ev.droits_complets and not droits.couvre(plan, requis):
            return None, (jsonify({
                "erreur": f"Votre carte demande la formule {droits.NOMS[requis]} (langues ou plusieurs jours).",
                "code": "formule_trop_petite", "requis": requis}), 409)
        # La devise où la formule se PAIE (config.devise_de_paiement) : une
        # fête en USD ou en EUR paie en CAD ; une devise sans prix, refusée.
        devise = config.devise_de_paiement(ev.devise)
        if devise is None:
            return None, (jsonify({"erreur": "La formule ne se paie pas encore dans cette devise.",
                                   "code": "devise_non_prise_en_charge"}), 409)
        deja = 0
        if ev.statut_paiement == "paye":
            couvert = (jsonify({"erreur": "Votre fête est déjà couverte par cette formule ou une formule plus grande.",
                                "code": "deja_couvert"}), 409)
            # Le quota d'abord, pas seulement l'argent : une fête payée 39 $
            # avant la hausse de la grille ne repaie pas 10 $ pour la même
            # formule.
            if config.QUOTAS[plan] <= (ev.quota_invites or 0):
                return None, couvert
            payes = db().scalars(select(Paiement).where(
                Paiement.evenement_id == ev.id, Paiement.statut == "reussi")).all()
            # La différence se paie dans la devise du premier paiement : la
            # devise de la fête reste modifiable, et changer de devise ne doit
            # pas effacer ce qui a déjà été réglé.
            if payes:
                devise = (payes[0].devise or devise).upper()
            deja = int(round(sum(float(x.montant or 0) for x in payes if (x.devise or "").upper() == devise)))
        prix = config.tarif(plan, devise)
        if deja and prix - deja <= 0:
            return None, couvert
        return {"plan": plan, "devise": devise, "prix": prix, "deja_paye": deja,
                "montant": prix - deja}, None

    @app.get("/api/evenements/<evenement_id>/devis")
    @sec.tenant_required
    def devis(evenement_id):
        d, err = _devis(g.evenement, request.args.get("plan", ""))
        return err if err else jsonify(d)

    @app.post("/api/evenements/<evenement_id>/payer")
    @sec.tenant_required
    @sec.proprietaire_required
    def payer(evenement_id):
        data = request.get_json(force=True, silent=True) or {}
        plan = data.get("plan", "essentiel")
        d, err = _devis(g.evenement, plan)
        if err:
            return err
        devise, montant = d["devise"], d["montant"]
        ref = payments.nouvelle_reference()
        s = db()
        p = Paiement(evenement_id=evenement_id, montant=montant, devise=devise,
                     moyen="carte_ou_mobile", plan=plan, ref_externe=ref, statut="en_attente")
        s.add(p)
        s.commit()
        try:
            provider = payments.get_provider(devise)
            init = provider.creer_paiement(
                montant=montant, devise=devise, ref=ref,
                description=f"Plan {plan} - evenement {evenement_id}",
                return_url=f"{config.PUBLIC_BASE_URL}/paiement/retour",
                notify_url=f"{config.PUBLIC_BASE_URL}/api/paiement/webhook",
            )
        except Exception as e:
            p.statut = "echoue"
            s.commit()
            app.logger.exception("Echec initialisation paiement")
            return jsonify({"erreur": f"Initialisation du paiement impossible : {e}"}), 502
        s.commit()
        return jsonify({"url_paiement": init["url"], "ref": ref})

    @app.post("/api/paiement/webhook")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def webhook_paiement():
        """
        Callback de l'agregateur. SOURCE DE VERITE du paiement :
        on ne fait jamais confiance au retour cote navigateur.
        """
        data = request.get_json(force=True, silent=True) or request.form.to_dict() or {}
        ref = data.get("cpm_trans_id") or data.get("transaction_id") or data.get("ref")
        if not ref:
            return jsonify({"erreur": "Reference manquante"}), 400
        s = db()
        p = s.scalar(select(Paiement).where(Paiement.ref_externe == ref))
        if not p:
            # Peut-être une contribution à la cagnotte plutôt qu'un paiement de plan.
            c = s.scalar(select(Contribution).where(Contribution.ref_externe == ref))
            if c:
                return _webhook_contribution(s, c, ref)
            # …ou un livre photo (Mur de Souvenirs Phase 2).
            commande = s.scalar(select(PrintOrder).where(PrintOrder.ref_paiement == ref))
            if commande:
                if commande.statut != "brouillon":
                    return jsonify({"recu": True, "statut": commande.statut, "deja_traite": True})
                verif = payments.get_provider(commande.devise).verifier_paiement(ref)
                if verif["statut"] == "reussi" and not payments.montant_conforme(commande.montant, commande.devise, verif):
                    app.logger.error("Montant non conforme (livre) ref=%s : reçu %s %s", ref, verif.get("montant"), verif.get("devise"))
                    return jsonify({"recu": True, "statut": "montant_incorrect"})
                if verif["statut"] == "reussi":
                    import livre_photo
                    livre_photo.appliquer_paiement_livre(s, commande)
                return jsonify({"recu": True, "statut": commande.statut})
            return jsonify({"erreur": "Paiement inconnu"}), 404
        # Idempotence : si déjà traité comme réussi, ne pas rejouer.
        if p.statut == "reussi":
            return jsonify({"recu": True, "statut": "reussi", "deja_traite": True})
        provider = payments.get_provider(p.devise)
        verif = provider.verifier_paiement(ref)
        if verif["statut"] == "reussi" and not payments.montant_conforme(p.montant, p.devise, verif):
            # Audit M5 : « accepté » pour un montant moindre ne débloque rien.
            app.logger.error("Montant non conforme ref=%s : attendu %s %s, reçu %s %s",
                             ref, p.montant, p.devise, verif.get("montant"), verif.get("devise"))
            verif = {**verif, "statut": "montant_incorrect"}
        if verif["statut"] == "reussi":
            _appliquer_paiement_reussi(s, p)
        else:
            p.statut = verif["statut"]
            s.commit()
        return jsonify({"recu": True, "statut": p.statut})

    @app.get("/api/paiement/statut/<ref>")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def paiement_statut(ref):
        """Statut réel d'une transaction (plan ou cagnotte), interrogé par la
        page de retour. La vérité reste le webhook ; ici on lit seulement l'état
        en base — la page n'annonce donc jamais un succès non confirmé.
        Renvoie statut ∈ {en_attente, reussi, echoue, inconnu}."""
        s = db()
        p = s.scalar(select(Paiement).where(Paiement.ref_externe == ref))
        if p:
            return jsonify({"statut": p.statut, "type": "plan"})
        c = s.scalar(select(Contribution).where(Contribution.ref_externe == ref))
        if c:
            return jsonify({"statut": c.statut, "type": "cagnotte"})
        return jsonify({"statut": "inconnu", "type": None})

    @app.post("/api/paiement/stripe-webhook")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def webhook_stripe():
        """
        Callback Stripe (événement signé). On vérifie la signature puis on
        confirme le paiement/contribution à partir de client_reference_id.
        """
        payload = request.get_data()
        sig = request.headers.get("Stripe-Signature", "")
        # En production, la signature DOIT être valide. En dev/test (pas de
        # secret configuré), on accepte pour pouvoir simuler localement.
        if config.STRIPE_WEBHOOK_SECRET:
            if not payments.verifier_signature_stripe(payload, sig):
                return jsonify({"erreur": "Signature invalide"}), 400
        evt = request.get_json(force=True, silent=True) or {}
        type_evt = evt.get("type")
        objet = (evt.get("data") or {}).get("object") or {}
        s = db()

        # Résiliation/échec d'abonnement -> on désactive le compte concerné.
        if type_evt in ("customer.subscription.deleted", "customer.subscription.paused"):
            compte = s.scalar(select(Compte).where(
                Compte.stripe_subscription_id == objet.get("id", "—")))
            if compte:
                compte.abonnement_actif = False
                s.commit()
            return jsonify({"recu": True, "abonnement": "désactivé"})

        if type_evt != "checkout.session.completed":
            return jsonify({"recu": True, "ignore": type_evt})
        session = objet

        # Abonnement « Agence » : client_reference_id = id du compte.
        meta = session.get("metadata") or {}
        if session.get("mode") == "subscription" or meta.get("type") == "abonnement":
            compte = s.get(Compte, session.get("client_reference_id") or "")
            if compte:
                compte.abonnement_actif = True
                compte.stripe_customer_id = session.get("customer", "") or compte.stripe_customer_id
                compte.stripe_subscription_id = session.get("subscription", "") or compte.stripe_subscription_id
                s.commit()
            return jsonify({"recu": True, "abonnement": "actif"})

        ref = session.get("client_reference_id") or meta.get("ref")
        paye = session.get("payment_status") == "paid"
        # Audit M5 : le montant de la session, comparé à ce qui était demandé.
        verif_stripe = {"montant": payments.montant_stripe(session.get("amount_total"), session.get("currency")),
                        "devise": (session.get("currency") or "").upper() or None}
        if not ref:
            return jsonify({"erreur": "Référence manquante"}), 400

        def couvre(objet):
            """Payé ET pour le bon montant (audit M5). Un montant moindre est
            noté et ne débloque rien."""
            if not paye:
                return False
            if payments.montant_conforme(objet.montant, objet.devise, verif_stripe):
                return True
            app.logger.error("Montant Stripe non conforme ref=%s : attendu %s %s, reçu %s %s",
                             ref, objet.montant, objet.devise, verif_stripe["montant"], verif_stripe["devise"])
            return False

        p = s.scalar(select(Paiement).where(Paiement.ref_externe == ref))
        if p:
            if p.statut == "reussi":
                return jsonify({"recu": True, "deja_traite": True})
            if couvre(p):
                _appliquer_paiement_reussi(s, p)
            else:
                p.statut = "montant_incorrect" if paye else "echoue"; s.commit()
            return jsonify({"recu": True, "statut": p.statut})
        c = s.scalar(select(Contribution).where(Contribution.ref_externe == ref))
        if c:
            if c.statut == "reussi":
                return jsonify({"recu": True, "deja_traite": True})
            c.statut = "reussi" if couvre(c) else ("montant_incorrect" if paye else "echoue")
            s.commit()
            return jsonify({"recu": True, "statut": c.statut})
        # Livre photo (Mur de Souvenirs Phase 2) : la session Checkout signée
        # confirme le paiement -> commande payée puis envoyée au partenaire.
        commande = s.scalar(select(PrintOrder).where(PrintOrder.ref_paiement == ref))
        if commande:
            if commande.statut != "brouillon":
                return jsonify({"recu": True, "statut": commande.statut, "deja_traite": True})
            if couvre(commande):
                import livre_photo
                livre_photo.appliquer_paiement_livre(s, commande)
            return jsonify({"recu": True, "statut": commande.statut})
        return jsonify({"erreur": "Paiement inconnu"}), 404

    # ---------------------------------------------------------------
    # Galerie photo live (public : les invités déposent leurs photos)
    # ---------------------------------------------------------------
    def _credits_pro(s, evenement_id):
        """Les noms des professionnels ayant livré. Un remerciement, rien d'autre.

        Discipline de registre B : pas de logo, pas de lien « Réserver », pas
        de note sur cinq étoiles. Le jour où cet écran porte ça, on a
        transformé le souvenir d'une famille en support publicitaire.
        """
        import livraison_pro
        return livraison_pro.credit(s, evenement_id)

    # ---------------------------------------------------------------
    # Interactions galerie : likes + commentaires (Mur de Souvenirs P3).
    # Endpoints publics — empreinte anonyme, plafonds anti-abus, et la
    # galerie coupée (N5) coupe aussi les interactions.
    # ---------------------------------------------------------------
    def _media_public(s, evenement_id, photo):
        """Le média publié correspondant, ou None (+ contrôles communs)."""
        if not config.MUR_SOUVENIRS_ACTIF:
            return None, (jsonify({"erreur": "Fonction non disponible"}), 404)
        evt = s.get(Evenement, evenement_id)
        if not evt:
            return None, (jsonify({"erreur": "Événement introuvable"}), 404)
        if evt.galerie_active is not None and not evt.galerie_active:
            return None, (jsonify({"erreur": "La galerie de cet événement est désactivée"}), 403)
        from models import Media
        media = s.scalar(select(Media).where(
            Media.evenement_id == evenement_id, Media.nom_fichier == photo,
            Media.statut == "publie"))
        if not media:
            return None, (jsonify({"erreur": "Photo introuvable"}), 404)
        return media, None

    @app.get("/api/evenements/<evenement_id>/signalements")
    @sec.tenant_required
    def signalements_lister(evenement_id):
        """Ce que l'organisateur doit voir pour arbitrer : des nombres, pas des noms."""
        import signalements as _sig
        return jsonify({"photos": _sig.lister(db(), evenement_id),
                        "seuil": config.SIGNALEMENTS_MASQUAGE})

    @app.post("/api/evenements/<evenement_id>/signalements/<media_id>/retablir")
    @sec.tenant_required
    def signalements_retablir(evenement_id, media_id):
        """L'organisateur tranche : la photo revient, et les signalements tombent."""
        import signalements as _sig
        ok, erreur = _sig.retablir(db(), evenement_id, media_id)
        if not ok:
            return jsonify({"erreur": erreur}), 404
        return jsonify({"ok": True})

    # ---------------------------------------------------------------
    # Livre photo (Mur de Souvenirs Phase 2 / E5) — derrière le flag.
    # ---------------------------------------------------------------
    @app.get("/api/evenements/<evenement_id>/livre")
    @sec.tenant_required
    def livre_statut(evenement_id):
        if not config.MUR_SOUVENIRS_ACTIF:
            return jsonify({"disponible": False})
        s = db()
        commande = s.scalar(select(PrintOrder).where(
            PrintOrder.evenement_id == evenement_id))
        devise = (g.evenement.devise or "").upper()
        # Garde-fou : « commandable » seulement si un partenaire d'impression
        # est réellement branché — sinon on n'affiche pas de bouton qui
        # encaisserait sans pouvoir livrer.
        import print_provider
        try:
            print_provider.get_print_provider()
            commandable = True
        except Exception:
            commandable = False
        return jsonify({
            "disponible": commande is not None,
            "commandable": commandable,
            "commande": commande.to_dict() if commande else None,
            "prix": config.LIVRE_PRIX.get(devise),
            "devise": devise,
        })

    @app.post("/api/evenements/<evenement_id>/livre/checkout")
    @sec.tenant_required
    @sec.proprietaire_required
    def livre_checkout(evenement_id):
        """Checkout en un clic. Montant fixé CÔTÉ SERVEUR à la création du
        brouillon (config.LIVRE_PRIX) — jamais depuis le client. La
        confirmation viendra du webhook (source de vérité, PAY-01/02/03)."""
        if not config.MUR_SOUVENIRS_ACTIF:
            return jsonify({"erreur": "Fonction non disponible"}), 404
        s = db()
        commande = s.scalar(select(PrintOrder).where(
            PrintOrder.evenement_id == evenement_id))
        if not commande:
            return jsonify({"erreur": "Aucun livre proposé pour cet événement"}), 404
        if commande.statut != "brouillon":
            return jsonify({"erreur": "Ce livre est déjà commandé", "statut": commande.statut}), 409
        # Verrou juridique (droit à l'image) : imprimer les visages des invités
        # dans un produit vendu dépasse le simple partage en galerie. L'organisateur
        # (responsable de traitement) DOIT attester détenir ce droit avant tout
        # paiement. Refus explicite sinon — on n'encaisse pas sans attestation.
        data = request.get_json(force=True, silent=True) or {}
        if data.get("droit_image") is not True:
            return jsonify({"erreur": "consentement_impression_requis",
                            "message": "L'attestation du droit à l'image est obligatoire "
                                       "pour commander un livre imprimé."}), 400
        # Garde-fou anti « paiement sans livraison » : on vérifie que le
        # partenaire d'impression est configuré AVANT d'encaisser. Sans lui,
        # on refuse la commande au lieu de débiter un client qu'on ne pourra
        # pas honorer (même esprit que PAY-02).
        import print_provider
        try:
            print_provider.get_print_provider()
        except Exception:
            app.logger.warning("Checkout livre refusé : partenaire print non configuré")
            return jsonify({"erreur": "Commande temporairement indisponible"}), 503

        # --- Destination : demandée AVANT le paiement, et vérifiée ---
        #
        # On n'encaisse jamais ce qu'on ne sait pas livrer. La clientèle de
        # Convivio, ce sont des familles de la diaspora qui offrent à des
        # proches restés au pays : la destination lointaine est le cas
        # COURANT. Encaisser d'abord et découvrir ensuite que personne ne
        # dessert Ouagadougou, c'est promettre un livre qui n'arrivera pas.
        import expedition
        try:
            adr = expedition.normaliser(data.get("adresse"))
        except expedition.AdresseIncomplete as e:
            return jsonify({"erreur": "adresse_incomplete",
                            "champs": str(e),
                            "message": "Adresse de livraison incomplète."}), 400
        nb_pages = len(json.loads(commande.media_noms or "[]")) + 1
        try:
            methode = expedition.devis(
                adr, config.LIVRE_GELATO_UID, commande.devise, nb_pages,
                f"{config.PUBLIC_BASE_URL}/api/evenements/{evenement_id}/livre/pdf")
        except expedition.DestinationNonDesservie as e:
            app.logger.warning("Checkout livre refusé (destination %s) : %s",
                               adr["dest_pays"], e)
            return jsonify({
                "erreur": "destination_non_desservie",
                "message": "Nous ne pouvons pas encore livrer à cette adresse. "
                           "Aucun montant n'a été prélevé.",
            }), 409
        except Exception:
            app.logger.exception("Devis d'expedition indisponible")
            return jsonify({"erreur": "Commande temporairement indisponible"}), 503

        # Garde-fou de dernier recours : si l'expédition vers ce pays coûte
        # plus que la marge, on vend à perte. Mieux vaut refuser une commande
        # que de la subir — et le journal dit exactement combien il manque.
        reste = expedition.marge_restante(
            float(commande.montant or 0), float(config.LIVRE_COUT_PRODUCTION),
            methode["cout"], commande.devise)
        if reste < 0:
            app.logger.error(
                "Checkout livre refusé : marge négative (%.2f %s) vers %s, "
                "expédition %.2f", reste, commande.devise, adr["dest_pays"],
                methode["cout"])
            return jsonify({
                "erreur": "destination_non_desservie",
                "message": "Nous ne pouvons pas encore livrer à cette adresse. "
                           "Aucun montant n'a été prélevé.",
            }), 409

        for champ, valeur in adr.items():
            setattr(commande, champ, valeur)
        commande.expedition_uid = methode["uid"]
        commande.expedition_nom = methode["nom"]
        commande.expedition_cout = methode["cout"]

        from datetime import datetime as _dt, timezone as _tz
        ref = "LIV-" + payments.nouvelle_reference()[3:]
        commande.ref_paiement = ref
        commande.consentement_impression_le = _dt.now(_tz.utc)  # trace de conformité
        s.commit()
        try:
            provider = payments.get_provider(commande.devise)
            init = provider.creer_paiement(
                montant=float(commande.montant), devise=commande.devise, ref=ref,
                description=f"Livre photo souvenir - evenement {evenement_id}",
                return_url=f"{config.PUBLIC_BASE_URL}/paiement/retour",
                notify_url=f"{config.PUBLIC_BASE_URL}/api/paiement/webhook",
            )
        except Exception as e:
            app.logger.exception("Initialisation paiement livre en echec")
            return jsonify({"erreur": str(e)}), 502
        return jsonify({"url_paiement": init["url"], "ref": ref})

    @app.get("/api/evenements/<evenement_id>/livre/pdf")
    @sec.tenant_required
    def livre_pdf(evenement_id):
        s = db()
        commande = s.scalar(select(PrintOrder).where(
            PrintOrder.evenement_id == evenement_id))
        if not commande or not commande.pdf_cle:
            return jsonify({"erreur": "Aucun livre disponible"}), 404
        data = storage.get_storage().read(commande.pdf_cle)
        if data is None:
            return jsonify({"erreur": "PDF introuvable"}), 404
        return send_file(_io.BytesIO(data), mimetype="application/pdf",
                         download_name=f"livre_souvenir_{evenement_id}.pdf")

    # Le QR de l'ancienne galerie publique (/galerie/:id) est retiré avec elle
    # (retrait 2, 2026-11-12) : il menait à une page supprimée.

    @app.get("/api/evenements/<evenement_id>/page-qr")
    @sec.tenant_required
    def page_qr(evenement_id):
        import qrcode
        url = f"{config.PUBLIC_BASE_URL}/e/{evenement_id}"
        img = qrcode.make(url)
        buf = _io.BytesIO()
        img.save(buf, format="PNG")
        buf.seek(0)
        return send_file(buf, mimetype="image/png")

    # ---------------------------------------------------------------
    # RSVP en ligne (public : l'invité répond via son lien personnel)
    # ---------------------------------------------------------------
    def _invite_du_lien(s, ev, brut):
        """L'invité d'un LIEN personnel (liens_invite.py, audit H1) :
        (invité, None) si le lien est bon, (None, raison) sinon. Un lien sans
        signature n'ouvre que pour un code fort, pendant la fenêtre de
        transition ; tout le reste demande un nouveau lien."""
        if not ev:
            return None, None
        import liens_invite
        code, raison = liens_invite.verifier(ev, brut)
        if raison:
            return None, raison
        return s.scalar(select(Invite).where(Invite.evenement_id == ev.id, Invite.code == code)), None

    def _carte_importee_publique(ev):
        """Les faces publiques de « Ma propre carte », si elle est confirmée."""
        import carte_importee as _ci
        if not _ci.lire(ev).get("confirmee_le"):
            return None
        return _ci.public(ev, "")   # chemin relatif : le site préfixe API_BASE

    def _page_invite(s, ev, inv, compter):
        """Ce que reçoit la page de l'invité (/api/rsvp) — et, à l'identique,
        l'aperçu de l'organisateur (« Voir comme », ADR-010 D6). Une seule
        construction : l'aperçu ne peut pas montrer autre chose que la page."""
        import genres
        import mises_a_jour
        import moments as moments_page
        import reponse_invite
        evd = ev.to_dict()
        tbl = s.get(Table, inv.table_id) if inv.table_id else None
        # L'invité ouvre SON lien : on le compte (ADR-006, lot 6·b). Ce GET
        # n'est appelé que par la page une fois chargée : l'aperçu qu'un réseau
        # social fabrique en lisant le HTML ne passe pas ici.
        import suivi_invites
        # `?apercu=1` : l'organisateur regarde la carte « comme un invité » ;
        # ce n'est pas une ouverture de l'invité (refonte, phase 5).
        if compter and suivi_invites.noter_ouverture(inv):
            s.commit()
        # Pass vivant (E8) : la même URL, un contenu qui change de phase.
        import pass_vivant
        ph = pass_vivant.phase(ev.date_ceremonie, ev.fuseau)
        devoilee = pass_vivant.place_devoilee(ev.date_ceremonie, ev.fuseau)
        return {
            "phase": ph,
            "evenement": {
                "type": ev.type,
                "titre": types_evenement.titre_evenement(evd),
                "sous_titre": ev.sous_titre,
                "date": ev.date_ceremonie, "heure": ev.heure_ceremonie,
                "lieu_ceremonie": ev.lieu_ceremonie, "lieu_reception": ev.lieu_reception,
                "heure_reception": ev.heure_reception,
                "questions_rsvp": json.loads(ev.questions_rsvp or "[]"),
                # Le pass « après » renvoie vers la galerie — mais seulement si
                # l'organisateur l'a laissée ouverte (interrupteur N5).
                "galerie_active": bool(ev.galerie_active)
                if ev.galerie_active is not None else True,
                # Décision 21 : le mur de souvenirs, dès Signature.
                "souvenirs": _exiger("souvenirs", ev) is None,
                # Refonte, phase 4 : ce que les écrans de l'invité montrent.
                "nom_marie": ev.nom_marie, "nom_mariee": ev.nom_mariee,
                "genre": ev.genre or "", "ville": ev.ville or "",
                "texte_intro": ev.texte_intro or genres.phrase(ev.genre, inv.langue or ev.langue or "fr") or "",
                "date_limite": ev.date_limite_reponse or "",
                "langues": evd.get("langues") or [ev.langue or "fr"],
                "cagnotte_active": bool(ev.cagnotte_active),
                "couleur_primaire": ev.couleur_primaire or "",
                # Le mode surprise (surprise.py) : la consigne, dans SA langue.
                "surprise": bool(ev.surprise),
                "chut": surprise.mot(ev, inv.langue or ev.langue or "fr"),
                # Venir de loin (hebergement.py) : les adresses recommandées
                # par les hôtes, et le salon de covoiturage s'il est ouvert.
                "hebergements": _hebergement.lire(ev.hebergements),
                "covoiturage": bool(ev.covoiturage),
            },
            "refonte": reponse_invite.infos(s, ev, inv),
            # La page de l'invité (ADR-010, D4/D5) : ambiance, tête, formule
            # déjà rendue pour CET invité dans SA langue, ouverture.
            # Ce qui a changé depuis que CET invité a reçu son invitation.
            "changements": mises_a_jour.changements(ev, moments_page.lister(s, ev.id), inv),
            "carte": _ambiances.carte(
                ev, inv, inv.langue or ev.langue or "fr",
                storage.get_storage().exists(f"{ev.id}/photo.jpg"),
                importee=_carte_importee_publique(ev)),
            "invite": {
                "prenom": inv.prenom, "nom": inv.nom, "langue": inv.langue or "",
                # Le mot laissé en disant non (repris dans la page Absent).
                "benediction": inv.benediction or "",
                # Allocation : nombre d'accompagnants autorisés (plafond du RSVP).
                "accompagnants_max": inv.accompagnants_max or len(json.loads(inv.accompagnants or "[]")),
                "rsvp_reponse": inv.rsvp_reponse, "rsvp_nb": inv.rsvp_nb,
                "rsvp_extra": json.loads(inv.rsvp_extra or "{}"),
                # « La Place » : le nom de la table ne quitte la base QU'À
                # PARTIR du jour J. Un dévoilement qu'on peut lire dans la
                # réponse réseau n'est pas un dévoilement, c'est une animation.
                "table": (tbl.nom if tbl else None) if devoilee else None,
                "table_scellee": bool(tbl) and not devoilee,
                # L'ordre de passage (dot, délégations ; ordre_passage.py) :
                # sa délégation, son rang, qui passe avant. Rien d'autre.
                "passage": _passage_de(s, ev, inv),
            },
        }

    def _passage_de(s, ev, inv):
        import ordre_passage as _ordre
        ordre = _ordre.lire(ev.ordre_passage)
        if not ordre:
            return None
        existants = {c for (c,) in s.execute(select(Invite.cote).where(Invite.evenement_id == ev.id).distinct()).all() if c}
        return _ordre.place(ordre, existants, inv.cote)

    @app.get("/api/rsvp/<evenement_id>/<code>")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def rsvp_info(evenement_id, code):
        s = db()
        ev = s.get(Evenement, evenement_id)
        inv, raison_lien = _invite_du_lien(s, ev, code)
        if not ev or not inv:
            # « lien_a_renouveler » : un ancien lien sans signature ; la page
            # demande à l'invité de redemander son lien (rien d'autre n'est dit).
            return jsonify({"erreur": "Invitation introuvable",
                            "code": raison_lien if raison_lien == "lien_a_renouveler" else ""}), 404
        return jsonify(_page_invite(s, ev, inv, compter=not request.args.get("apercu")))

    @app.get("/api/evenements/<evenement_id>/apercu-invite")
    @sec.tenant_required
    def apercu_invite(evenement_id):
        """« Voir comme » (ADR-010, D6) : l'étape 2 montre la VRAIE page invité.

        Avec `?code=`, la réponse exacte que recevrait cet invité (sans compter
        d'ouverture). Sans code — l'étape 2 vient avant la liste —, un invité
        d'exemple (« Mariam »), jamais enregistré : objet construit en mémoire,
        hors de la session. La liste des invités accompagne la réponse pour le
        choix « Voir comme ».
        """
        s = db()
        ev = g.evenement
        code = (request.args.get("code") or "").strip()
        if code:
            inv = s.scalar(select(Invite).where(Invite.evenement_id == ev.id, Invite.code == code))
            if not inv:
                return jsonify({"erreur": "Invité introuvable"}), 404
        else:
            inv = Invite(evenement_id=ev.id, code="exemple", prenom="Mariam", nom="",
                         langue="", accompagnants="[]", rsvp_extra="{}", cote="")
        corps = _page_invite(s, ev, inv, compter=False)
        if not code:
            s.expunge(inv) if inv in s else None
        corps["invites"] = [{"code": i.code, "prenom": i.prenom or "", "nom": i.nom or ""}
                            for i in s.scalars(select(Invite).where(Invite.evenement_id == ev.id)
                                               .order_by(Invite.nom, Invite.prenom).limit(300))]
        return jsonify(corps)

    @app.get("/api/rsvp/<evenement_id>/<code>/qr.png")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def rsvp_qr(evenement_id, code):
        """Le QR signé de l'invité : sa carte d'entrée (CarteEntree.jsx).

        ADR-009 (2026-11-17) : L'INVITATION N'EST PLUS UN TITRE D'ACCÈS. Ce QR
        n'est servi qu'à un invité qui a répondu « oui ». Avant, la docstring
        disait « le lien signé EST déjà le titre d'accès » : une invitation
        transférée sur WhatsApp transférait le droit d'entrer, et un invité
        qui avait dit « non » pouvait encore afficher son QR. Sans « oui »,
        la réponse est un refus clair (403, `raison`), que la page affiche.

        Un QR déjà gardé dans le téléphone (réponse changée ensuite) ne rouvre
        rien : c'est la porte qui tranche, avec la règle de l'organisateur
        (porte.py).

        Registre A : lisible en plein soleil (grosse marge, contraste maximal),
        et rien d'autre sur l'écran.
        """
        import qrcode
        s = db()
        ev = s.get(Evenement, evenement_id)
        inv, raison_lien = _invite_du_lien(s, ev, code)
        if not ev or not inv:
            return jsonify({"erreur": "Invitation introuvable"}), 404
        if inv.rsvp_reponse != "present":
            raison = "a_decline" if inv.rsvp_reponse == "absent" else "sans_reponse"
            reponse = jsonify({"erreur": "La carte d'entrée suit votre « oui ».", "raison": raison})
            # Jamais en cache : la réponse change dès que l'invité répond.
            reponse.headers["Cache-Control"] = "no-store"
            return reponse, 403
        # Charge utile IDENTIQUE à celle de la carte imprimée (invitations.py) :
        # l'invité ne doit pas se retrouver avec deux QR différents selon qu'il
        # montre son écran ou son papier.
        # Une seule fabrique, `charge_invite`, pour l'écran comme pour le papier :
        # la garantie « deux QR identiques » n'est plus une promesse tenue par
        # quatre copies, c'est un seul appel.
        charge = qr_signing.charge_invite(inv.code, ev.cle_hmac)
        img = qrcode.make(charge, box_size=12, border=3)
        buf = _io.BytesIO()
        img.save(buf, format="PNG")
        buf.seek(0)
        # AUCUN CACHE (2026-12-02). C'était « private, max-age=300 » : après un
        # « non », le navigateur ressortait l'ancienne image pendant 5 minutes
        # (vu à l'essai de bout en bout en production), alors que l'ADR-009
        # veut le QR effacé dès que la réponse n'est plus « oui ». Le hors
        # ligne n'en dépendait pas : la carte d'entrée garde SA copie
        # (CarteEntree.jsx, localStorage) et l'efface elle-même.
        reponse = send_file(buf, mimetype="image/png")
        reponse.headers["Cache-Control"] = "no-store"
        return reponse
    @app.post("/api/rsvp/<evenement_id>/<code>")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def rsvp_repondre(evenement_id, code):
        from datetime import datetime, timezone
        import reponse_invite
        data = request.get_json(force=True, silent=True) or {}
        reponse = data.get("reponse")
        if reponse not in ("present", "absent"):
            return jsonify({"erreur": "Réponse invalide"}), 400
        s = db()
        ev = s.get(Evenement, evenement_id)
        inv, raison_lien = _invite_du_lien(s, ev, code)
        if not ev or not inv:
            return jsonify({"erreur": "Invitation introuvable"}), 404
        inv.rsvp_reponse = reponse
        # Plafond = allocation décidée par l'organisateur (modèle A) : l'invité ne
        # peut jamais confirmer plus d'accompagnants que ce qui lui est autorisé.
        alloc = inv.accompagnants_max or len(json.loads(inv.accompagnants or "[]"))
        try:
            demande = max(0, int(data.get("nb", 0) or 0))
        except (TypeError, ValueError):
            demande = 0
        inv.rsvp_nb = min(demande, alloc) if reponse == "present" else 0
        inv.rsvp_message = (data.get("message") or "")[:500]
        questions = json.loads(ev.questions_rsvp or "[]")
        inv.rsvp_extra = json.dumps(_filtrer_extra(data.get("extra"), questions), ensure_ascii=False)
        inv.rsvp_le = datetime.now(timezone.utc)
        inv.statut = "confirme" if reponse == "present" else "decline"
        inv.reponse_par = "invite"
        # Refonte, phase 4 : moments, prénoms, menus, allergies (avec accord),
        # souhaits de l'absent. Une règle enfreinte annule TOUTE la réponse :
        # l'invité ne doit pas croire avoir répondu à moitié.
        try:
            reponse_invite.enregistrer(s, ev, inv, data)
        except reponse_invite.ReponseInvalide as e:
            s.rollback()
            return jsonify({"erreur": str(e)}), 400
        s.commit()
        # Notifie l'organisateur (best effort, ne bloque jamais la réponse).
        try:
            proprietaire = s.get(Compte, ev.compte_id)
            if proprietaire:
                N = notif_i18n.strings(ev.langue)
                nom_inv = _html_echap(f"{inv.prenom} {inv.nom}".strip())
                etat = N["rsvp_present"] if reponse == "present" else N["rsvp_absent"]
                extra = (N["rsvp_extra"].format(n=inv.rsvp_nb)
                         if reponse == "present" and inv.rsvp_nb else "")
                html = mailer.gabarit_html(
                    N["rsvp_subject"],
                    [f"<b>{nom_inv}</b> {etat}.{extra}"],
                    bouton=(N["rsvp_see_guests"], f"{config.PUBLIC_BASE_URL}/evenements/{ev.id}"))
                mailer.get_mailer().envoyer(
                    proprietaire.email, N["rsvp_subject"],
                    f"{nom_inv} {etat}.{extra}", html=html)
        except Exception:
            app.logger.exception("Echec notification RSVP")
        # Et sur son téléphone (ADR-011) : chaque réponse, oui ou non.
        import notifications as _notif
        _notif.prevenir(s, ev, "rsvp_oui" if reponse == "present" else "rsvp_non", ids=[inv.id],
                        nom=f"{inv.prenom} {inv.nom}".strip(), n=inv.rsvp_nb if reponse == "present" else 0,
                        cle=inv.rsvp_le.isoformat())
        # « La Place » (E8) : la table n'est révélée qu'à partir du jour J.
        # Avant, l'invité apprend qu'une place l'attend — pas laquelle. Le
        # scellement est appliqué ici aussi, sinon il suffirait de renvoyer le
        # RSVP pour l'ouvrir en avance.
        import pass_vivant
        tbl = s.get(Table, inv.table_id) if inv.table_id else None
        devoilee = pass_vivant.place_devoilee(ev.date_ceremonie, ev.fuseau)
        return jsonify({"ok": True,
                        # « La Place » (E8) : la table n'est révélée qu'à
                        # partir du jour J — y compris ici, sinon le RSVP
                        # serait une porte dérobée vers le nom de la table.
                        "table": (tbl.nom if tbl else None) if devoilee else None,
                        "table_scellee": bool(tbl) and not devoilee,
                        # « La parole des absents » : au « non », la page ne se
                        # ferme pas — elle propose de laisser un vœu. On le dit
                        # ici pour que le client sache ouvrir cette branche.
                        "peut_benir": reponse == "absent",
                        "benediction": inv.benediction or ""})

    # ---------------------------------------------------------------
    # La parole des absents : le « non » devient une porte, pas un mur.
    # Voir benedictions.py.
    # ---------------------------------------------------------------
    @app.post("/api/rsvp/<evenement_id>/<code>/benediction")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def rsvp_benir(evenement_id, code):
        """L'invité qui ne peut pas venir laisse ses mots.

        Aucun compte, aucune inscription : le lien signé sait déjà qui écrit,
        donc le message arrive nominatif. C'est aussi ce qui rend la
        modération triviale — seul un invité peut écrire.
        """
        import benedictions
        s = db()
        ev = s.get(Evenement, evenement_id)
        inv, raison_lien = _invite_du_lien(s, ev, code)
        if not ev or not inv:
            return jsonify({"erreur": "Invitation introuvable"}), 404
        data = request.get_json(force=True, silent=True) or {}
        nouveau = benedictions.enregistrer(s, inv, data.get("texte"))

        # Notifie les mariés — mais seulement à la première parole, et jamais
        # si le texte est vide (effacer son mot ne s'annonce pas).
        if nouveau and (inv.benediction or "").strip():
            try:
                proprietaire = s.get(Compte, ev.compte_id)
                if proprietaire:
                    N = notif_i18n.strings(ev.langue)
                    auteur = f"{inv.prenom} {inv.nom}".strip()
                    auteur_html = _html_echap(auteur)
                    html = mailer.gabarit_html(
                        N["benediction_subject"],
                        [N["benediction_p1"].format(auteur=auteur_html)],
                        bouton=(N["benediction_btn"],
                                f"{config.PUBLIC_BASE_URL}/evenements/{ev.id}"))
                    mailer.get_mailer().envoyer(
                        proprietaire.email, N["benediction_subject"],
                        N["benediction_text"].format(auteur=auteur), html=html)
            except Exception:
                app.logger.exception("Echec notification benediction")
        return jsonify({"ok": True, "benediction": inv.benediction or ""})

    @app.get("/api/evenements/<evenement_id>/benedictions")
    @sec.tenant_required
    def lister_benedictions(evenement_id):
        """Les vœux reçus, côté mariés — avec le dénominateur honnête.

        `absents` dit combien de personnes ont décliné : si le nombre est
        proche de zéro, cette fonctionnalité est un poids mort et il faut
        pouvoir le constater plutôt que de l'espérer.
        """
        import benedictions
        s = db()
        recues, absents = benedictions.compter(s, evenement_id)
        return jsonify({"benedictions": benedictions.lister(s, evenement_id),
                        "recues": recues, "absents": absents})

    @app.post("/api/evenements/<evenement_id>/benedictions/<invite_id>/masquer")
    @sec.tenant_required
    def masquer_benediction(evenement_id, invite_id):
        """Masque (ou réaffiche) un mot déplacé — sans jamais l'effacer.

        Même geste que la modération de la galerie : les mariés décident de ce
        qu'on montre, pas de ce qui a été dit.
        """
        s = db()
        inv = s.scalar(select(Invite).where(
            Invite.id == invite_id, Invite.evenement_id == evenement_id))
        if not inv:
            return jsonify({"erreur": "Invité introuvable"}), 404
        data = request.get_json(force=True, silent=True) or {}
        inv.benediction_masquee = bool(data.get("masquee", True))
        s.commit()
        return jsonify({"ok": True, "masquee": bool(inv.benediction_masquee)})

    # ---------------------------------------------------------------
    # Plan de table : tables et affectation des invités
    # ---------------------------------------------------------------
    @app.get("/api/evenements/<evenement_id>/tables")
    @sec.tenant_required
    def lister_tables(evenement_id):
        s = db()
        tables = s.scalars(select(Table).where(Table.evenement_id == evenement_id)
                           .order_by(Table.ordre, Table.cree_le)).all()
        invs = s.scalars(select(Invite).where(Invite.evenement_id == evenement_id)).all()
        import plan_table
        par_table = {}
        for i in invs:
            # Lot 6·c : le plan a besoin du groupe (rangement « À placer »), de
            # la réponse (places réelles, plan_table.places) et des réponses aux
            # questions (menu et allergies de chaque convive, pour le traiteur).
            par_table.setdefault(i.table_id, []).append({
                "id": i.id, "nom": i.nom, "prenom": i.prenom, "rsvp_nb": i.rsvp_nb,
                "cote": i.cote or "", "rsvp_reponse": i.rsvp_reponse or "",
                "accompagnants_max": i.accompagnants_max or 0,
                "places": plan_table.places(i),
                "extra": json.loads(i.rsvp_extra or "{}"),
                # Refonte, phase 5 : la table se lit personne par personne
                # (prénoms des accompagnants, menu de chacun, allergies du
                # foyer — gardées avec accord, reponse_invite.py).
                "accompagnants": json.loads(i.accompagnants or "[]"),
                "menus": (json.loads(i.rsvp_extra or "{}").get("_menus") or []),
                "allergies": i.allergies or "",
            })
        return jsonify({
            "tables": [{**t.to_dict(), "invites": par_table.get(t.id, []),
                        "occupation": plan_table.occupation(t.id, invs)} for t in tables],
            "non_places": par_table.get(None, []),
            "questions": json.loads(g.evenement.questions_rsvp or "[]"),
        })

    @app.post("/api/evenements/<evenement_id>/tables/lot")
    @sec.tenant_required
    def creer_tables_lot(evenement_id):
        refus = _exiger("plan_de_table")
        if refus:
            return refus
        # « 24 tables de 10 » d'un geste, numérotées à la suite des existantes.
        data = request.get_json(force=True, silent=True) or {}
        try:
            nombre = max(1, min(100, int(data.get("nombre", 1))))
            capacite = max(1, min(50, int(data.get("capacite", 8))))
        except (TypeError, ValueError):
            return jsonify({"erreur": "Nombre ou capacité invalide"}), 400
        espace = str(data.get("espace") or "").strip()[:40]
        prefixe = str(data.get("prefixe") or "Table").strip()[:60] or "Table"
        s = db()
        # Numérotées à la suite des tables RONDES : la table d'honneur ne
        # compte pas (défaut vu le 2026-11-09 : la première table d'un lot
        # s'appelait « Table 2 »). L'ordre, lui, suit toutes les tables.
        deja = s.scalar(select(func.count()).select_from(Table)
                        .where(Table.evenement_id == evenement_id)) or 0
        rondes = s.scalar(select(func.count()).select_from(Table).where(
            Table.evenement_id == evenement_id, Table.honneur.is_(False))) or 0
        for k in range(nombre):
            s.add(Table(evenement_id=evenement_id, nom=f"{prefixe} {rondes + k + 1}",
                        capacite=capacite, ordre=deja + k, espace=espace))
        s.commit()
        return jsonify({"crees": nombre}), 201

    @app.post("/api/evenements/<evenement_id>/tables/placer-auto")
    @sec.tenant_required
    def placer_auto(evenement_id):
        refus = _exiger("plan_de_table")
        if refus:
            return refus
        import plan_table
        s = db()
        tables = s.scalars(select(Table).where(Table.evenement_id == evenement_id)
                           .order_by(Table.ordre, Table.cree_le)).all()
        invs = s.scalars(select(Invite).where(Invite.evenement_id == evenement_id)).all()
        placements, restes = plan_table.placer_auto(tables, invs)
        par_id = {i.id: i for i in invs}
        for invite_id, table_id in placements:
            par_id[invite_id].table_id = table_id
        s.commit()
        return jsonify({"places": len(placements), "restes": len(restes),
                        "personnes_restantes": sum(plan_table.places(i) for i in restes)})

    @app.post("/api/evenements/<evenement_id>/tables")
    @sec.tenant_required
    def creer_table(evenement_id):
        refus = _exiger("plan_de_table")
        if refus:
            return refus
        data = request.get_json(force=True, silent=True) or {}
        nom = str(data.get("nom", "")).strip()[:80]
        if not nom:
            return jsonify({"erreur": "Nom requis"}), 400
        try:
            capacite = max(1, min(50, int(data.get("capacite", 8))))
        except (TypeError, ValueError):
            capacite = 8
        s = db()
        t = Table(evenement_id=evenement_id, nom=nom, capacite=capacite,
                  ordre=int(data.get("ordre", 0) or 0),
                  espace=str(data.get("espace") or "").strip()[:40],
                  honneur=bool(data.get("honneur", False)))
        s.add(t)
        s.commit()
        return jsonify(t.to_dict()), 201

    @app.patch("/api/evenements/<evenement_id>/tables/<table_id>")
    @sec.tenant_required
    def modifier_table(evenement_id, table_id):
        refus = _exiger("plan_de_table")
        if refus:
            return refus
        data = request.get_json(force=True, silent=True) or {}
        s = db()
        t = s.scalar(select(Table).where(Table.id == table_id,
                                         Table.evenement_id == evenement_id))
        if not t:
            return jsonify({"erreur": "Table introuvable"}), 404
        if "nom" in data:
            nom = str(data["nom"]).strip()[:80]
            if nom:
                t.nom = nom
        if "capacite" in data:
            try:
                t.capacite = max(1, min(50, int(data["capacite"])))
            except (TypeError, ValueError):
                pass
        if "ordre" in data:
            try:
                t.ordre = int(data["ordre"])
            except (TypeError, ValueError):
                pass
        if "espace" in data:
            t.espace = str(data["espace"] or "").strip()[:40]
        if "honneur" in data:
            t.honneur = bool(data["honneur"])
        s.commit()
        return jsonify(t.to_dict())

    @app.delete("/api/evenements/<evenement_id>/tables/<table_id>")
    @sec.tenant_required
    def supprimer_table(evenement_id, table_id):
        refus = _exiger("plan_de_table")
        if refus:
            return refus
        s = db()
        t = s.scalar(select(Table).where(Table.id == table_id,
                                         Table.evenement_id == evenement_id))
        if not t:
            return jsonify({"erreur": "Table introuvable"}), 404
        # Détache les invités placés à cette table avant de la supprimer.
        for i in s.scalars(select(Invite).where(Invite.table_id == table_id)).all():
            i.table_id = None
        s.delete(t)
        s.commit()
        return jsonify({"ok": True})

    @app.post("/api/evenements/<evenement_id>/invites/<invite_id>/table")
    @sec.tenant_required
    def affecter_table(evenement_id, invite_id):
        refus = _exiger("plan_de_table")
        if refus:
            return refus
        data = request.get_json(force=True, silent=True) or {}
        table_id = data.get("table_id") or None
        s = db()
        inv = s.scalar(select(Invite).where(Invite.id == invite_id,
                                            Invite.evenement_id == evenement_id))
        if not inv:
            return jsonify({"erreur": "Invité introuvable"}), 404
        if table_id is not None:
            t = s.scalar(select(Table).where(Table.id == table_id,
                                             Table.evenement_id == evenement_id))
            if not t:
                return jsonify({"erreur": "Table introuvable"}), 404
        inv.table_id = table_id
        s.commit()
        return jsonify({"ok": True, "table_id": inv.table_id})

    # ---------------------------------------------------------------
    # Relances : invités sans réponse + lien personnel pour les relancer
    # ---------------------------------------------------------------
    @app.post("/api/evenements/<evenement_id>/relances/courriel")
    @sec.tenant_required
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def relancer_par_courriel(evenement_id):
        """Relance par courriel des invités choisis (refonte, phase 5).
        Le seul canal que Convivio envoie lui-même (décision 5)."""
        import envoi_courriel
        data = request.get_json(force=True, silent=True) or {}
        ids = [x for x in (data.get("ids") or []) if isinstance(x, str)][:envoi_courriel.MAX_RELANCE]
        return jsonify(envoi_courriel.relancer(db(), g.evenement, ids))

    @app.get("/api/evenements/<evenement_id>/relances")
    @sec.tenant_required
    def relances(evenement_id):
        import suivi_invites
        s = db()
        invs = s.scalars(select(Invite).where(
            Invite.evenement_id == evenement_id,
            (Invite.rsvp_reponse == "") | (Invite.rsvp_reponse.is_(None)),
        )).all()
        base = config.PUBLIC_BASE_URL
        evd = g.evenement.to_dict()
        titre = types_evenement.titre_evenement(evd)
        sortie = []
        for i in invs:
            import envoi_courriel
            lien = envoi_courriel.lien_invite(g.evenement, i)
            prenom = i.prenom or i.nom
            message = suivi_invites.message_relance(g.evenement.langue, prenom, titre, lien)
            sortie.append({
                "id": i.id, "nom": i.nom, "prenom": i.prenom,
                "telephone": i.telephone, "code": i.code,
                "lien_rsvp": lien, "message": message,
            })
        return jsonify({"sans_reponse": len(sortie), "invites": sortie})

    # ---------------------------------------------------------------
    # Messages de la fête (ADR-006, lot 6·d ; messages_fete.py)
    # ---------------------------------------------------------------
    def _messages_de(s, ev):
        """Les messages de la fête ; crée les quatre modèles qui manquent."""
        import messages_fete
        from models import MessageFete
        existants = {m.cle for m in s.scalars(
            select(MessageFete).where(MessageFete.evenement_id == ev.id)).all()}
        manquants = [c for c in messages_fete.MODELES if c not in existants]
        if manquants:
            for cle in manquants:
                titre, texte = messages_fete.modele(cle, ev.langue)
                s.add(MessageFete(evenement_id=ev.id, cle=cle, titre=titre, texte=texte,
                                  cible=json.dumps(messages_fete.CIBLES_PAR_DEFAUT[cle])))
            try:
                s.commit()
            except IntegrityError:
                # Deux onglets ont ouvert la page en même temps : l'autre a gagné.
                s.rollback()
        ordre = {c: k for k, c in enumerate(messages_fete.MODELES)}
        return sorted(s.scalars(select(MessageFete).where(MessageFete.evenement_id == ev.id)).all(),
                      key=lambda m: (ordre.get(m.cle, 99), str(m.cree_le or "")))

    def _envoyes(s, ev):
        from models import EnvoiMessage, MessageFete
        par = {}
        for e in s.scalars(select(EnvoiMessage).join(MessageFete, EnvoiMessage.message_id == MessageFete.id)
                           .where(MessageFete.evenement_id == ev.id)).all():
            par.setdefault(e.message_id, {})[e.invite_id] = e
        return par

    def _message_vu(ev, m, invites, envoyes_par_message):
        import messages_fete
        cible = messages_fete.charger_cible(m.cible, m.cle)
        dest = messages_fete.destinataires(invites, cible)
        envoyes = envoyes_par_message.get(m.id, {})
        return {
            "id": m.id, "cle": m.cle, "titre": m.titre, "texte": m.texte, "cible": cible,
            "rappel_le": m.rappel_le or "", "modele": m.cle in messages_fete.MODELES,
            "destinataires": len(dest),
            "envoyes": sum(1 for i in dest if i.id in envoyes),
            "sans_contact": sum(1 for i in dest if not (i.telephone or "").strip()),
            "champs_vides": messages_fete.champs_vides(m.texte, ev),
        }

    def _messages_vus(s, ev):
        invs = s.scalars(select(Invite).where(Invite.evenement_id == ev.id)).all()
        envoyes = _envoyes(s, ev)
        return [_message_vu(ev, m, invs, envoyes) for m in _messages_de(s, ev)], invs

    @app.get("/api/evenements/<evenement_id>/messages")
    @sec.tenant_required
    def lister_messages(evenement_id):
        import messages_fete
        s = db()
        ev = g.evenement
        vus, invs = _messages_vus(s, ev)
        return jsonify({
            "date_limite_reponse": ev.date_limite_reponse or "",
            "langue": ev.langue,
            # Le jour de la fête, pas celui du navigateur : « c'est le jour »
            # se calcule pareil ici et au tableau de bord.
            "aujourdhui": fuseaux.aujourdhui(ev.fuseau).isoformat(),
            "rappels_suggeres": messages_fete.rappels_suggeres(ev),
            "groupes": sorted({(i.cote or "").strip() for i in invs if (i.cote or "").strip()}),
            "messages": vus,
        })

    @app.post("/api/evenements/<evenement_id>/messages")
    @sec.tenant_required
    def creer_message(evenement_id):
        import secrets
        from models import MessageFete
        data = request.get_json(force=True, silent=True) or {}
        s = db()
        m = MessageFete(evenement_id=evenement_id, cle=f"libre-{secrets.token_hex(6)}",
                        titre=str(data.get("titre") or "").strip()[:120] or "Message",
                        texte="", cible=json.dumps({"reponses": "tous", "groupes": []}))
        s.add(m)
        s.commit()
        return jsonify({"id": m.id}), 201

    def _message_ou_404(s, evenement_id, message_id):
        from models import MessageFete
        return s.scalar(select(MessageFete).where(
            MessageFete.id == message_id, MessageFete.evenement_id == evenement_id))

    @app.patch("/api/evenements/<evenement_id>/messages/<message_id>")
    @sec.tenant_required
    def modifier_message(evenement_id, message_id):
        import messages_fete
        from datetime import datetime, timezone
        data = request.get_json(force=True, silent=True) or {}
        s = db()
        m = _message_ou_404(s, evenement_id, message_id)
        if not m:
            return jsonify({"erreur": "Message introuvable"}), 404
        if "titre" in data:
            m.titre = str(data["titre"] or "").strip()[:120] or m.titre
        if "texte" in data:
            m.texte = str(data["texte"] or "")[:2000]
        if "cible" in data:
            cible = messages_fete.cible_valide(data["cible"])
            if cible is None:
                return jsonify({"erreur": "Destinataires invalides"}), 400
            m.cible = json.dumps(cible, ensure_ascii=False)
        if "rappel_le" in data:
            d = messages_fete.date_valide(data["rappel_le"])
            if d is None:
                return jsonify({"erreur": "Date invalide"}), 400
            m.rappel_le = d
        m.modifie_le = datetime.now(timezone.utc)
        s.commit()
        invs = s.scalars(select(Invite).where(Invite.evenement_id == evenement_id)).all()
        return jsonify(_message_vu(g.evenement, m, invs, _envoyes(s, g.evenement)))

    @app.delete("/api/evenements/<evenement_id>/messages/<message_id>")
    @sec.tenant_required
    def supprimer_message(evenement_id, message_id):
        import messages_fete
        s = db()
        m = _message_ou_404(s, evenement_id, message_id)
        if not m:
            return jsonify({"erreur": "Message introuvable"}), 404
        # Les quatre modèles se modifient, ne se suppriment pas : ils seraient
        # recréés à la prochaine ouverture, et leurs envois perdus.
        if m.cle in messages_fete.MODELES:
            return jsonify({"erreur": "Ce message ne se supprime pas"}), 400
        s.delete(m)
        s.commit()
        return jsonify({"supprime": True})

    @app.get("/api/evenements/<evenement_id>/messages/<message_id>/destinataires")
    @sec.tenant_required
    def destinataires_message(evenement_id, message_id):
        import messages_fete
        s = db()
        m = _message_ou_404(s, evenement_id, message_id)
        if not m:
            return jsonify({"erreur": "Message introuvable"}), 404
        invs = s.scalars(select(Invite).where(Invite.evenement_id == evenement_id)).all()
        envoyes = _envoyes(s, g.evenement).get(m.id, {})
        base = config.PUBLIC_BASE_URL
        return jsonify([{
            "invite_id": i.id, "nom": " ".join(p for p in (i.prenom, i.nom) if p),
            "telephone": i.telephone or "",
            # Refonte, phase 5 : la page compte ce que le courriel peut joindre.
            "courriel": bool((i.courriel or "").strip()),
            "texte": messages_fete.rendre(m.texte, g.evenement, i, base),
            "envoye_par": envoyes[i.id].canal if i.id in envoyes else "",
        } for i in messages_fete.destinataires(invs, messages_fete.charger_cible(m.cible, m.cle))])

    @app.post("/api/evenements/<evenement_id>/messages/<message_id>/envoi")
    @sec.tenant_required
    def envoi_message(evenement_id, message_id):
        import suivi_invites
        from datetime import datetime, timezone
        from models import EnvoiMessage
        data = request.get_json(force=True, silent=True) or {}
        canal = data.get("canal")
        if canal not in suivi_invites.CANAUX:
            return jsonify({"erreur": "Canal inconnu"}), 400
        s = db()
        m = _message_ou_404(s, evenement_id, message_id)
        inv = _invite_de(s, evenement_id, str(data.get("invite_id") or ""))
        if not m or not inv:
            return jsonify({"erreur": "Introuvable"}), 404
        e = s.scalar(select(EnvoiMessage).where(
            EnvoiMessage.message_id == m.id, EnvoiMessage.invite_id == inv.id))
        if not e:
            e = EnvoiMessage(message_id=m.id, invite_id=inv.id)
            s.add(e)
        e.canal, e.le = canal, datetime.now(timezone.utc)
        # Envoyer « Les invitations », c'est envoyer la carte : la colonne
        # « Envoyée par » de la liste des invités le dit aussi (lot 6·b).
        if m.cle == "invitation":
            suivi_invites.noter_envoi(inv, canal)
        s.commit()
        return jsonify({"ok": True})

    @app.post("/api/evenements/<evenement_id>/messages/<message_id>/courriels")
    @sec.tenant_required
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def courriels_message(evenement_id, message_id):
        """Envoie CE message par courriel (refonte, phase 5 ; décision 5) aux
        destinataires qui ont un courriel et ne l'ont pas encore reçu, par
        lots de envoi_courriel.LOT. Chaque envoi réussi est noté comme un
        geste WhatsApp ou SMS ; un échec ne l'est pas et sera retenté."""
        import envoi_courriel
        import messages_fete
        import suivi_invites
        from datetime import datetime, timezone
        from models import EnvoiMessage
        s = db()
        m = _message_ou_404(s, evenement_id, message_id)
        if not m:
            return jsonify({"erreur": "Message introuvable"}), 404
        if not (m.texte or "").strip():
            return jsonify({"erreur": "Le message est vide"}), 400
        invs = s.scalars(select(Invite).where(Invite.evenement_id == evenement_id)).all()
        deja = _envoyes(s, g.evenement).get(m.id, {})
        attente = [i for i in messages_fete.destinataires(invs, messages_fete.charger_cible(m.cible, m.cle))
                   if (i.courriel or "").strip() and i.id not in deja]
        envoyes, echecs = 0, 0
        mail = mailer.get_mailer()
        titre = m.titre or "Convivio"
        for inv in attente[:envoi_courriel.LOT]:
            texte = messages_fete.rendre(m.texte, g.evenement, inv, config.PUBLIC_BASE_URL)
            html = mailer.gabarit_html(_html_echap(titre), mailer.paragraphes_surs(texte))
            try:
                mail.envoyer(inv.courriel, titre, texte, html=html)
            except Exception:
                echecs += 1
                continue
            s.add(EnvoiMessage(message_id=m.id, invite_id=inv.id, canal="courriel", le=datetime.now(timezone.utc)))
            if m.cle == "invitation":
                suivi_invites.noter_envoi(inv, "courriel")
            envoyes += 1
        s.commit()
        return jsonify({"envoyes": envoyes, "echecs": echecs, "restants": max(0, len(attente) - envoyes - echecs)})

    @app.post("/api/evenements/<evenement_id>/messages/apercu")
    @sec.tenant_required
    def apercu_message(evenement_id):
        # L'aperçu dans le téléphone : le texte tel que le recevra le premier
        # destinataire (ou un invité d'exemple si la liste est vide).
        import messages_fete
        from types import SimpleNamespace
        data = request.get_json(force=True, silent=True) or {}
        s = db()
        invs = s.scalars(select(Invite).where(Invite.evenement_id == evenement_id)).all()
        cible = messages_fete.cible_valide(data.get("cible") or {}) or {"reponses": "tous", "groupes": []}
        dest = messages_fete.destinataires(invs, cible)
        inv = dest[0] if dest else SimpleNamespace(prenom="Camille", nom="", code="EXEMPLE")
        texte = str(data.get("texte") or "")[:2000]
        return jsonify({
            "prenom": inv.prenom or inv.nom,
            "texte": messages_fete.rendre(texte, g.evenement, inv, config.PUBLIC_BASE_URL),
            "champs_vides": messages_fete.champs_vides(texte, g.evenement),
        })

    # ---------------------------------------------------------------
    # Page publique de l'événement (vitrine partageable, sans jeton)
    # Regroupe : identité, programme, lieux, mot des hôtes, galerie.
    # ---------------------------------------------------------------
    @app.get("/api/public/evenement/<evenement_id>")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def public_evenement(evenement_id):
        s = db()
        ev = s.get(Evenement, evenement_id)
        if not ev:
            return jsonify({"erreur": "Événement introuvable"}), 404
        evd = ev.to_dict()
        # N5 : interrupteur organisateur — galerie coupée = masquée partout.
        galerie_ouverte = ev.galerie_active is None or bool(ev.galerie_active)
        # Nombre de photos déjà partagées (pour afficher/masquer la galerie).
        try:
            nb_photos = len([
                k for k in storage.get_storage().lister_prefix(f"{evenement_id}/galerie/")
                if k.lower().endswith(".jpg")
            ]) if galerie_ouverte else 0
        except Exception:
            nb_photos = 0
        return jsonify({
            "id": ev.id,
            "type": ev.type,
            "titre": types_evenement.titre_evenement(evd),
            "sous_titre": ev.sous_titre,
            "date": ev.date_ceremonie,
            "heure": ev.heure_ceremonie,
            # Absente jusqu'au 2026-11-09 : la page invité sait afficher l'heure
            # de la réception (Lieu heure=…) mais ne la recevait jamais. Vu en
            # construisant la démo (lot 4·c), qui doit avoir la même forme.
            "heure_reception": ev.heure_reception,
            "lieu_ceremonie": ev.lieu_ceremonie,
            "lieu_reception": ev.lieu_reception,
            "mot_hotes": types_evenement.phrase_publique(ev.type),
            "message": ev.message_verso,
            "couleur_primaire": ev.couleur_primaire,
            "couleur_secondaire": ev.couleur_secondaire,
            "theme_id": ev.theme_id,
            "motif": types_evenement.motif(ev.type),
            "galerie_active": galerie_ouverte and nb_photos > 0,
            "nb_photos": nb_photos,
            # Ouverte aux invités = activée ET compte approuvé (lot 2·b).
            "cagnotte_active": _cagnotte_ouverte(ev),
        })

    # --- L'invitation de démonstration (ADR-006, lot 4·c) ----------------
    # Trois lectures, aucune écriture : les garanties sont dans demo.py.
    @app.get("/api/demo")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def demo_paquet():
        import demo
        return jsonify(demo.paquet(request.args.get("langue")))

    @app.get("/api/demo/qr.png")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def demo_qr():
        import demo
        r = send_file(_io.BytesIO(demo.qr_png()), mimetype="image/png")
        r.headers["Cache-Control"] = "public, max-age=3600"
        return r

    @app.get("/api/demo/decompte")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def demo_decompte():
        """Le VRAI décompte (frais.decompte) : la démo ne doit pas faire croire
        qu'un don est sans frais. Frais à la charge du donateur, le réglage
        par défaut d'une cagnotte."""
        import demo
        import frais as _frais
        devise = demo.devise(request.args.get("langue"))
        try:
            montant = float(request.args.get("montant", 0))
        except (TypeError, ValueError):
            montant = 0
        mini = _frais.minimum(devise, True)
        if montant < mini:
            return jsonify({"minimum": mini, "devise": devise, "frais_donateur": True})
        try:
            d = _frais.decompte(montant, devise, True)
        except ValueError:
            return jsonify({"erreur": "Contribution indisponible"}), 503
        return jsonify({**d, "minimum": mini})

    @app.post("/api/public/evenement/<evenement_id>/entrer")
    @limiter.limit(config.RATE_LIMIT_ENTRER)
    @limiter.limit(config.RATE_LIMIT_ENTRER_FETE, key_func=lambda: f"entrer:{request.view_args.get('evenement_id', '')}")
    def entrer_par_code(evenement_id):
        """Taper son code sur la page publique d'une fête (/e/<id>). Rend le
        lien SIGNÉ de l'invité. C'était un chemin pour deviner les codes
        (audit H1) : limité par adresse ET par fête, et une réponse identique
        pour une fête inconnue et un code inconnu."""
        import liens_invite
        s = db()
        ev = s.get(Evenement, evenement_id)
        code = ((request.get_json(silent=True) or {}).get("code") or "").strip()
        inv = None
        if ev and code:
            inv, _ = _invite_a_la_porte(s, evenement_id, code)
        if not inv:
            return jsonify({"erreur": "Code inconnu"}), 404
        return jsonify({"jeton": liens_invite.jeton(ev, inv.code)})

    @app.get("/api/public/evenement/<evenement_id>/cover")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def public_cover(evenement_id):
        """Photo de l'événement servie publiquement (pour l'aperçu de partage)."""
        data = storage.get_storage().read(f"{evenement_id}/photo.jpg")
        if data is None:
            return jsonify({"erreur": "Aucune image"}), 404
        return send_file(_io.BytesIO(data), mimetype="image/jpeg")

    @app.get("/api/og/<evenement_id>")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def og_evenement(evenement_id):
        """Page HTML avec métadonnées Open Graph (servie aux robots des réseaux sociaux)."""
        from flask import Response
        import html as _html
        s = db()
        ev = s.get(Evenement, evenement_id)
        base = config.PUBLIC_BASE_URL
        if not ev:
            return Response(status=404)
        evd = ev.to_dict()
        titre = types_evenement.titre_evenement(evd)
        bouts = [b for b in (ev.date_ceremonie, ev.heure_ceremonie, ev.lieu_ceremonie) if b]
        desc = " · ".join(bouts) or "Vous êtes convié(e). Confirmez votre présence."
        if ev.surprise:
            # Un lien transféré, ou vu par-dessus l'épaule, ne trahit rien :
            # ni titre, ni date, ni lieu, ni image (surprise.py).
            titre, desc = surprise.APERCU_TITRE, surprise.APERCU_TEXTE
        a = lambda t: _html.escape(str(t or ""), quote=True)
        img = ""
        import carte_importee as _ci
        etat_ci = _ci.lire(ev)
        photo = storage.get_storage().read(f"{evenement_id}/photo.jpg")
        if ev.surprise:
            pass
        elif (ev.tete or "") == "importee" and etat_ci.get("confirmee_le") and etat_ci.get("recto"):
            # La carte importée, recadrée au bandeau choisi ; l'adresse change
            # avec la carte ET le cadrage (WhatsApp garde une adresse en cache).
            v = f"{etat_ci['recto']['empreinte']}-{etat_ci.get('cadrage', 30)}"
            img = (f'<meta property="og:image" content="{base}/api/public/evenement/{evenement_id}/carte/og?v={v}">')
        elif photo is not None:
            # ADRESSE VERSIONNÉE (ADR-010, lot 3) : WhatsApp garde l'image d'une
            # adresse en cache des jours durant. Une photo remplacée doit
            # changer d'adresse, sinon les invités voient l'ancienne.
            import hashlib
            v = hashlib.sha256(photo).hexdigest()[:12]
            img = (f'<meta property="og:image" content="{base}/api/public/evenement/{evenement_id}/cover?v={v}">')
        # Sans photo : pas d'image (carte « summary »). L'illustration de
        # l'ambiance attendra que les ambiances aient de vraies illustrations
        # (aujourd'hui un ornement typographique) — limite dite, ADR-010.
        carte = "summary_large_image" if img else "summary"
        page = (
            f'<!doctype html><html lang="fr"><head><meta charset="utf-8">'
            f'<title>{a(titre)}</title>'
            f'<meta property="og:type" content="website">'
            f'<meta property="og:site_name" content="Convivio">'
            f'<meta property="og:title" content="{a(titre)}">'
            f'<meta property="og:description" content="{a(desc)}">'
            f'<meta property="og:url" content="{base}/e/{evenement_id}">'
            f'{img}'
            f'<meta name="twitter:card" content="{carte}">'
            f'<meta http-equiv="refresh" content="0; url=/e/{evenement_id}">'
            f'</head><body>Redirection…</body></html>'
        )
        return Response(page, mimetype="text/html")

    # ---------------------------------------------------------------
    # Cagnotte : contributions financières des invités (mobile money)
    # ---------------------------------------------------------------
    def _cagnotte_ouverte(ev):
        """La cagnotte est-elle SERVIE aux invités ? (ADR-006, lot 2·b)

        Activée par l'organisateur ET compte approuvé par l'admin. Toutes les
        routes publiques de la cagnotte passent par ici : une route qui
        testerait `cagnotte_active` seule laisserait encaisser un compte que
        personne n'a vérifié.
        """
        return bool(ev.cagnotte_active and ev.compte is not None
                    and ev.compte.cagnotte_confiance)

    def _cagnotte_resume(s, ev, public=True):
        contribs = s.scalars(select(Contribution).where(
            Contribution.evenement_id == ev.id,
            Contribution.statut == "reussi").order_by(Contribution.cree_le.desc())).all()
        total = sum(float(c.montant or 0) for c in contribs)
        total_frais = sum(float(c.frais or 0) for c in contribs)
        resume = {
            "active": _cagnotte_ouverte(ev) if public else bool(ev.cagnotte_active),
            "titre": ev.cagnotte_titre or "Cagnotte",
            "message": ev.cagnotte_message,
            "objectif": float(ev.cagnotte_objectif or 0),
            "devise": (ev.devise or config.DEVISE).upper(),
            "total": total,
            "nb_contributions": len(contribs),
            "contributions": [c.to_dict(public=public) for c in contribs],
        }
        if public:
            # Le montant de chacun reste discret (maquette Invite-cagnotte) :
            # les autres invités voient qui a offert et son mot, jamais combien.
            for c in resume["contributions"]:
                c.pop("montant", None)
            # Le moyen de paiement découle de la devise (payments.get_provider).
            resume["moyen"] = "carte" if resume["devise"] in config.DEVISES_STRIPE else "mobile"
        if not public:
            # Le décompte n'est montré qu'aux mariés. Publiquement, on affiche
            # le geste (ce qui a été donné), pas la plomberie bancaire.
            resume["frais"] = round(total_frais, 2)
            resume["net"] = round(total - total_frais, 2)
            resume["frais_donateur"] = bool(ev.cagnotte_frais_donateur)
            resume["en_validation"] = bool(ev.cagnotte_active and not _cagnotte_ouverte(ev))
        return resume

    @app.get("/api/cagnotte/<evenement_id>")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def cagnotte_publique(evenement_id):
        s = db()
        ev = s.get(Evenement, evenement_id)
        if not ev or not _cagnotte_ouverte(ev):
            return jsonify({"erreur": "Cagnotte indisponible"}), 404
        return jsonify(_cagnotte_resume(s, ev, public=True))

    @app.get("/api/cagnotte/<evenement_id>/decompte")
    @limiter.limit(config.RATE_LIMIT_SCAN)
    def cagnotte_decompte(evenement_id):
        """Le décompte d'un montant, AVANT de payer.

        Le donateur doit voir exactement ce qu'il va payer et ce que les mariés
        vont toucher, sur le même écran, avant de cliquer. Un écart découvert
        sur un relevé bancaire est une trahison, même de quatre dollars.

        C'est une simple estimation : la valeur qui fait foi est recalculée à
        la contribution. Les deux passent par `frais.decompte`, donc elles ne
        peuvent pas diverger.
        """
        import frais as _frais
        s = db()
        ev = s.get(Evenement, evenement_id)
        if not ev or not _cagnotte_ouverte(ev):
            return jsonify({"erreur": "Cagnotte indisponible"}), 404
        devise = (ev.devise or config.DEVISE).upper()
        frais_donateur = bool(ev.cagnotte_frais_donateur)
        try:
            montant = float(request.args.get("montant", 0))
        except (TypeError, ValueError):
            montant = 0
        mini = _frais.minimum(devise, frais_donateur)
        if montant < mini:
            return jsonify({"minimum": mini, "devise": devise,
                            "frais_donateur": frais_donateur}), 200
        try:
            d = _frais.decompte(montant, devise, frais_donateur)
        except ValueError:
            return jsonify({"erreur": "Contribution indisponible"}), 503
        return jsonify({**d, "minimum": mini})

    @app.post("/api/cagnotte/<evenement_id>/contribuer")
    @limiter.limit(config.RATE_LIMIT_AUTH)
    def cagnotte_contribuer(evenement_id):
        data = request.get_json(force=True, silent=True) or {}
        s = db()
        ev = s.get(Evenement, evenement_id)
        if not ev or not _cagnotte_ouverte(ev):
            return jsonify({"erreur": "Cagnotte indisponible"}), 404
        import frais as _frais
        try:
            montant = float(data.get("montant", 0))
        except (TypeError, ValueError):
            montant = 0
        devise = (ev.devise or config.DEVISE).upper()
        # La politique de frais vient de l'ÉVÉNEMENT, jamais de la requête :
        # un donateur ne décide pas qui paie les frais.
        frais_donateur = bool(ev.cagnotte_frais_donateur)
        minimum = _frais.minimum(devise, frais_donateur)
        if montant < minimum:
            return jsonify({"erreur": f"Montant invalide (minimum {minimum:g})"}), 400

        # Décompte calculé CÔTÉ SERVEUR. Le client affiche une estimation pour
        # que le donateur sache ce qu'il paie, mais c'est cette valeur-ci qui
        # est débitée — sinon n'importe qui règle son propre prix.
        try:
            d = _frais.decompte(montant, devise, frais_donateur)
        except ValueError as e:
            app.logger.error("Configuration de frais invalide : %s", e)
            return jsonify({"erreur": "Contribution indisponible"}), 503

        donateur = str(data.get("donateur", "")).strip()[:120]
        message = str(data.get("message", "")).strip()[:300]
        ref = payments.nouvelle_reference()
        c = Contribution(evenement_id=evenement_id, donateur=donateur, message=message,
                         montant=d["paye"], frais=d["frais"],
                         frais_donateur=frais_donateur,
                         devise=devise, ref_externe=ref,
                         statut="en_attente")
        s.add(c)
        s.commit()
        try:
            init = payments.get_provider(devise).creer_paiement(
                montant=d["paye"], devise=devise, ref=ref,
                description=f"Cagnotte - {types_evenement.titre_evenement(ev.to_dict())}",
                return_url=f"{config.PUBLIC_BASE_URL}/paiement/retour",
                notify_url=f"{config.PUBLIC_BASE_URL}/api/paiement/webhook",
            )
        except Exception as e:
            c.statut = "echoue"
            s.commit()
            app.logger.exception("Echec initialisation contribution")
            return jsonify({"erreur": f"Initialisation impossible : {e}"}), 502
        # Le décompte voyage avec la réponse : le client peut vérifier que ce
        # qu'on lui a annoncé est bien ce qui sera débité.
        return jsonify({"url_paiement": init["url"], "ref": ref, "decompte": d})

    @app.get("/api/evenements/<evenement_id>/cagnotte")
    @sec.tenant_required
    def cagnotte_suivi(evenement_id):
        return jsonify(_cagnotte_resume(db(), g.evenement, public=False))

    # Gestionnaire global : renvoie le message d'erreur réel (diagnostic).
    from werkzeug.exceptions import HTTPException
    _MESSAGES_HTTP = {
        400: "Requête invalide", 401: "Connexion requise", 403: "Accès refusé",
        404: "Introuvable", 405: "Méthode non permise", 413: "Fichier trop volumineux",
        429: "Trop de tentatives. Réessayez dans un moment.",
    }
    _CODES_HTTP = {400: "requete_invalide", 401: "non_connecte", 403: "refuse", 404: "introuvable",
                   405: "methode", 413: "trop_volumineux", 429: "trop_de_requetes"}

    @app.errorhandler(Exception)
    def _erreur_non_geree(e):
        if isinstance(e, HTTPException):
            # Revue externe (2026-11-12) : un 429 de l'API répondait la page
            # HTML brute de Werkzeug (« 10 per 1 minute ») — la pile technique
            # affichée, et un écran qui attend du JSON. L'API répond désormais
            # TOUJOURS en JSON, dans le format de ses autres erreurs.
            if request.path.startswith("/api/"):
                r = jsonify({"erreur": _MESSAGES_HTTP.get(e.code, "Requête refusée"),
                             "code": _CODES_HTTP.get(e.code, f"http_{e.code}")})
                r.status_code = e.code or 500
                if e.code == 429:
                    r.headers["Retry-After"] = "60"
                return r
            return e
        # Clé de stockage refusée (traversée, antislash, chemin absolu) : c'est
        # une requête malformée, pas une panne. On répond 404 comme pour un
        # fichier absent — un attaquant n'apprend rien de la différence.
        if isinstance(e, storage.CleInvalide):
            app.logger.warning("Cle de stockage refusee")
            return jsonify({"erreur": "Introuvable"}), 404
        get_session().rollback()
        app.logger.exception("Erreur non gérée")
        # En production : message générique (ne pas exposer les détails internes).
        # En dev/test : on renvoie le détail pour faciliter le débogage.
        if config.ENV == "production":
            return jsonify({"erreur": "Une erreur interne est survenue."}), 500
        return jsonify({"erreur": str(e), "type": type(e).__name__}), 500

    return app


def _appliquer_paiement_reussi(s, p):
    """Marque un paiement de plan comme réussi : débloque l'événement + reçu e-mail."""
    p.statut = "reussi"
    ev = s.get(Evenement, p.evenement_id)
    plan = p.plan if p.plan in config.QUOTAS else "essentiel"
    if ev:
        ev.statut_paiement = "paye"
        ev.plan = plan
        ev.quota_invites = config.QUOTAS[plan]
    s.commit()
    try:
        proprietaire = s.get(Compte, ev.compte_id) if ev else None
        if proprietaire:
            N = notif_i18n.strings(ev.langue if ev else "fr")
            montant = f"{float(p.montant):.0f}"
            corps = N["pay_text"].format(plan=ev.plan, montant=montant, devise=p.devise)
            # « Facture envoyée par courriel » (écrans de l'envoi et du
            # paiement) : le courriel est un reçu ; il donne le chemin de la
            # facture (facture.py), qui se télécharge dans Compte et factures.
            lien_facture = f"{config.PUBLIC_BASE_URL}/compte"
            corps += "\n\n" + N["pay_facture"].format(lien=lien_facture)
            html = mailer.gabarit_html(
                N["pay_title"],
                [N["pay_p1"].format(plan=ev.plan, montant=montant, devise=p.devise),
                 N["pay_p2"], N["pay_facture"].format(lien=lien_facture)],
                bouton=(N["pay_open"], f"{config.PUBLIC_BASE_URL}/evenements/{ev.id}"))
            mailer.get_mailer().envoyer(
                proprietaire.email, N["pay_subject"], corps, html=html)
    except Exception:
        logging.getLogger(__name__).exception("Echec envoi reçu de paiement")


def _webhook_contribution(s, c, ref):
    """Traite le callback d'agrégateur pour une contribution à la cagnotte."""
    if c.statut == "reussi":
        return jsonify({"recu": True, "statut": "reussi", "deja_traite": True})
    verif = payments.get_provider(c.devise).verifier_paiement(ref)
    if verif["statut"] == "reussi" and not payments.montant_conforme(c.montant, c.devise, verif):
        logging.getLogger(__name__).error("Montant non conforme (cagnotte) ref=%s : attendu %s, reçu %s %s",
                                          ref, c.montant, verif.get("montant"), verif.get("devise"))
        verif = {**verif, "statut": "montant_incorrect"}
    c.statut = verif["statut"]
    s.commit()
    if verif["statut"] == "reussi":
        try:
            ev = s.get(Evenement, c.evenement_id)
            proprietaire = s.get(Compte, ev.compte_id) if ev else None
            if proprietaire:
                N = notif_i18n.strings(ev.langue if ev else "fr")
                don = c.donateur or N["contrib_anon"]
                montant = f"{float(c.montant):.0f}"
                corps = N["contrib_text"].format(don=don, montant=montant, devise=c.devise)
                # Le nom et le message viennent d'un donateur ANONYME (le lien de
                # la cagnotte) : échappés, sinon n'importe qui glisse du HTML
                # (un faux lien) dans un courriel signé Convivio.
                html = mailer.gabarit_html(
                    N["contrib_title"],
                    [N["contrib_p1"].format(don=_html_echap(don), montant=montant, devise=c.devise)]
                    + ([f"« {_html_echap(c.message)} »"] if c.message else [])
                    + [N["contrib_thanks"]],
                    bouton=(N["contrib_see"], f"{config.PUBLIC_BASE_URL}/evenements/{c.evenement_id}"))
                mailer.get_mailer().envoyer(
                    proprietaire.email, N["contrib_subject"],
                    corps, html=html)
        except Exception:
            logging.getLogger(__name__).exception("Echec notification contribution")
        import notifications as _notif
        # Ce qui REVIENT aux mariés (net de frais), pas ce que le donateur a
        # payé frais compris : c'est le chiffre que l'organisateur attend.
        _notif.prevenir(s, s.get(Evenement, c.evenement_id), "contribution", ids=[c.id], nom=c.donateur,
                        montant=f"{float(c.net):.0f}", devise=c.devise)
    return jsonify({"recu": True, "statut": c.statut})


def _normaliser_questions(brut):
    """Valide/normalise la liste de questions RSVP envoyée par l'organisateur.

    Chaque question : {id, label, type ("texte"|"choix"), options:[...]}.
    On ignore les entrées sans label et on borne le nombre de questions/options.
    """
    import uuid as _uuid
    if not isinstance(brut, list):
        return []
    out = []
    for q in brut[:10]:  # 10 questions max
        if not isinstance(q, dict):
            continue
        label = str(q.get("label", "")).strip()[:120]
        if not label:
            continue
        typ = q.get("type") if q.get("type") in ("texte", "choix") else "texte"
        options = []
        if typ == "choix":
            options = [str(o).strip()[:80] for o in (q.get("options") or []) if str(o).strip()][:12]
            if not options:
                typ = "texte"  # un choix sans option retombe en texte libre
        out.append({
            "id": str(q.get("id") or _uuid.uuid4().hex[:8]),
            "label": label, "type": typ, "options": options,
        })
    return out


def _filtrer_extra(brut, questions):
    """Ne conserve que les réponses correspondant à des questions définies."""
    if not isinstance(brut, dict):
        return {}
    ids = {q["id"] for q in questions}
    return {k: str(v)[:300] for k, v in brut.items() if k in ids}


def _chemin_photo(evenement_id):
    """Chemin de la photo televersee pour l'evenement, ou None."""
    import os
    p = os.path.join(config.STORAGE_DIR, evenement_id, "photo.jpg")
    return p if os.path.exists(p) else None


def _invite_a_la_porte(session, evenement_id, code):
    """L'invité désigné par un code présenté à la porte. Renvoie `(invite, raison)`.

    LE DÉFAUT QUE CECI RÉPARE (trouvé le 2026-10-28, registre A)
    -------------------------------------------------------------
    Le code imprimé sous le QR est le repli quand le QR ne se lit pas. Les deux
    moteurs l'impriment EN CAPITALES (`.upper()`), espacé, pour qu'un agent le
    lise sous pression. Mais les codes automatiques sont de l'hexadécimal en
    MINUSCULES (`token_hex`) et la recherche était sensible à la casse. L'agent
    tapait « A3F91C0D », la base connaissait « a3f91c0d » : refusé. Le repli
    prévu pour le QR illisible ne fonctionnait pour AUCUN code automatique —
    précisément le soir où, en pénombre, on en a besoin.

    La règle : correspondance EXACTE d'abord ; à défaut, sans tenir compte de
    la casse, mais SEULEMENT si un seul invité correspond. Deux codes importés
    qui ne diffèrent que par la casse (« Ab12 », « AB12 ») ne sont pas
    départagés au hasard : on le dit, et l'agent passe par la liste.

    Les codes sont comparés en ASCII. Un code importé avec accents se trouve par
    correspondance exacte ; la tolérance de casse ne s'y fie pas, parce que
    SQLite et PostgreSQL n'abaissent pas les accents de la même façon.
    """
    from sqlalchemy import func as _func, select as _select
    if not isinstance(code, str) or not code.strip():
        return None, "Invite inconnu"
    code = code.strip()
    exact = session.scalar(_select(Invite).where(
        Invite.evenement_id == evenement_id, Invite.code == code))
    if exact:
        return exact, None
    if not code.isascii():
        # La docstring le promettait, le code ne le faisait pas (revue du
        # 2026-10-28) : Python et PostgreSQL abaissent « É », SQLite non. Le
        # même code aurait été trouvé en production et pas dans les tests.
        return None, "Invite inconnu"
    candidats = session.scalars(_select(Invite).where(
        Invite.evenement_id == evenement_id,
        _func.lower(Invite.code) == code.lower()).limit(2)).all()
    if len(candidats) == 1:
        return candidats[0], None
    if len(candidats) > 1:
        return None, ("Code ambigu : deux invités ne diffèrent que par les "
                      "majuscules. Retrouvez la personne dans la liste.")
    return None, "Invite inconnu"


def _code_auto(session, evenement_id):
    """Genere un code court unique au sein de l'evenement."""
    import secrets as _s
    from sqlalchemy import select as _select
    for _ in range(20):
        code = _s.token_hex(4)
        existe = session.scalar(_select(Invite).where(
            Invite.evenement_id == evenement_id, Invite.code == code))
        if not existe:
            return code
    return _s.token_hex(8)


app = create_app()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=(config.ENV == "development"))
