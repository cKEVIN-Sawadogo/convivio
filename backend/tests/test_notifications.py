"""Les notifications du téléphone de l'organisateur (ADR-011 ; notifications.py).

Le besoin : une photo d'invité attend l'organisateur, qui n'est pas sur son
portail pendant la fête. Il est prévenu à chaque fois, sur tous ses appareils
et ceux de ses co-organisateurs, et décide depuis la notification. Il est
prévenu aussi des réponses, des contributions et des photos masquées.

Registre A pour les boutons : un jeton par compte, par fête et par photos,
qui expire, et l'accès à la fête revérifié au moment d'agir."""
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
from tests.liens import jeton as _jeton, signe as _signe  # noqa: E402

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
    # Direct, sans fil ni réseau : on regarde ce qui partirait.
    monkeypatch.setattr(notifications, "_lancer", lambda f, *a: f(*a))
    monkeypatch.setattr(notifications, "_envoyer_un", lambda a, m: envoyes.append((a["endpoint"], m)) or 201)
    app = create_app()
    app.testing = True
    with app.test_client() as client:
        client.envoyes = envoyes
        yield client


def _compte(c, nom):
    _n[0] += 1
    email = f"{nom}{_n[0]}-{os.getpid()}@notif.test"
    r = c.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "Notif-2031!x"})
    return email, {"Authorization": f"Bearer {r.get_json()['jeton']}"}


def _abonner(c, h, appareil):
    return c.post("/api/push/abonnements", headers=h, json={
        "endpoint": f"https://fcm.googleapis.com/fcm/send/{appareil}-{_n[0]}", "keys": {"p256dh": UA_PUBLIC, "auth": AUTH}})


def _fete(c):
    _, h = _compte(c, "orga")
    ev = c.post("/api/evenements", headers=h, json={"type": "mariage", "nom_marie": "Awa", "nom_mariee": "Kofi",
                                                     "date_ceremonie": (date.today() + timedelta(days=30)).isoformat()}).get_json()
    inv = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Koné", "prenom": "Mariam"}).get_json()
    return h, ev, inv


def _photo():
    from PIL import Image, ImageDraw
    img = Image.new("RGB", (120, 90), (200, 150, 60))
    ImageDraw.Draw(img).rectangle([10, 10, 60, 50], fill=(20, 20, 20))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf


def test_la_cle_publique_est_donnee_et_rien_sans_cle_privee(c, monkeypatch):
    import config
    d = c.get("/api/push/cle").get_json()
    assert d["actif"] is True and len(d["cle"]) == 87
    monkeypatch.setattr(config, "VAPID_CLE_PRIVEE", "")
    assert c.get("/api/push/cle").get_json() == {"actif": False, "cle": None}
    _, h = _compte(c, "x")
    assert _abonner(c, h, "tel").status_code == 503


def test_s_abonner_exige_un_compte_et_un_vrai_service_de_push(c):
    assert c.post("/api/push/abonnements", json={}).status_code == 401
    _, h = _compte(c, "a")
    assert _abonner(c, h, "tel").status_code == 201
    for endpoint in ("https://127.0.0.1/x", "http://fcm.googleapis.com/x", "https://169.254.169.254/x"):
        r = c.post("/api/push/abonnements", headers=h, json={"endpoint": endpoint, "keys": {"p256dh": UA_PUBLIC, "auth": AUTH}})
        assert r.status_code == 400, endpoint
    r = c.post("/api/push/abonnements", headers=h, json={"endpoint": "https://fcm.googleapis.com/fcm/send/z",
                                                         "keys": {"p256dh": "AAAA", "auth": AUTH}})
    assert r.status_code == 400


def test_une_photo_a_valider_previent_l_organisateur_avec_les_boutons_puis_il_accepte_depuis_le_telephone(c):
    h, ev, inv = _fete(c)
    _abonner(c, h, "tel")
    r = c.post(f"/api/fil/{_jeton(ev['id'], inv['code'])}/souvenirs", data={"photos": (_photo(), "a.png")},
               content_type="multipart/form-data")
    assert r.get_json()["attente"] is True
    assert len(c.envoyes) == 1
    _, m = c.envoyes[0]
    assert m["titre"] == "Photo à valider · Awa & Kofi" and "Mariam Koné" in m["corps"]
    assert m["url"] == f"/f/{ev['id']}/souvenirs"
    assert [a["action"] for a in m["actions"]] == ["accepter", "retirer"]
    # Le bouton, sans session (le service worker n'en a pas) :
    r = c.post("/api/push/action", json={"jeton": m["jeton"], "decision": "accepter"})
    assert r.status_code == 200 and r.get_json() == {"resultat": "fait"}
    assert c.get(f"/api/evenements/{ev['id']}/souvenirs", headers=h).get_json()["attente"] == 0
    # Une seconde fois : rien n'est défait ni refait.
    assert c.post("/api/push/action", json={"jeton": m["jeton"], "decision": "retirer"}).get_json() == {"resultat": "deja"}
    photos = c.get(f"/api/evenements/{ev['id']}/souvenirs", headers=h).get_json()["photos"]
    assert photos[0]["statut"] == "publie"


