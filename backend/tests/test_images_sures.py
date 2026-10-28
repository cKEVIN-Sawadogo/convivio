"""
Une image téléversée n'atteint que les décodeurs d'une photo.

Voir `images_sures.py` : la quarantaine de failles corrigées par Pillow 13 vit
pour l'essentiel dans des décodeurs (TIFF, BMP, EPS, MSP…) qu'un fichier
téléversé pouvait atteindre simplement en se déclarant dans ce format.
"""

import io
import os
import pathlib
import sys
import tempfile

import pytest
from PIL import Image, UnidentifiedImageError

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault(
    "DATABASE_URL",
    "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import images_sures  # noqa: E402


def _octets(fmt, **opts):
    img = Image.new("RGB", (32, 24), (180, 90, 40))
    b = io.BytesIO()
    if fmt == "MPO":
        img.save(b, "MPO", save_all=True, append_images=[img.copy()])
    else:
        img.save(b, fmt, **opts)
    b.seek(0)
    return b


@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP", "MPO"])
def test_les_formats_d_une_photo_s_ouvrent(fmt):
    img = images_sures.ouvrir(_octets(fmt))
    img.load()
    assert img.size == (32, 24)


@pytest.mark.parametrize("fmt", ["TIFF", "BMP", "GIF", "PPM", "TGA", "ICO", "PCX"])
def test_les_autres_n_atteignent_pas_leur_decodeur(fmt):
    """Un TIFF est une image valide, et Pillow sait l'ouvrir : c'est
    justement le point. Il ne doit pas pouvoir être ouvert PAR CE CHEMIN."""
    assert Image.open(_octets(fmt)).format == fmt   # Pillow l'ouvrirait
    with pytest.raises(UnidentifiedImageError):
        images_sures.ouvrir(_octets(fmt))


def test_l_extension_ou_le_type_annonce_ne_comptent_pas():
    """C'est le contenu qui décide du décodeur. Un TIFF nommé photo.jpg
    reste un TIFF, et reste refusé."""
    with pytest.raises(UnidentifiedImageError):
        images_sures.ouvrir(_octets("TIFF"))


def test_aucune_route_n_ouvre_un_fichier_televerse_sans_passer_par_ici():
    """Le garde-fou STRUCTUREL. La prochaine route d'envoi d'image écrite à la
    hâte reprendra `Image.open(fichier.stream)` — ce test la refusera avant
    qu'elle ne rouvre tous les décodeurs."""
    source = (pathlib.Path(__file__).resolve().parents[1] / "app.py").read_text(encoding="utf-8")
    assert "Image.open(fichier" not in source
    assert "Image.open(request.files" not in source
    assert source.count("images_sures.ouvrir(") >= 4


# --- Par les routes ----------------------------------------------------------

@pytest.fixture()
def client():
    from app import create_app
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def _evenement(client, email):
    r = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "motdepasse123"})
    h = {"Authorization": f"Bearer {r.get_json()['jeton']}"}
    return client.post("/api/evenements", headers=h, json={}).get_json()["id"], h


def test_la_photo_d_evenement_refuse_un_tiff_par_un_400_pas_un_500(client):
    ev, h = _evenement(client, "sures-tiff@test.com")
    r = client.post(f"/api/evenements/{ev}/photo", headers=h,
                    data={"photo": (_octets("TIFF"), "photo.jpg")},
                    content_type="multipart/form-data")
    assert r.status_code == 400, r.get_json()


@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP", "MPO"])
def test_la_photo_d_evenement_accepte_les_formats_d_une_photo(client, fmt):
    """Par la ROUTE, et pas seulement par le module. La première version ne
    testait ici que le JPEG : une mauvaise initialisation des décodeurs aurait
    fait refuser tous les PNG en 400 — « image illisible » — sans qu'aucun
    test de route ne bouge, puisque l'exception était avalée."""
    ev, h = _evenement(client, f"sures-{fmt.lower()}@test.com")
    r = client.post(f"/api/evenements/{ev}/photo", headers=h,
                    data={"photo": (_octets(fmt), "photo")},
                    content_type="multipart/form-data")
    assert r.status_code == 200, (fmt, r.get_json())


def test_la_photo_d_evenement_prise_en_portrait_n_est_plus_couchee(client):
    """Le défaut était déjà en production sur les quatre routes d'envoi : le
    réencodage jetait l'étiquette EXIF « Orientation », et une photo prise en
    portrait ressortait couchée, définitivement."""
    ev, h = _evenement(client, "sures-exif@test.com")
    img = Image.new("RGB", (60, 30), (180, 90, 40))
    exif = Image.Exif(); exif[0x0112] = 6          # « tourner de 90° »
    b = io.BytesIO(); img.save(b, "JPEG", exif=exif.tobytes()); b.seek(0)
    assert client.post(f"/api/evenements/{ev}/photo", headers=h, data={"photo": (b, "p.jpg")},
                       content_type="multipart/form-data").status_code == 200
    stockee = client.get(f"/api/evenements/{ev}/photo", headers=h)
    assert Image.open(io.BytesIO(stockee.data)).size == (30, 60)
