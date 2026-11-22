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
from tests.liens import jeton as _jeton, signe as _signe  # noqa: E402,F401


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
    return h, ev, _jeton(ev['id'], a['code']), _jeton(ev['id'], b['code'])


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


def _bruit(graine, delta=0, taille=64):
    """Image de bruit déterministe (les aplats unis ont tous le même dHash)."""
    import random
    from PIL import Image
    rnd = random.Random(graine)
    img = Image.new("L", (taille, taille))
    img.putdata([min(255, max(0, rnd.randint(0, 255) + delta)) for _ in range(taille * taille)])
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="PNG")
    buf.seek(0)
    return buf


def _deposer(c, j, buf):
    return c.post(f"/api/fil/{j}/souvenirs", data={"photos": (buf, "p.png")}, content_type="multipart/form-data")


def test_les_rafales_sont_repliees_et_retirer_la_meilleure_promeut_la_suivante(c):
    """Repris de la galerie retirée (décision 17)."""
    h, ev, ja, jb = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    for buf in (_bruit(1), _bruit(1, delta=4)):
        assert _deposer(c, ja, buf).status_code == 201
    photos = c.get(f"/api/fil/{jb}/souvenirs").get_json()["photos"]
    assert len(photos) == 1
    tete = photos[0]["id"]
    c.post(f"/api/evenements/{ev['id']}/souvenirs/{tete}/decision", headers=h, json={"decision": "retirer"})
    photos = c.get(f"/api/fil/{jb}/souvenirs").get_json()["photos"]
    assert len(photos) == 1 and photos[0]["id"] != tete
    _deposer(c, ja, _bruit(2))
    assert len(c.get(f"/api/fil/{jb}/souvenirs").get_json()["photos"]) == 2


def test_une_photo_floue_est_rejetee(c, monkeypatch):
    import config
    monkeypatch.setattr(config, "NETTETE_MIN", 10 ** 9)  # tout est « trop flou »
    h, ev, ja, jb = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    _deposer(c, ja, _bruit(55))
    assert c.get(f"/api/fil/{jb}/souvenirs").get_json()["photos"] == []
    assert c.get(f"/api/fil/{ja}/souvenirs").get_json()["photos"] == []  # même pas pour son auteur


def test_les_hotes_voient_les_photos_ecartees_et_retablissent_un_faux_positif(c, monkeypatch):
    """Retrait 2 : l'arbitrage de l'ancienne galerie, rendu au mur de
    Souvenirs. Sans lui, un faux positif du filtre serait définitif."""
    import config
    monkeypatch.setattr(config, "NETTETE_MIN", 10 ** 9)
    h, ev, ja, jb = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    _deposer(c, ja, _bruit(56))
    ecartees = c.get(f"/api/evenements/{ev['id']}/signalements", headers=h).get_json()["photos"]
    assert len(ecartees) == 1 and ecartees[0]["origine"] == "filtre"
    mid = ecartees[0]["id"]
    assert c.get(f"/api/evenements/{ev['id']}/souvenirs/photo/{mid}", headers=h).status_code == 200  # les hôtes la voient
    assert c.get(f"/api/fil/{jb}/souvenirs/photo/{mid}").status_code == 404  # pas les invités
    assert c.post(f"/api/evenements/{ev['id']}/signalements/{mid}/retablir", headers=h).status_code == 200
    assert [p["id"] for p in c.get(f"/api/fil/{jb}/souvenirs").get_json()["photos"]] == [mid]
    assert c.get(f"/api/evenements/{ev['id']}/signalements", headers=h).get_json()["photos"] == []


def test_une_photo_refusee_par_la_moderation_n_est_jamais_servie(c, monkeypatch):
    import config
    import moderation_provider

    class Refuse(moderation_provider.ModerationProvider):
        def verifier(self, image_bytes):
            return {"ok": False, "raison": "test"}

    monkeypatch.setattr(config, "MODERATION_IMAGES", "fake")
    monkeypatch.setattr(moderation_provider, "get_moderation_provider", lambda: Refuse())
    from db import SessionLocal
    from models import Media
    h, ev, ja, jb = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    _deposer(c, ja, _bruit(9))
    s = SessionLocal()
    try:
        mid = s.query(Media).filter(Media.evenement_id == ev["id"]).one().id
    finally:
        SessionLocal.remove()
    # Même en connaissant l'identifiant : ni l'auteur, ni un autre invité.
    assert c.get(f"/api/fil/{ja}/souvenirs/photo/{mid}").status_code == 404
    assert c.get(f"/api/fil/{jb}/souvenirs/photo/{mid}").status_code == 404
