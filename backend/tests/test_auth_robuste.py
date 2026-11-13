"""La connexion face aux entrées mal formées et aux abus (revue externe du
2026-11-12, et ce qu'elle a fait trouver).

1. Un champ qui n'est pas une chaîne (tableau, objet) → 400, jamais 500.
2. Toute erreur HTTP de l'API (429 surtout) répond en JSON, pas la page HTML
   de Werkzeug.
3. Limite PAR ADRESSE en plus de la limite par IP ; verrou du mot de passe
   après des échecs répétés, le lien par courriel restant ouvert.
4. Une donnée saisie par un tiers n'injecte jamais de HTML dans un courriel.
"""
import os
import sys
import tempfile
import uuid

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault(
    "DATABASE_URL",
    "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app  # noqa: E402
import config  # noqa: E402


@pytest.fixture()
def app_():
    a = create_app()
    a.testing = True
    return a


@pytest.fixture()
def c(app_):
    with app_.test_client() as client:
        yield client


def _limiteur(app_):
    (lim,) = app_.extensions["limiter"]
    return lim


@pytest.fixture()
def c_limite(app_):
    """Le limiteur est éteint pour la suite ; ici, on l'allume vraiment."""
    lim = _limiteur(app_)
    lim.enabled = True
    lim.reset()
    with app_.test_client() as client:
        yield client
    lim.reset()
    lim.enabled = False


def _adresse():
    return f"robuste-{uuid.uuid4().hex[:8]}@exemple.ca"


# --- 1. Entrées mal typées -----------------------------------------------------

@pytest.mark.parametrize("route,corps", [
    ("/api/auth/lien", {"email": ["a@b.ca"]}),
    ("/api/auth/lien", {"email": {"x": 1}}),
    ("/api/auth/lien", {"email": "a@b.ca", "prenom": ["<b>"]}),
    ("/api/auth/connexion", {"email": ["a@b.ca"], "mot_de_passe": "x"}),
    ("/api/auth/connexion", {"email": "a@b.ca", "mot_de_passe": ["x"]}),
    ("/api/auth/inscription", {"email": {"a": 1}, "mot_de_passe": "motdepasse123"}),
    ("/api/auth/inscription", {"email": "a@b.ca", "mot_de_passe": ["motdepasse123"] * 9}),
    ("/api/auth/mot-de-passe-oublie", {"email": 42}),
    ("/api/auth/reinitialiser", {"token": ["x"], "mot_de_passe": "motdepasse123"}),
    ("/api/auth/lien/verifier", {"jeton": {"x": 1}}),
])
def test_un_champ_qui_n_est_pas_une_chaine_est_un_400(c, route, corps):
    r = c.post(route, json=corps)
    assert r.status_code == 400, (route, r.status_code, r.get_json())
    assert r.get_json()["code"] in ("requete_invalide", "courriel_invalide")


@pytest.mark.parametrize("route", ["/api/auth/lien", "/api/auth/connexion", "/api/auth/inscription",
                                   "/api/auth/mot-de-passe-oublie", "/api/auth/lien/verifier"])
def test_un_corps_json_qui_est_une_liste_n_est_pas_un_500(c, route):
    r = c.post(route, json=["a@b.ca"])
    assert r.status_code < 500, (route, r.status_code)


# --- 2. Les erreurs de l'API en JSON -----------------------------------------------

def test_une_route_d_api_inconnue_repond_en_json(c):
    r = c.get("/api/nexiste-pas")
    assert r.status_code == 404 and r.is_json and r.get_json()["code"] == "introuvable"


def test_une_methode_refusee_repond_en_json(c):
    r = c.get("/api/auth/connexion")
    assert r.status_code == 405 and r.is_json


def test_le_429_repond_en_json_sans_trahir_la_pile(c_limite):
    for _ in range(12):
        r = c_limite.post("/api/auth/lien/verifier", json={"jeton": "x"})
    assert r.status_code == 429
    assert r.is_json and r.get_json()["code"] == "trop_de_requetes"
    assert "per 1 minute" not in r.get_data(as_text=True) and "Werkzeug" not in r.get_data(as_text=True)
    assert r.headers.get("Retry-After")


# --- 3. Limite par adresse et verrou du mot de passe -------------------------------

def test_une_adresse_ne_recoit_pas_plus_de_cinq_liens_par_heure(c_limite, monkeypatch):
    import liens_connexion
    monkeypatch.setattr(liens_connexion, "envoyer", lambda *a, **k: True)
    adresse = _adresse()
    codes = []
    for i in range(6):
        # Chaque requête vient d'une IP différente : seule la limite PAR
        # ADRESSE peut arrêter la sixième.
        codes.append(c_limite.post("/api/auth/lien", json={"email": adresse},
                                   environ_base={"REMOTE_ADDR": f"10.0.0.{i + 1}"}).status_code)
    assert codes[:5] == [200] * 5 and codes[5] == 429, codes
    # Une autre adresse n'est pas touchée.
    assert c_limite.post("/api/auth/lien", json={"email": _adresse()},
                         environ_base={"REMOTE_ADDR": "10.0.0.99"}).status_code == 200


def test_le_mot_de_passe_se_verrouille_apres_dix_echecs_et_le_lien_reste_ouvert(c_limite, monkeypatch):
    import liens_connexion
    monkeypatch.setattr(liens_connexion, "envoyer", lambda *a, **k: True)
    adresse = _adresse()
    c_limite.post("/api/auth/inscription", json={"email": adresse, "mot_de_passe": "motdepasse123"},
                  environ_base={"REMOTE_ADDR": "10.1.0.1"})
    for i in range(10):
        r = c_limite.post("/api/auth/connexion", json={"email": adresse, "mot_de_passe": "mauvais-mdp"},
                          environ_base={"REMOTE_ADDR": f"10.2.0.{i + 1}"})
        assert r.status_code == 401, (i, r.status_code)
    # Même le BON mot de passe est refusé un moment : c'est le verrou.
    r = c_limite.post("/api/auth/connexion", json={"email": adresse, "mot_de_passe": "motdepasse123"},
                      environ_base={"REMOTE_ADDR": "10.3.0.1"})
    assert r.status_code == 429 and r.is_json
    # Le lien par courriel reste ouvert au vrai titulaire.
    assert c_limite.post("/api/auth/lien", json={"email": adresse},
                         environ_base={"REMOTE_ADDR": "10.3.0.2"}).status_code == 200


def test_les_connexions_reussies_ne_comptent_pas_pour_le_verrou(c_limite):
    adresse = _adresse()
    c_limite.post("/api/auth/inscription", json={"email": adresse, "mot_de_passe": "motdepasse123"},
                  environ_base={"REMOTE_ADDR": "10.4.0.1"})
    for i in range(12):
        r = c_limite.post("/api/auth/connexion", json={"email": adresse, "mot_de_passe": "motdepasse123"},
                          environ_base={"REMOTE_ADDR": f"10.5.0.{i + 1}"})
        assert r.status_code == 200, (i, r.status_code)


# --- 4. Pas de HTML injecté dans un courriel ------------------------------------------

def test_le_prenom_d_un_tiers_n_injecte_pas_de_html_dans_le_lien_de_connexion(c, monkeypatch):
    import mailer
    envois = []

    class Espion:
        def envoyer(self, a, sujet, corps, html=None, repondre_a=None):
            envois.append(html)
    monkeypatch.setattr(mailer, "get_mailer", lambda: Espion())
    piege = '<a href="https://piege.exemple">Cliquez ici</a><img src=x onerror=alert(1)>'
    r = c.post("/api/auth/lien", json={"email": _adresse(), "creer": True, "prenom": piege})
    assert r.status_code == 200
    assert envois and "<a href=\"https://piege" not in envois[0] and "<img" not in envois[0]
    assert "&lt;a href=" in envois[0]


def test_le_message_d_un_donateur_n_injecte_pas_de_html_chez_les_hotes(app_, monkeypatch):
    """La notification de contribution : nom et message viennent d'un
    inconnu (le lien public de la cagnotte)."""
    import app as appmod
    import mailer
    from db import get_session
    from models import Compte, Contribution, Evenement
    envois = []

    class Espion:
        def envoyer(self, a, sujet, corps, html=None, repondre_a=None):
            envois.append(html)
    monkeypatch.setattr(mailer, "get_mailer", lambda: Espion())
    s = get_session()
    compte = Compte(email=_adresse(), mot_de_passe_hash="x")
    s.add(compte)
    s.flush()
    ev = Evenement(compte_id=compte.id, titre="T", cle_hmac="k" * 64)
    s.add(ev)
    s.flush()
    ref = uuid.uuid4().hex
    contrib = Contribution(evenement_id=ev.id, montant=10, devise="CAD", ref_externe=ref,
                           donateur="<b>Pirate</b>", message='<a href="https://piege.exemple">x</a>', statut="en_attente")
    s.add(contrib)
    s.commit()
    with app_.test_request_context():
        appmod._webhook_contribution(s, contrib, ref)
    assert envois, "aucun courriel"
    assert "<b>Pirate</b>" not in envois[0] and '<a href="https://piege' not in envois[0]
    assert "&lt;b&gt;Pirate" in envois[0]
