"""Les notifications du téléphone des INVITÉS (ADR-012 ; notifications.py).

Décidé avec Christian (2026-11-24) : un invité qui a activé est prévenu des
annonces des hôtes, des changements d'heure, de lieu ou de date (la règle du
bandeau « mis à jour »), et des publications des AUTRES invités au moment où
elles paraissent — une par publication. Tout est coché ; il décoche à son
gré. Jamais l'auteur pour sa propre publication ; jamais une publication
encore en attente des hôtes."""
import io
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

UA_PUBLIC = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4"
AUTH = "BTBZMqHH6r4Tts7J_aSIgg"
_n = [0]


@pytest.fixture()
def c(monkeypatch):
    import config
    import notifications
    import push_web
    monkeypatch.setattr(config, "VAPID_CLE_PRIVEE", push_web.generer_cle())
    envoyes = []
    monkeypatch.setattr(notifications, "_lancer", lambda f, *a: f(*a))
    monkeypatch.setattr(notifications, "_envoyer_un", lambda a, m: envoyes.append((a["endpoint"], m)) or 201)
    app = create_app()
    app.testing = True
    with app.test_client() as client:
        client.envoyes = envoyes
        yield client


def _fete(c, validation=True):
    _n[0] += 1
    r = c.post("/api/auth/inscription", json={"email": f"ni{_n[0]}-{os.getpid()}@notif.test", "mot_de_passe": "Notif-2031!x"})
    h = {"Authorization": f"Bearer {r.get_json()['jeton']}"}
    ev = c.post("/api/evenements", headers=h, json={"type": "mariage", "nom_marie": "Awa", "nom_mariee": "Kofi",
                                                     "heure_ceremonie": "14:00", "lieu_ceremonie": "Mairie",
                                                     "date_ceremonie": (date.today() + timedelta(days=30)).isoformat()}).get_json()
    if not validation:
        c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    invites = {}
    for prenom, nom in (("Mariam", "Koné"), ("Kwame", "Mensah"), ("Lina", "Diallo")):
        i = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": nom, "prenom": prenom}).get_json()
        invites[prenom] = _jeton(ev["id"], i["code"])
    return h, ev, invites


def _abonner(c, jeton, appareil, **prefs):
    return c.post(f"/api/fil/{jeton}/push", json={
        "endpoint": f"https://fcm.googleapis.com/fcm/send/{appareil}", "keys": {"p256dh": UA_PUBLIC, "auth": AUTH},
        "langue": "fr", **({"preferences": prefs} if prefs else {})})


def _photo():
    from PIL import Image, ImageDraw
    img = Image.new("RGB", (120, 90), (200, 150, 60))
    ImageDraw.Draw(img).rectangle([10, 10, 60, 50], fill=(20, 20, 20))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf


def _qui(c):
    return sorted(e.rsplit("/", 1)[-1] for e, _ in c.envoyes)


def test_s_abonner_exige_un_vrai_lien_et_un_vrai_service_et_tout_est_coche(c):
    h, ev, inv = _fete(c)
    r = _abonner(c, inv["Mariam"], "mariam")
    assert r.status_code == 201
    assert r.get_json()["preferences"] == {"annonces": True, "changements": True, "publications": True}
    assert _abonner(c, f"{ev['id']}-FAUX", "x").status_code == 404
    r = c.post(f"/api/fil/{inv['Mariam']}/push", json={"endpoint": "https://127.0.0.1/x", "keys": {"p256dh": UA_PUBLIC, "auth": AUTH}})
    assert r.status_code == 400


def test_une_annonce_previent_les_invites_abonnes_et_pas_les_autres(c):
    h, ev, inv = _fete(c)
    _abonner(c, inv["Mariam"], "mariam")
    _abonner(c, inv["Kwame"], "kwame")
    c.post(f"/api/evenements/{ev['id']}/fil/annonces", headers=h, json={"texte": "Le dîner est servi au jardin."})
    assert _qui(c) == ["kwame", "mariam"]
    _, m = c.envoyes[0]
    assert m["titre"] == "Annonce des hôtes · Awa & Kofi" and m["corps"] == "Le dîner est servi au jardin."
    assert m["url"].startswith(f"/i/{ev['id']}-") and m["url"].endswith("/fil")
    assert "jeton" not in m and "actions" not in m


def test_le_lien_de_la_notification_est_le_lien_SIGNE_de_cet_invite(c):
    import notifications
    from db import get_session
    from models import Evenement, Invite
    h, ev, inv = _fete(c)
    _abonner(c, inv["Mariam"], "mariam")
    c.post(f"/api/evenements/{ev['id']}/fil/annonces", headers=h, json={"texte": "Bonjour"})
    url = c.envoyes[0][1]["url"]
    jeton = url.split("/")[2]
    import fil
    e2, i2 = fil.invite_par_jeton(get_session(), jeton)
    assert i2 is not None and f"{i2.prenom}" == "Mariam", "le lien ouvre la page de CET invité"
    assert notifications  # (le lien est construit par notifications._lien_invite)
    assert get_session().get(Evenement, ev["id"]) and get_session().query(Invite).count()


