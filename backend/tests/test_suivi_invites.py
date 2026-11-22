"""
Le suivi des invités (ADR-006, lot 6·b — suivi_invites.py).

Ce que ces tests protègent
---------------------------
  - l'ouverture du lien est comptée, mais un rechargement n'est pas une
    relecture (30 minutes) ;
  - la réponse notée par l'organisateur suit les règles de celle de
    l'invité : jamais plus d'accompagnants que l'allocation ; un invité déjà
    arrivé reste « arrivé » ; on peut l'effacer ;
  - baisser l'allocation ramène la réponse sous le plafond ;
  - « changer de groupe » ne touche jamais l'invité d'une autre fête ;
  - aucune de ces routes n'est ouverte à un autre compte ;
  - la relance part dans la langue de la fête.
"""

import datetime
import os
import sys
import tempfile
import uuid
from types import SimpleNamespace as N

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault(
    "DATABASE_URL",
    "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app          # noqa: E402
import suivi_invites                # noqa: E402
from tests.liens import jeton as _jeton, signe as _signe  # noqa: E402,F401

MDP = "un-mot-de-passe-solide"
T0 = datetime.datetime(2027, 4, 1, 12, tzinfo=datetime.timezone.utc)


@pytest.fixture()
def client():
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def _compte(client):
    email = f"suivi-{uuid.uuid4().hex[:8]}@example.com"
    jeton = client.post("/api/auth/inscription",
                        json={"email": email, "mot_de_passe": MDP}).get_json()["jeton"]
    return {"Authorization": f"Bearer {jeton}"}


def _fete(client, h, langue="fr"):
    e = client.post("/api/evenements", headers=h, json={"titre": "Noces", "langue": langue}).get_json()
    # Décision 21 : plus d'envoi gratuit ; la fête est payée (fournisseur factice).
    ref = client.post(f"/api/evenements/{e['id']}/payer", headers=h, json={"plan": "essentiel"}).get_json()["ref"]
    client.post("/api/paiement/webhook", json={"transaction_id": ref})
    inv = client.post(f"/api/evenements/{e['id']}/invites", headers=h, json={
        "nom": "Koné", "prenom": "Mariam", "code": "MK1", "accompagnants_max": 2,
        "telephone": "+15145550101"}).get_json()
    return e["id"], inv


def test_ouverture_comptee_une_fois_par_demi_heure():
    i = N(ouverte_nb=0, ouverte_le=None)
    assert suivi_invites.noter_ouverture(i, T0)
    assert not suivi_invites.noter_ouverture(i, T0 + datetime.timedelta(minutes=29))
    assert suivi_invites.noter_ouverture(i, T0 + datetime.timedelta(minutes=31))
    assert i.ouverte_nb == 2
    # Une date relue sans fuseau (SQLite) ne fait pas planter la comparaison.
    i.ouverte_le = datetime.datetime(2027, 4, 1, 12)
    assert not suivi_invites.noter_ouverture(i, T0 + datetime.timedelta(minutes=5))


def test_reponse_notee_par_l_organisateur():
    i = N(accompagnants_max=1, rsvp_reponse="", rsvp_nb=0, rsvp_le=None, statut="genere", reponse_par="")
    suivi_invites.noter_reponse(i, "present", 5, T0)
    assert (i.rsvp_reponse, i.rsvp_nb, i.statut, i.reponse_par) == ("present", 1, "confirme", "organisateur")
    suivi_invites.noter_reponse(i, "", 0, T0)
    assert (i.rsvp_reponse, i.rsvp_le, i.statut, i.reponse_par) == ("", None, "genere", "")
    i.statut = "arrive"
    suivi_invites.noter_reponse(i, "present", 0, T0)
    assert i.statut == "arrive"
    with pytest.raises(ValueError):
        suivi_invites.noter_reponse(i, "peut-etre")


def test_baisser_l_allocation_ramene_la_reponse():
    i = N(nom="Koné", prenom="", cote="", telephone="", accompagnants_max=3, rsvp_nb=3)
    assert suivi_invites.modifier(i, {"accompagnants_max": 1}) is None
    assert i.rsvp_nb == 1
    assert suivi_invites.modifier(i, {"nom": "  "}) == "Le nom est obligatoire"


def test_relance_dans_la_langue_de_la_fete():
    assert suivi_invites.message_relance("en", "Ann", "Our wedding", "L").startswith("Hello Ann")
    assert suivi_invites.message_relance("es", "Ana", "Boda", "L").startswith("Hola, Ana")
    assert suivi_invites.message_relance("de", "Anna", "Hochzeit", "L").startswith("Hello")
    assert "L" in suivi_invites.message_relance("fr", "A", "B", "L")


def test_routes_ouverture_envoi_reponse(client):
    h = _compte(client)
    eid, inv = _fete(client, h)
    client.get(f"/api/rsvp/{eid}/{_signe(eid, 'MK1')}")
    client.get(f"/api/rsvp/{eid}/{_signe(eid, 'MK1')}")         # rechargement : ne compte pas
    r = client.post(f"/api/evenements/{eid}/invites/{inv['id']}/envoi", headers=h, json={"canal": "sms"})
    assert r.status_code == 200
    assert client.post(f"/api/evenements/{eid}/invites/{inv['id']}/envoi", headers=h,
                       json={"canal": "pigeon"}).status_code == 400
    r = client.post(f"/api/evenements/{eid}/invites/{inv['id']}/reponse", headers=h,
                    json={"reponse": "present", "nb": 9})
    assert r.get_json()["rsvp_nb"] == 2
    d = client.get(f"/api/evenements/{eid}/invites", headers=h).get_json()[0]
    assert d["ouverte_nb"] == 1 and d["ouverte_le"].endswith("+00:00")
    assert d["envoyee_par"] == "sms" and d["reponse_par"] == "organisateur"
    # L'invité qui répond lui-même reprend la main.
    client.post(f"/api/rsvp/{eid}/{_signe(eid, 'MK1')}", json={"reponse": "absent"})
    assert client.get(f"/api/evenements/{eid}/invites", headers=h).get_json()[0]["reponse_par"] == "invite"


def test_modifier_et_changer_de_groupe_sans_toucher_aux_autres(client):
    h = _compte(client)
    eid, inv = _fete(client, h)
    r = client.patch(f"/api/evenements/{eid}/invites/{inv['id']}", headers=h,
                     json={"telephone": "+33600000000", "cote": "Amis"})
    assert r.get_json()["telephone"] == "+33600000000"
    h2 = _compte(client)
    eid2, inv2 = _fete(client, h2)
    r = client.post(f"/api/evenements/{eid}/invites/groupe", headers=h,
                    json={"ids": [inv["id"], inv2["id"]], "cote": "Famille"})
    assert r.get_json()["modifies"] == 1
    assert client.get(f"/api/evenements/{eid2}/invites", headers=h2).get_json()[0]["cote"] == ""


def test_un_autre_compte_ne_touche_a_rien(client):
    h = _compte(client)
    eid, inv = _fete(client, h)
    autre = _compte(client)
    for methode, chemin, corps in [
        ("patch", f"/api/evenements/{eid}/invites/{inv['id']}", {"nom": "X"}),
        ("post", f"/api/evenements/{eid}/invites/groupe", {"ids": [inv["id"]], "cote": "X"}),
        ("post", f"/api/evenements/{eid}/invites/{inv['id']}/reponse", {"reponse": "absent"}),
        ("post", f"/api/evenements/{eid}/invites/{inv['id']}/envoi", {"canal": "sms"}),
    ]:
        assert getattr(client, methode)(chemin, headers=autre, json=corps).status_code in (403, 404)
    d = client.get(f"/api/evenements/{eid}/invites", headers=h).get_json()[0]
    assert (d["nom"], d["cote"], d["rsvp_reponse"], d["envoyee_par"]) == ("Koné", "", "", "")


def test_relance_route_dans_la_langue_de_la_fete(client):
    h = _compte(client)
    eid, _ = _fete(client, h, langue="en")
    msg = client.get(f"/api/evenements/{eid}/relances", headers=h).get_json()["invites"][0]["message"]
    assert msg.startswith("Hello Mariam")
