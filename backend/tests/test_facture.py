"""La facture au nom de l'entreprise du client (lot V1 de la vitrine). Registre A.

Protégé : seul un paiement RÉUSSI d'une de SES fêtes a une facture ; celle
d'un autre compte n'existe pas pour lui ; le vendeur vient de valeurs.json
(sans lui, pas de facture) ; aucune taxe n'est facturée (vendeur non
inscrit) ; le client est le nom de facturation du compte."""
import os
import sys
import tempfile
from datetime import datetime, timezone

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


@pytest.fixture()
def client():
    from app import create_app
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def _compte_paye(client, email, statut="reussi"):
    from db import get_session
    from models import Paiement
    j = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "Facture-2031!"}).get_json()["jeton"]
    h = {"Authorization": f"Bearer {j}"}
    ev = client.post("/api/evenements", headers=h, json={"type": "gala", "date_ceremonie": "2031-06-14"}).get_json()
    s = get_session()
    p = Paiement(evenement_id=ev["id"], montant=249, devise="CAD", plan="signature", ref_externe="cs_test_1",
                 statut=statut, cree_le=datetime(2031, 3, 2, tzinfo=timezone.utc))
    s.add(p)
    s.commit()
    return h, p.id


def test_la_facture_porte_le_client_le_vendeur_et_aucune_taxe(client):
    import facture
    from db import get_session
    from models import Compte, Evenement, Paiement
    h, pid = _compte_paye(client, "facture-ok@test.com")
    client.patch("/api/compte", headers=h, json={"facturation_nom": "Fondation Lumière", "facturation_adresse": "12 rue du Port, Montréal"})
    liste = client.get("/api/compte/factures", headers=h).get_json()
    assert [f["numero"] for f in liste] == [f"CV-2031-{pid[:8].upper()}"]
    r = client.get(f"/api/compte/factures/{pid}.pdf", headers=h)
    assert r.status_code == 200 and r.data[:4] == b"%PDF" and r.headers["Cache-Control"] == "no-store"
    s = get_session()
    p = s.get(Paiement, pid)
    c = facture.contenu(p, s.get(Evenement, p.evenement_id), s.query(Compte).filter_by(email="facture-ok@test.com").one(), "Gala")
    assert c["client"]["nom"] == "Fondation Lumière" and "Montréal" in c["client"]["adresse"]
    assert c["vendeur"]["nom"] == "Christian Kevin Sawadogo"
    assert c["montant"] == "249.00 CAD" and "aucune taxe" in c["taxes"]
    assert "Signature" in c["objet"] and "Gala" in c["objet"]


def test_sans_nom_de_facturation_le_client_est_la_personne(client):
    import facture
    from db import get_session
    from models import Compte, Evenement, Paiement
    h, pid = _compte_paye(client, "facture-perso@test.com")
    client.patch("/api/compte", headers=h, json={"prenom": "Awa", "nom": "Ba"})
    s = get_session()
    p = s.get(Paiement, pid)
    c = facture.contenu(p, s.get(Evenement, p.evenement_id), s.query(Compte).filter_by(email="facture-perso@test.com").one(), "")
    assert c["client"]["nom"] == "Awa Ba"


def test_pas_de_facture_sans_paiement_reussi_ni_pour_un_autre(client):
    h, pid = _compte_paye(client, "facture-attente@test.com", statut="montant_incorrect")
    assert client.get("/api/compte/factures", headers=h).get_json() == []
    assert client.get(f"/api/compte/factures/{pid}.pdf", headers=h).status_code == 404
    h2, pid2 = _compte_paye(client, "facture-proprio@test.com")
    intrus = client.post("/api/auth/inscription", json={"email": "facture-intrus@test.com", "mot_de_passe": "Facture-2031!"}).get_json()["jeton"]
    hi = {"Authorization": f"Bearer {intrus}"}
    assert client.get(f"/api/compte/factures/{pid2}.pdf", headers=hi).status_code == 404
    assert client.get("/api/compte/factures", headers=hi).get_json() == []
    assert client.get(f"/api/compte/factures/{pid2}.pdf").status_code == 401


def test_sans_vendeur_connu_pas_de_facture(client, monkeypatch):
    import valeurs
    h, pid = _compte_paye(client, "facture-sans-vendeur@test.com")
    vrai = valeurs.lire
    monkeypatch.setattr(valeurs, "lire", lambda ch, defaut=None: defaut if ch == "legal.raison_sociale" else vrai(ch, defaut))
    assert client.get(f"/api/compte/factures/{pid}.pdf", headers=h).status_code == 404
