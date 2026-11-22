"""« Ma propre carte » (ADR-010, D7 ; lot 4).

Ce que ces tests protègent :
  · les formats : JPG, PNG, WEBP, HEIC, PDF (choix de la page) acceptés ;
    GIF, TIFF refusés ; un fichier n'est JAMAIS servi tel quel (réencodé) ;
  · l'EXIF, dont la position GPS, ne survit pas ; l'orientation est appliquée ;
  · les avertissements (sans blocage) : image petite, QR déjà présent ;
  · la confirmation (D7) : sans elle, la carte ne se montre pas aux invités ;
    remplacer la carte l'annule ;
  · l'alerte à l'organisateur quand une information confirmée change ;
  · la page invité et l'aperçu WhatsApp (adresses versionnées, noindex) ;
  · la purge RGPD emporte la carte.
"""
import io
import os
import re
import sys
import tempfile

import pytest
from PIL import Image
from tests.liens import jeton as _jeton, signe as _signe  # noqa: E402,F401

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def _image(fmt="JPEG", taille=(1200, 1700), couleur=(200, 180, 150), **kw):
    b = io.BytesIO()
    Image.new("RGB", taille, couleur).save(b, fmt, **kw)
    return b.getvalue()


def _avec_gps():
    img = Image.new("RGB", (1200, 1700), "white")
    exif = img.getexif()
    exif[0x8825] = {1: "N", 2: (12.0, 22.0, 0.0), 3: "W", 4: (1.0, 31.0, 0.0)}   # GPSInfo
    exif[0x010F] = "TéléphoneX"
    b = io.BytesIO()
    img.save(b, "JPEG", exif=exif)
    return b.getvalue()


def _pdf(pages=2):
    from fpdf import FPDF
    pdf = FPDF(format=(148, 210))
    for i in range(pages):
        pdf.add_page()
        pdf.set_font("Helvetica", size=30)
        pdf.cell(0, 20, f"Page {i + 1}")
    return bytes(pdf.output())


def _qr():
    import qrcode
    img = Image.new("RGB", (1200, 1700), "white")
    img.paste(qrcode.make("https://exemple.com/carte").convert("RGB").resize((500, 500)), (350, 900))
    b = io.BytesIO()
    img.save(b, "PNG")
    return b.getvalue()


# --- Le module seul --------------------------------------------------------------

def test_les_formats_d_une_carte_passent():
    import carte_importee as ci
    for fmt in ("JPEG", "PNG", "WEBP"):
        r = ci.preparer(_image(fmt))
        assert r["jpeg"][:2] == b"\xff\xd8", fmt
    import pillow_heif
    h = io.BytesIO()
    pillow_heif.from_pillow(Image.new("RGB", (1200, 1700), "red")).save(h, quality=80)
    assert ci.preparer(h.getvalue())["largeur"] == 1200


def test_formats_refuses():
    import carte_importee as ci
    for fmt in ("GIF", "TIFF", "BMP"):
        with pytest.raises(ci.ImportRefuse):
            ci.preparer(_image(fmt))
    with pytest.raises(ci.ImportRefuse):
        ci.preparer(b"ceci n'est pas une image")


def test_l_exif_et_le_gps_ne_survivent_pas():
    import carte_importee as ci
    assert Image.open(io.BytesIO(_avec_gps())).getexif().get(0x8825)
    sortie = Image.open(io.BytesIO(ci.preparer(_avec_gps())["jpeg"]))
    assert not sortie.getexif(), "aucun EXIF ne doit rester"
    assert b"GPS" not in ci.preparer(_avec_gps())["jpeg"] and "TéléphoneX".encode() not in ci.preparer(_avec_gps())["jpeg"]


def test_l_orientation_du_telephone_est_appliquee():
    import carte_importee as ci
    img = Image.new("RGB", (1700, 1200), "white")
    exif = img.getexif()
    exif[0x0112] = 6   # « tourner de 90° » : la photo est couchée dans le fichier
    b = io.BytesIO()
    img.save(b, "JPEG", exif=exif)
    r = ci.preparer(b.getvalue())
    assert (r["largeur"], r["hauteur"]) == (1200, 1700)


