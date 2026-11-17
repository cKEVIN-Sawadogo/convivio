"""Se connecter avec Google (connexion_google.py ; ADR-007, 2026-11-13).

Registre A : un accès. Google lui-même est remplacé par un faux point
d'échange (requests.post) ; tout le reste est le vrai code : cookie signé,
state, nonce, PKCE, création du compte, lien de connexion consommé par la
vraie route /api/auth/lien/verifier.

Lancement : cd backend && python -m pytest -q tests/test_connexion_google.py
"""
import base64
import hashlib
import json
import os
import sys
import tempfile
import time
from urllib.parse import parse_qs, urlparse

import pytest

_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp.name}"
os.environ["APP_SECRET_KEY"] = "test-secret"
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app  # noqa: E402
import config  # noqa: E402
import connexion_google  # noqa: E402

CLIENT = "client-test.apps.googleusercontent.com"


def _jeton_id(**champs):
    def b64(d):
        return base64.urlsafe_b64encode(json.dumps(d).encode()).rstrip(b"=").decode()
    return f"{b64({'alg': 'RS256'})}.{b64(champs)}.signature"


class FauxGoogle:
    """Le point d'échange de Google. `revendique` : ce que contiendra le jeton."""

    def __init__(self):
        self.appels = []
        self.revendique = {}
        self.statut = 200

    def post(self, url, data=None, timeout=None, **_):
        self.appels.append({"url": url, "data": data})
        faux = self

        class Reponse:
            status_code = faux.statut

            def json(self):
                return {"id_token": _jeton_id(**faux.revendique)}
        return Reponse()


@pytest.fixture()
def env(monkeypatch):
    import requests
    google = FauxGoogle()
    monkeypatch.setattr(requests, "post", google.post)
    monkeypatch.setattr(config, "GOOGLE_CLIENT_ID", CLIENT)
    monkeypatch.setattr(config, "GOOGLE_CLIENT_SECRET", "secret-test")
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c, google


def _debut(c, **params):
    r = c.get("/api/auth/google/debut", query_string=params)
    assert r.status_code == 302
    q = parse_qs(urlparse(r.headers["Location"]).query)
    return {k: v[0] for k, v in q.items()}


def _revendique(google, q, **plus):
    google.revendique = {"iss": "https://accounts.google.com", "aud": CLIENT, "exp": time.time() + 300,
                         "nonce": q["nonce"], "email": "Awa.G@Gmail.com", "email_verified": True,
                         "given_name": "Awa", "sub": "1234", **plus}


def _retour(c, q, **entetes):
    return c.get("/api/auth/google/retour", query_string={"code": "code-google", "state": q["state"]},
                 headers=entetes)


def test_bouton_seulement_si_configure(env, monkeypatch):
    c, _ = env
    assert c.get("/api/auth/fournisseurs").get_json() == {"google": True}
    monkeypatch.setattr(config, "GOOGLE_CLIENT_SECRET", "")
    assert c.get("/api/auth/fournisseurs").get_json() == {"google": False}
    r = c.get("/api/auth/google/debut")
    assert r.status_code == 302 and r.headers["Location"].endswith("/connexion?erreur=google")


def test_parcours_complet_cree_le_compte_et_ouvre_la_session(env):
    c, google = env
    q = _debut(c, suite="/f/12", langue="fr")
    assert q["client_id"] == CLIENT and q["code_challenge_method"] == "S256"
    assert q["redirect_uri"].endswith("/api/auth/google/retour")
    _revendique(google, q)
    r = _retour(c, q)
    assert r.status_code == 302
    cible = urlparse(r.headers["Location"])
    assert cible.path == "/connexion/lien"
    args = parse_qs(cible.query)
    assert args["suite"] == ["/f/12"]
    # Le vérificateur PKCE envoyé à Google correspond au défi du début.
    verif = google.appels[0]["data"]["code_verifier"]
    defi = base64.urlsafe_b64encode(hashlib.sha256(verif.encode()).digest()).rstrip(b"=").decode()
    assert defi == q["code_challenge"]
    # Le lien est un lien de connexion ordinaire : la vraie route le consomme.
    v = c.post("/api/auth/lien/verifier", json={"jeton": args["jeton"][0]})
    assert v.status_code == 200
    compte = v.get_json()["compte"]
    assert compte["email"] == "awa.g@gmail.com" and compte["prenom"] == "Awa"
    # Et une seule fois.
    assert c.post("/api/auth/lien/verifier", json={"jeton": args["jeton"][0]}).status_code == 410


