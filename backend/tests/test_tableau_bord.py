"""
Le tableau de bord d'une fête (ADR-006, lot 6·a — tableau_bord.py).

Ce que ces tests protègent
---------------------------
  - les trois chiffres des réponses et les places confirmées (invité + ses
    accompagnants) ;
  - « à placer » compte des PERSONNES confirmées sans table, pas des lignes ;
  - le compte du traiteur : une réponse par invitation, les réponses
    orphelines (option renommée) comptées à part, jamais perdues ;
  - une bénédiction masquée par les mariés ne ressort pas dans « En direct » ;
  - un compte ne lit jamais le tableau de bord de la fête d'un autre ;
  - la route ne dépend que de ce qui existe (aucune relance ni date limite
    inventée).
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
import tableau_bord                 # noqa: E402
from tests.liens import jeton as _jeton, signe as _signe  # noqa: E402,F401

MDP = "un-mot-de-passe-solide"
T0 = datetime.datetime(2027, 4, 1, 12, tzinfo=datetime.timezone.utc)


def inv(code, reponse="", nb=0, table=None, tel="+15145550000", extra="{}",
        message="", benediction="", masquee=False, minutes=0, statut="genere"):
    return N(code=code, prenom=code.title(), nom="", rsvp_reponse=reponse, rsvp_nb=nb,
             table_id=table, telephone=tel, rsvp_extra=extra, rsvp_message=message,
             benediction=benediction, benediction_masquee=masquee, statut=statut,
             rsvp_le=(T0 + datetime.timedelta(minutes=minutes)) if reponse else None)


def ev(questions="[]", date="2027-06-14"):
    return N(date_ceremonie=date, questions_rsvp=questions, purge_invites_le=None)


@pytest.fixture()
def client():
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def test_reponses_et_places():
    r = tableau_bord.resume(ev(), [
        inv("a", "present", nb=2), inv("b", "present"), inv("c", "absent"), inv("d"),
    ])["reponses"]
    assert (r["acceptees"], r["sans_reponse"], r["declinees"]) == (2, 1, 1)
    assert r["places_confirmees"] == 4       # 1 + 2 accompagnants, puis 1


def test_a_placer_compte_des_personnes():
    faire = tableau_bord.resume(ev(), [
        inv("a", "present", nb=3), inv("b", "present", table="t1"), inv("c", "absent"),
    ], nb_tables=1, cles_porte_actives=1)["a_faire"]
    placer = next(x for x in faire if x["cle"] == "placer")
    assert placer["n"] == 4 and placer["sur"] == 5


def test_sans_contact_et_relance():
    faire = {x["cle"]: x for x in tableau_bord.resume(ev(), [
        inv("a", tel=""), inv("b", "absent", tel=""), inv("c"), inv("d", "present"),
    ], cles_porte_actives=1)["a_faire"]}
    # Celui qui a décliné n'a plus besoin d'être joint.
    assert faire["sans_contact"]["n"] == 1
    # On ne relance que ceux qu'on peut joindre.
    assert faire["relancer"]["n"] == 1


def test_porte_et_cartes():
    faire = [x["cle"] for x in tableau_bord.resume(ev(), [inv("a", statut="en_attente")])["a_faire"]]
    assert "porte" in faire and "cartes" in faire
    faire = [x["cle"] for x in tableau_bord.resume(ev(), [inv("a")], cles_porte_actives=2)["a_faire"]]
    assert "porte" not in faire and "cartes" not in faire
    # Une fête sans invités n'a rien « à faire » qui mente.
    assert tableau_bord.resume(ev(), [])["a_faire"] == []


def test_traiteur_compte_les_invitations_et_garde_les_orphelines():
    q = ('[{"id":"m","label":"Menu","type":"choix","options":["Yassa","Risotto"]},'
         '{"id":"al","label":"Allergies","type":"texte"}]')
    t = tableau_bord.resume(ev(q), [
        inv("a", "present", nb=3, extra='{"m":"Yassa","al":"arachides"}'),
        inv("b", "present", extra='{"m":"Risotto"}'),
        inv("c", "present", extra='{"m":"Poulet"}'),     # option renommée depuis
        inv("d", "absent", extra='{"m":"Yassa","al":"gluten"}'),   # ne vient pas
    ])["traiteur"]
    menu, allergies = t
    assert [o["n"] for o in menu["options"]] == [1, 1]
    assert menu["autres"] == 1
    assert allergies["n"] == 1


def test_en_direct_ordre_mot_et_benediction_masquee():
    d = tableau_bord.resume(ev(), [
        inv("a", "present", message="Hâte !", minutes=1),
        inv("b", "absent", benediction="Par la pensée", minutes=3),
        inv("c", "absent", benediction="Mot retiré", masquee=True, minutes=2),
        inv("d"),
    ])["en_direct"]
    assert [x["nom"] for x in d] == ["B", "C", "A"]
    assert d[0]["mot"] == "Par la pensée"
    assert d[1]["mot"] == ""
    assert d[2]["mot"] == "Hâte !"


def test_l_heure_d_une_reponse_porte_son_fuseau():
    # Défaut du 2026-11-09 : SQLite rend des dates sans fuseau, lues comme
    # heure locale par le navigateur (« dans 5 heures » à Montréal).
    i = inv("a", "present")
    i.rsvp_le = datetime.datetime(2027, 4, 1, 12, 0)          # sans fuseau
    le = tableau_bord.resume(ev(), [i])["en_direct"][0]["le"]
    assert le.endswith("+00:00"), le


def test_jours_restants():
    assert tableau_bord.jours_restants("2027-06-14", datetime.date(2027, 4, 12)) == 63
    assert tableau_bord.jours_restants("", datetime.date(2027, 4, 12)) is None
    assert tableau_bord.jours_restants("14/06/2027", datetime.date(2027, 4, 12)) is None


def _compte(client):
    email = f"tb-{uuid.uuid4().hex[:8]}@example.com"
    jeton = client.post("/api/auth/inscription",
                        json={"email": email, "mot_de_passe": MDP}).get_json()["jeton"]
    return {"Authorization": f"Bearer {jeton}"}


def test_route_et_isolation(client):
    h = _compte(client)
    e = client.post("/api/evenements", headers=h, json={"titre": "Noces"}).get_json()
    client.patch(f"/api/evenements/{e['id']}", headers=h, json={"questions_rsvp": [
        {"id": "m", "label": "Menu", "type": "choix", "options": ["Yassa", "Risotto"]}]})
    client.post(f"/api/evenements/{e['id']}/invites", headers=h,
                json={"nom": "Koné", "prenom": "Mariam", "code": "MK1", "accompagnants_max": 1})
    client.post(f"/api/rsvp/{e['id']}/{_signe(e['id'], 'MK1')}",
                json={"reponse": "present", "nb": 1, "message": "Hâte !", "extra": {"m": "Yassa"}})
    r = client.get(f"/api/evenements/{e['id']}/tableau-de-bord", headers=h)
    assert r.status_code == 200
    d = r.get_json()
    assert d["reponses"]["places_confirmees"] == 2
    assert d["en_direct"][0]["nom"] == "Mariam Koné"
    assert d["traiteur"][0]["options"][0] == {"option": "Yassa", "n": 1}
    # Un autre compte ne lit rien.
    assert client.get(f"/api/evenements/{e['id']}/tableau-de-bord",
                      headers=_compte(client)).status_code in (403, 404)