def test_pdf_choix_de_la_page():
    import carte_importee as ci
    r = ci.preparer(_pdf(2), page="2")
    assert r["pages"] == 2 and r["hauteur"] > r["largeur"]
    with pytest.raises(ci.ImportRefuse, match="entre 1 et 2"):
        ci.preparer(_pdf(2), page="3")


def test_avertissements_sans_blocage():
    import carte_importee as ci
    assert ci.preparer(_image(taille=(600, 850)))["avertissements"] == ["petite"]
    assert ci.preparer(_image())["avertissements"] == []
    assert "qr_present" in ci.preparer(_qr())["avertissements"]


def test_le_recadrage_whatsapp():
    import carte_importee as ci
    jpeg = ci.preparer(_image())["jpeg"]
    assert Image.open(io.BytesIO(ci.recadrer_og(jpeg, 0))).size == (1200, 630)
    assert ci.recadrer_og(jpeg, 0) != ci.recadrer_og(_image(couleur=(10, 10, 10)), 100)


# --- Par l'API -------------------------------------------------------------------

@pytest.fixture()
def client():
    from app import create_app
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def _fete(client, email):
    j = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "motdepasse123"}).get_json()["jeton"]
    h = {"Authorization": f"Bearer {j}"}
    ev = client.post("/api/evenements", headers=h, json={"type": "mariage", "date_ceremonie": "2031-06-14",
                                                        "lieu_ceremonie": "Mairie"}).get_json()
    client.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Ba", "prenom": "Awa", "code": "AW1"})
    return ev["id"], h


def _deposer(client, e, h, octets, face="recto", page=None, nom="carte.jpg"):
    data = {"fichier": (io.BytesIO(octets), nom)}
    if page:
        data["page"] = page
    return client.post(f"/api/evenements/{e}/carte-importee/{face}", headers=h, data=data,
                       content_type="multipart/form-data")


def test_sans_confirmation_les_invites_ne_la_voient_pas(client):
    e, h = _fete(client, "ci-confirmer@test.com")
    r = _deposer(client, e, h, _image())
    assert r.status_code == 200 and r.get_json()["recto"]["largeur"] == 1200
    assert client.patch(f"/api/evenements/{e}", headers=h, json={"tete": "importee"}).status_code == 409
    assert client.get(f"/api/public/evenement/{e}/carte/recto").status_code == 404
    assert client.post(f"/api/evenements/{e}/carte-importee/confirmer", headers=h).status_code == 200
    assert client.patch(f"/api/evenements/{e}", headers=h, json={"tete": "importee"}).status_code == 200
    c = client.get(f"/api/rsvp/{e}/{_signe(e, 'AW1')}").get_json()["carte"]
    assert c["tete"] == "importee"
    url = c["importee"]["recto"]["url"]
    assert re.fullmatch(rf"/api/public/evenement/{e}/carte/recto\?v=[0-9a-f]{{16}}", url)
    img = client.get(url)
    assert img.status_code == 200 and img.headers["X-Robots-Tag"] == "noindex"
    assert img.get_data()[:2] == b"\xff\xd8"


def test_remplacer_la_carte_annule_la_confirmation(client):
    e, h = _fete(client, "ci-remplacer@test.com")
    _deposer(client, e, h, _image())
    client.post(f"/api/evenements/{e}/carte-importee/confirmer", headers=h)
    client.patch(f"/api/evenements/{e}", headers=h, json={"tete": "importee"})
    r = _deposer(client, e, h, _image(couleur=(20, 60, 90))).get_json()
    assert r["confirmee_le"] is None
    assert client.get(f"/api/rsvp/{e}/{_signe(e, 'AW1')}").get_json()["carte"]["tete"] == "ornement"


