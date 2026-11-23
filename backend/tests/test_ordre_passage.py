"""L'ordre de passage des groupes (dot, délégations ; lot V2 de la vitrine)."""
import os
import sys
import tempfile

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import ordre_passage as op_   # noqa: E402
from tests.liens import signe as _signe   # noqa: E402

ORDRE = ["Famille du marié", "Famille de la mariée", "Amis"]


def test_place_rang_avant_apres():
    tous = set(ORDRE)
    assert op_.place(ORDRE, tous, "famille de la mariée") == {
        "groupe": "Famille de la mariée", "rang": 2, "total": 3, "avant": "Famille du marié", "apres": "Amis"}
    assert op_.place(ORDRE, tous, "Famille du marié")["avant"] == ""
    assert op_.place(ORDRE, tous, "Collègues") is None       # pas dans l'ordre
    assert op_.place(ORDRE, tous, "") is None


def test_un_groupe_vide_ne_compte_plus_dans_le_rang():
    # « Famille du marié » n'a plus d'invités : la mariée passe 1re.
    p = op_.place(ORDRE, {"Famille de la mariée", "Amis"}, "Famille de la mariée")
    assert p["rang"] == 1 and p["total"] == 2 and p["avant"] == ""
    # Un seul groupe : il n'y a pas d'ordre à montrer.
    assert op_.place(ORDRE, {"Amis"}, "Amis") is None


def test_normaliser():
    assert op_.normaliser([" Amis ", "amis", "", "Famille"]) == ["Amis", "Famille"]
    assert op_.normaliser(None) == []
    for faux in ("Amis", [1, 2], ["x"] * 0 + [f"g{i}" for i in range(31)]):
        with pytest.raises(op_.OrdreInvalide):
            op_.normaliser(faux)


@pytest.fixture()
def client():
    from app import create_app
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def test_l_invite_lit_sa_delegation_et_son_rang(client):
    j = client.post("/api/auth/inscription", json={"email": "ordre@test.com", "mot_de_passe": "Ordre-2031!"}).get_json()["jeton"]
    h = {"Authorization": f"Bearer {j}"}
    e = client.post("/api/evenements", headers=h, json={"type": "mariage", "date_ceremonie": "2031-06-14"}).get_json()["id"]
    for code, cote in (("M1", "Famille du marié"), ("F1", "Famille de la mariée"), ("A1", "Amis"), ("S1", "")):
        client.post(f"/api/evenements/{e}/invites", headers=h, json={"nom": code, "code": code, "cote": cote})
    # Sans ordre : rien.
    assert client.get(f"/api/rsvp/{e}/{_signe(e, 'F1')}").get_json()["invite"]["passage"] is None
    r = client.patch(f"/api/evenements/{e}", headers=h, json={"ordre_passage": ORDRE})
    assert r.status_code == 200 and r.get_json()["ordre_passage"] == ORDRE
    p = client.get(f"/api/rsvp/{e}/{_signe(e, 'F1')}").get_json()["invite"]["passage"]
    assert p["rang"] == 2 and p["avant"] == "Famille du marié"
    assert client.get(f"/api/rsvp/{e}/{_signe(e, 'S1')}").get_json()["invite"]["passage"] is None
    assert client.patch(f"/api/evenements/{e}", headers=h, json={"ordre_passage": "Amis"}).status_code == 400
