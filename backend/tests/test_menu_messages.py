"""Le menu des messages (ADR-013 ; fil.py, salons.py).

Décidé avec Christian (2026-11-24) : un appui long sur une publication du
fil ou un message de salon ouvre un menu — six réactions (sans « + »), puis
Répondre, Copier, Signaler, Supprimer. Une réaction par personne et par
message ; le « J'aime » d'avant devient ❤️. On ne supprime que le sien ; on
ne signale pas le sien ; les hôtes voient combien ont signalé, jamais qui."""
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
from tests.liens import jeton as _jeton  # noqa: E402

_n = [0]


@pytest.fixture()
def c():
    app = create_app()
    app.testing = True
    with app.test_client() as client:
        yield client


def _fete(c):
    _n[0] += 1
    r = c.post("/api/auth/inscription", json={"email": f"mm{_n[0]}-{os.getpid()}@exemple.ca", "mot_de_passe": "motdepasse123"})
    h = {"Authorization": f"Bearer {r.get_json()['jeton']}"}
    ev = c.post("/api/evenements", headers=h, json={"type": "mariage", "nom_marie": "Awa", "nom_mariee": "Kofi",
                                                     "date_ceremonie": (date.today() + timedelta(days=30)).isoformat()}).get_json()
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    js = []
    for prenom, nom in (("Mariam", "Koné"), ("Kwame", "Mensah"), ("Lina", "Diallo")):
        i = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": nom, "prenom": prenom}).get_json()
        js.append(_jeton(ev["id"], i["code"]))
    return h, ev, *js


# --- Le fil : six réactions -------------------------------------------------

def test_une_reaction_par_personne_la_meme_l_enleve_une_autre_la_remplace(c):
    h, ev, ja, jb, jc = _fete(c)
    pub = c.post(f"/api/fil/{ja}/publications", data={"texte": "Bonjour"}, content_type="multipart/form-data").get_json()
    url = f"/api/fil/{jb}/publications/{pub['id']}/reaction"
    v = c.post(url, json={"reaction": "rire"}).get_json()
    assert v["reactions"] == {"rire": 1} and v["ma_reaction"] == "rire" and v["aime"] == 1 and v["aime_par_moi"]
    v = c.post(url, json={"reaction": "priere"}).get_json()
    assert v["reactions"] == {"priere": 1} and v["ma_reaction"] == "priere", "une autre REMPLACE"
    c.post(f"/api/fil/{jc}/publications/{pub['id']}/reaction", json={"reaction": "pouce"})
    v = c.post(url, json={"reaction": "priere"}).get_json()
    assert v["reactions"] == {"pouce": 1} and v["ma_reaction"] is None, "la même l'ENLÈVE"
    assert c.post(url, json={"reaction": "colere"}).status_code == 400
    # Ce que voit un autre : les nombres, l'ordre de la barre, pas sa réaction à lui.
    pubs = c.get(f"/api/fil/{ja}").get_json()["publications"]
    assert pubs[0]["reactions"] == {"pouce": 1} and pubs[0]["ma_reaction"] is None


def test_le_coeur_d_avant_est_une_reaction_coeur(c):
    h, ev, ja, jb, jc = _fete(c)
    pub = c.post(f"/api/fil/{ja}/publications", data={"texte": "Bonjour"}, content_type="multipart/form-data").get_json()
    c.post(f"/api/fil/{jb}/publications/{pub['id']}/aime")
    v = c.get(f"/api/fil/{jb}").get_json()["publications"][0]
    assert v["reactions"] == {"coeur": 1} and v["ma_reaction"] == "coeur"
    # Le cœur sous la publication enlève une réaction, quelle qu'elle soit.
    c.post(f"/api/fil/{jb}/publications/{pub['id']}/reaction", json={"reaction": "wow"})
    c.post(f"/api/fil/{jb}/publications/{pub['id']}/aime")
    assert c.get(f"/api/fil/{jb}").get_json()["publications"][0]["reactions"] == {}


