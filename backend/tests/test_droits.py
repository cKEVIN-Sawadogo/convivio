"""Ce que chaque formule permet (droits.py, ADR-007 décision 21).

La page Tarifs promettait des différences entre formules que le serveur
n'appliquait pas. Ces tests tiennent les deux ensemble : chaque « Non » du
tableau est un refus du serveur, chaque « Inclus » une permission — et rien
ne se perd (lecture conservée, fêtes d'avant gardant tout, essai libre).
"""
import os
import sys
import tempfile
import uuid

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault(
    "DATABASE_URL",
    "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app  # noqa: E402
import droits  # noqa: E402
from tests.liens import jeton as _jeton, signe as _signe  # noqa: E402,F401


@pytest.fixture()
def c():
    app = create_app()
    app.testing = True
    with app.test_client() as client:
        yield client


def _compte(c):
    r = c.post("/api/auth/inscription", json={"email": f"droits-{uuid.uuid4().hex[:8]}@exemple.ca",
                                               "mot_de_passe": "motdepasse123"})
    return {"Authorization": f"Bearer {r.get_json()['jeton']}"}


def _fete(c, h, **kw):
    corps = {"type": "mariage", "nom_marie": "Awa", "nom_mariee": "Kofi", "devise": "CAD",
             "date_ceremonie": "2027-06-12"}
    corps.update(kw)
    ev = c.post("/api/evenements", headers=h, json=corps).get_json()
    inv = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Koné", "code": "KO1"}).get_json()
    return ev, inv


def _payer(c, h, eid, plan):
    r = c.post(f"/api/evenements/{eid}/payer", headers=h, json={"plan": plan})
    assert r.status_code == 200, r.get_json()
    c.post("/api/paiement/webhook", json={"transaction_id": r.get_json()["ref"]})


def _refus(r, fonction, requis):
    assert r.status_code == 402, (r.status_code, r.get_json())
    d = r.get_json()
    assert (d["code"], d["fonction"], d["requis"]) == ("formule", fonction, requis), d


def _table(c, h, eid):
    return c.post(f"/api/evenements/{eid}/tables", headers=h, json={"nom": "Table 1", "places": 8})


# --- L'essai : tout s'essaie avant de payer ----------------------------------

def test_avant_paiement_tout_s_essaie(c):
    h = _compte(c)
    ev, _ = _fete(c, h)
    assert ev["droits"]["complet"] is True
    assert _table(c, h, ev["id"]).status_code in (200, 201)
    assert c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"langues": ["fr", "en", "es"]}).status_code == 200
    r = c.put(f"/api/evenements/{ev['id']}/moments", headers=h, json={"moments": [
        {"nom": "Dot", "date": "2027-06-11"}, {"nom": "Mariage", "date": "2027-06-12"}]})
    assert r.status_code == 200


# --- Essentiel ------------------------------------------------------------------

def test_essentiel_plan_de_table_verrouille_mais_lisible(c):
    h = _compte(c)
    ev, inv = _fete(c, h)
    _payer(c, h, ev["id"], "essentiel")
    d = c.get(f"/api/evenements/{ev['id']}", headers=h).get_json()["droits"]
    assert d["formule"] == "essentiel" and d["complet"] is False
    assert d["fonctions"] == {"scan": False, "plan_de_table": False, "souvenirs": False, "plusieurs_jours": False}
    _refus(_table(c, h, ev["id"]), "plan_de_table", "signature")
    _refus(c.post(f"/api/evenements/{ev['id']}/tables/lot", headers=h, json={"nombre": 2, "places": 8}), "plan_de_table", "signature")
    _refus(c.post(f"/api/evenements/{ev['id']}/tables/placer-auto", headers=h), "plan_de_table", "signature")
    _refus(c.post(f"/api/evenements/{ev['id']}/invites/{inv['id']}/table", headers=h, json={"table_id": None}), "plan_de_table", "signature")
    # On ne retire jamais une donnée : la lecture reste.
    assert c.get(f"/api/evenements/{ev['id']}/tables", headers=h).status_code == 200