def test_une_photo_publiee_sans_validation_ne_previent_pas(c):
    h, ev, inv = _fete(c)
    _abonner(c, h, "tel")
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    c.post(f"/api/fil/{_jeton(ev['id'], inv['code'])}/souvenirs", data={"photos": (_photo(), "a.png")},
           content_type="multipart/form-data")
    assert c.envoyes == []


def test_une_publication_du_fil_a_valider_previent_avec_publier_retirer(c):
    h, ev, inv = _fete(c)
    _abonner(c, h, "tel")
    c.post(f"/api/fil/{_jeton(ev['id'], inv['code'])}/publications", data={"texte": "Quelle belle journée !"},
           content_type="multipart/form-data")
    _, m = c.envoyes[-1]
    assert m["titre"].startswith("Message à valider") and "Quelle belle journée" in m["corps"]
    assert m["actions"][0]["titre"] == "Publier"
    assert c.post("/api/push/action", json={"jeton": m["jeton"], "decision": "retirer"}).get_json() == {"resultat": "fait"}


def test_chaque_reponse_previent_oui_et_non_une_notification_chacune(c):
    h, ev, inv = _fete(c)
    _abonner(c, h, "tel")
    code = _signe(ev["id"], inv["code"])
    c.post(f"/api/rsvp/{ev['id']}/{code}", json={"reponse": "present"})
    c.post(f"/api/rsvp/{ev['id']}/{code}", json={"reponse": "absent"})
    c.post(f"/api/rsvp/{ev['id']}/{code}", json={"reponse": "absent"})
    titres = [m["titre"] for _, m in c.envoyes]
    assert titres == ["Mariam Koné sera là · Awa & Kofi"] + ["Mariam Koné ne pourra pas venir · Awa & Kofi"] * 2
    # Une notification PAR événement (décision de Christian) : trois étiquettes
    # distinctes, sinon le téléphone remplace la précédente au lieu de l'ajouter.
    assert len({m["tag"] for _, m in c.envoyes}) == 3
    assert all("jeton" not in m for _, m in c.envoyes), "aucun bouton d'action sur une réponse"


def test_les_co_organisateurs_et_tous_les_appareils_sont_prevenus_pas_les_autres(c, monkeypatch):
    import mailer
    monkeypatch.setattr(mailer, "get_mailer", lambda: type("M", (), {"envoyer": lambda *a, **k: None})())
    h, ev, inv = _fete(c)
    _abonner(c, h, "tel")
    _abonner(c, h, "ordi")
    eb, hb = _compte(c, "bea")
    _, hx = _compte(c, "etranger")
    _abonner(c, hb, "tel-bea")
    _abonner(c, hx, "tel-etranger")
    c.post(f"/api/evenements/{ev['id']}/coorganisateurs", headers=h, json={"courriel": eb})
    import coorganisation
    from db import get_session
    from models import CoOrganisateur
    jet = coorganisation.jeton(get_session().query(CoOrganisateur).filter_by(courriel=eb.lower()).one())
    assert c.post("/api/coorganisation/accepter", headers=hb, json={"jeton": jet}).status_code == 200
    c.post(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], inv['code'])}", json={"reponse": "present"})
    adresses = sorted(e.split("/")[-1].rsplit("-", 1)[0] for e, _ in c.envoyes)
    assert adresses == ["ordi", "tel", "tel-bea"]


def test_le_bouton_est_refuse_s_il_est_faux_expire_ou_si_l_acces_a_ete_retire(c, monkeypatch):
    import notifications
    h, ev, inv = _fete(c)
    _abonner(c, h, "tel")
    c.post(f"/api/fil/{_jeton(ev['id'], inv['code'])}/souvenirs", data={"photos": (_photo(), "a.png")},
           content_type="multipart/form-data")
    jeton = c.envoyes[-1][1]["jeton"]
    assert c.post("/api/push/action", json={"jeton": jeton + "x", "decision": "accepter"}).status_code == 403
    assert c.post("/api/push/action", json={"jeton": jeton, "decision": "detruire"}).status_code == 400
    # Un jeton pour un AUTRE compte, sans accès à cette fête :
    _, hx = _compte(c, "etranger")
    from db import get_session
    from models import Compte
    autre = get_session().query(Compte).order_by(Compte.cree_le.desc()).first()
    faux = notifications.jeton_action(ev["id"], autre.id, "photo", notifications.lire_jeton_action(jeton)["i"])
    assert c.post("/api/push/action", json={"jeton": faux, "decision": "accepter"}).status_code == 403
    # Expiré :
    monkeypatch.setattr(notifications, "DUREE_ACTION", -1)
    assert c.post("/api/push/action", json={"jeton": jeton, "decision": "accepter"}).status_code == 403
    assert c.get(f"/api/evenements/{ev['id']}/souvenirs", headers=h).get_json()["attente"] == 1


