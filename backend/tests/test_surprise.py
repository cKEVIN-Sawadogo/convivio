"""Le mode surprise (lot V2 de la vitrine ; surprise.py)."""
import os
import sys
import tempfile

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from tests.liens import jeton as _jeton, signe as _signe   # noqa: E402


@pytest.fixture()
def client():
    from app import create_app
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def _fete(client, email):
    j = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "Surprise-2031!"}).get_json()["jeton"]
    h = {"Authorization": f"Bearer {j}"}
    e = client.post("/api/evenements", headers=h, json={"type": "anniversaire", "titre": "Les 50 ans de Paul",
                                                        "date_ceremonie": "2031-06-14", "lieu_ceremonie": "Salle Lumière"}).get_json()["id"]
    for code in ("S1", "S2"):
        client.post(f"/api/evenements/{e}/invites", headers=h, json={"nom": code, "prenom": code, "code": code, "courriel": f"{code.lower()}@x.ca"})
    return e, h


def test_l_apercu_du_lien_ne_trahit_rien(client):
    import storage
    e, h = _fete(client, "surprise-og@test.com")
    # Une photo de fête : sans elle, aucune image ne pourrait fuir et le test
    # ne prouverait rien (mutation « image encore montrée » TENAIT, 2026-11-23).
    storage.get_storage().save(f"{e}/photo.jpg", bytes([0xFF, 0xD8, 0xFF]) + b"0" * 64, "image/jpeg")
    avant = client.get(f"/api/og/{e}").get_data(as_text=True)
    assert "Les 50 ans de Paul" in avant and "og:image" in avant
    client.patch(f"/api/evenements/{e}", headers=h, json={"surprise": True})
    page = client.get(f"/api/og/{e}").get_data(as_text=True)
    for secret in ("Paul", "2031-06-14", "Salle Lumière", "og:image"):
        assert secret not in page, secret
    assert "Une invitation vous attend" in page


def test_l_invite_et_ses_courriels_portent_la_consigne(client):
    import envoi_courriel
    import rappels_auto
    from db import get_session
    from models import Evenement, Invite
    e, h = _fete(client, "surprise-chut@test.com")
    assert client.get(f"/api/rsvp/{e}/{_signe(e, 'S1')}").get_json()["evenement"]["chut"] == ""
    client.patch(f"/api/evenements/{e}", headers=h, json={"surprise": True})
    d = client.get(f"/api/rsvp/{e}/{_signe(e, 'S1')}").get_json()["evenement"]
    assert d["surprise"] is True and "ne transférez pas ce lien" in d["chut"]
    s = get_session()
    s.expire_all()
    ev, inv = s.get(Evenement, e), s.query(Invite).filter_by(evenement_id=e, code="S1").one()
    assert "ne transférez pas ce lien" in envoi_courriel.message(ev, inv)[1]
    assert "ne transférez pas ce lien" in rappels_auto.message(ev, inv, "relance")[1]


def test_la_liste_qui_vient_se_cache_et_se_rouvre(client):
    e, h = _fete(client, "surprise-liste@test.com")
    for code in ("S1", "S2"):
        client.post(f"/api/rsvp/{e}/{_signe(e, code)}", json={"reponse": "present"})
        assert client.put(f"/api/fil/{_jeton(e, code)}/profil", json={"dans_liste": True, "nom_affiche": code}).status_code == 200
    noms = lambda: [x["nom"] for x in client.get(f"/api/fil/{_jeton(e, 'S1')}/invites").get_json()]
    avant = noms()
    assert sorted(avant) == ["S1", "S2"], avant
    # Passer en surprise cache la liste d'office : chacun ne voit que lui.
    r = client.patch(f"/api/evenements/{e}", headers=h, json={"surprise": True})
    assert r.get_json()["qui_vient_visible"] is False
    assert noms() == [n for n in avant if n == "S1"]
    # L'organisateur peut la rouvrir, explicitement.
    client.patch(f"/api/evenements/{e}", headers=h, json={"qui_vient_visible": True})
    assert noms() == avant


def test_seuls_de_vrais_booleens(client):
    e, h = _fete(client, "surprise-bool@test.com")
    assert client.patch(f"/api/evenements/{e}", headers=h, json={"surprise": "oui"}).get_json()["surprise"] is False