def test_une_publication_qui_parait_previent_les_autres_jamais_l_auteur(c):
    h, ev, inv = _fete(c, validation=False)
    for p in ("Mariam", "Kwame", "Lina"):
        _abonner(c, inv[p], p.lower())
    c.post(f"/api/fil/{inv['Mariam']}/publications", data={"texte": "Quelle belle journée !"}, content_type="multipart/form-data")
    assert _qui(c) == ["kwame", "lina"], "l'auteur n'est pas prévenu de sa propre publication"
    _, m = c.envoyes[0]
    assert m["titre"] == "Mariam Koné a publié · Awa & Kofi" and "Quelle belle journée" in m["corps"]


def test_une_publication_en_attente_ne_previent_personne_puis_previent_quand_elle_parait(c):
    h, ev, inv = _fete(c, validation=True)
    for p in ("Mariam", "Kwame"):
        _abonner(c, inv[p], p.lower())
    pub = c.post(f"/api/fil/{inv['Mariam']}/publications", data={"texte": "En attente"}, content_type="multipart/form-data").get_json()
    assert c.envoyes == [], "rien tant que les hôtes n'ont pas validé"
    c.post(f"/api/evenements/{ev['id']}/fil/publications/{pub['id']}/decision", headers=h, json={"decision": "publier"})
    assert _qui(c) == ["kwame"]
    # Retirer puis… rien ; « garder » un signalement : rien.
    c.envoyes.clear()
    pub2 = c.post(f"/api/fil/{inv['Mariam']}/publications", data={"texte": "Refusée"}, content_type="multipart/form-data").get_json()
    c.post(f"/api/evenements/{ev['id']}/fil/publications/{pub2['id']}/decision", headers=h, json={"decision": "retirer"})
    assert c.envoyes == []


def test_une_publication_acceptee_depuis_le_bouton_de_l_organisateur_previent_aussi(c):
    import notifications
    from db import get_session
    from models import Evenement
    h, ev, inv = _fete(c, validation=True)
    _abonner(c, inv["Kwame"], "kwame")
    pub = c.post(f"/api/fil/{inv['Mariam']}/publications", data={"texte": "Par le bouton"}, content_type="multipart/form-data").get_json()
    compte = get_session().get(Evenement, ev["id"]).compte_id
    jeton = notifications.jeton_action(ev["id"], compte, "pub", [pub["id"]])
    assert c.post("/api/push/action", json={"jeton": jeton, "decision": "accepter"}).get_json() == {"resultat": "fait"}
    assert _qui(c) == ["kwame"]


def test_les_souvenirs_qui_paraissent_previennent_les_autres(c):
    h, ev, inv = _fete(c, validation=True)
    for p in ("Mariam", "Kwame"):
        _abonner(c, inv[p], p.lower())
    c.post(f"/api/fil/{inv['Mariam']}/souvenirs", data={"photos": (_photo(), "a.png")}, content_type="multipart/form-data")
    assert c.envoyes == []
    mid = c.get(f"/api/evenements/{ev['id']}/souvenirs", headers=h).get_json()["photos"][0]["id"]
    c.post(f"/api/evenements/{ev['id']}/souvenirs/{mid}/decision", headers=h, json={"decision": "accepter"})
    assert _qui(c) == ["kwame"]
    assert c.envoyes[0][1]["titre"] == "Mariam Koné a ajouté des photos · Awa & Kofi"
    assert c.envoyes[0][1]["url"].endswith("/souvenirs")


def _invitations_parties(ev_id):
    """Le premier envoi fige ce que les invités ont reçu (mises_a_jour)."""
    import mises_a_jour
    import moments
    from db import get_session
    from models import Evenement
    s = get_session()
    e = s.get(Evenement, ev_id)
    mises_a_jour.noter_premier_envoi(e, moments.lister(s, ev_id))
    s.commit()


def test_un_changement_d_heure_apres_l_envoi_previent_sauf_ceux_qui_ne_viennent_pas(c):
    from tests.liens import signe
    h, ev, inv = _fete(c)
    for p in ("Mariam", "Kwame"):
        _abonner(c, inv[p], p.lower())
    # Avant tout envoi : changer l'heure ne prévient personne (rien n'a été reçu).
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"heure_ceremonie": "14:30"})
    assert c.envoyes == []
    _invitations_parties(ev["id"])
    # Kwame a dit non.
    code_kwame = inv["Kwame"].split("-", 1)[1]
    c.post(f"/api/rsvp/{ev['id']}/{code_kwame}", json={"reponse": "absent"})
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"heure_ceremonie": "16:00"})
    assert _qui(c) == ["mariam"]
    _, m = c.envoyes[0]
    assert m["titre"] == "Changement · Awa & Kofi" and m["corps"] == "Nouvelle heure : 16:00."
    # Une modification qui ne change rien d'utile (le titre de la page) : rien.
    c.envoyes.clear()
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"cagnotte_titre": "Lune de miel"})
    assert c.envoyes == []
    assert signe  # (import gardé : le lien signé sert au RSVP ci-dessus)


