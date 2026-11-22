"""Refonte, phase 4 (ADR-007) : la réponse de l'invité — ses moments, les
prénoms et menus de ses accompagnants, ses allergies (seulement avec son
accord), et « être là autrement » quand il ne vient pas."""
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
import reponse_invite  # noqa: E402
from tests.liens import jeton as _jeton, signe as _signe  # noqa: E402,F401

MOMENTS = [
    {"nom": "Cérémonie civile", "heure": "13:00", "lieu": "Hôtel de ville", "groupes": ["famille"]},
    {"nom": "Vin d'honneur", "heure": "18:00", "lieu": "Domaine", "groupes": []},
    {"nom": "Dîner", "heure": "20:00", "lieu": "Grande salle", "groupes": ["famille"]},
]
QUESTIONS = [{"id": "menu", "label": "Votre menu", "type": "choix", "options": ["Poulet yassa", "Poisson braisé", "Végétarien"]}]


@pytest.fixture()
def c():
    app = create_app()
    app.testing = True
    with app.test_client() as client:
        yield client


_n = [0]


def _fete(c, cote="famille", accompagnants_max=2):
    """Une fête avec trois moments, une question menu, et un invité du groupe `cote`."""
    _n[0] += 1
    r = c.post("/api/auth/inscription", json={"email": f"rep{_n[0]}@exemple.ca", "mot_de_passe": "motdepasse123"})
    h = {"Authorization": f"Bearer {r.get_json()['jeton']}"}
    ev = c.post("/api/evenements", headers=h, json={
        "type": "mariage", "nom_marie": "Awa", "nom_mariee": "Kofi",
        "date_ceremonie": (date.today() + timedelta(days=60)).isoformat()}).get_json()
    ms = c.put(f"/api/evenements/{ev['id']}/moments", headers=h, json={"moments": MOMENTS}).get_json()["moments"]
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"questions_rsvp": QUESTIONS})
    inv = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={
        "nom": "Koné", "prenom": "Mariam", "cote": cote, "accompagnants_max": accompagnants_max}).get_json()
    return h, ev, ms, inv


def _url(ev, inv):
    return f"/api/rsvp/{ev['id']}/{_signe(ev['id'], inv['code'])}"


def test_l_invite_ne_voit_que_ses_moments_et_tous_sont_choisis_par_defaut(c):
    _, ev, ms, inv = _fete(c, cote="amis")
    d = c.get(_url(ev, inv)).get_json()
    # Le groupe « amis » n'est convié qu'au vin d'honneur (ouvert à tous).
    assert [m["nom"] for m in d["refonte"]["moments"]] == ["Vin d'honneur"]
    assert d["refonte"]["moments_choisis"] == [ms[1]["id"]]
    assert d["refonte"]["menu_choix"] == ["Poulet yassa", "Poisson braisé", "Végétarien"]
    assert d["evenement"]["langues"] and "texte_intro" in d["evenement"]


def test_choisir_une_partie_de_ses_moments(c):
    _, ev, ms, inv = _fete(c)
    r = c.post(_url(ev, inv), json={"reponse": "present", "nb": 0, "moments": [ms[1]["id"]]})
    assert r.status_code == 200
    assert c.get(_url(ev, inv)).get_json()["refonte"]["moments_choisis"] == [ms[1]["id"]]
    # Revenir à « tous » : plus aucune ligne, la règle suit les moments ajoutés plus tard.
    c.post(_url(ev, inv), json={"reponse": "present", "moments": [m["id"] for m in ms]})
    assert sorted(c.get(_url(ev, inv)).get_json()["refonte"]["moments_choisis"]) == sorted(m["id"] for m in ms)


def test_un_moment_hors_de_son_invitation_est_refuse_et_rien_n_est_ecrit(c):
    _, ev, ms, inv = _fete(c, cote="amis")
    r = c.post(_url(ev, inv), json={"reponse": "present", "moments": [ms[0]["id"]]})
    assert r.status_code == 400
    # Toute la réponse est annulée : l'invité n'a pas « à moitié » répondu.
    assert c.get(_url(ev, inv)).get_json()["invite"]["rsvp_reponse"] == ""


def test_venir_sans_aucun_moment_est_refuse(c):
    _, ev, _, inv = _fete(c)
    assert c.post(_url(ev, inv), json={"reponse": "present", "moments": []}).status_code == 400


def test_allergies_gardees_seulement_avec_accord(c):
    _, ev, _, inv = _fete(c)
    r = c.post(_url(ev, inv), json={"reponse": "present", "allergies": "arachides"})
    assert r.status_code == 400
    assert c.get(_url(ev, inv)).get_json()["refonte"]["allergies"] == ""
    r = c.post(_url(ev, inv), json={"reponse": "present", "allergies": "arachides", "allergies_accord": True})
    assert r.status_code == 200
    d = c.get(_url(ev, inv)).get_json()["refonte"]
    assert d["allergies"] == "arachides" and d["allergies_accord"] is True
    # Effacer le texte efface aussi l'accord.
    c.post(_url(ev, inv), json={"reponse": "present", "allergies": ""})
    d = c.get(_url(ev, inv)).get_json()["refonte"]
    assert d["allergies"] == "" and d["allergies_accord"] is False


