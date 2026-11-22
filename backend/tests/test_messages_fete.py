"""
Les messages de la fête (ADR-006, lot 6·d — messages_fete.py).

Ce que ces tests protègent
---------------------------
  - les quatre modèles existent dès la première ouverture, dans la langue de
    la FÊTE, et une seconde ouverture n'en crée pas d'autres ;
  - chaque invité reçoit SON prénom et SON lien ; la date limite et la date
    s'écrivent en toutes lettres ; un champ que la fête ne renseigne pas est
    signalé (l'invité lirait une phrase trouée) ;
  - les destinataires suivent la cible (sans réponse, présents, groupe…) ;
  - un envoi est noté une fois par invité ; envoyer « Les invitations » remplit
    aussi la colonne « Envoyée par » ;
  - le rappel du jour remonte au tableau de bord, et disparaît quand tout est
    envoyé ;
  - les modèles ne se suppriment pas ; un autre compte ne touche à rien ;
  - la purge RGPD efface les envois avec les invités.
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
import messages_fete                # noqa: E402
from tests.liens import jeton as _jeton, signe as _signe  # noqa: E402,F401

MDP = "un-mot-de-passe-solide"


@pytest.fixture()
def client():
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def _compte(client):
    email = f"msg-{uuid.uuid4().hex[:8]}@example.com"
    j = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": MDP}).get_json()["jeton"]
    return {"Authorization": f"Bearer {j}"}


def _fete(client, h, langue="fr"):
    eid = client.post("/api/evenements", headers=h, json={
        "titre": "Noces", "langue": langue, "date_ceremonie": "2027-06-12"}).get_json()["id"]
    for k, (prenom, cote, tel) in enumerate([("Mariam", "Amis", "+1514"), ("Kwame", "Famille", "+1515"),
                                             ("Nadia", "Amis", "")]):
        client.post(f"/api/evenements/{eid}/invites", headers=h,
                    json={"nom": "N", "prenom": prenom, "code": f"C{k}", "cote": cote, "telephone": tel})
    client.post(f"/api/rsvp/{eid}/{_signe(eid, 'C0')}", json={"reponse": "present"})
    return eid


def _par_cle(client, h, eid):
    return {m["cle"]: m for m in client.get(f"/api/evenements/{eid}/messages", headers=h).get_json()["messages"]}


def test_quatre_modeles_dans_la_langue_de_la_fete(client):
    h = _compte(client)
    eid = _fete(client, h, langue="en")
    m = _par_cle(client, h, eid)
    assert list(m) == ["invitation", "relance", "veille", "merci"]
    assert m["relance"]["titre"] == "Reminder before the deadline"
    assert len(_par_cle(client, h, eid)) == 4           # pas de doublons à la réouverture
    assert m["relance"]["destinataires"] == 2           # Kwame et Nadia n'ont pas répondu
    assert m["relance"]["sans_contact"] == 1
    assert m["relance"]["champs_vides"] == ["date_limite"]


def test_chaque_invite_recoit_son_prenom_et_son_lien(client):
    h = _compte(client)
    eid = _fete(client, h)
    client.patch(f"/api/evenements/{eid}", headers=h, json={"date_limite_reponse": "2027-05-01"})
    rel = _par_cle(client, h, eid)["relance"]
    assert rel["champs_vides"] == []
    d = client.get(f"/api/evenements/{eid}/messages/{rel['id']}/destinataires", headers=h).get_json()
    kwame = next(x for x in d if x["nom"].startswith("Kwame"))
    assert "Bonjour Kwame" in kwame["texte"] and f"/i/{eid}-C1" in kwame["texte"]
    assert "1er mai 2027" in kwame["texte"] and "{" not in kwame["texte"]
    assert client.patch(f"/api/evenements/{eid}", headers=h,
                        json={"date_limite_reponse": "01/05/2027"}).status_code == 400


def test_cible_par_groupe_et_par_reponse():
    invs = [N(id="1", nom="A", prenom="", cote="Amis", rsvp_reponse="present", statut="confirme", envoyee_par="sms"),
            N(id="2", nom="B", prenom="", cote="Famille", rsvp_reponse="", statut="genere", envoyee_par=""),
            N(id="3", nom="C", prenom="", cote="Amis", rsvp_reponse="", statut="arrive", envoyee_par="sms")]
    ids = lambda c: [i.id for i in messages_fete.destinataires(invs, c)]  # noqa: E731
    assert ids({"reponses": "sans_reponse", "groupes": ["Amis"]}) == ["3"]
    assert ids({"reponses": "presents", "groupes": []}) == ["1", "3"]
    assert ids({"reponses": "arrives", "groupes": []}) == ["3"]
    assert ids({"reponses": "pas_envoyee", "groupes": []}) == ["2"]
    assert messages_fete.cible_valide({"reponses": "pirate"}) is None


def test_envoi_note_une_fois_et_remplit_envoyee_par(client):
    h = _compte(client)
    eid = _fete(client, h)
    inv = _par_cle(client, h, eid)["invitation"]
    d = client.get(f"/api/evenements/{eid}/messages/{inv['id']}/destinataires", headers=h).get_json()
    cible = d[0]["invite_id"]
    for canal in ("whatsapp", "sms"):
        assert client.post(f"/api/evenements/{eid}/messages/{inv['id']}/envoi", headers=h,
                           json={"invite_id": cible, "canal": canal}).status_code == 200
    m = _par_cle(client, h, eid)["invitation"]
    assert m["envoyes"] == 0                             # n'est plus « pas encore envoyée »
    invites = client.get(f"/api/evenements/{eid}/invites", headers=h).get_json()
    assert next(i for i in invites if i["id"] == cible)["envoyee_par"] == "sms"
    rel = _par_cle(client, h, eid)["relance"]
    client.post(f"/api/evenements/{eid}/messages/{rel['id']}/envoi", headers=h,
                json={"invite_id": cible, "canal": "whatsapp"})
    client.post(f"/api/evenements/{eid}/messages/{rel['id']}/envoi", headers=h,
                json={"invite_id": cible, "canal": "whatsapp"})
    assert _par_cle(client, h, eid)["relance"]["envoyes"] == 1


def test_rappel_du_jour_au_tableau_de_bord(client):
    h = _compte(client)
    eid = _fete(client, h)
    rel = _par_cle(client, h, eid)["relance"]
    hier = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
    client.patch(f"/api/evenements/{eid}/messages/{rel['id']}", headers=h, json={"rappel_le": hier})
    faire = client.get(f"/api/evenements/{eid}/tableau-de-bord", headers=h).get_json()["a_faire"]
    tache = next(t for t in faire if t["cle"] == "message")
    assert tache["n"] == 2 and tache["titre"] == rel["titre"]
    for x in client.get(f"/api/evenements/{eid}/messages/{rel['id']}/destinataires", headers=h).get_json():
        client.post(f"/api/evenements/{eid}/messages/{rel['id']}/envoi", headers=h,
                    json={"invite_id": x["invite_id"], "canal": "papier"})
    faire = client.get(f"/api/evenements/{eid}/tableau-de-bord", headers=h).get_json()["a_faire"]
    assert not any(t["cle"] == "message" for t in faire)


def test_modeles_insupprimables_et_isolation(client):
    h = _compte(client)
    eid = _fete(client, h)
    m = _par_cle(client, h, eid)
    assert client.delete(f"/api/evenements/{eid}/messages/{m['relance']['id']}", headers=h).status_code == 400
    libre = client.post(f"/api/evenements/{eid}/messages", headers=h, json={"titre": "Covoiturage"}).get_json()["id"]
    autre = _compte(client)
    for methode, chemin, corps in [
        ("get", f"/api/evenements/{eid}/messages", None),
        ("patch", f"/api/evenements/{eid}/messages/{libre}", {"texte": "x"}),
        ("delete", f"/api/evenements/{eid}/messages/{libre}", None),
        ("get", f"/api/evenements/{eid}/messages/{libre}/destinataires", None),
        ("post", f"/api/evenements/{eid}/messages/{libre}/envoi", {"invite_id": "x", "canal": "sms"}),
    ]:
        kw = {"headers": autre}
        if corps is not None:
            kw["json"] = corps
        assert getattr(client, methode)(chemin, **kw).status_code in (403, 404)
    assert client.delete(f"/api/evenements/{eid}/messages/{libre}", headers=h).status_code == 200
    assert client.patch(f"/api/evenements/{eid}/messages/{m['veille']['id']}", headers=h,
                        json={"cible": {"reponses": "n'importe"}}).status_code == 400


def test_la_purge_efface_les_envois():
    import purge_rgpd
    src = open(purge_rgpd.__file__, encoding="utf-8").read()
    i_envois = src.index("s.query(EnvoiMessage)")
    i_invites = src.index("s.query(Invite).filter(Invite.evenement_id == ev.id).delete()")
    assert i_envois < i_invites


def test_rappels_suggeres_et_invites_prevus(client):
    h = _compte(client)
    eid = _fete(client, h)
    client.patch(f"/api/evenements/{eid}", headers=h, json={"date_limite_reponse": "2027-05-01",
                                                            "invites_prevus": "200"})
    r = client.get(f"/api/evenements/{eid}/messages", headers=h).get_json()["rappels_suggeres"]
    assert r == {"relance": "2027-04-16", "veille": "2027-06-11", "merci": "2027-06-13"}
    assert client.get(f"/api/evenements/{eid}", headers=h).get_json()["invites_prevus"] == 200
    assert client.patch(f"/api/evenements/{eid}", headers=h, json={"invites_prevus": "beaucoup"}).status_code == 400
    # Une date passée n'est jamais proposée.
    ev = N(date_limite_reponse="", date_ceremonie="2000-01-10")
    assert messages_fete.rappels_suggeres(ev) == {"relance": "", "veille": "", "merci": ""}