def test_un_plan_fait_pendant_l_essai_reste_lisible_et_fige(c):
    h = _compte(c)
    ev, _ = _fete(c, h)
    t = _table(c, h, ev["id"]).get_json()
    _payer(c, h, ev["id"], "essentiel")
    _refus(c.patch(f"/api/evenements/{ev['id']}/tables/{t['id']}", headers=h, json={"nom": "X"}), "plan_de_table", "signature")
    _refus(c.delete(f"/api/evenements/{ev['id']}/tables/{t['id']}", headers=h), "plan_de_table", "signature")
    assert c.get(f"/api/evenements/{ev['id']}/tables", headers=h).status_code == 200


def test_essentiel_une_seule_langue(c):
    h = _compte(c)
    ev, _ = _fete(c, h)
    _payer(c, h, ev["id"], "essentiel")
    _refus(c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"langues": ["fr", "en"]}), "langues", "signature")
    assert c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"langues": ["en"]}).status_code == 200


def test_signature_deux_langues_et_un_seul_jour(c):
    h = _compte(c)
    ev, _ = _fete(c, h)
    _payer(c, h, ev["id"], "signature")
    assert c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"langues": ["fr", "en"]}).status_code == 200
    _refus(c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"langues": ["fr", "en", "es"]}), "langues", "prestige")
    _refus(c.put(f"/api/evenements/{ev['id']}/moments", headers=h, json={"moments": [
        {"nom": "Dot", "date": "2027-06-11"}, {"nom": "Mariage", "date": "2027-06-12"}]}), "plusieurs_jours", "prestige")
    # Plusieurs moments le MÊME jour : toutes les formules.
    assert c.put(f"/api/evenements/{ev['id']}/moments", headers=h, json={"moments": [
        {"nom": "Mairie", "date": "2027-06-12"}, {"nom": "Soirée", "date": "2027-06-12"}]}).status_code == 200
    assert _table(c, h, ev["id"]).status_code in (200, 201)


def test_prestige_toutes_les_langues_et_plusieurs_jours(c):
    h = _compte(c)
    ev, _ = _fete(c, h)
    _payer(c, h, ev["id"], "prestige")
    assert c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"langues": ["fr", "en", "es", "pt"]}).status_code == 200
    assert c.put(f"/api/evenements/{ev['id']}/moments", headers=h, json={"moments": [
        {"nom": "Dot", "date": "2027-06-11"}, {"nom": "Mariage", "date": "2027-06-12"}]}).status_code == 200


# --- La porte -------------------------------------------------------------------

def test_essentiel_n_a_pas_de_porte(c):
    h = _compte(c)
    ev, inv = _fete(c, h)
    _payer(c, h, ev["id"], "essentiel")
    _refus(c.post(f"/api/scan/{ev['id']}/ouvrir", json={"pin": ev["pin_orga"]}), "scan", "signature")
    _refus(c.post(f"/api/evenements/{ev['id']}/confirmer-arrivee", headers=h, json={"code": "KO1"}), "scan", "signature")
    _refus(c.post(f"/api/evenements/{ev['id']}/verifier-qr", headers=h, json={"qr": "x"}), "scan", "signature")
    _refus(c.post(f"/api/evenements/{ev['id']}/cles", headers=h, json={"nom": "Porte"}), "scan", "signature")


def test_un_jeton_de_porte_pris_pendant_l_essai_ne_survit_pas_a_essentiel(c):
    h = _compte(c)
    ev, _ = _fete(c, h)
    jeton = c.post(f"/api/scan/{ev['id']}/ouvrir", json={"pin": ev["pin_orga"]}).get_json()["token"]
    assert c.get(f"/api/scan/{ev['id']}/codes", headers={"X-Scanner-Token": jeton}).status_code == 200
    _payer(c, h, ev["id"], "essentiel")
    assert c.get(f"/api/scan/{ev['id']}/codes", headers={"X-Scanner-Token": jeton}).status_code == 403


def test_signature_ouvre_la_porte(c):
    h = _compte(c)
    ev, _ = _fete(c, h)
    _payer(c, h, ev["id"], "signature")
    assert c.post(f"/api/scan/{ev['id']}/ouvrir", json={"pin": ev["pin_orga"]}).status_code == 200
    assert c.post(f"/api/evenements/{ev['id']}/confirmer-arrivee", headers=h, json={"code": "KO1"}).status_code == 200


# --- Les souvenirs ------------------------------------------------------------------