def test_le_jeton_d_une_fete_ne_decide_rien_dans_une_autre(c):
    import notifications
    h, ev, inv = _fete(c)
    h2, ev2, inv2 = _fete(c)
    _abonner(c, h2, "tel2")
    c.post(f"/api/fil/{_jeton(ev2['id'], inv2['code'])}/souvenirs", data={"photos": (_photo(), "a.png")},
           content_type="multipart/form-data")
    photo_ev2 = notifications.lire_jeton_action(c.envoyes[-1][1]["jeton"])["i"]
    # L'organisateur de la fête 1 fabrique (s'il le pouvait) un jeton visant la photo de la fête 2 :
    from db import get_session
    from models import Evenement
    compte1 = get_session().get(Evenement, ev["id"]).compte_id
    jeton = notifications.jeton_action(ev["id"], compte1, "photo", photo_ev2)
    assert c.post("/api/push/action", json={"jeton": jeton, "decision": "retirer"}).get_json() == {"resultat": "deja"}
    assert c.get(f"/api/evenements/{ev2['id']}/souvenirs", headers=h2).get_json()["attente"] == 1


def test_un_appareil_desabonne_chez_google_est_oublie(c, monkeypatch):
    import notifications
    h, ev, inv = _fete(c)
    _abonner(c, h, "tel")
    monkeypatch.setattr(notifications, "_envoyer_un", lambda a, m: 410)
    assert c.post("/api/push/essai", headers=h).get_json() == {"appareils": 1}
    assert c.post("/api/push/essai", headers=h).get_json() == {"appareils": 0}


def test_se_desabonner_et_une_panne_ne_casse_jamais_la_reponse_de_l_invite(c, monkeypatch):
    import notifications
    h, ev, inv = _fete(c)
    _abonner(c, h, "tel")
    def panne(a, m):
        raise RuntimeError("Google ne répond pas")
    monkeypatch.setattr(notifications, "_envoyer_un", panne)
    r = c.post(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], inv['code'])}", json={"reponse": "present"})
    assert r.status_code == 200
    endpoint = f"https://fcm.googleapis.com/fcm/send/tel-{_n[0]}"
    assert c.delete("/api/push/abonnements", headers=h, json={"endpoint": endpoint}).get_json() == {"retire": True}
    assert c.post("/api/push/essai", headers=h).get_json() == {"appareils": 0}


def test_un_signalement_du_fil_previent_une_fois_par_invite_sans_le_nommer(c):
    import fil
    h, ev, inv = _fete(c)
    autre = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Mensah", "prenom": "Kwame"}).get_json()
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    pub = c.post(f"/api/fil/{_jeton(ev['id'], inv['code'])}/publications", data={"texte": "Bonjour"},
                 content_type="multipart/form-data").get_json()
    _abonner(c, h, "tel")
    motif = sorted(fil.MOTIFS)[0]
    for _ in range(2):
        r = c.post(f"/api/fil/{_jeton(ev['id'], autre['code'])}/publications/{pub['id']}/signaler", json={"motif": motif})
        assert r.status_code == 200
    assert len(c.envoyes) == 1, "un invité qui insiste ne fait pas vibrer deux fois"
    _, m = c.envoyes[0]
    assert m["titre"] == "Une publication a été signalée · Awa & Kofi" and m["url"].endswith("/fil")
    assert "Kwame" not in m["titre"] + m["corps"] and "Mensah" not in m["titre"] + m["corps"]
    assert "jeton" not in m


def test_une_contribution_confirmee_previent_une_fois(c):
    from db import get_session
    from models import Compte
    email, h = _compte(c, "cagn")
    s = get_session()
    s.query(Compte).filter_by(email=email).one().cagnotte_confiance = True
    s.commit()
    ev = c.post("/api/evenements", headers=h, json={"nom_marie": "Awa", "nom_mariee": "Kofi"}).get_json()
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"cagnotte_active": True, "cagnotte_titre": "Lune de miel",
                                                            "cagnotte_objectif": 100000, "devise": "XOF"})
    _abonner(c, h, "tel")
    ref = c.post(f"/api/cagnotte/{ev['id']}/contribuer", json={"donateur": "Tonton", "montant": 5000}).get_json()["ref"]
    assert c.envoyes == [], "rien tant que le paiement n'est pas confirmé"
    c.post("/api/paiement/webhook", json={"transaction_id": ref})
    c.post("/api/paiement/webhook", json={"transaction_id": ref})
    assert [m["corps"] for _, m in c.envoyes] == ["Tonton : 5000 XOF."]
