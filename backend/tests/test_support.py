"""Refonte, phase 10·c (ADR-007) : le support. Réservé à l'équipe ; renvoyer
un lien de connexion (jamais à un compte suspendu) et déconnecter tous les
appareils, chaque geste journalisé sur le compte concerné, l'admin comme
acteur."""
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


@pytest.fixture()
def c():
    app = create_app()
    app.testing = True
    with app.test_client() as client:
        yield client


_n = [0]


def _compte(c, prefixe="support"):
    _n[0] += 1
    email = f"{prefixe}{_n[0]}-{os.getpid()}@exemple.ca"
    r = c.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "motdepasse123"})
    return email, {"Authorization": f"Bearer {r.get_json()['jeton']}"}


def _admin(c):
    from db import get_session
    from models import Compte
    email, h = _compte(c, "equipe-support")
    s = get_session()
    s.query(Compte).filter_by(email=email).one().role = "admin"
    s.commit()
    return h


def _hote(c):
    email, h = _compte(c)
    ev = c.post("/api/evenements", headers=h, json={"type": "mariage", "nom_marie": "Zélie", "nom_mariee": "Bertin",
                                                     "date_ceremonie": (date.today() + timedelta(days=40)).isoformat()}).get_json()
    c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Koné", "prenom": "Mariam"})
    cid = c.get("/api/compte", headers=h).get_json()["id"]
    return email, h, ev, cid


def _photo():
    import io
    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGB", (64, 48), (200, 150, 60)).save(buf, format="PNG")
    buf.seek(0)
    return buf


class _Faux:
    def __init__(self, echoue=False):
        self.envoyes, self.echoue = [], echoue

    def envoyer(self, dest, sujet, corps, html=None, repondre_a=None):
        if self.echoue:
            raise RuntimeError("smtp en panne")
        self.envoyes.append((dest, sujet, corps))


def test_le_support_est_reserve_a_l_equipe(c):
    _, h, _, cid = _hote(c)
    for chemin in ("/api/admin/support?q=zelie", f"/api/admin/support/comptes/{cid}"):
        assert c.get(chemin).status_code == 401
        assert c.get(chemin, headers=h).status_code == 404
    for geste in ("lien", "deconnexion"):
        assert c.post(f"/api/admin/support/comptes/{cid}/{geste}", headers=h).status_code == 404


def test_chercher_par_courriel_par_fete_ou_par_identifiant(c):
    email, h, ev, cid = _hote(c)
    adm = _admin(c)
    assert cid in [x["id"] for x in c.get(f"/api/admin/support?q={email[:12]}", headers=adm).get_json()]
    par_fete = c.get("/api/admin/support?q=Bertin", headers=adm).get_json()
    assert cid in [x["id"] for x in par_fete]
    assert ev["id"] in [f["id"] for x in par_fete if x["id"] == cid for f in x["fetes"]]
    assert cid in [x["id"] for x in c.get(f"/api/admin/support?q={ev['id']}", headers=adm).get_json()]
    assert c.get("/api/admin/support?q=z", headers=adm).get_json() == []  # trop court : personne
    # Par le code d'invitation qu'un invité recopie, seul ou avec le lien entier.
    code = c.get(f"/api/evenements/{ev['id']}/invites", headers=h).get_json()
    code = (code if isinstance(code, list) else code["invites"])[0]["code"]
    assert cid in [x["id"] for x in c.get(f"/api/admin/support?q={code}", headers=adm).get_json()]
    assert cid in [x["id"] for x in c.get(f"/api/admin/support?q={ev['id']}-{code}", headers=adm).get_json()]
    assert cid not in [x["id"] for x in c.get(f"/api/admin/support?q=autrefete-{code}", headers=adm).get_json()]


def test_la_fiche_montre_fetes_paiements_et_journal(c):
    email, h, ev, cid = _hote(c)
    adm = _admin(c)
    d = c.get(f"/api/admin/support/comptes/{cid}", headers=adm).get_json()
    assert d["email"] == email and d["fetes"][0]["invites"] == 1 and d["fetes"][0]["confirmes"] == 0
    assert d["paiements"] == [] and d["artisan"] is None
    assert "inscription" in [l["action"] for l in d["journal"]]
    assert "mot_de_passe" not in str(d) and "hash" not in str(d)