def test_un_ancien_j_aime_sans_reaction_compte_comme_coeur(c):
    """La migration 0068 remplit `reaction` ; si une ligne restait vide, elle
    vaut ❤️ (c'est ce qu'elle était)."""
    from db import get_session
    from models import ReactionFil
    h, ev, ja, jb, jc = _fete(c)
    pub = c.post(f"/api/fil/{ja}/publications", data={"texte": "Bonjour"}, content_type="multipart/form-data").get_json()
    s = get_session()
    s.add(ReactionFil(publication_id=pub["id"], invite_id=None, type="aime", reaction=""))
    s.commit()
    assert c.get(f"/api/fil/{ja}").get_json()["publications"][0]["reactions"] == {"coeur": 1}


def test_on_ne_reagit_pas_a_une_publication_en_attente_ni_d_une_autre_fete(c):
    h, ev, ja, jb, jc = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": True})
    pub = c.post(f"/api/fil/{ja}/publications", data={"texte": "En attente"}, content_type="multipart/form-data").get_json()
    assert c.post(f"/api/fil/{jb}/publications/{pub['id']}/reaction", json={"reaction": "coeur"}).status_code == 404
    h2, ev2, ja2, jb2, jc2 = _fete(c)
    pub2 = c.post(f"/api/fil/{ja2}/publications", data={"texte": "Ailleurs"}, content_type="multipart/form-data").get_json()
    assert c.post(f"/api/fil/{jb}/publications/{pub2['id']}/reaction", json={"reaction": "coeur"}).status_code == 404


# --- Les salons ---------------------------------------------------------------

def _ecrire(c, j, texte, **extra):
    return c.post(f"/api/fil/{j}/salons/tous", json={"texte": texte, **extra})


def test_dans_un_salon_reagir_repondre_en_citant(c):
    h, ev, ja, jb, jc = _fete(c)
    m1 = _ecrire(c, ja, "Qui vient en voiture depuis Lomé ?").get_json()[-1]
    ms = _ecrire(c, jb, "Moi, il me reste deux places.", repond_a=m1["id"]).get_json()
    rep = ms[-1]
    assert rep["repond_a"] == {"id": m1["id"], "auteur": "Mariam Koné", "texte": "Qui vient en voiture depuis Lomé ?"}
    ms = c.post(f"/api/fil/{jc}/salons/tous/messages/{rep['id']}/reaction", json={"reaction": "pouce"}).get_json()
    assert ms[-1]["reactions"] == {"pouce": 1} and ms[-1]["ma_reaction"] == "pouce"
    vu_par_a = c.get(f"/api/fil/{ja}/salons/tous").get_json()[-1]
    assert vu_par_a["reactions"] == {"pouce": 1} and vu_par_a["ma_reaction"] is None
    # Les hôtes répondent aussi en citant.
    ms = c.post(f"/api/evenements/{ev['id']}/salons/tous", headers=h, json={"texte": "Merci Kwame !", "repond_a": rep["id"]}).get_json()
    assert ms[-1]["repond_a"]["auteur"] == "Kwame Mensah"


def test_on_ne_cite_qu_un_message_visible_du_meme_salon(c):
    h, ev, ja, jb, jc = _fete(c)
    h2, ev2, ja2, _, _ = _fete(c)
    ailleurs = _ecrire(c, ja2, "Autre fête").get_json()[-1]
    assert _ecrire(c, ja, "Réponse", repond_a=ailleurs["id"]).status_code == 400
    annonce = c.post(f"/api/evenements/{ev['id']}/salons/annonces", headers=h, json={"texte": "Annonce"}).get_json()[-1]
    assert _ecrire(c, ja, "Réponse", repond_a=annonce["id"]).status_code == 400, "un autre salon"
    m = _ecrire(c, jb, "Bientôt retiré").get_json()[-1]
    c.delete(f"/api/fil/{jb}/salons/tous/messages/{m['id']}")
    assert _ecrire(c, ja, "Réponse", repond_a=m["id"]).status_code == 400


def test_la_citation_disparait_si_le_message_cite_est_retire(c):
    h, ev, ja, jb, jc = _fete(c)
    m = _ecrire(c, ja, "Original").get_json()[-1]
    _ecrire(c, jb, "Je réponds", repond_a=m["id"])
    c.delete(f"/api/evenements/{ev['id']}/salons/messages/{m['id']}", headers=h)
    assert c.get(f"/api/fil/{jb}/salons/tous").get_json()[-1]["repond_a"] is None


