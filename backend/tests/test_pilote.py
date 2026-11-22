"""Le pilote mesuré (ADR-010) : des comptes justes, jamais de noms, réservé à l'admin."""
import json
import os
import sys
import tempfile
from datetime import datetime, timedelta, timezone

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


def _compte(client, email):
    j = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "motdepasse123"}).get_json()["jeton"]
    return {"Authorization": f"Bearer {j}"}


def _admin(client, email):
    """Le rôle ne s'accorde que sur le serveur (`python -m console promouvoir`) :
    le test le pose directement en base, comme le ferait la commande."""
    from db import get_session
    from models import Compte
    h = _compte(client, email)
    s = get_session()
    s.query(Compte).filter_by(email=email).one().role = "admin"
    s.commit()
    return h


def _fete_mesurable(client, h):
    """Une fête : 4 invités, 3 envoyés, 2 ouverts, 1 oui, 1 non, 1 entrée forcée."""
    from db import get_session
    from models import Arrivee, Evenement, Invite
    ev = client.post("/api/evenements", headers=h, json={"type": "mariage", "date_ceremonie": "2031-06-14"}).get_json()
    for i, code in enumerate(("P1", "P2", "P3", "P4")):
        client.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": f"Nom{i}", "prenom": "Ama", "code": code})
    s = get_session()
    e = s.get(Evenement, ev["id"])
    e.quota_invites, e.creation_etape = 150, "envoi"
    t0 = datetime(2031, 1, 1, tzinfo=timezone.utc)
    invs = {i.code: i for i in s.query(Invite).filter_by(evenement_id=e.id)}
    for c in ("P1", "P2", "P3"):
        invs[c].envoyee_le = t0
    invs["P1"].ouverte_le = invs["P2"].ouverte_le = t0
    invs["P1"].rsvp_reponse, invs["P1"].rsvp_le = "present", t0 + timedelta(hours=10)
    invs["P2"].rsvp_reponse, invs["P2"].rsvp_le = "absent", t0 + timedelta(hours=30)
    s.add(Arrivee(evenement_id=e.id, invite_id=invs["P1"].id, heure_arrivee="19:00", mode_admission="scanne",
                  nb_presents=1, force=True, motif="", moment_id=""))
    s.commit()
    return e.id


def test_les_mesures_d_une_fete(client):
    import pilote
    from db import get_session
    from models import Evenement
    h = _compte(client, "pilote-mesures@test.com")
    e = _fete_mesurable(client, h)
    m = pilote.mesures(get_session(), get_session().get(Evenement, e))
    assert (m["invites"], m["envoyes"], m["ouverts"], m["repondus"], m["presents"], m["absents"]) == (4, 3, 2, 2, 1, 1)
    assert m["taux_reponse"] == round(2 / 3, 3)      # rapporté aux invitations parties
    assert m["delai_median_h"] == 20.0
    assert m["scans"] == {"entrees": 1, "forces": 1, "hors_ligne": 0}
    assert m["creation"] == {"etape": "envoi", "etape2_passee": True}
    assert m["carte"]["ouverture"] == "auto"


def test_aucun_nom_ne_sort(client):
    import pilote
    from db import get_session
    from models import Evenement
    h = _compte(client, "pilote-noms@test.com")
    e = _fete_mesurable(client, h)
    texte = json.dumps(pilote.mesures(get_session(), get_session().get(Evenement, e)), ensure_ascii=False)
    for nom in ("Nom0", "Nom1", "Ama", "P1", "pilote-noms@test.com"):
        assert nom not in texte, nom


def test_reserve_a_l_admin_et_journalise(client):
    h = _compte(client, "pilote-orga@test.com")
    e = _fete_mesurable(client, h)
    assert client.get("/api/console/pilote", headers=h).status_code == 404
    assert client.post(f"/api/console/evenements/{e}/pilote", headers=h, json={"pilote": True}).status_code == 404
    adm = _admin(client, "pilote-admin@test.com")
    r = client.get("/api/console/pilote", headers=adm)
    assert r.status_code == 200
    assert e not in [f["id"] for f in r.get_json()["fetes"]]
    assert client.post(f"/api/console/evenements/{e}/pilote", headers=adm, json={"pilote": True}).get_json()["pilote"] is True
    liste = client.get("/api/console/pilote", headers=adm).get_json()
    assert e in [f["id"] for f in liste["fetes"]]
    assert liste["ensemble"]["envoyes"] >= 3
    trouve = client.get("/api/console/pilote/chercher?q=pilote-orga@test.com", headers=adm).get_json()
    assert any(f["id"] == e and f["pilote"] for f in trouve)
    from db import get_session
    from models import EntreeJournal as Journal
    assert get_session().query(Journal).filter_by(action="pilote_entree").count() >= 1
