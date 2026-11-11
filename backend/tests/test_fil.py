"""Refonte, phase 7·a (ADR-007) : le fil de la fête. Jamais public ; les
publications attendent les hôtes ; le signalant reste anonyme ; les photos
du fil n'apparaissent jamais dans la galerie publique."""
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


@pytest.fixture()
def c():
    app = create_app()
    app.testing = True
    with app.test_client() as client:
        yield client


def _photo():
    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGB", (64, 48), (200, 150, 60)).save(buf, format="PNG")
    buf.seek(0)
    return buf


_n = [0]


def _fete(c):
    _n[0] += 1
    r = c.post("/api/auth/inscription", json={"email": f"fil{_n[0]}@exemple.ca", "mot_de_passe": "motdepasse123"})
    h = {"Authorization": f"Bearer {r.get_json()['jeton']}"}
    ev = c.post("/api/evenements", headers=h, json={"type": "mariage", "nom_marie": "Awa", "nom_mariee": "Kofi",
                                                     "date_ceremonie": (date.today() + timedelta(days=30)).isoformat()}).get_json()
    a = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Koné", "prenom": "Mariam"}).get_json()
    b = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Mensah", "prenom": "Kwame"}).get_json()
    return h, ev, f"{ev['id']}-{a['code']}", f"{ev['id']}-{b['code']}"


def test_le_fil_ne_s_ouvre_qu_avec_un_lien_d_invite(c):
    _, ev, ja, _ = _fete(c)
    assert c.get(f"/api/fil/{ja}").status_code == 200
    assert c.get(f"/api/fil/{ev['id']}-FAUX").status_code == 404
    assert c.get(f"/api/fil/{ev['id']}").status_code == 404


def test_une_publication_attend_les_hotes_puis_parait(c):
    h, ev, ja, jb = _fete(c)
    r = c.post(f"/api/fil/{ja}/publications", data={"texte": "Quelle joie !"})
    assert r.status_code == 201 and r.get_json()["etat"] == "attente"
    pid = r.get_json()["id"]
    # L'auteur voit la sienne en attente ; les autres ne la voient pas.
    assert [p["id"] for p in c.get(f"/api/fil/{ja}").get_json()["publications"]] == [pid]
    assert c.get(f"/api/fil/{jb}").get_json()["publications"] == []
    m = c.get(f"/api/evenements/{ev['id']}/fil/moderation", headers=h).get_json()
    assert [p["id"] for p in m["attente"]] == [pid] and m["attente"][0]["auteur"] == "Mariam Koné"
    c.post(f"/api/evenements/{ev['id']}/fil/publications/{pid}/decision", headers=h, json={"decision": "publier", "confiance": True})
    assert [p["id"] for p in c.get(f"/api/fil/{jb}").get_json()["publications"]] == [pid]
    # Confiance : la suivante paraît tout de suite.
    r2 = c.post(f"/api/fil/{ja}/publications", data={"texte": "Encore !"}).get_json()
    assert r2["etat"] == "publiee"


def test_sans_validation_tout_parait_et_un_retrait_cache(c):
    h, ev, ja, jb = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    pid = c.post(f"/api/fil/{ja}/publications", data={"texte": "Bonjour"}).get_json()["id"]
    assert len(c.get(f"/api/fil/{jb}").get_json()["publications"]) == 1
    c.post(f"/api/evenements/{ev['id']}/fil/publications/{pid}/decision", headers=h, json={"decision": "retirer"})
    assert c.get(f"/api/fil/{jb}").get_json()["publications"] == []


def test_les_photos_du_fil_ne_sont_jamais_publiques(c):
    h, ev, ja, jb = _fete(c)
    r = c.post(f"/api/fil/{ja}/publications", data={"texte": "", "photos": (_photo(), "p.png")}, content_type="multipart/form-data")
    assert r.status_code == 201
    pub = r.get_json()
    mid = pub["photos"][0]["id"]
    # En attente : l'auteur la voit, un autre invité non.
    assert c.get(f"/api/fil/{ja}/photo/{mid}").status_code == 200
    assert c.get(f"/api/fil/{jb}/photo/{mid}").status_code == 404
    assert c.get(f"/api/evenements/{ev['id']}/fil/photo/{mid}", headers=h).status_code == 200
    c.post(f"/api/evenements/{ev['id']}/fil/publications/{pub['id']}/decision", headers=h, json={"decision": "publier"})
    assert c.get(f"/api/fil/{jb}/photo/{mid}").status_code == 200
    # La galerie publique ne la liste pas.
    assert c.get(f"/api/galerie/{ev['id']}").get_json()["photos"] == []