def test_l_invite_decoche_ce_qu_il_ne_veut_pas(c):
    h, ev, inv = _fete(c, validation=False)
    _abonner(c, inv["Kwame"], "kwame", publications=False)
    r = c.post(f"/api/fil/{inv['Kwame']}/push/lire", json={"endpoint": "https://fcm.googleapis.com/fcm/send/kwame"})
    assert r.get_json()["preferences"] == {"annonces": True, "changements": True, "publications": False}
    c.post(f"/api/fil/{inv['Mariam']}/publications", data={"texte": "Photo"}, content_type="multipart/form-data")
    assert c.envoyes == [], "publications décochées"
    c.post(f"/api/evenements/{ev['id']}/fil/annonces", headers=h, json={"texte": "Annonce"})
    assert _qui(c) == ["kwame"], "les annonces restent"
    # Il change d'avis : le même appareil, d'autres choix.
    _abonner(c, inv["Kwame"], "kwame", annonces=False, publications=True)
    c.envoyes.clear()
    c.post(f"/api/evenements/{ev['id']}/fil/annonces", headers=h, json={"texte": "Annonce 2"})
    assert c.envoyes == []


def test_quitter_le_fil_ou_se_desabonner_coupe_tout(c):
    h, ev, inv = _fete(c)
    _abonner(c, inv["Mariam"], "mariam")
    _abonner(c, inv["Kwame"], "kwame")
    assert c.delete(f"/api/fil/{inv['Kwame']}/push", json={"endpoint": "https://fcm.googleapis.com/fcm/send/kwame"}).get_json() == {"retire": True}
    c.post(f"/api/fil/{inv['Mariam']}/quitter")
    c.post(f"/api/evenements/{ev['id']}/fil/annonces", headers=h, json={"texte": "Personne"})
    assert c.envoyes == []


def test_un_invite_ne_touche_pas_l_abonnement_d_un_autre(c):
    h, ev, inv = _fete(c)
    _abonner(c, inv["Kwame"], "kwame")
    r = c.delete(f"/api/fil/{inv['Mariam']}/push", json={"endpoint": "https://fcm.googleapis.com/fcm/send/kwame"})
    assert r.get_json() == {"retire": False}
    assert c.post(f"/api/fil/{inv['Mariam']}/push/lire", json={"endpoint": "https://fcm.googleapis.com/fcm/send/kwame"}).get_json() == {"preferences": None}
    c.post(f"/api/evenements/{ev['id']}/fil/annonces", headers=h, json={"texte": "Toujours là"})
    assert _qui(c) == ["kwame"]


def test_les_invites_d_une_autre_fete_ne_sont_pas_prevenus(c):
    h, ev, inv = _fete(c)
    h2, ev2, inv2 = _fete(c)
    _abonner(c, inv2["Mariam"], "ailleurs")
    c.post(f"/api/evenements/{ev['id']}/fil/annonces", headers=h, json={"texte": "Chez nous"})
    assert c.envoyes == []


def test_le_manifeste_de_l_invite_rouvre_sa_page(c):
    h, ev, inv = _fete(c)
    r = c.get(f"/api/fil/{inv['Mariam']}/manifeste.webmanifest")
    assert r.status_code == 200 and r.mimetype == "application/manifest+json"
    d = r.get_json(force=True)
    assert d["start_url"] == f"/i/{inv['Mariam']}" and d["display"] == "standalone" and d["name"] == "Awa & Kofi"
    assert "no-store" in r.headers["Cache-Control"]
    assert c.get(f"/api/fil/{ev['id']}-FAUX/manifeste.webmanifest").status_code == 404


def test_l_essai_de_l_invite_et_un_appareil_mort_oublie(c, monkeypatch):
    import notifications
    h, ev, inv = _fete(c)
    _abonner(c, inv["Mariam"], "mariam")
    assert c.post(f"/api/fil/{inv['Mariam']}/push/essai").get_json() == {"appareils": 1}
    assert c.envoyes[0][1]["corps"] == "Vous serez prévenu ici des annonces et des nouvelles de Awa & Kofi."
    monkeypatch.setattr(notifications, "_envoyer_un", lambda a, m: 410)
    c.post(f"/api/evenements/{ev['id']}/fil/annonces", headers=h, json={"texte": "x"})
    assert c.post(f"/api/fil/{inv['Mariam']}/push/essai").get_json() == {"appareils": 0}


def test_un_moment_du_programme_qui_change_de_lieu_previent_avec_son_nom(c):
    h, ev, inv = _fete(c)
    c.put(f"/api/evenements/{ev['id']}/moments", headers=h, json={"moments": [{"nom": "Dîner", "heure": "19:00", "lieu": "Salle A"}]})
    _invitations_parties(ev["id"])
    _abonner(c, inv["Mariam"], "mariam")
    m = c.get(f"/api/evenements/{ev['id']}/moments", headers=h).get_json()["moments"][0]
    c.put(f"/api/evenements/{ev['id']}/moments", headers=h, json={"moments": [{**m, "lieu": "Jardin"}]})
    assert [x["corps"] for _, x in c.envoyes] == ["Dîner · Nouveau lieu : Jardin."]