def test_accompagnants_plafonnes_et_menus_parmi_les_choix(c):
    _, ev, _, inv = _fete(c, accompagnants_max=1)
    c.post(_url(ev, inv), json={"reponse": "present", "nb": 3, "accompagnants": ["Ibrahim", "Fatou", "Moussa"],
                                "menus": ["Poulet yassa", "Homard", "Végétarien"]})
    d = c.get(_url(ev, inv)).get_json()
    assert d["invite"]["rsvp_nb"] == 1
    assert d["refonte"]["accompagnants"] == ["Ibrahim"]
    # Un menu hors carte n'est pas gardé ; au plus un menu par personne (lui + 1).
    assert d["refonte"]["menus"] == ["Poulet yassa", ""]


def test_l_absent_garde_ses_souhaits_et_perd_ses_allergies(c):
    _, ev, _, inv = _fete(c)
    c.post(_url(ev, inv), json={"reponse": "present", "allergies": "gluten", "allergies_accord": True})
    c.post(_url(ev, inv), json={"reponse": "absent", "absent_direct": True, "absent_photos": False})
    d = c.get(_url(ev, inv)).get_json()
    assert d["invite"]["rsvp_reponse"] == "absent"
    assert d["refonte"]["absent_direct"] is True and d["refonte"]["absent_photos"] is False
    assert d["refonte"]["allergies"] == "" and d["refonte"]["allergies_accord"] is False


def test_question_menu_par_identifiant_sinon_par_libelle():
    assert reponse_invite.question_menu([{"id": "x", "type": "choix", "label": "Choix du MENU", "options": ["a"]}])["id"] == "x"
    assert reponse_invite.question_menu([{"id": "menu", "type": "texte", "label": "menu"}]) is None
    assert reponse_invite.question_menu([]) is None


def test_la_purge_efface_les_moments_choisis_avec_les_invites(c):
    """Les moments choisis disent qui vient à quoi : ils partent avec les
    invités (un delete en masse ne déclenche aucune cascade sous SQLite)."""
    from datetime import date as _d
    from sqlalchemy import func, select
    import purge_rgpd
    from db import SessionLocal
    from models import ReponseMoment
    h, ev, ms, inv = _fete(c)
    c.post(_url(ev, inv), json={"reponse": "present", "moments": [ms[1]["id"]]})
    hier = (_d.today() - timedelta(days=1)).isoformat()
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"date_ceremonie": hier})
    d = c.get(f"/api/evenements/{ev['id']}", headers=h).get_json()
    s = SessionLocal()
    try:
        assert s.scalar(select(func.count()).select_from(ReponseMoment).where(ReponseMoment.invite_id == inv["id"])) == 1
        purge_rgpd.executer(s, aujourd_hui=_d.fromisoformat(d["purge_invites_prevue"]))
        assert s.scalar(select(func.count()).select_from(ReponseMoment).where(ReponseMoment.invite_id == inv["id"])) == 0
    finally:
        SessionLocal.remove()
    # Les fichiers de test partagent une base dans une même exécution : une
    # fête datée d'hier laissée ici fausserait les comptes de purge des
    # autres (test_api.py::test_purge_rgpd), selon l'ordre de passage.
    c.delete(f"/api/evenements/{ev['id']}", headers=h)


def test_la_cagnotte_publique_tait_le_montant_de_chacun(c):
    h, ev, _, _ = _fete(c)
    from db import SessionLocal
    from models import Compte
    s = SessionLocal()
    try:
        s.query(Compte).filter(Compte.email == f"rep{_n[0]}@exemple.ca").update({"cagnotte_confiance": True})
        s.commit()
    finally:
        SessionLocal.remove()
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"cagnotte_active": True, "cagnotte_titre": "Voyage", "devise": "CAD"})
    r = c.post(f"/api/cagnotte/{ev['id']}/contribuer", json={"donateur": "Tonton", "montant": 50, "message": "Bravo"})
    c.post("/api/paiement/webhook", json={"transaction_id": r.get_json()["ref"]})
    pub = c.get(f"/api/cagnotte/{ev['id']}").get_json()
    assert pub["nb_contributions"] == 1 and pub["moyen"] == "carte"
    assert pub["contributions"][0]["donateur"] == "Tonton" and "montant" not in pub["contributions"][0]
    prive = c.get(f"/api/evenements/{ev['id']}/cagnotte", headers=h).get_json()
    assert prive["contributions"][0]["montant"] >= 50  # frais du donateur compris