def test_renvoyer_un_lien_de_connexion(c, monkeypatch):
    import mailer
    from db import get_session
    from models import EntreeJournal
    email, h, ev, cid = _hote(c)
    adm = _admin(c)
    adm_id = c.get("/api/compte", headers=adm).get_json()["id"]
    faux = _Faux()
    monkeypatch.setattr(mailer, "get_mailer", lambda: faux)
    r = c.post(f"/api/admin/support/comptes/{cid}/lien", headers=adm)
    assert r.status_code == 200
    assert faux.envoyes and faux.envoyes[0][0] == email and "/connexion/lien?jeton=" in faux.envoyes[0][2]
    l = get_session().query(EntreeJournal).filter_by(action="support_lien_renvoye", compte_id=cid).one()
    assert l.acteur_id == adm_id
    assert any(x["action"] == "support_lien_renvoye" and x["par_equipe"] for x in r.get_json()["journal"])
    # Le courriel ne part pas : on le dit, au lieu de prétendre l'avoir envoyé.
    monkeypatch.setattr(mailer, "get_mailer", lambda: _Faux(echoue=True))
    assert c.post(f"/api/admin/support/comptes/{cid}/lien", headers=adm).status_code == 502


def test_jamais_de_lien_pour_un_compte_suspendu(c, monkeypatch):
    import mailer
    from db import get_session
    from models import Compte
    email, h, ev, cid = _hote(c)
    adm = _admin(c)
    s = get_session()
    s.get(Compte, cid).statut = "suspendu"
    s.commit()
    faux = _Faux()
    monkeypatch.setattr(mailer, "get_mailer", lambda: faux)
    assert c.post(f"/api/admin/support/comptes/{cid}/lien", headers=adm).status_code == 409
    assert faux.envoyes == []


def test_deconnecter_tous_les_appareils(c):
    from db import get_session
    from models import EntreeJournal
    email, h, ev, cid = _hote(c)
    adm = _admin(c)
    assert c.get("/api/compte", headers=h).status_code == 200
    assert c.post(f"/api/admin/support/comptes/{cid}/deconnexion", headers=adm).status_code == 200
    assert c.get("/api/compte", headers=h).status_code == 401
    assert get_session().query(EntreeJournal).filter_by(action="support_deconnexion", compte_id=cid).count() == 1
    # Le compte peut se reconnecter.
    assert c.post("/api/auth/connexion", json={"email": email, "mot_de_passe": "motdepasse123"}).status_code == 200


def test_les_gestes_de_l_equipe_sont_au_journal_du_compte_concerne(c):
    """Défaut corrigé le 2026-11-12 : les décisions de l'équipe (signalements,
    artisans) notaient l'ADMIN comme compte concerné ; le journal du compte,
    au support, ne les montrait pas."""
    email, h, ev, cid = _hote(c)
    adm = _admin(c)
    inv = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Mensah", "prenom": "Kwame"}).get_json()
    autre = c.get(f"/api/evenements/{ev['id']}/invites", headers=h).get_json()
    autre = [x for x in (autre if isinstance(autre, list) else autre.get("invites", [])) if x["prenom"] == "Mariam"][0]
    ja, jb = _jeton(ev['id'], autre['code']), _jeton(ev['id'], inv['code'])
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    pub = c.post(f"/api/fil/{ja}/publications", data={"texte": "x", "photos": (_photo(), "p.png")},
                 content_type="multipart/form-data").get_json()
    c.post(f"/api/fil/{jb}/publications/{pub['id']}/signaler", json={"motif": "autre"})
    c.post(f"/api/evenements/{ev['id']}/fil/publications/{pub['id']}/aide", headers=h)
    c.get(f"/api/admin/signalements/{pub['id']}/photo/{pub['photos'][0]['id']}", headers=adm)
    c.post(f"/api/admin/signalements/{pub['id']}/decision", headers=adm, json={"decision": "retirer"})
    actions = {l["action"]: l["par_equipe"] for l in c.get(f"/api/admin/support/comptes/{cid}", headers=adm).get_json()["journal"]}
    assert actions.get("signalement_photo_vue") is True and actions.get("signalement_retire") is True



def test_le_journal_des_actions_montre_qui_dans_l_equipe(c, monkeypatch):
    """Phase 10·d : le filtre « équipe » et l'adresse de l'acteur ; les
    lectures de données privées sont « sensibles »."""
    import mailer
    email, h, ev, cid = _hote(c)
    adm = _admin(c)
    adm_email = c.get("/api/compte", headers=adm).get_json()["email"]
    monkeypatch.setattr(mailer, "get_mailer", lambda: _Faux())
    c.post(f"/api/admin/support/comptes/{cid}/lien", headers=adm)
    equipe = c.get("/api/console/journal?action=equipe&limite=200", headers=adm).get_json()
    assert equipe and all(l["acteur_id"] for l in equipe)
    l = [x for x in equipe if x["action"] == "support_lien_renvoye" and x["compte_id"] == cid][0]
    assert l["acteur_email"] == adm_email and l["email"] == email
    assert c.get("/api/console/journal?action=equipe", headers=h).status_code == 404
    import journal
    assert {"artisan_piece_lue", "signalement_photo_vue", "signalement_suspendu"} <= journal.SENSIBLES
