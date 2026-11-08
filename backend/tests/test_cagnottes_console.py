"""
Les cagnottes sous contrôle (ADR-006, lot 2·b).

L'argent des cagnottes arrive sur le compte de la plateforme ; Christian le
reverse à la main (Interac, virement). Ce qui est protégé ici :
- la PREMIÈRE cagnotte d'un compte n'encaisse rien avant son approbation ;
- l'admin est prévenu, une fois, pas à chaque enregistrement ;
- un versement ne peut ni dépasser ce qui est dû, ni partir d'une fête
  bloquée ou d'un compte non actif, ni se faire sans référence ;
- une erreur se corrige par une ligne motivée, jamais en réécrivant l'histoire ;
- les signaux de fraude ressortent.
"""

import os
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
import mailer                       # noqa: E402
from db import get_session          # noqa: E402
from models import Compte, EntreeJournal, Versement   # noqa: E402

MDP = "un-mot-de-passe-solide"
BOITE_ADMIN = "admin-de-test@example.invalid"


class Espion:
    def __init__(self):
        self.envois = []

    def envoyer(self, destinataire, sujet, corps, html=None, repondre_a=None):
        self.envois.append({"a": destinataire, "sujet": sujet, "corps": corps})


@pytest.fixture()
def client(monkeypatch):
    espion = Espion()
    monkeypatch.setattr(mailer, "get_mailer", lambda: espion)
    monkeypatch.setattr(config, "ADMIN_EMAIL", BOITE_ADMIN, raising=False)
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        c.espion = espion
        yield c


def _email(p):
    import uuid
    return f"{p}-{uuid.uuid4().hex[:8]}@example.com"


def _inscrire(client, email):
    r = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": MDP})
    return {"Authorization": f"Bearer {r.get_json()['jeton']}"}


def _compte(email):
    s = get_session()
    s.expire_all()
    return s.query(Compte).filter_by(email=email).one()


def _admin(client):
    email = _email("admin")
    _inscrire(client, email)
    s = get_session()
    _compte(email).role = "admin"
    s.commit()
    r = client.post("/api/auth/connexion", json={"email": email, "mot_de_passe": MDP})
    return {"Authorization": f"Bearer {r.get_json()['jeton']}"}


def _fete_avec_cagnotte(client, email):
    h = _inscrire(client, email)
    ev = client.post("/api/evenements", headers=h, json={"devise": "CAD", "titre": "Noces"}).get_json()
    client.patch(f"/api/evenements/{ev['id']}", headers=h,
                 json={"cagnotte_active": True, "cagnotte_frais_donateur": True})
    return ev["id"], h


def _donner(client, eid, montant, donateur="Invité"):
    r = client.post(f"/api/cagnotte/{eid}/contribuer", json={"montant": montant, "donateur": donateur})
    assert r.status_code == 200, r.get_json()
    client.post("/api/paiement/webhook", json={"transaction_id": r.get_json()["ref"]})


def _approuver(client, h_admin, email):
    r = client.post(f"/api/console/comptes/{_compte(email).id}/cagnotte", headers=h_admin,
                    json={"decision": "approuver"})
    assert r.status_code == 200, r.get_json()


def _ligne(client, h_admin, eid):
    return next(l for l in client.get("/api/console/cagnottes", headers=h_admin).get_json()
                if l["evenement_id"] == eid)


def _actions(email):
    s = get_session()
    s.expire_all()
    return [l.action for l in s.query(EntreeJournal).filter_by(email=email).all()]


# --- L'approbation de la première cagnotte ---------------------------------------

def test_une_premiere_cagnotte_n_encaisse_rien_avant_approbation(client):
    email = _email("nouveau")
    eid, h = _fete_avec_cagnotte(client, email)
    assert client.get(f"/api/cagnotte/{eid}").status_code == 404
    assert client.post(f"/api/cagnotte/{eid}/contribuer", json={"montant": 50}).status_code == 404
    assert client.get(f"/api/cagnotte/{eid}/decompte?montant=50").status_code == 404
    assert client.get(f"/api/public/evenement/{eid}").get_json()["cagnotte_active"] is False
    # L'organisateur, lui, sait pourquoi.
    assert client.get(f"/api/evenements/{eid}", headers=h).get_json()["cagnotte_en_validation"] is True
    assert client.get(f"/api/evenements/{eid}/cagnotte", headers=h).get_json()["en_validation"] is True


