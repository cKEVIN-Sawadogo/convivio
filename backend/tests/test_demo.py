"""
L'invitation de démonstration (ADR-006, lot 4·c — demo.py).

Ce que ces tests protègent
---------------------------
  - la démo n'écrit RIEN : ni événement, ni invité, ni contribution ;
  - son QR n'ouvre aucune porte : il est signé avec une clé qu'aucune fête ne
    peut avoir, et le décodeur du scanner le refuse ;
  - elle a la forme exacte de la vraie page publique : si l'API de la page
    invité gagne ou perd un champ, ce test le dit (sinon la démo montrerait
    une page qui n'existe plus) ;
  - la date reste dans le futur (le compte à rebours ne meurt jamais) ;
  - le décompte de la cagnotte est le vrai (la démo ne promet pas un don
    sans frais) ;
  - la carte n'est rendue qu'une fois par langue et par jour.
"""

import datetime
import os
import re
import sys
import tempfile

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault(
    "DATABASE_URL",
    "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app          # noqa: E402
import config                       # noqa: E402
import demo                         # noqa: E402
import frais                        # noqa: E402
import invitations                  # noqa: E402
import qr_signing                   # noqa: E402
from db import get_session          # noqa: E402
from models import Contribution, Evenement, Invite   # noqa: E402

MDP = "un-mot-de-passe-solide"


@pytest.fixture()
def client():
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


@pytest.fixture(autouse=True)
def cache_vide():
    demo._carte.cache_clear()
    yield
    demo._carte.cache_clear()


def _compter():
    s = get_session()
    s.expire_all()
    return (s.query(Evenement).count(), s.query(Invite).count(),
            s.query(Contribution).count())


def test_la_demo_n_ecrit_rien(client):
    avant = _compter()
    for lg in ("fr", "en", "es", "ar"):
        assert client.get(f"/api/demo?langue={lg}").status_code == 200
        assert client.get(f"/api/demo/decompte?langue={lg}&montant=50").status_code == 200
    assert client.get("/api/demo/carte.png?langue=fr").status_code == 200
    assert _compter() == avant


def test_la_demo_a_la_forme_de_la_vraie_page_publique(client):
    import uuid
    email = f"forme-{uuid.uuid4().hex[:8]}@example.com"
    jeton = client.post("/api/auth/inscription",
                        json={"email": email, "mot_de_passe": MDP}).get_json()["jeton"]
    ev = client.post("/api/evenements", headers={"Authorization": f"Bearer {jeton}"},
                     json={"titre": "Noces"}).get_json()
    vraie = client.get(f"/api/public/evenement/{ev['id']}").get_json()
    fausse = client.get("/api/demo?langue=fr").get_json()["evenement"]
    assert set(fausse) == set(vraie)


def test_la_page_publique_porte_l_heure_de_reception(client):
    # Défaut corrigé le 2026-11-09 : la page savait l'afficher, l'API ne
    # l'envoyait pas.
    import uuid
    email = f"recep-{uuid.uuid4().hex[:8]}@example.com"
    h = {"Authorization": "Bearer " + client.post(
        "/api/auth/inscription", json={"email": email, "mot_de_passe": MDP}).get_json()["jeton"]}
    ev = client.post("/api/evenements", headers=h,
                     json={"titre": "Noces", "heure_reception": "19:00"}).get_json()
    assert client.get(f"/api/public/evenement/{ev['id']}").get_json()["heure_reception"] == "19:00"


def test_le_qr_de_la_demo_n_ouvre_aucune_porte(monkeypatch):
    vu = {}
    vrai = invitations.generer_images

    def espion(ev, invite, cle, **kw):
        vu["cle"], vu["code"] = cle, invite["code"]
        return vrai(ev, invite, cle, **kw)

    monkeypatch.setattr(invitations, "generer_images", espion)
    png = demo.carte_png("fr")
    assert png[:8] == b"\x89PNG\r\n\x1a\n"
    # La carte est signée avec la clé de démo…
    assert vu["cle"] == demo.CLE_DEMO
    # …qui ne peut être celle d'aucune fête (64 hexadécimaux tirés au hasard)…
    assert not re.fullmatch(r"[0-9a-f]{64}", demo.CLE_DEMO)
    assert re.fullmatch(r"[0-9a-f]{64}", config.cle_hmac_nouvelle())
    # …et le décodeur du scanner refuse sa charge pour une vraie fête, même
    # si un invité de cette fête s'appelait « DEMO ».
    charge = qr_signing.charge_invite(vu["code"], vu["cle"])
    assert qr_signing.decoder_qr(charge, config.cle_hmac_nouvelle())["valide"] is False


def test_la_date_reste_dans_le_futur_et_tombe_un_samedi():
    for decalage in range(0, 400, 37):
        jour = datetime.date(2026, 11, 9) + datetime.timedelta(days=decalage)
        fete = datetime.date.fromisoformat(demo.date_fete(jour))
        assert fete.weekday() == 5
        assert 150 <= (fete - jour).days < 157


def test_une_langue_sans_contenu_recoit_l_anglais(client):
    assert client.get("/api/demo?langue=ar").get_json()["langue"] == "en"
    assert client.get("/api/demo?langue=es").get_json()["langue"] == "es"
    assert client.get("/api/demo").get_json()["langue"] == "en"


def test_le_decompte_est_le_vrai(client):
    r = client.get("/api/demo/decompte?langue=fr&montant=50").get_json()
    attendu = frais.decompte(50, "CAD", True)
    assert r["paye"] == attendu["paye"] and r["frais"] == attendu["frais"]
    assert r["frais"] > 0
    assert "minimum" in client.get("/api/demo/decompte?langue=fr&montant=1").get_json()


def test_la_carte_n_est_rendue_qu_une_fois_par_langue(monkeypatch):
    appels = []
    monkeypatch.setattr(invitations, "generer_images",
                        lambda *a, **k: appels.append(1) or {"apercu": b"x"})
    for _ in range(5):
        demo.carte_png("fr")
        demo.carte_png("de")   # → anglais
    assert len(appels) == 2


def test_contenu_complet_dans_chaque_langue():
    cles = None
    for lg in demo.LANGUES:
        p = demo.paquet(lg)
        assert p["invite"]["prenom"] and p["table"] and p["questions"]
        forme = (set(p), set(p["evenement"]), set(p["cagnotte"]))
        cles = cles or forme
        assert forme == cles


def test_les_phrases_d_accueil_francaises_portent_leurs_accents():
    # Défaut vu en rendant la carte de démonstration : « Vous etes convie a »
    # s'imprimait sur chaque carte française du moteur historique.
    import card_i18n
    import types_evenement
    phrases = list(card_i18n.INTRO["fr"].values()) + [card_i18n._DEFAUT_INTRO["fr"]]
    phrases += [types_evenement.intro_par_defaut(t) for t in card_i18n.INTRO["fr"]]
    for p in phrases:
        assert not re.search(r"\betes\b|\bconvie\b|\ba\b|bapteme", p), p


def test_le_qr_de_demo_ne_porte_aucune_charge_signee(client):
    """Refonte, phase 4 : la carte d'entrée de la démo montre un QR qui mène
    à /demo — jamais une charge signée qu'une porte accepterait."""
    import demo
    r = client.get("/api/demo/qr.png")
    assert r.status_code == 200 and r.mimetype == "image/png"
    src = open(demo.__file__, encoding="utf-8").read()
    i = src.index("def qr_png")
    assert "charge_invite" not in src[i:] and "cle_hmac" not in src[i:]


def test_la_cagnotte_de_demo_tait_les_montants(client):
    c = client.get("/api/demo?langue=fr").get_json()["cagnotte"]
    assert c["contributions"] and all("montant" not in x for x in c["contributions"])
