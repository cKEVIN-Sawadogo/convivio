"""Refonte, phase 5 (ADR-007) : le suivi de l'organisateur — le traiteur
compte des assiettes, la liste du traiteur, l'aperçu « comme un invité »."""
import os
import sys
import tempfile
from datetime import date, timedelta

import pytest

_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp.name}"
os.environ["APP_SECRET_KEY"] = "test-secret"
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app  # noqa: E402

QUESTIONS = [{"id": "menu", "label": "Votre menu", "type": "choix", "options": ["Yassa", "Poisson"]}]


@pytest.fixture()
def c():
    app = create_app()
    app.testing = True
    with app.test_client() as client:
        yield client


_n = [0]


def _fete(c):
    _n[0] += 1
    r = c.post("/api/auth/inscription", json={"email": f"suivi{_n[0]}@exemple.ca", "mot_de_passe": "motdepasse123"})
    h = {"Authorization": f"Bearer {r.get_json()['jeton']}"}
    ev = c.post("/api/evenements", headers=h, json={"type": "mariage", "nom_marie": "Awa", "nom_mariee": "Kofi",
                                                     "date_ceremonie": (date.today() + timedelta(days=60)).isoformat()}).get_json()
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"questions_rsvp": QUESTIONS})
    a = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Koné", "prenom": "Mariam", "accompagnants_max": 1}).get_json()
    b = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Diallo", "prenom": "Tonton"}).get_json()
    return h, ev, a, b


def test_le_traiteur_compte_des_assiettes_et_les_allergies(c):
    h, ev, a, b = _fete(c)
    c.post(f"/api/rsvp/{ev['id']}/{a['code']}", json={"reponse": "present", "nb": 1, "accompagnants": ["Ibrahim"],
                                                      "menus": ["Yassa", "Poisson"], "allergies": "arachides", "allergies_accord": True})
    # Une réponse d'avant la refonte (menu du foyer, sans `_menus`) compte pour une assiette.
    c.post(f"/api/rsvp/{ev['id']}/{b['code']}", json={"reponse": "present", "nb": 0, "extra": {"menu": "Yassa"}})
    d = c.get(f"/api/evenements/{ev['id']}/tableau-de-bord", headers=h).get_json()
    menu = d["traiteur"][0]
    assert {o["option"]: o["n"] for o in menu["options"]} == {"Yassa": 2, "Poisson": 1}
    assert d["allergies"] == 1
    assert d["apercu_code"] == b["code"]  # le premier par nom : Diallo


def test_la_liste_du_traiteur_une_ligne_par_personne(c):
    h, ev, a, b = _fete(c)
    c.post(f"/api/rsvp/{ev['id']}/{a['code']}", json={"reponse": "present", "nb": 1, "accompagnants": ["Ibrahim"],
                                                      "menus": ["Yassa", "Poisson"], "allergies": "arachides", "allergies_accord": True})
    c.post(f"/api/rsvp/{ev['id']}/{b['code']}", json={"reponse": "absent"})
    r = c.get(f"/api/evenements/{ev['id']}/export-traiteur.csv", headers=h)
    assert r.status_code == 200
    lignes = r.get_data(as_text=True).strip().splitlines()
    assert len(lignes) == 3  # en-tête + Mariam + Ibrahim ; l'absent n'y est pas
    assert "Ibrahim" in lignes[2] and "Poisson" in lignes[2] and "arachides" not in lignes[2]
    assert "arachides" in lignes[1]
    autre = c.post("/api/auth/inscription", json={"email": "intrus@exemple.ca", "mot_de_passe": "motdepasse123"}).get_json()["jeton"]
    assert c.get(f"/api/evenements/{ev['id']}/export-traiteur.csv", headers={"Authorization": f"Bearer {autre}"}).status_code in (403, 404)


def test_l_apercu_de_l_organisateur_ne_compte_pas_une_ouverture(c):
    h, ev, a, _ = _fete(c)
    c.get(f"/api/rsvp/{ev['id']}/{a['code']}?apercu=1")
    lst = c.get(f"/api/evenements/{ev['id']}/invites", headers=h).get_json()
    assert next(i for i in lst if i["id"] == a["id"]).get("ouverte_nb", 0) == 0
    c.get(f"/api/rsvp/{ev['id']}/{a['code']}")
    lst = c.get(f"/api/evenements/{ev['id']}/invites", headers=h).get_json()
    assert next(i for i in lst if i["id"] == a["id"])["ouverte_nb"] == 1


def test_relance_par_courriel_seulement_les_sans_reponse_avec_courriel(c, monkeypatch):
    import mailer
    partis = []

    class Faux:
        def envoyer(self, a, sujet, corps, html=None):
            partis.append((a, sujet, corps))

    monkeypatch.setattr(mailer, "get_mailer", lambda: Faux())
    h, ev, a, b = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}/invites/{a['id']}", headers=h, json={"courriel": "mariam@exemple.ca"})
    d = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Okafor", "courriel": "daniel@exemple.ca"}).get_json()
    c.post(f"/api/rsvp/{ev['id']}/{d['code']}", json={"reponse": "present"})
    r = c.post(f"/api/evenements/{ev['id']}/relances/courriel", headers=h, json={"ids": [a["id"], b["id"], d["id"]]}).get_json()
    # Mariam : relancée. Tonton : pas de courriel. Daniel : a déjà répondu.
    assert r == {"envoyes": 1, "echecs": 0, "ignores": 2}
    # (La réponse de Daniel a aussi averti l'organisateur : on ne garde que les relances.)
    relances = [p for p in partis if "réponse est attendue" in p[1]]
    assert [p[0] for p in relances] == ["mariam@exemple.ca"]
    assert f"/i/{ev['id']}-{a['code']}" in relances[0][2] and "attendent votre réponse" in relances[0][2]
    autre = c.post("/api/auth/inscription", json={"email": "intrus2@exemple.ca", "mot_de_passe": "motdepasse123"}).get_json()["jeton"]
    assert c.post(f"/api/evenements/{ev['id']}/relances/courriel", headers={"Authorization": f"Bearer {autre}"},
                  json={"ids": [a["id"]]}).status_code in (403, 404)


def test_le_plan_de_table_se_lit_personne_par_personne(c):
    h, ev, a, _ = _fete(c)
    c.post(f"/api/rsvp/{ev['id']}/{a['code']}", json={"reponse": "present", "nb": 1, "accompagnants": ["Ibrahim"],
                                                      "menus": ["Yassa", "Poisson"], "allergies": "arachides", "allergies_accord": True})
    d = c.get(f"/api/evenements/{ev['id']}/tables", headers=h).get_json()
    m = next(i for i in d["non_places"] if i["id"] == a["id"])
    assert m["accompagnants"] == ["Ibrahim"] and m["menus"] == ["Yassa", "Poisson"] and m["allergies"] == "arachides"
    assert m["places"] == 2