def test_l_admin_est_prevenu_une_seule_fois(client):
    email = _email("prevenu")
    eid, h = _fete_avec_cagnotte(client, email)
    # L'organisateur réenregistre son formulaire : pas de nouveau courriel.
    client.patch(f"/api/evenements/{eid}", headers=h,
                 json={"cagnotte_active": True, "cagnotte_titre": "Voyage de noces"})
    vers_admin = [e for e in client.espion.envois if e["a"] == BOITE_ADMIN]
    assert len(vers_admin) == 1 and email in vers_admin[0]["corps"]
    assert _actions(email).count("cagnotte_demandee") == 1


def test_approuver_ouvre_la_cagnotte_et_les_suivantes(client):
    h_admin = _admin(client)
    email = _email("approuve")
    eid, h = _fete_avec_cagnotte(client, email)
    resume = client.get("/api/console/resume", headers=h_admin).get_json()
    assert resume["cagnottes_en_attente"] >= 1
    _approuver(client, h_admin, email)
    assert client.get(f"/api/cagnotte/{eid}").status_code == 200
    _donner(client, eid, 100)
    # Une deuxième fête du même compte s'ouvre sans nouvelle approbation.
    ev2 = client.post("/api/evenements", headers=h, json={"devise": "CAD"}).get_json()
    client.patch(f"/api/evenements/{ev2['id']}", headers=h, json={"cagnotte_active": True})
    assert client.get(f"/api/cagnotte/{ev2['id']}").status_code == 200
    assert "cagnotte_approuvee" in _actions(email)


def test_refuser_exige_un_motif_et_ferme_les_cagnottes(client):
    h_admin = _admin(client)
    email = _email("refuse")
    eid, _ = _fete_avec_cagnotte(client, email)
    cid = _compte(email).id
    r = client.post(f"/api/console/comptes/{cid}/cagnotte", headers=h_admin,
                    json={"decision": "refuser", "motif": ""})
    assert r.status_code == 400
    r = client.post(f"/api/console/comptes/{cid}/cagnotte", headers=h_admin,
                    json={"decision": "refuser", "motif": "Identité impossible à vérifier"})
    assert r.status_code == 200
    s = get_session()
    s.expire_all()
    from models import Evenement
    assert s.get(Evenement, eid).cagnotte_active is False
    assert "cagnotte_refusee" in _actions(email)


def test_on_n_approuve_pas_un_compte_suspendu(client):
    h_admin = _admin(client)
    email = _email("suspendu")
    _fete_avec_cagnotte(client, email)
    s = get_session()
    _compte(email).statut = "suspendu"
    s.commit()
    r = client.post(f"/api/console/comptes/{_compte(email).id}/cagnotte", headers=h_admin,
                    json={"decision": "approuver"})
    assert r.status_code == 400 and _compte(email).cagnotte_confiance is False


def test_les_routes_cagnottes_sont_invisibles_pour_un_client(client):
    h = _inscrire(client, _email("curieux"))
    assert client.get("/api/console/cagnottes", headers=h).status_code == 404
    assert client.post("/api/console/evenements/x/versements", headers=h, json={}).status_code == 404


# --- Les versements ----------------------------------------------------------------

def _fete_financee(client, h_admin, montants=(100, 60), donateurs=("Awa", "Kofi")):
    email = _email("finance")
    eid, h = _fete_avec_cagnotte(client, email)
    _approuver(client, h_admin, email)
    for m, d in zip(montants, donateurs):
        _donner(client, eid, m, d)
    return eid, email


def test_le_reste_du_se_calcule_et_baisse_a_chaque_versement(client):
    h_admin = _admin(client)
    eid, email = _fete_financee(client, h_admin)
    l = _ligne(client, h_admin, eid)
    assert l["nb_contributions"] == 2 and l["net"] > 0 and l["reste"] == l["net"]
    r = client.post(f"/api/console/evenements/{eid}/versements", headers=h_admin,
                    json={"montant": 50, "moyen": "interac", "reference": "INT-2026-0001"})
    assert r.status_code == 200
    assert r.get_json()["verse"] == 50 and r.get_json()["reste"] == round(l["net"] - 50, 2)
    assert "versement_note" in _actions(email)


@pytest.mark.parametrize("corps,message", [
    ({"montant": 10, "moyen": "interac", "reference": ""}, "référence"),
    ({"montant": 10, "moyen": "cheque", "reference": "REF-1"}, "Moyen"),
    ({"montant": 0, "moyen": "virement", "reference": "REF-1"}, "nul"),
    ({"montant": "beaucoup", "moyen": "virement", "reference": "REF-1"}, "illisible"),
    ({"montant": 999999, "moyen": "virement", "reference": "REF-1"}, "dépasse"),
])
def test_un_versement_mal_forme_est_refuse(client, corps, message):
    h_admin = _admin(client)
    eid, _ = _fete_financee(client, h_admin)
    r = client.post(f"/api/console/evenements/{eid}/versements", headers=h_admin, json=corps)
    assert r.status_code == 400 and message in r.get_json()["erreur"]
    assert _ligne(client, h_admin, eid)["verse"] == 0


