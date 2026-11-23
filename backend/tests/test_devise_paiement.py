"""La devise où une FORMULE se paie (config.devise_de_paiement). Registre A.

Défaut du 2026-11-23 : une fête en XAF payait les CHIFFRES de la grille
canadienne dans sa devise (l'Essentiel à 49 F CFA, environ 0,10 $). Le prix
et la devise débitée vont désormais ensemble ; USD et EUR se paient en CAD
(décision de Christian) ; une devise sans prix est refusée."""
import os
import sys
import tempfile

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import config   # noqa: E402

_n = [0]


def test_le_prix_et_la_devise_vont_ensemble():
    assert config.tarif("essentiel", "XAF") == config.tarif("essentiel", "XOF") == 20000
    assert config.devise_de_paiement("XAF") == "XAF"
    for d in ("USD", "EUR", "usd"):
        assert config.devise_de_paiement(d) == "CAD"
    assert config.tarif("signature", "EUR") == config.tarif("signature", "CAD")
    assert config.devise_de_paiement("GBP") is None
    with pytest.raises(ValueError):
        config.tarif("essentiel", "GBP")


@pytest.fixture()
def client():
    from app import create_app
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def _fete(client, devise):
    _n[0] += 1
    j = client.post("/api/auth/inscription", json={"email": f"devise{_n[0]}-{os.getpid()}@test.com", "mot_de_passe": "Devise-2031!"}).get_json()["jeton"]
    h = {"Authorization": f"Bearer {j}"}
    e = client.post("/api/evenements", headers=h, json={"type": "mariage", "date_ceremonie": "2031-06-14"}).get_json()["id"]
    from db import get_session
    from models import Evenement
    s = get_session()
    s.get(Evenement, e).devise = devise
    s.commit()
    return e, h


@pytest.mark.parametrize("devise,attendu", [("XAF", ("XAF", 20000)), ("XOF", ("XOF", 20000)), ("CAD", ("CAD", 49)),
                                            ("USD", ("CAD", 49)), ("EUR", ("CAD", 49))])
def test_le_devis_et_le_debit(client, devise, attendu):
    from db import get_session
    from models import Paiement
    e, h = _fete(client, devise)
    d = client.get(f"/api/evenements/{e}/devis?plan=essentiel", headers=h).get_json()
    assert (d["devise"], d["montant"]) == attendu
    # Le débit enregistré est celui annoncé, dans la même devise.
    assert client.post(f"/api/evenements/{e}/payer", headers=h, json={"plan": "essentiel"}).status_code == 200
    p = get_session().query(Paiement).filter_by(evenement_id=e).one()
    assert (p.devise, float(p.montant)) == (attendu[0], float(attendu[1]))


def test_une_devise_sans_prix_est_refusee(client):
    e, h = _fete(client, "GBP")
    r = client.get(f"/api/evenements/{e}/devis?plan=essentiel", headers=h)
    assert r.status_code == 409 and r.get_json()["code"] == "devise_non_prise_en_charge"
    assert client.post(f"/api/evenements/{e}/payer", headers=h, json={"plan": "essentiel"}).status_code == 409


def test_le_courriel_de_paiement_donne_le_chemin_de_la_facture(client, monkeypatch):
    """« Facture envoyée par courriel » : le courriel est un reçu, et il dit
    où se télécharge la facture (Compte et factures, facture.py)."""
    import mailer
    envoyes = []

    class _Faux:
        def envoyer(self, dest, sujet, corps, html=None, repondre_a=None):
            envoyes.append((dest, corps, html or ""))
    monkeypatch.setattr(mailer, "get_mailer", lambda: _Faux())
    e, h = _fete(client, "CAD")
    ref = client.post(f"/api/evenements/{e}/payer", headers=h, json={"plan": "essentiel"}).get_json()["ref"]
    client.post("/api/paiement/webhook", json={"cpm_trans_id": ref})
    recus = [x for x in envoyes if "facture" in x[1].lower()]
    assert recus, envoyes
    assert "/compte" in recus[0][1] and "/compte" in recus[0][2]
