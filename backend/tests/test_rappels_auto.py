"""Les rappels automatiques promis à la création (rappels_auto.py) : aux bonnes
dates, aux bons invités, une seule fois, par courriel seulement."""
import datetime
import os
import sys
import tempfile

import pytest

_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp.name}"
os.environ["APP_SECRET_KEY"] = "test-secret"
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app  # noqa: E402

FETE = datetime.date(2031, 6, 14)
_n = [0]


@pytest.fixture()
def c():
    app = create_app()
    app.testing = True
    with app.test_client() as client:
        yield client


class _Faux:
    def __init__(self):
        self.envoyes = []

    def envoyer(self, dest, sujet, corps, html=None, repondre_a=None):
        self.envoyes.append((dest, sujet, corps))


def _fete(c, rappels=("relance", "veille", "lendemain"), limite="2031-05-31"):
    from db import get_session
    from models import Invite
    _n[0] += 1
    r = c.post("/api/auth/inscription", json={"email": f"rappels{_n[0]}-{os.getpid()}@exemple.ca", "mot_de_passe": "motdepasse123"})
    h = {"Authorization": f"Bearer {r.get_json()['jeton']}"}
    ev = c.post("/api/evenements", headers=h, json={"type": "mariage", "nom_marie": "Awa", "nom_mariee": "Kofi",
                                                     "date_ceremonie": FETE.isoformat()}).get_json()
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"rappels": list(rappels), "date_limite_reponse": limite})
    ids = {}
    for prenom, courriel, envoyee, reponse in (("Silence", "silence@x.ca", "courriel", ""), ("Oui", "oui@x.ca", "courriel", "present"),
                                               ("Non", "non@x.ca", "courriel", "absent"), ("PasEnvoye", "pas@x.ca", "", ""),
                                               ("SansCourriel", "", "whatsapp", "")):
        i = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "X", "prenom": prenom}).get_json()
        ids[prenom] = i["id"]
    s = get_session()
    for prenom, courriel, envoyee, reponse in (("Silence", "silence@x.ca", "courriel", ""), ("Oui", "oui@x.ca", "courriel", "present"),
                                               ("Non", "non@x.ca", "courriel", "absent"), ("PasEnvoye", "pas@x.ca", "", ""),
                                               ("SansCourriel", "", "whatsapp", "")):
        inv = s.get(Invite, ids[prenom])
        inv.courriel, inv.envoyee_par, inv.rsvp_reponse = courriel, envoyee, reponse
    s.commit()
    return h, ev, ids


def _executer(jour, monkeypatch, dry=False):
    import mailer
    import rappels_auto
    from db import get_session
    faux = _Faux()
    monkeypatch.setattr(mailer, "get_mailer", lambda: faux)
    bilan = rappels_auto.executer(get_session(), aujourd_hui=jour, dry_run=dry)
    return faux, bilan


def _a(faux, ev):
    return sorted(d for d, s, corps in faux.envoyes if ev["id"] in corps)


def test_la_relance_part_15_jours_avant_la_limite_a_qui_n_a_pas_repondu(c, monkeypatch):
    h, ev, ids = _fete(c)
    faux, _ = _executer(datetime.date(2031, 5, 15), monkeypatch)  # limite 31 mai - 15 j = 16 mai
    assert _a(faux, ev) == []
    faux, _ = _executer(datetime.date(2031, 5, 16), monkeypatch)
    assert _a(faux, ev) == ["silence@x.ca"]  # ni ceux qui ont répondu, ni l'invitation pas partie, ni sans courriel
    faux, _ = _executer(datetime.date(2031, 5, 17), monkeypatch)
    assert _a(faux, ev) == []  # une seule fois


def test_la_veille_et_le_lendemain_vont_a_ceux_qui_viennent(c, monkeypatch):
    h, ev, ids = _fete(c)
    faux, _ = _executer(FETE - datetime.timedelta(days=1), monkeypatch)
    veille = [x for x in faux.envoyes if ev["id"] in x[2]]
    assert [d for d, *_ in veille] == ["oui@x.ca"] and f"/i/{ev['id']}-" in veille[0][2] and veille[0][2].count("/entree") == 1
    faux, _ = _executer(FETE + datetime.timedelta(days=1), monkeypatch)
    lend = [x for x in faux.envoyes if ev["id"] in x[2]]
    assert [d for d, *_ in lend] == ["oui@x.ca"] and "/souvenirs" in lend[0][2]
    # Le jour même et une semaine après : rien (pas de « c'est demain » à contretemps).
    for jour in (FETE, FETE + datetime.timedelta(days=7)):
        faux, _ = _executer(jour, monkeypatch)
        assert _a(faux, ev) == []


def test_le_lendemain_va_a_ceux_qui_sont_entres(c, monkeypatch):
    from db import get_session
    from models import Arrivee
    h, ev, ids = _fete(c)
    s = get_session()
    s.add(Arrivee(evenement_id=ev["id"], invite_id=ids["Non"]))  # a dit non, est venu quand même
    s.commit()
    faux, _ = _executer(FETE + datetime.timedelta(days=2), monkeypatch)  # rattrapage d'un jour manqué
    assert _a(faux, ev) == ["non@x.ca"]


def test_rien_sans_rappel_choisi_et_rien_a_blanc(c, monkeypatch):
    h, ev, ids = _fete(c, rappels=("veille",))
    faux, _ = _executer(datetime.date(2031, 5, 16), monkeypatch)
    assert _a(faux, ev) == []  # la relance n'était pas choisie
    faux, bilan = _executer(FETE - datetime.timedelta(days=1), monkeypatch, dry=True)
    assert faux.envoyes == [] and bilan["veille"]["envoyes"] >= 1
    faux, _ = _executer(FETE - datetime.timedelta(days=1), monkeypatch)
    assert _a(faux, ev) == ["oui@x.ca"]  # l'essai à blanc n'a rien marqué


def test_un_echec_d_envoi_est_retente(c, monkeypatch):
    import mailer
    import rappels_auto
    from db import get_session
    h, ev, ids = _fete(c, rappels=("veille",))

    class Panne:
        def envoyer(self, *a, **k):
            raise RuntimeError("smtp")
    monkeypatch.setattr(mailer, "get_mailer", lambda: Panne())
    bilan = rappels_auto.executer(get_session(), aujourd_hui=FETE - datetime.timedelta(days=1))
    assert bilan["veille"]["echecs"] >= 1
    faux, _ = _executer(FETE - datetime.timedelta(days=1), monkeypatch)
    assert _a(faux, ev) == ["oui@x.ca"]


def test_sans_date_limite_la_relance_part_3_semaines_avant(c, monkeypatch):
    h, ev, ids = _fete(c, rappels=("relance",), limite="")
    faux, _ = _executer(FETE - datetime.timedelta(days=21), monkeypatch)
    assert _a(faux, ev) == ["silence@x.ca"]


def test_jamais_a_contretemps(c, monkeypatch):
    """Sur une fête neuve (rien encore parti) : le jour même, rien du
    lendemain ; une semaine après, plus rien du tout."""
    h, ev, ids = _fete(c, rappels=("lendemain",))
    for jour in (FETE, FETE + datetime.timedelta(days=4), FETE + datetime.timedelta(days=7)):
        faux, _ = _executer(jour, monkeypatch)
        assert _a(faux, ev) == [], jour
    h, ev, ids = _fete(c, rappels=("veille",))
    for jour in (FETE - datetime.timedelta(days=2), FETE):
        faux, _ = _executer(jour, monkeypatch)
        assert _a(faux, ev) == [], jour