def test_compte_existant_retrouve_par_l_adresse_sans_doublon(env):
    c, google = env
    c.post("/api/auth/lien", json={"email": "deja.g@exemple.ca", "creer": True, "prenom": "Deja"})
    q = _debut(c)
    _revendique(google, q, email="DEJA.G@exemple.ca", given_name="Autre")
    r = _retour(c, q)
    jeton = parse_qs(urlparse(r.headers["Location"]).query)["jeton"][0]
    compte = c.post("/api/auth/lien/verifier", json={"jeton": jeton}).get_json()["compte"]
    assert compte["prenom"] == "Deja"  # le compte existant, pas un nouveau


@pytest.mark.parametrize("defaut, attendu", [
    ({"aud": "un-autre-client"}, "google"),
    ({"iss": "https://faux.example"}, "google"),
    ({"exp": 1}, "google"),
    ({"nonce": "rejoue"}, "google"),
    ({"email_verified": False}, "google_courriel"),
])
def test_jeton_d_identite_douteux_refuse(env, defaut, attendu):
    c, google = env
    q = _debut(c)
    _revendique(google, q, email="refus@exemple.ca", **defaut)
    r = _retour(c, q)
    assert r.headers["Location"].endswith(f"/connexion?erreur={attendu}")
    from db import get_session
    from models import Compte
    assert get_session().query(Compte).filter_by(email="refus@exemple.ca").first() is None


def test_state_ou_cookie_faux_refuse_sans_appeler_google(env):
    c, google = env
    q = _debut(c)
    _revendique(google, q)
    r = c.get("/api/auth/google/retour", query_string={"code": "x", "state": "pas-le-bon"})
    assert r.headers["Location"].endswith("/connexion?erreur=google")
    c.set_cookie(connexion_google.COOKIE, "altere", path=connexion_google.CHEMIN_COOKIE)
    r = _retour(c, q)
    assert r.headers["Location"].endswith("/connexion?erreur=google")
    assert google.appels == []


def test_echange_refuse_par_google(env):
    c, google = env
    q = _debut(c)
    google.statut = 400
    assert _retour(c, q).headers["Location"].endswith("/connexion?erreur=google")


def test_annulation_chez_google_sans_message(env):
    c, _ = env
    _debut(c)
    r = c.get("/api/auth/google/retour", query_string={"error": "access_denied"})
    assert r.headers["Location"].endswith("/connexion")


def test_rideau_baisse_pas_de_creation_mais_connexion(env):
    c, google = env
    rideau = {"X-Convivio-Rideau": "1"}
    q = _debut(c)
    _revendique(google, q, email="neuf.rideau.g@exemple.ca")
    assert _retour(c, q, **rideau).headers["Location"].endswith("/connexion?erreur=inscriptions_fermees")
    c.post("/api/auth/lien", json={"email": "existe.rideau.g@exemple.ca", "creer": True})
    q = _debut(c)
    _revendique(google, q, email="existe.rideau.g@exemple.ca")
    assert urlparse(_retour(c, q, **rideau).headers["Location"]).path == "/connexion/lien"


def test_compte_suspendu_refuse(env):
    c, google = env
    c.post("/api/auth/lien", json={"email": "suspendu.g@exemple.ca", "creer": True})
    from db import get_session
    from models import Compte
    s = get_session()
    s.query(Compte).filter_by(email="suspendu.g@exemple.ca").one().statut = "suspendu"
    s.commit()
    q = _debut(c)
    _revendique(google, q, email="suspendu.g@exemple.ca")
    assert _retour(c, q).headers["Location"].endswith("/connexion?erreur=compte_non_actif")


def test_pas_de_redirection_ouverte(env):
    c, google = env
    q = _debut(c, suite="//pirate.example/x")
    _revendique(google, q, email="suite.g@exemple.ca")
    cible = urlparse(_retour(c, q).headers["Location"])
    assert cible.path == "/connexion/lien" and "suite" not in parse_qs(cible.query)
