"""La lecture d'une carte importée (ADR-010) : un assistant qui propose.

Ce qui est protégé : les dates, heures et lieux trouvés dans le texte (quatre
langues latines, formats numériques) ; la comparaison avec ce que sait
Convivio ; la route (Tesseract absent → 503, le texte n'est pas enregistré).
La lecture RÉELLE par Tesseract ne tourne que là où il est installé (l'image
Docker) : le test s'en dit absent ailleurs, il ne prétend pas avoir lu.
"""
import io
import os
import shutil
import sys
import tempfile
import types

import pytest
from PIL import Image, ImageDraw, ImageFont

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import lecture_carte as lc   # noqa: E402

CARTE = """Awa & Moussa
ont la joie de vous convier à leur mariage
le samedi 14 juin 2031 à 15h30
Mairie de Ouaga 2000
Dîner à 19 heures, Salle des fêtes Laïco"""


def test_dates_en_quatre_langues_et_en_chiffres():
    assert lc.extraire("le 14 juin 2031", 2031)["dates"] == ["2031-06-14"]
    assert lc.extraire("June 14th, 2031", 2031)["dates"] == ["2031-06-14"]
    assert lc.extraire("el 14 de junio de 2031", 2031)["dates"] == ["2031-06-14"]
    assert lc.extraire("14 de junho de 2031", 2031)["dates"] == ["2031-06-14"]
    assert lc.extraire("14/06/2031", 2031)["dates"] == ["2031-06-14"]
    assert lc.extraire("le 1er mai", 2031)["dates"] == ["2031-05-01"]       # année de la fête
    assert lc.extraire("juin 2031", 2031)["dates"] == []                    # « 20 » n'est pas un jour
    assert lc.extraire("le 31 février 2031", 2031)["dates"] == []           # date impossible


def test_heures_sans_faux_positifs():
    assert lc.extraire("à 15h30, puis 19 heures, 21:15", 2031)["heures"] == ["15:30", "19:00", "21:15"]
    assert lc.extraire("at 3:30 pm and 11 am", 2031)["heures"] == ["15:30", "11:00"]
    assert lc.extraire("3 hôtels proches", 2031)["heures"] == []
    assert lc.extraire("le 14 juin 2031", 2031)["heures"] == []


def test_lieux():
    lieux = lc.extraire(CARTE, 2031)["lieux"]
    assert "Mairie de Ouaga 2000" in lieux
    assert any("Salle des fêtes Laïco" in x for x in lieux)
    assert all("Awa" not in x for x in lieux)


def test_comparer_dit_l_accord_et_le_desaccord():
    ev = types.SimpleNamespace(date_ceremonie="2031-06-14", heure_ceremonie="", lieu_ceremonie="Mairie de Ouaga 2000", lieu_reception="")
    moments = [{"heure": "15:30", "lieu": "Mairie de Ouaga 2000"}, {"heure": "19:00", "lieu": "Salle des fêtes Laïco"}]
    c = {l["champ"]: l for l in lc.comparer(ev, moments, lc.extraire(CARTE, 2031))}
    assert c["date"]["accord"] is True and c["heures"]["accord"] is True and c["lieux"]["accord"] is True
    ev.date_ceremonie = "2031-06-21"
    c = {l["champ"]: l for l in lc.comparer(ev, moments, lc.extraire(CARTE, 2031))}
    assert c["date"]["accord"] is False and c["date"]["carte"] == ["2031-06-14"]
    rien = {l["champ"]: l for l in lc.comparer(ev, moments, lc.extraire("Bienvenue !", 2031))}
    assert rien["date"]["accord"] is None, "la carte n'en dit rien : ni accord ni désaccord"


# --- La route ---------------------------------------------------------------------