def test_un_invite_ne_supprime_que_ses_messages(c):
    h, ev, ja, jb, jc = _fete(c)
    m = _ecrire(c, ja, "Le mien").get_json()[-1]
    assert c.delete(f"/api/fil/{jb}/salons/tous/messages/{m['id']}").status_code == 403
    hote = c.post(f"/api/evenements/{ev['id']}/salons/tous", headers=h, json={"texte": "Des hôtes"}).get_json()[-1]
    assert c.delete(f"/api/fil/{ja}/salons/tous/messages/{hote['id']}").status_code == 403
    assert c.delete(f"/api/fil/{ja}/salons/tous/messages/{m['id']}").status_code == 200
    assert [x["texte"] for x in c.get(f"/api/fil/{jb}/salons/tous").get_json()] == ["Des hôtes"]


def test_signaler_un_message_une_fois_jamais_le_sien_les_hotes_voient_un_nombre(c, monkeypatch):
    import config
    import notifications
    import push_web
    monkeypatch.setattr(config, "VAPID_CLE_PRIVEE", push_web.generer_cle())
    vus = []
    monkeypatch.setattr(notifications, "_lancer", lambda f, *a: f(*a))
    monkeypatch.setattr(notifications, "_envoyer_un", lambda a, m: vus.append(m) or 201)
    h, ev, ja, jb, jc = _fete(c)
    c.post("/api/push/abonnements", headers=h, json={"endpoint": "https://fcm.googleapis.com/fcm/send/orga",
           "keys": {"p256dh": "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", "auth": "BTBZMqHH6r4Tts7J_aSIgg"}})
    m = _ecrire(c, ja, "Déplacé").get_json()[-1]
    url = f"/api/fil/{{}}/salons/tous/messages/{m['id']}/signaler"
    assert c.post(url.format(ja), json={"motif": "inapproprie"}).status_code == 400, "pas le sien"
    assert c.post(url.format(jb), json={"motif": "nimporte"}).status_code == 400
    for _ in range(2):
        assert c.post(url.format(jb), json={"motif": "inapproprie"}).status_code == 200
    c.post(url.format(jc), json={"motif": "autre"})
    vu_hotes = c.get(f"/api/evenements/{ev['id']}/salons/tous", headers=h).get_json()[-1]
    assert vu_hotes["signalements"] == 2
    assert "signalements" not in c.get(f"/api/fil/{jb}/salons/tous").get_json()[-1], "les invités ne voient pas le compte"
    assert [x["titre"] for x in vus] == ["Un message a été signalé · Awa & Kofi"] * 2, "un par invité qui signale"
    assert all("Kwame" not in x["corps"] and "Lina" not in x["corps"] for x in vus)


def test_on_ne_reagit_ni_ne_signale_dans_un_salon_qu_on_ne_voit_pas(c):
    h, ev, ja, jb, jc = _fete(c)
    h2, ev2, ja2, _, _ = _fete(c)
    m = _ecrire(c, ja2, "Autre fête").get_json()[-1]
    assert c.post(f"/api/fil/{ja}/salons/tous/messages/{m['id']}/reaction", json={"reaction": "coeur"}).status_code == 404
    assert c.post(f"/api/fil/{ja}/salons/tous/messages/{m['id']}/signaler", json={"motif": "autre"}).status_code == 404
    assert c.delete(f"/api/fil/{ja}/salons/tous/messages/{m['id']}").status_code == 404


def test_quitter_le_fil_emporte_ses_reactions_et_ses_messages_de_salon(c):
    h, ev, ja, jb, jc = _fete(c)
    m = _ecrire(c, ja, "De Mariam").get_json()[-1]
    c.post(f"/api/fil/{jb}/salons/tous/messages/{m['id']}/reaction", json={"reaction": "rire"})
    mk = _ecrire(c, jb, "De Kwame").get_json()[-1]
    c.post(f"/api/fil/{ja}/salons/tous/messages/{mk['id']}/reaction", json={"reaction": "coeur"})
    c.post(f"/api/fil/{jb}/quitter")
    ms = c.get(f"/api/fil/{ja}/salons/tous").get_json()
    assert [x["texte"] for x in ms] == ["De Mariam"]
    assert ms[0]["reactions"] == {}, "sa réaction est partie avec lui"
