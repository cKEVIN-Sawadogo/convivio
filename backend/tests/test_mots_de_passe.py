"""Les mots de passe trop faibles sont refusés (audit de sécurité F1)."""
import os
import sys
import tempfile

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import mots_de_passe as m   # noqa: E402


@pytest.mark.parametrize("mdp,raison", [
    ("court1", "court"), ("12345678", "courant"), ("MotDePasse", "courant"), ("azertyuiop", "courant"),
    ("aaaaaaaaaa", "repetition"), ("23456789", "suite"), ("qwertyu1", ""), ("Ama&Kofi-2031", ""),
])
def test_motifs(mdp, raison):
    assert m.motif(mdp) == raison


def test_l_adresse_n_est_pas_un_mot_de_passe():
    assert m.motif("awa.ba@exemple.ca", "awa.ba@exemple.ca") == "courriel"
    assert m.motif("awa.ba12", "awa.ba12@exemple.ca") == "courriel"


@pytest.fixture()
def client():
    from app import create_app
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def test_inscription_refuse_un_mot_de_passe_courant(client):
    r = client.post("/api/auth/inscription", json={"email": "mdp-faible@test.com", "mot_de_passe": "12345678"})
    assert r.status_code == 400 and r.get_json()["champ"] == "mot_de_passe"
    assert client.post("/api/auth/inscription", json={"email": "mdp-fort@test.com", "mot_de_passe": "Ama&Kofi-2031"}).status_code in (200, 201)