def test_essentiel_sans_mur_de_souvenirs(c):
    h = _compte(c)
    ev, _ = _fete(c, h)
    _payer(c, h, ev["id"], "essentiel")
    assert c.get(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], 'KO1')}").get_json()["evenement"]["souvenirs"] is False
    _refus(c.post(f"/api/fil/{_jeton(ev['id'], 'KO1')}/souvenirs"), "souvenirs", "signature")


def test_signature_ouvre_les_souvenirs_a_l_invite(c):
    h = _compte(c)
    ev, _ = _fete(c, h)
    _payer(c, h, ev["id"], "signature")
    assert c.get(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], 'KO1')}").get_json()["evenement"]["souvenirs"] is True


# --- Le paiement ne vend pas une formule trop petite pour la carte -------------------

def test_on_ne_paie_pas_essentiel_pour_une_carte_en_trois_langues(c):
    h = _compte(c)
    ev, _ = _fete(c, h)
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"langues": ["fr", "en", "es"]})
    assert c.get(f"/api/evenements/{ev['id']}", headers=h).get_json()["droits"]["requis"] == "prestige"
    for plan in ("essentiel", "signature"):
        r = c.post(f"/api/evenements/{ev['id']}/payer", headers=h, json={"plan": plan})
        assert r.status_code == 409 and r.get_json()["code"] == "formule_trop_petite", plan
    assert c.post(f"/api/evenements/{ev['id']}/payer", headers=h, json={"plan": "prestige"}).status_code == 200


# --- On ne reprend pas une promesse --------------------------------------------------

def test_une_fete_d_avant_la_grille_garde_tout(c):
    from db import get_session
    from models import Evenement
    h = _compte(c)
    ev, _ = _fete(c, h)
    _payer(c, h, ev["id"], "essentiel")
    s = get_session()
    s.get(Evenement, ev["id"]).droits_complets = True
    s.commit()
    assert _table(c, h, ev["id"]).status_code in (200, 201)
    assert c.post(f"/api/scan/{ev['id']}/ouvrir", json={"pin": ev["pin_orga"]}).status_code == 200
    assert c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"langues": ["fr", "en", "es"]}).status_code == 200


# --- Les rappels ne promettent que ce que la formule comprend ------------------------

def test_les_rappels_suivent_la_formule(c):
    import rappels_auto
    from db import get_session
    from models import Evenement
    h = _compte(c)
    ess, _ = _fete(c, h)
    sig, _ = _fete(c, h)
    _payer(c, h, ess["id"], "essentiel")
    _payer(c, h, sig["id"], "signature")
    s = get_session()
    e, g_ = s.get(Evenement, ess["id"]), s.get(Evenement, sig["id"])
    assert rappels_auto.variante(e, "veille") == "veille_sans_scan"
    assert rappels_auto.variante(e, "lendemain") == "lendemain_sans_souvenirs"
    assert rappels_auto.variante(g_, "veille") == "veille" and rappels_auto.variante(g_, "lendemain") == "lendemain"


# --- Le tableau des Tarifs dit ce que le serveur applique ----------------------------

def test_la_page_tarifs_dit_ce_que_le_serveur_applique():
    """Chaque ligne « Non » / « Inclus » du tableau correspond à droits.REQUIS,
    et les langues à LANGUES_MAX. Une ligne qui change d'un côté sans l'autre
    fait tomber ce test."""
    import pathlib
    import re
    src = (pathlib.Path(__file__).resolve().parents[2] / "frontend" / "src" / "public" / "Tarifs.jsx").read_text(encoding="utf-8")
    lignes = {m.group(1): [v.strip() for v in m.group(2).split(",")]
              for m in re.finditer(r'\["(\w+)",\s*([^\]]+)\]', src)}
    attendu = {"scan": "scan", "plan": "plan_de_table", "mur": "souvenirs"}
    for ligne, fonction in attendu.items():
        valeurs = lignes[ligne]
        for f, v in zip(droits.FORMULES, valeurs):
            assert (v == "inclus") == droits.couvre(f, droits.REQUIS[fonction]), (ligne, f, v)
    assert lignes["langues"][:2] == ['"1"', '"2"'] and droits.LANGUES_MAX["essentiel"] == 1 and droits.LANGUES_MAX["signature"] == 2
    assert droits.LANGUES_MAX["prestige"] is None
