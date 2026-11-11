"""Refonte, phase 8 (ADR-007) : les souvenirs. Jamais publics ; une photo
d'invité attend l'accord des hôtes ; la galerie coupée ne montre rien."""
import io
import os
import sys
import tempfile
import zipfile
from datetime import date, timedelta

import pytest

_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp.name}"
os.environ["APP_SECRET_KEY"] = "test-secret"
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app  # noqa: E402


@pytest.fixture()
def c():
    app = create_app()
    app.testing = True
    with app.test_client() as client:
        yield client


def _photo(couleur=(200, 150, 60)):
    from PIL import Image, ImageDraw
    img = Image.new("RGB", (120, 90), couleur)
    ImageDraw.Draw(img).rectangle([10, 10, 60, 50], fill=(20, 20, 20))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf


_n = [0]


def _fete(c):
    _n[0] += 1
    r = c.post("/api/auth/inscription", json={"email": f"souv{_n[0]}@exemple.ca", "mot_de_passe": "motdepasse123"})
    h = {"Authorization": f"Bearer {r.get_json()['jeton']}"}
    ev = c.post("/api/evenements", headers=h, json={"type": "mariage", "nom_marie": "Awa", "nom_mariee": "Kofi",
                                                     "date_ceremonie": (date.today() + timedelta(days=30)).isoformat()}).get_json()
    a = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Koné", "prenom": "Mariam"}).get_json()
    b = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Mensah", "prenom": "Kwame"}).get_json()
    return h, ev, f"{ev['id']}-{a['code']}", f"{ev['id']}-{b['code']}"


def test_une_photo_d_invite_attend_les_hotes_puis_parait(c):
    h, ev, ja, jb = _fete(c)
    r = c.post(f"/api/fil/{ja}/souvenirs", data={"photos": (_photo(), "a.png")}, content_type="multipart/form-data")
    assert r.status_code == 201 and r.get_json() == {"deposees": 1, "attente": True}
    mien = c.get(f"/api/fil/{ja}/souvenirs").get_json()["photos"]
    assert len(mien) == 1 and mien[0]["mienne"] and mien[0]["statut"] == "attente"
    mid = mien[0]["id"]
    assert c.get(f"/api/fil/{jb}/souvenirs").get_json()["photos"] == []
    assert c.get(f"/api/fil/{jb}/souvenirs/photo/{mid}").status_code == 404
    assert c.get(f"/api/fil/{ja}/souvenirs/photo/{mid}").status_code == 200
    d = c.get(f"/api/evenements/{ev['id']}/souvenirs", headers=h).get_json()
    assert d["attente"] == 1
    c.post(f"/api/evenements/{ev['id']}/souvenirs/{mid}/decision", headers=h, json={"decision": "accepter"})
    assert c.get(f"/api/fil/{jb}/souvenirs/photo/{mid}").status_code == 200
    assert c.get(f"/api/fil/{jb}/souvenirs").get_json()["photos"][0]["auteur"] == "Mariam Koné"


def test_souvenirs_jamais_publics_et_galerie_coupee(c):
    h, ev, ja, jb = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    c.post(f"/api/fil/{ja}/souvenirs", data={"photos": (_photo(), "a.png")}, content_type="multipart/form-data")
    mid = c.get(f"/api/fil/{jb}/souvenirs").get_json()["photos"][0]["id"]
    assert c.get(f"/api/fil/{ev['id']}-FAUX/souvenirs").status_code == 404
    assert c.get(f"/api/fil/{ev['id']}-FAUX/souvenirs/photo/{mid}").status_code == 404
    assert c.get(f"/api/evenements/{ev['id']}/souvenirs/photo/{mid}").status_code in (401, 403)
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"galerie_active": False})
    assert c.get(f"/api/fil/{jb}/souvenirs").get_json()["fermes"] is True
    assert c.get(f"/api/fil/{jb}/souvenirs/photo/{mid}").status_code == 404
    assert c.post(f"/api/fil/{ja}/souvenirs", data={"photos": (_photo(), "b.png")}, content_type="multipart/form-data").status_code == 403


def test_les_photos_publiees_du_fil_sont_des_souvenirs_et_tout_telecharger(c):
    h, ev, ja, jb = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    c.post(f"/api/fil/{ja}/publications", data={"texte": "", "photos": (_photo((10, 120, 200)), "f.png")}, content_type="multipart/form-data")
    c.post(f"/api/fil/{jb}/souvenirs", data={"photos": (_photo((240, 30, 30)), "g.png")}, content_type="multipart/form-data")
    d = c.get(f"/api/fil/{ja}/souvenirs").get_json()
    assert sorted(p["source"] for p in d["photos"]) == ["fil", "galerie"]
    r = c.get(f"/api/evenements/{ev['id']}/souvenirs.zip", headers=h)
    assert r.status_code == 200
    assert len(zipfile.ZipFile(io.BytesIO(r.data)).namelist()) == 2
    retire = d["photos"][0]["id"] if d["photos"][0]["source"] == "galerie" else d["photos"][1]["id"]
    c.post(f"/api/evenements/{ev['id']}/souvenirs/{retire}/decision", headers=h, json={"decision": "retirer"})
    assert len(c.get(f"/api/fil/{ja}/souvenirs").get_json()["photos"]) == 1


def test_une_photo_du_fil_en_attente_ne_passe_pas_par_les_souvenirs(c):
    h, ev, ja, jb = _fete(c)
    pub = c.post(f"/api/fil/{ja}/publications", data={"texte": "", "photos": (_photo(), "f.png")}, content_type="multipart/form-data").get_json()
    mid = pub["photos"][0]["id"]
    assert pub["etat"] == "attente"
    assert c.get(f"/api/fil/{jb}/souvenirs/photo/{mid}").status_code == 404
    assert c.get(f"/api/evenements/{ev['id']}/souvenirs/photo/{mid}", headers=h).status_code == 200
