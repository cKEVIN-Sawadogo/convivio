"""Venir de loin : hébergement recommandé et covoiturage (lot V2 ; hebergement.py)."""
import os
import sys
import tempfile

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import hebergement as hb   # noqa: E402
from tests.liens import jeton as _jeton, signe as _signe   # noqa: E402

HOTEL = {"nom": "Hôtel du Port", "adresse": "1 quai Est, Québec", "lien": "https://hotel.example/reserver",
         "code": "AWAKOFI", "note": "10 % jusqu'au 1er mai"}


def test_normaliser():
    assert hb.normaliser([HOTEL]) == [HOTEL]
    assert hb.normaliser([{"nom": " Gîte ", "lien": ""}])[0] == {"nom": "Gîte", "adresse": "", "lien": "", "code": "", "note": ""}
    for faux in ([{"adresse": "sans nom"}], "Hôtel", [HOTEL] * 9,
                 [{"nom": "X", "lien": "javascript:alert(1)"}], [{"nom": "X", "lien": "data:text/html,x"}],
                 [{"nom": "X", "lien": "hotel.example"}]):
        with pytest.raises(hb.HebergementInvalide):
            hb.normaliser(faux)


@pytest.fixture()
def client():
    from app import create_app
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def _fete(client, email):
    j = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "Loin-2031!"}).get_json()["jeton"]
    h = {"Authorization": f"Bearer {j}"}
    e = client.post("/api/evenements", headers=h, json={"type": "mariage", "date_ceremonie": "2031-06-14"}).get_json()["id"]
    client.post(f"/api/evenements/{e}/invites", headers=h, json={"nom": "Ba", "prenom": "Awa", "code": "L1"})
    return e, h


def test_l_invite_voit_les_adresses_recommandees(client):
    e, h = _fete(client, "loin-hotel@test.com")
    assert client.get(f"/api/rsvp/{e}/{_signe(e, 'L1')}").get_json()["evenement"]["hebergements"] == []
    r = client.patch(f"/api/evenements/{e}", headers=h, json={"hebergements": [HOTEL]})
    assert r.status_code == 200 and r.get_json()["hebergements"] == [HOTEL]
    assert client.get(f"/api/rsvp/{e}/{_signe(e, 'L1')}").get_json()["evenement"]["hebergements"] == [HOTEL]
    mauvais = client.patch(f"/api/evenements/{e}", headers=h, json={"hebergements": [{"nom": "X", "lien": "javascript:alert(1)"}]})
    assert mauvais.status_code == 400 and mauvais.get_json()["champ"] == "hebergements"
    assert client.get(f"/api/rsvp/{e}/{_signe(e, 'L1')}").get_json()["evenement"]["hebergements"] == [HOTEL]


def test_le_salon_covoiturage_s_ouvre_quand_les_hotes_l_activent(client):
    e, h = _fete(client, "loin-covoit@test.com")
    j = _jeton(e, "L1")
    cles = lambda: [x["cle"] for x in client.get(f"/api/fil/{j}/salons").get_json()]
    assert "covoiturage" not in cles()
    assert client.post(f"/api/fil/{j}/salons/covoiturage", json={"texte": "2 places depuis Montréal"}).status_code == 404
    assert client.patch(f"/api/evenements/{e}", headers=h, json={"covoiturage": True}).get_json()["covoiturage"] is True
    assert client.get(f"/api/rsvp/{e}/{_signe(e, 'L1')}").get_json()["evenement"]["covoiturage"] is True
    assert "covoiturage" in cles()
    assert client.post(f"/api/fil/{j}/salons/covoiturage", json={"texte": "2 places depuis Montréal"}).status_code in (200, 201)
    msgs = client.get(f"/api/fil/{j}/salons/covoiturage").get_json()
    assert "2 places depuis Montréal" in str(msgs)