def test_l_organisateur_est_alerte_quand_une_info_confirmee_change(client):
    e, h = _fete(client, "ci-alerte@test.com")
    _deposer(client, e, h, _image())
    client.post(f"/api/evenements/{e}/carte-importee/confirmer", headers=h)
    assert client.get(f"/api/evenements/{e}/carte-importee", headers=h).get_json()["perimee"] == []
    client.patch(f"/api/evenements/{e}", headers=h, json={"lieu_ceremonie": "Mairie du 4e"})
    p = client.get(f"/api/evenements/{e}/carte-importee", headers=h).get_json()["perimee"]
    assert p == [{"champ": "lieu_ceremonie", "avant": "Mairie", "apres": "Mairie du 4e"}]


def test_avertissements_par_l_api_et_moments_par_groupe(client):
    e, h = _fete(client, "ci-avert@test.com")
    r = _deposer(client, e, h, _qr(), nom="carte.png").get_json()
    assert r["avertissements"]["recto"] == ["qr_present"]
    assert r["moments_par_groupe"] is False
    client.put(f"/api/evenements/{e}/moments", headers=h, json={"moments": [
        {"nom": "Cérémonie", "heure": "14:00"}, {"nom": "Dîner", "heure": "19:00", "groupes": ["famille"]}]})
    assert client.get(f"/api/evenements/{e}/carte-importee", headers=h).get_json()["moments_par_groupe"] is True


def test_pdf_par_l_api_et_refus_lisible(client):
    e, h = _fete(client, "ci-pdf@test.com")
    r = _deposer(client, e, h, _pdf(3), page="2", nom="carte.pdf")
    assert r.status_code == 200 and r.get_json()["pages"] == 3
    r = _deposer(client, e, h, _image("GIF"), nom="carte.gif")
    assert r.status_code == 400 and "JPG, PNG, WEBP, HEIC ou PDF" in r.get_json()["erreur"]


def test_l_apercu_whatsapp_prend_la_carte_et_suit_le_cadrage(client):
    e, h = _fete(client, "ci-og@test.com")
    _deposer(client, e, h, _image())
    client.post(f"/api/evenements/{e}/carte-importee/confirmer", headers=h)
    client.patch(f"/api/evenements/{e}", headers=h, json={"tete": "importee"})

    def og():
        return re.search(r'og:image" content="[^"]*(/api/public/evenement/[^"]+)"',
                         client.get(f"/api/og/{e}").get_data(as_text=True)).group(1)
    un = og()
    assert "/carte/og?v=" in un
    assert Image.open(io.BytesIO(client.get(un).get_data())).size == (1200, 630)
    client.put(f"/api/evenements/{e}/carte-importee/cadrage", headers=h, json={"cadrage": 80})
    assert og() != un


def test_retirer_le_recto_rend_l_ornement(client):
    e, h = _fete(client, "ci-retirer@test.com")
    _deposer(client, e, h, _image())
    client.post(f"/api/evenements/{e}/carte-importee/confirmer", headers=h)
    client.patch(f"/api/evenements/{e}", headers=h, json={"tete": "importee"})
    assert client.delete(f"/api/evenements/{e}/carte-importee/recto", headers=h).status_code == 200
    assert client.get(f"/api/rsvp/{e}/{_signe(e, 'AW1')}").get_json()["carte"]["tete"] == "ornement"


def test_la_purge_rgpd_emporte_la_carte(client):
    import purge_rgpd
    import storage
    from db import get_session
    from models import Evenement
    e, h = _fete(client, "ci-purge@test.com")
    _deposer(client, e, h, _image())
    st = storage.get_storage()
    assert any("/importee/" in k for k in st.lister_prefix(f"{e}/"))
    purge_rgpd._purger_stockage_invites(get_session().get(Evenement, e))
    assert not any("/importee/" in k for k in st.lister_prefix(f"{e}/"))


def test_autre_organisateur_refuse(client):
    e, h = _fete(client, "ci-proprio@test.com")
    autre = client.post("/api/auth/inscription", json={"email": "ci-intrus@test.com", "mot_de_passe": "motdepasse123"}).get_json()["jeton"]
    r = _deposer(client, e, {"Authorization": f"Bearer {autre}"}, _image())
    assert r.status_code in (403, 404)