def test_une_fete_bloquee_ne_verse_rien_jusqu_au_deblocage(client):
    h_admin = _admin(client)
    eid, email = _fete_financee(client, h_admin)
    assert client.post(f"/api/console/evenements/{eid}/blocage", headers=h_admin,
                       json={"bloque": True, "motif": ""}).status_code == 400
    r = client.post(f"/api/console/evenements/{eid}/blocage", headers=h_admin,
                    json={"bloque": True, "motif": "Contestation bancaire en cours"})
    assert r.status_code == 200 and r.get_json()["etat"] == "bloquee"
    r = client.post(f"/api/console/evenements/{eid}/versements", headers=h_admin,
                    json={"montant": 10, "moyen": "interac", "reference": "INT-1"})
    assert r.status_code == 400 and "bloqués" in r.get_json()["erreur"]
    client.post(f"/api/console/evenements/{eid}/blocage", headers=h_admin, json={"bloque": False})
    r = client.post(f"/api/console/evenements/{eid}/versements", headers=h_admin,
                    json={"montant": 10, "moyen": "interac", "reference": "INT-1"})
    assert r.status_code == 200
    assert {"versements_bloques", "versements_debloques"} <= set(_actions(email))


def test_on_ne_verse_pas_a_un_compte_non_actif(client):
    h_admin = _admin(client)
    eid, email = _fete_financee(client, h_admin)
    s = get_session()
    _compte(email).statut = "banni"
    s.commit()
    r = client.post(f"/api/console/evenements/{eid}/versements", headers=h_admin,
                    json={"montant": 10, "moyen": "virement", "reference": "VIR-1"})
    assert r.status_code == 400
    # La console voit toujours cette fête, même si ses invités ne la voient plus.
    assert _ligne(client, h_admin, eid)["etat"] in ("ouverte", "fermee", "bloquee")


def test_une_correction_est_motivee_et_ne_rend_pas_le_verse_negatif(client):
    h_admin = _admin(client)
    eid, _ = _fete_financee(client, h_admin)
    client.post(f"/api/console/evenements/{eid}/versements", headers=h_admin,
                json={"montant": 40, "moyen": "interac", "reference": "INT-9"})
    r = client.post(f"/api/console/evenements/{eid}/versements", headers=h_admin,
                    json={"montant": -40, "moyen": "interac", "reference": "INT-9"})
    assert r.status_code == 400, "une correction sans note est refusée"
    r = client.post(f"/api/console/evenements/{eid}/versements", headers=h_admin,
                    json={"montant": -50, "moyen": "interac", "reference": "INT-9",
                          "note": "Saisie en double"})
    assert r.status_code == 400, "on ne corrige pas plus que ce qui a été versé"
    r = client.post(f"/api/console/evenements/{eid}/versements", headers=h_admin,
                    json={"montant": -40, "moyen": "interac", "reference": "INT-9",
                          "note": "Saisie en double"})
    assert r.status_code == 200 and r.get_json()["verse"] == 0
    s = get_session()
    s.expire_all()
    assert s.query(Versement).filter_by(evenement_id=eid).count() == 2, "l'histoire est gardée"


# --- Les signaux ------------------------------------------------------------------

def test_les_signaux_de_fraude_ressortent(client):
    h_admin = _admin(client)
    eid, _ = _fete_financee(client, h_admin, montants=(300, 20, 20),
                            donateurs=("Jean Dupont", "Awa", "Kofi"))
    signaux = _ligne(client, h_admin, eid)["signaux"]
    assert "compte_recent" in signaux
    assert "donateur_dominant" in signaux


def test_une_cagnotte_saine_n_a_pas_de_donateur_dominant(client):
    h_admin = _admin(client)
    eid, _ = _fete_financee(client, h_admin, montants=(50, 40, 60),
                            donateurs=("Awa", "Kofi", "Léa"))
    assert "donateur_dominant" not in _ligne(client, h_admin, eid)["signaux"]


def test_en_attente_d_abord_dans_la_liste(client):
    h_admin = _admin(client)
    _fete_financee(client, h_admin)
    attente, _ = _fete_avec_cagnotte(client, _email("attend"))
    lignes = client.get("/api/console/cagnottes", headers=h_admin).get_json()
    assert lignes[0]["etat"] == "en_attente"
    filtrees = client.get("/api/console/cagnottes?filtre=en_attente", headers=h_admin).get_json()
    assert filtrees and all(l["etat"] == "en_attente" for l in filtrees)
    assert any(l["evenement_id"] == attente for l in filtrees)
