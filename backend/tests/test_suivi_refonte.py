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
from tests.liens import jeton as _jeton, signe as _signe  # noqa: E402,F401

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
    c.post(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], a['code'])}", json={"reponse": "present", "nb": 1, "accompagnants": ["Ibrahim"],
                                                      "menus": ["Yassa", "Poisson"], "allergies": "arachides", "allergies_accord": True})
    # Une réponse d'avant la refonte (menu du foyer, sans `_menus`) compte pour une assiette.
    c.post(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], b['code'])}", json={"reponse": "present", "nb": 0, "extra": {"menu": "Yassa"}})
    d = c.get(f"/api/evenements/{ev['id']}/tableau-de-bord", headers=h).get_json()
    menu = d["traiteur"][0]
    assert {o["option"]: o["n"] for o in menu["options"]} == {"Yassa": 2, "Poisson": 1}
    assert d["allergies"] == 1
    assert d["apercu_code"] == b["code"]  # le premier par nom : Diallo


def test_la_liste_du_traiteur_une_ligne_par_personne(c):
    h, ev, a, b = _fete(c)
    c.post(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], a['code'])}", json={"reponse": "present", "nb": 1, "accompagnants": ["Ibrahim"],
                                                      "menus": ["Yassa", "Poisson"], "allergies": "arachides", "allergies_accord": True})
    c.post(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], b['code'])}", json={"reponse": "absent"})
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
    c.get(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], a['code'])}?apercu=1")
    lst = c.get(f"/api/evenements/{ev['id']}/invites", headers=h).get_json()
    assert next(i for i in lst if i["id"] == a["id"]).get("ouverte_nb", 0) == 0
    c.get(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], a['code'])}")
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
    c.post(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], d['code'])}", json={"reponse": "present"})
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
    c.post(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], a['code'])}", json={"reponse": "present", "nb": 1, "accompagnants": ["Ibrahim"],
                                                      "menus": ["Yassa", "Poisson"], "allergies": "arachides", "allergies_accord": True})
    d = c.get(f"/api/evenements/{ev['id']}/tables", headers=h).get_json()
    m = next(i for i in d["non_places"] if i["id"] == a["id"])
    assert m["accompagnants"] == ["Ibrahim"] and m["menus"] == ["Yassa", "Poisson"] and m["allergies"] == "arachides"
    assert m["places"] == 2


def test_un_message_part_par_courriel_une_fois_et_echappe(c, monkeypatch):
    import mailer
    partis = []

    class Faux:
        def envoyer(self, a, sujet, corps, html=None):
            partis.append((a, sujet, corps, html))

    monkeypatch.setattr(mailer, "get_mailer", lambda: Faux())
    h, ev, a, b = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}/invites/{a['id']}", headers=h, json={"courriel": "mariam@exemple.ca", "prenom": "<b>Mariam</b>"})
    m = c.post(f"/api/evenements/{ev['id']}/messages", headers=h, json={"titre": "Infos pratiques"}).get_json()
    vide = c.post(f"/api/evenements/{ev['id']}/messages/{m['id']}/courriels", headers=h)
    assert vide.status_code == 400  # un message vide ne part pas
    c.patch(f"/api/evenements/{ev['id']}/messages/{m['id']}", headers=h, json={"texte": "Bonjour {prenom},\n\nVotre carte : {lien}"})
    r = c.post(f"/api/evenements/{ev['id']}/messages/{m['id']}/courriels", headers=h).get_json()
    assert r == {"envoyes": 1, "echecs": 0, "restants": 0}  # Tonton n'a pas de courriel
    a_, sujet, corps, html = partis[0]
    assert a_ == "mariam@exemple.ca" and sujet == "Infos pratiques"
    assert "<b>Mariam</b>" not in html and "&lt;b&gt;Mariam&lt;/b&gt;" in html
    assert f'href="http' in html and f"/i/{ev['id']}-" in html
    # Une seconde fois : déjà reçu, rien ne repart.
    assert c.post(f"/api/evenements/{ev['id']}/messages/{m['id']}/courriels", headers=h).get_json()["envoyes"] == 0
    vus = c.get(f"/api/evenements/{ev['id']}/messages", headers=h).get_json()["messages"]
    assert next(x for x in vus if x["id"] == m["id"])["envoyes"] == 1


def test_les_destinataires_disent_qui_a_un_courriel(c):
    h, ev, a, _ = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}/invites/{a['id']}", headers=h, json={"courriel": "mariam@exemple.ca"})
    m = c.post(f"/api/evenements/{ev['id']}/messages", headers=h, json={"titre": "X"}).get_json()
    d = c.get(f"/api/evenements/{ev['id']}/messages/{m['id']}/destinataires", headers=h).get_json()
    assert {x["nom"]: x["courriel"] for x in d} == {"Mariam Koné": True, "Tonton Diallo": False}


def test_la_liste_de_l_accueil_sans_contact(c):
    h, ev, a, b = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}/invites/{a['id']}", headers=h, json={"telephone": "+15145550101", "courriel": "m@exemple.ca"})
    c.post(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], a['code'])}", json={"reponse": "present", "nb": 1})
    c.post(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], b['code'])}", json={"reponse": "absent"})
    r = c.get(f"/api/evenements/{ev['id']}/export-accueil.csv", headers=h)
    texte = r.get_data(as_text=True)
    lignes = texte.strip().splitlines()
    assert len(lignes) == 2 and "Koné" in lignes[1] and lignes[1].endswith(",2")
    assert "5145550101" not in texte and "m@exemple.ca" not in texte and "Diallo" not in texte


def test_le_compte_se_modifie_et_se_supprime_par_lien(c, monkeypatch):
    import mailer
    partis = []

    class Faux:
        def envoyer(self, a, sujet, corps, html=None):
            partis.append(corps)

    monkeypatch.setattr(mailer, "get_mailer", lambda: Faux())
    r = c.post("/api/auth/inscription", json={"email": "suivi-partir@exemple.ca", "mot_de_passe": "motdepasse123"})
    h = {"Authorization": f"Bearer {r.get_json()['jeton']}"}
    assert c.patch("/api/compte", headers=h, json={"prenom": "Awa", "langue": "en"}).get_json()["prenom"] == "Awa"
    assert c.patch("/api/compte", headers=h, json={"langue": "klingon"}).status_code == 400
    # Sans confirmation, ou avec un jeton bidon : refusé.
    assert c.delete("/api/compte", headers=h, json={}).status_code == 403
    assert c.delete("/api/compte", headers=h, json={"jeton": "faux"}).status_code == 403
    assert c.post("/api/compte/suppression", headers=h).status_code == 200
    jeton = partis[-1].split("supprimer=")[1].split()[0]
    # Le jeton d'un autre compte ne vaut rien ici.
    r2 = c.post("/api/auth/inscription", json={"email": "suivi-autre@exemple.ca", "mot_de_passe": "motdepasse123"})
    h2 = {"Authorization": f"Bearer {r2.get_json()['jeton']}"}
    assert c.delete("/api/compte", headers=h2, json={"jeton": jeton}).status_code == 403
    assert c.delete("/api/compte", headers=h, json={"jeton": jeton}).status_code == 200
    assert c.get("/api/compte", headers=h).status_code in (401, 404)
