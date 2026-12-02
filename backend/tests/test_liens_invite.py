"""Les liens d'invités signés (audit de sécurité du 2026-11-22, H1). Registre A.

Ce qui est protégé :
  · un code court (« G001 ») ne s'ouvre plus par simple essai : sans la
    signature, refusé ; avec une signature fausse, refusé ;
  · la signature d'une fête n'ouvre pas une autre fête, et une signature de
    QR n'est pas une signature de lien (domaines séparés) ;
  · les liens déjà envoyés aux codes automatiques s'ouvrent encore, jusqu'à
    la fin de la transition, et plus après ;
  · taper son code passe par une route limitée qui rend le lien signé ;
  · tous les liens que Convivio fabrique sont signés.
"""
import os
import sys
import tempfile
import types
from datetime import date

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import liens_invite as li   # noqa: E402
import qr_signing           # noqa: E402

CLE = "c" * 64


def _ev(cle=CLE):
    return types.SimpleNamespace(id="e1", cle_hmac=cle)


def test_signe_ouvre_faux_ou_absent_refuse():
    ev = _ev()
    assert li.verifier(ev, li.code_signe("G001", CLE)) == ("G001", None)
    assert li.verifier(ev, "G001~AAAAAAAAAAAAAAAA") == (None, "signature")
    assert li.verifier(ev, "G001") == (None, "lien_a_renouveler")
    assert li.verifier(ev, "") == (None, "signature")


def test_la_signature_d_une_fete_n_ouvre_pas_une_autre():
    assert li.verifier(_ev("d" * 64), li.code_signe("G001", CLE))[1] == "signature"


def test_une_signature_de_qr_n_est_pas_une_signature_de_lien():
    sig_qr = qr_signing.charge_invite("G001", CLE).rsplit(".", 1)[1]
    assert li.verifier(_ev(), f"G001~{sig_qr}")[1] == "signature"


def test_le_lien_a_son_propre_domaine():
    """Une signature calculée sur le code seul, ou avec le domaine du QR,
    n'est pas celle du lien : chaque usage de la clé a son préfixe."""
    import base64
    import hashlib
    import hmac as _hmac

    def sig(prefixe):
        mac = _hmac.new(CLE.encode(), prefixe + b"G001", hashlib.sha256).digest()[:li.OCTETS]
        return base64.b32encode(mac).decode()

    assert li.signature("G001", CLE) != sig(b"")
    assert li.signature("G001", CLE) != sig(qr_signing._DOMAINE)
    assert li.verifier(_ev(), f"G001~{sig(b'')}")[1] == "signature"


def test_les_anciens_liens_aux_codes_automatiques(monkeypatch):
    import config
    monkeypatch.setattr(config, "LIENS_NON_SIGNES_JUSQU_AU", "2027-03-31")
    assert li.verifier(_ev(), "a3f91c0d", date(2027, 3, 31)) == ("a3f91c0d", None)
    assert li.verifier(_ev(), "a3f91c0d", date(2027, 4, 1)) == (None, "lien_a_renouveler")
    monkeypatch.setattr(config, "LIENS_NON_SIGNES_JUSQU_AU", "")
    assert li.verifier(_ev(), "a3f91c0d", date(2026, 1, 1)) == (None, "lien_a_renouveler")


def test_par_defaut_aucun_lien_non_signe_n_ouvre(monkeypatch):
    """La fenêtre des anciens liens est FERMÉE par défaut (2026-12-02) : aucun
    vrai invité n'a reçu de lien sans signature. Seul un `.env` la rouvre."""
    import importlib
    import config
    monkeypatch.delenv("LIENS_NON_SIGNES_JUSQU_AU", raising=False)
    try:
        importlib.reload(config)
        assert config.LIENS_NON_SIGNES_JUSQU_AU == ""
        assert li.verifier(_ev(), "a3f91c0d") == (None, "lien_a_renouveler")
    finally:
        importlib.reload(config)


def test_un_code_avec_tilde_reste_lisible():
    assert li.verifier(_ev(), li.code_signe("Ba~Diop", CLE)) == ("Ba~Diop", None)


# --- Par l'API -------------------------------------------------------------------

@pytest.fixture()
def client():
    from app import create_app
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def _fete(client, email, code="G001"):
    j = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "motdepasse123"}).get_json()["jeton"]
    h = {"Authorization": f"Bearer {j}"}
    ev = client.post("/api/evenements", headers=h, json={"type": "mariage", "date_ceremonie": "2031-06-14"}).get_json()
    client.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Ba", "prenom": "Awa", "code": code})
    return ev["id"], h


def test_deviner_un_code_court_ne_marche_plus(client):
    e, h = _fete(client, "lien-deviner@test.com")
    r = client.get(f"/api/rsvp/{e}/G001")
    assert r.status_code == 404 and r.get_json()["code"] == "lien_a_renouveler"
    for route, meth in ((f"/api/rsvp/{e}/G001", "post"), (f"/api/rsvp/{e}/G001/qr.png", "get"),
                        (f"/api/rsvp/{e}/G001/benediction", "post")):
        assert getattr(client, meth)(route, json={"reponse": "present"}).status_code == 404, route
    assert client.get(f"/api/fil/{e}-G001").status_code == 404
    # Le lien que Convivio donne, lui, ouvre.
    jeton = client.get(f"/api/evenements/{e}/invites", headers=h).get_json()[0]["jeton"]
    assert jeton.startswith(f"{e}-G001~")
    assert client.get(f"/api/rsvp/{e}/{jeton.split('-', 1)[1]}").status_code == 200


def test_taper_son_code_rend_le_lien_signe(client):
    e, h = _fete(client, "lien-entrer@test.com")
    r = client.post(f"/api/public/evenement/{e}/entrer", json={"code": "g001"})   # casse tolérée
    assert r.status_code == 200 and r.get_json()["jeton"].startswith(f"{e}-G001~")
    inconnu = client.post(f"/api/public/evenement/{e}/entrer", json={"code": "ZZZ9"})
    autre_fete = client.post("/api/public/evenement/inexistante/entrer", json={"code": "G001"})
    # Même réponse : la route ne dit pas si la fête existe.
    assert inconnu.status_code == autre_fete.status_code == 404
    assert inconnu.get_json() == autre_fete.get_json()


def test_taper_son_code_est_limite(client):
    """Le limiteur est éteint pour la suite ; ici, on l'allume vraiment
    (comme test_auth_robuste). 10 essais par heure et par adresse."""
    from tests.test_auth_robuste import _limiteur
    e, h = _fete(client, "lien-limite@test.com")
    lim = _limiteur(client.application)
    lim.enabled = True
    lim.reset()
    try:
        codes = [client.post(f"/api/public/evenement/{e}/entrer", json={"code": f"X{i}"}).status_code for i in range(12)]
    finally:
        lim.reset()
        lim.enabled = False
    assert codes[:10] == [404] * 10 and codes[10] == 429, codes


def test_tous_les_liens_fabriques_sont_signes(client):
    import liens_invite
    import envoi_courriel
    import messages_fete
    import rappels_auto
    from db import get_session
    from models import Evenement, Invite
    e, h = _fete(client, "lien-fabriques@test.com")
    s = get_session()
    ev, inv = s.get(Evenement, e), s.query(Invite).filter_by(evenement_id=e).one()
    signe = liens_invite.jeton(ev, inv.code)
    assert envoi_courriel.lien_invite(ev, inv).endswith(f"/i/{signe}")
    assert f"/i/{signe}" in messages_fete.rendre("{lien}", ev, inv, "https://x")
    assert f"/i/{signe}" in str(rappels_auto.message(ev, inv, "relance"))