@pytest.fixture()
def client():
    from app import create_app
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def _fete_avec_carte(client, email):
    j = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "motdepasse123"}).get_json()["jeton"]
    h = {"Authorization": f"Bearer {j}"}
    ev = client.post("/api/evenements", headers=h, json={"type": "mariage", "date_ceremonie": "2031-06-21",
                                                        "lieu_ceremonie": "Mairie de Ouaga 2000"}).get_json()
    b = io.BytesIO()
    Image.new("RGB", (1200, 1700), "white").save(b, "JPEG")
    b.seek(0)
    client.post(f"/api/evenements/{ev['id']}/carte-importee/recto", headers=h,
                data={"fichier": (b, "c.jpg")}, content_type="multipart/form-data")
    return ev["id"], h


def test_la_route_compare_sans_rien_enregistrer(client, monkeypatch):
    e, h = _fete_avec_carte(client, "lecture-route@test.com")
    monkeypatch.setattr(lc, "lire_texte", lambda octets, langues: CARTE)
    r = client.post(f"/api/evenements/{e}/carte-importee/lire", headers=h)
    assert r.status_code == 200
    d = r.get_json()
    date = [l for l in d["comparaison"] if l["champ"] == "date"][0]
    assert date == {"champ": "date", "carte": ["2031-06-14"], "convivio": "2031-06-21", "accord": False}
    # Rien n'a été rempli à la place de l'organisateur, rien n'est gardé.
    ev = client.get(f"/api/evenements/{e}", headers=h).get_json()
    assert ev["date_ceremonie"] == "2031-06-21"
    assert "Moussa" not in str(client.get(f"/api/evenements/{e}/carte-importee", headers=h).get_json())


def test_sans_tesseract_la_route_le_dit(client, monkeypatch):
    e, h = _fete_avec_carte(client, "lecture-absent@test.com")
    monkeypatch.setattr(lc, "disponible", lambda: False)
    r = client.post(f"/api/evenements/{e}/carte-importee/lire", headers=h)
    assert r.status_code == 503 and r.get_json()["disponible"] is False


def test_un_autre_organisateur_ne_lit_pas(client):
    e, h = _fete_avec_carte(client, "lecture-proprio@test.com")
    autre = client.post("/api/auth/inscription", json={"email": "lecture-intrus@test.com", "mot_de_passe": "motdepasse123"}).get_json()["jeton"]
    assert client.post(f"/api/evenements/{e}/carte-importee/lire", headers={"Authorization": f"Bearer {autre}"}).status_code in (403, 404)


@pytest.mark.skipif(shutil.which("tesseract") is None, reason="Tesseract absent de ce poste (présent dans l'image Docker)")
def test_tesseract_lit_vraiment_une_carte():
    img = Image.new("RGB", (1600, 900), "white")
    d = ImageDraw.Draw(img)
    try:
        police = ImageFont.truetype(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "polices", "Inter-Regular.ttf"), 64)
    except OSError:
        police = ImageFont.load_default()
    for i, ligne in enumerate(["Samedi 14 juin 2031", "à 15h30", "Mairie de Ouaga 2000"]):
        d.text((80, 120 + i * 140), ligne, fill="black", font=police)
    b = io.BytesIO()
    img.save(b, "JPEG")
    trouve = lc.extraire(lc.lire_texte(b.getvalue(), ["fr"]), 2031)
    assert "2031-06-14" in trouve["dates"] and "15:30" in trouve["heures"]


def test_la_lecture_est_limitee_par_fete(client, monkeypatch):
    """Audit M2 : 10 lectures par heure et par fête ; la 11e est refusée."""
    from tests.test_auth_robuste import _limiteur
    e, h = _fete_avec_carte(client, "lecture-limite@test.com")
    monkeypatch.setattr(lc, "lire_texte", lambda octets, langues: CARTE)
    lim = _limiteur(client.application)
    lim.enabled = True
    lim.reset()
    try:
        codes = []
        for i in range(11):
            codes.append(client.post(f"/api/evenements/{e}/carte-importee/lire", headers={**h, "X-Forwarded-For": f"10.0.0.{i}"}).status_code)
    finally:
        lim.reset()
        lim.enabled = False
    assert 429 in codes, codes