def test_aimer_commenter_et_signaler_anonymement(c):
    h, ev, ja, jb = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    pid = c.post(f"/api/fil/{ja}/publications", data={"texte": "Photo de groupe"}).get_json()["id"]
    assert c.post(f"/api/fil/{jb}/publications/{pid}/aime").get_json() == {"aime": True}
    assert c.post(f"/api/fil/{jb}/publications/{pid}/aime").get_json() == {"aime": False}
    c.post(f"/api/fil/{jb}/publications/{pid}/aime")
    com = c.post(f"/api/fil/{jb}/publications/{pid}/commentaires", json={"texte": "Superbe"}).get_json()
    assert com[0]["auteur"] == "Kwame Mensah" and com[0]["texte"] == "Superbe"
    vue = c.get(f"/api/fil/{ja}").get_json()["publications"][0]
    assert vue["aime"] == 1 and vue["commentaires"] == 1 and vue["de_moi"] is True
    # Signaler : on ne signale pas sa propre publication ; deux fois = une.
    assert c.post(f"/api/fil/{ja}/publications/{pid}/signaler", json={"motif": "autre"}).status_code == 400
    assert c.post(f"/api/fil/{jb}/publications/{pid}/signaler", json={"motif": "inapproprie"}).status_code == 200
    # Signaler une seconde fois répond calmement (pas d'erreur) et ne compte pas.
    assert c.post(f"/api/fil/{jb}/publications/{pid}/signaler", json={"motif": "inapproprie"}).status_code == 200
    m = c.get(f"/api/evenements/{ev['id']}/fil/moderation", headers=h).get_json()
    assert m["signalees"][0]["signalements"] == 1
    assert "Kwame" not in str(m["signalees"])  # le signalant reste anonyme
    c.post(f"/api/evenements/{ev['id']}/fil/publications/{pid}/decision", headers=h, json={"decision": "garder"})
    assert c.get(f"/api/evenements/{ev['id']}/fil/moderation", headers=h).get_json()["signalees"] == []


def test_la_moderation_appartient_aux_hotes_de_la_fete(c):
    h, ev, ja, _ = _fete(c)
    pid = c.post(f"/api/fil/{ja}/publications", data={"texte": "x"}).get_json()["id"]
    autre = c.post("/api/auth/inscription", json={"email": "fil-intrus@exemple.ca", "mot_de_passe": "motdepasse123"}).get_json()["jeton"]
    ha = {"Authorization": f"Bearer {autre}"}
    assert c.get(f"/api/evenements/{ev['id']}/fil/moderation", headers=ha).status_code in (403, 404)
    assert c.post(f"/api/evenements/{ev['id']}/fil/publications/{pid}/decision", headers=ha, json={"decision": "publier"}).status_code in (403, 404)


def test_publication_vide_refusee_et_suppression_par_l_auteur_seulement(c):
    h, ev, ja, jb = _fete(c)
    assert c.post(f"/api/fil/{ja}/publications", data={"texte": "  "}).status_code == 400
    pid = c.post(f"/api/fil/{ja}/publications", data={"texte": "à moi"}).get_json()["id"]
    assert c.delete(f"/api/fil/{jb}/publications/{pid}").status_code == 404
    assert c.delete(f"/api/fil/{ja}/publications/{pid}").status_code == 200
    assert c.get(f"/api/fil/{ja}").get_json()["publications"] == []


def test_l_annonce_des_hotes_est_publiee_et_epinglee_en_tete(c):
    h, ev, ja, jb = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    c.post(f"/api/fil/{ja}/publications", data={"texte": "Avant"})
    a1 = c.post(f"/api/evenements/{ev['id']}/fil/annonces", headers=h, json={"texte": "Le dîner est servi à 20 h"}).get_json()
    c.post(f"/api/fil/{ja}/publications", data={"texte": "Après"})
    pubs = c.get(f"/api/fil/{jb}").get_json()["publications"]
    assert pubs[0]["id"] == a1["id"] and pubs[0]["epinglee"] and pubs[0]["auteur"] == "Awa & Kofi"
    a2 = c.post(f"/api/evenements/{ev['id']}/fil/annonces", headers=h, json={"texte": "La piste est ouverte"}).get_json()
    pubs = c.get(f"/api/fil/{jb}").get_json()["publications"]
    assert [p["id"] for p in pubs if p["epinglee"]] == [a2["id"]]
    assert c.post(f"/api/evenements/{ev['id']}/fil/annonces", headers=h, json={"texte": " "}).status_code == 400
    assert c.post(f"/api/evenements/{ev['id']}/fil/annonces", json={"texte": "x"}).status_code in (401, 403)


