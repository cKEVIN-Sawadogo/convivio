"""Un paiement confirmé doit couvrir ce qui était demandé (audit de sécurité M5).

« Accepté » par le prestataire ne suffit pas : un paiement de 100 F ne règle
pas une formule à 25 000 F, et un paiement en XOF ne règle pas une somme en
CAD. Vérifié pour CinetPay (le serveur redemande l'état et le montant) et
pour Stripe (la session signée porte amount_total et currency).
"""
import os
import sys
import tempfile

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import payments   # noqa: E402


def test_montant_conforme():
    ok = {"statut": "reussi", "montant": 25000.0, "devise": "XOF", "brut": {}}
    assert payments.montant_conforme(25000, "XOF", ok)
    assert payments.montant_conforme(24999.999, "XOF", ok)               # arrondi
    assert not payments.montant_conforme(25000, "XOF", {**ok, "montant": 100.0})
    assert not payments.montant_conforme(25000, "XOF", {**ok, "devise": "CAD"})
    # Un prestataire qui ne dit pas le montant ne confirme rien…
    assert not payments.montant_conforme(25000, "XOF", {"statut": "reussi", "montant": None, "brut": {}})
    # …sauf le faux prestataire des tests.
    assert payments.montant_conforme(25000, "XOF", {"statut": "reussi", "brut": {"fake": True}})


def test_le_faux_prestataire_ne_vaut_jamais_en_production(monkeypatch):
    import config
    monkeypatch.setattr(config, "ENV", "production")
    assert not payments.montant_conforme(25000, "XOF", {"statut": "reussi", "brut": {"fake": True}})


def test_stripe_centimes_et_devises_sans_centimes():
    assert payments.montant_stripe(250000, "cad") == 2500.0
    assert payments.montant_stripe(25000, "xof") == 25000.0
    assert payments.montant_stripe(None, "cad") is None


@pytest.fixture()
def client():
    from app import create_app
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def _contribution(client, email):
    j = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "motdepasse123"}).get_json()["jeton"]
    h = {"Authorization": f"Bearer {j}"}
    from db import get_session
    from models import Compte
    s = get_session()
    s.query(Compte).filter_by(email=email).one().cagnotte_confiance = True
    s.commit()
    ev = client.post("/api/evenements", headers=h, json={"devise": "CAD"}).get_json()
    client.patch(f"/api/evenements/{ev['id']}", headers=h, json={"cagnotte_active": True})
    return client.post(f"/api/cagnotte/{ev['id']}/contribuer", json={"donateur": "Léa", "montant": 2500}).get_json()["ref"]


def _statut(ref):
    from db import get_session
    from models import Contribution
    s = get_session()
    s.expire_all()
    return s.query(Contribution).filter_by(ref_externe=ref).one().statut


def _evt(ref, amount_total, currency="cad"):
    o = {"client_reference_id": ref, "payment_status": "paid", "currency": currency}
    if amount_total is not None:
        o["amount_total"] = amount_total
    return {"type": "checkout.session.completed", "data": {"object": o}}


def test_stripe_sous_paye_ne_confirme_pas(client):
    ref = _contribution(client, "montant-sous@test.com")
    client.post("/api/paiement/stripe-webhook", json=_evt(ref, 100))
    assert _statut(ref) == "montant_incorrect"


def test_stripe_autre_devise_ne_confirme_pas(client):
    ref = _contribution(client, "montant-devise@test.com")
    client.post("/api/paiement/stripe-webhook", json=_evt(ref, 999999, "usd"))
    assert _statut(ref) == "montant_incorrect"


def test_stripe_sans_montant_ne_confirme_pas(client):
    ref = _contribution(client, "montant-absent@test.com")
    client.post("/api/paiement/stripe-webhook", json=_evt(ref, None))
    assert _statut(ref) == "montant_incorrect"


def test_cinetpay_sous_paye_ne_confirme_pas(client, monkeypatch):
    ref = _contribution(client, "montant-cinetpay@test.com")
    monkeypatch.setattr(payments.FakeProvider, "verifier_paiement",
                        lambda self, r: {"statut": "reussi", "montant": 1.0, "devise": "CAD", "brut": {}})
    client.post("/api/paiement/webhook", json={"cpm_trans_id": ref})
    assert _statut(ref) == "montant_incorrect"