def test_les_dates_du_fil_portent_leur_fuseau(c):
    """Sans fuseau, le navigateur lit l'heure comme locale : « dans 5 heures »."""
    _, ev, ja, _ = _fete(c)
    c.post(f"/api/fil/{ja}/publications", data={"texte": "x"})
    quand = c.get(f"/api/fil/{ja}").get_json()["publications"][0]["cree_le"]
    assert quand.endswith("+00:00")



def _assis(c, h, ev):
    """Deux tables : Mariam à la table 1, Kwame à la table 2."""
    c.post(f"/api/evenements/{ev['id']}/tables/lot", headers=h, json={"nombre": 2, "capacite": 8})
    d = c.get(f"/api/evenements/{ev['id']}/tables", headers=h).get_json()
    t1, t2 = d["tables"][0]["id"], d["tables"][1]["id"]
    invs = {i["prenom"]: i["id"] for i in c.get(f"/api/evenements/{ev['id']}/invites", headers=h).get_json()}
    c.post(f"/api/evenements/{ev['id']}/invites/{invs['Mariam']}/table", headers=h, json={"table_id": t1})
    c.post(f"/api/evenements/{ev['id']}/invites/{invs['Kwame']}/table", headers=h, json={"table_id": t2})
    return t1, t2


def test_chaque_invite_voit_sa_table_et_pas_celle_des_autres(c):
    h, ev, ja, jb = _fete(c)
    t1, t2 = _assis(c, h, ev)
    assert [x["cle"] for x in c.get(f"/api/fil/{ja}/salons").get_json()] == ["annonces", "tous", f"table:{t1}"]
    assert c.post(f"/api/fil/{ja}/salons/table:{t1}", json={"texte": "On se retrouve au bar ?"}).status_code == 201
    # Kwame n'est pas à la table 1 : ni lire, ni écrire.
    assert c.get(f"/api/fil/{jb}/salons/table:{t1}").status_code == 404
    assert c.post(f"/api/fil/{jb}/salons/table:{t1}", json={"texte": "intrus"}).status_code == 404
    # Les hôtes voient toutes les tables.
    cles = [x["cle"] for x in c.get(f"/api/evenements/{ev['id']}/salons", headers=h).get_json()]
    assert f"table:{t1}" in cles and f"table:{t2}" in cles


def test_les_annonces_sont_reservees_aux_hotes(c):
    h, ev, ja, _ = _fete(c)
    assert c.post(f"/api/fil/{ja}/salons/annonces", json={"texte": "moi aussi"}).status_code == 403
    assert c.post(f"/api/evenements/{ev['id']}/salons/annonces", headers=h, json={"texte": "Le dîner est servi"}).status_code == 201
    m = c.get(f"/api/fil/{ja}/salons/annonces").get_json()
    assert m[0]["texte"] == "Le dîner est servi" and m[0]["par_hotes"] and m[0]["auteur"] == "Awa & Kofi"


def test_tous_les_invites_et_le_retrait_par_les_hotes(c):
    h, ev, ja, jb = _fete(c)
    c.post(f"/api/fil/{ja}/salons/tous", json={"texte": "Quelqu'un a un chargeur ?"})
    m = c.get(f"/api/fil/{jb}/salons/tous").get_json()
    assert m[0]["auteur"] == "Mariam Koné" and m[0]["de_moi"] is False
    assert c.get(f"/api/fil/{ja}/salons/tous").get_json()[0]["de_moi"] is True
    assert c.post(f"/api/fil/{ja}/salons/tous", json={"texte": "  "}).status_code == 400
    c.delete(f"/api/evenements/{ev['id']}/salons/messages/{m[0]['id']}", headers=h)
    assert c.get(f"/api/fil/{jb}/salons/tous").get_json() == []
    assert c.get(f"/api/fil/{ja}/salons/table:inconnue").status_code == 404


def test_les_salons_des_hotes_demandent_la_session_des_hotes(c):
    h, ev, _, _ = _fete(c)
    autre = c.post("/api/auth/inscription", json={"email": "salons-intrus@exemple.ca", "mot_de_passe": "motdepasse123"}).get_json()["jeton"]
    for hh in ({}, {"Authorization": f"Bearer {autre}"}):
        assert c.get(f"/api/evenements/{ev['id']}/salons", headers=hh).status_code in (401, 403, 404)
        assert c.post(f"/api/evenements/{ev['id']}/salons/annonces", headers=hh, json={"texte": "x"}).status_code in (401, 403, 404)
