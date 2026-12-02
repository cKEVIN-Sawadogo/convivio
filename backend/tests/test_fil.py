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
from tests.liens import jeton as _jeton, signe as _signe  # noqa: E402,F401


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
    return h, ev, _jeton(ev['id'], a['code']), _jeton(ev['id'], b['code'])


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
    # (L'ancienne galerie publique, qui aurait pu la lister, est retirée.)
    assert c.get(f"/api/galerie/{ev['id']}").status_code == 404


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


def test_avant_le_jour_j_pas_de_salon_de_table_ni_a_votre_table(c):
    """« La Place » : la table ne se dévoile qu'au jour J, salons compris."""
    h, ev, ja, jb = _fete(c)  # la fête est dans 30 jours
    t1, _ = _assis(c, h, ev)
    # En deux temps (2026-12-02) : écrite en une seule f-string imbriquée avec
    # les mêmes guillemets, cette ligne n'existait que pour Python 3.12+. Sous
    # Python 3.11 (CI, image Docker), tout le fichier refusait de se charger.
    second = c.get(f"/api/evenements/{ev['id']}/invites", headers=h).get_json()[1]["id"]
    c.post(f"/api/evenements/{ev['id']}/invites/{second}/table", headers=h, json={"table_id": t1})
    assert [x["cle"] for x in c.get(f"/api/fil/{ja}/salons").get_json()] == ["annonces", "tous"]
    assert c.get(f"/api/fil/{ja}/salons/table:{t1}").status_code == 404
    c.put(f"/api/fil/{jb}/profil", json={"dans_liste": True})
    assert all(x["ma_table"] is False for x in c.get(f"/api/fil/{ja}/invites").get_json())


def test_chaque_invite_voit_sa_table_et_pas_celle_des_autres(c):
    h, ev, ja, jb = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"date_ceremonie": date.today().isoformat()})  # le jour J
    t1, t2 = _assis(c, h, ev)
    assert [x["cle"] for x in c.get(f"/api/fil/{ja}/salons").get_json()] == ["annonces", "tous", f"table:{t1}"]
    assert c.post(f"/api/fil/{ja}/salons/table:{t1}", json={"texte": "On se retrouve au bar ?"}).status_code == 201
    # Kwame n'est pas à la table 1 : ni lire, ni écrire.
    assert c.get(f"/api/fil/{jb}/salons/table:{t1}").status_code == 404
    assert c.post(f"/api/fil/{jb}/salons/table:{t1}", json={"texte": "intrus"}).status_code == 404
    # Les hôtes voient toutes les tables.
    cles = [x["cle"] for x in c.get(f"/api/evenements/{ev['id']}/salons", headers=h).get_json()]
    assert f"table:{t1}" in cles and f"table:{t2}" in cles
    # Une fête datée d'aujourd'hui fausserait les comptes de la purge des
    # autres fichiers de test (base partagée dans une exécution) : on l'efface.
    c.delete(f"/api/evenements/{ev['id']}", headers=h)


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



def test_qui_vient_seulement_ceux_qui_l_ont_accepte(c):
    h, ev, ja, jb = _fete(c)
    assert c.get(f"/api/fil/{jb}/invites").get_json() == []  # non par défaut
    c.put(f"/api/fil/{ja}/profil", json={"dans_liste": True, "lien_hotes": "Cousine d'Awa", "ville": "Montréal"})
    l = c.get(f"/api/fil/{jb}/invites").get_json()
    assert [x["nom"] for x in l] == ["Mariam Koné"] and l[0]["lien_hotes"] == "Cousine d'Awa"
    assert set(l[0]) == {"id", "nom", "lien_hotes", "ville", "ma_table", "moi"}  # ni contact ni table
    p = c.get(f"/api/fil/{jb}/invites/{l[0]['id']}").get_json()
    assert p["nom"] == "Mariam Koné" and p["publications"] == 0
    # Celui qui ne s'y est pas mis n'a pas de profil visible.
    c.get(f"/api/fil/{jb}")
    autres = c.get(f"/api/fil/{ja}/invites").get_json()
    assert all(x["nom"] != "Kwame Mensah" for x in autres)


def test_quitter_le_fil_efface_ce_que_j_y_ai_mis_et_seulement_cela(c):
    h, ev, ja, jb = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    mien = c.post(f"/api/fil/{ja}/publications", data={"texte": "", "photos": (_photo(), "p.png")}, content_type="multipart/form-data").get_json()
    sien = c.post(f"/api/fil/{jb}/publications", data={"texte": "de Kwame"}).get_json()
    c.post(f"/api/fil/{ja}/publications/{sien['id']}/commentaires", json={"texte": "Bravo"})
    c.post(f"/api/fil/{ja}/salons/tous", json={"texte": "Coucou"})
    r = c.post(f"/api/fil/{ja}/quitter").get_json()
    assert r["publications_effacees"] == 1
    pubs = c.get(f"/api/fil/{jb}").get_json()["publications"]
    assert [p["id"] for p in pubs] == [sien["id"]] and pubs[0]["commentaires"] == 0
    assert c.get(f"/api/fil/{jb}/photo/{mien['photos'][0]['id']}").status_code == 404
    assert c.get(f"/api/fil/{jb}/salons/tous").get_json() == []
    # La photo elle-même est effacée, pas seulement cachée.
    from db import SessionLocal
    from models import Media
    db_ = SessionLocal()
    try:
        assert db_.get(Media, mien["photos"][0]["id"]) is None
    finally:
        SessionLocal.remove()


def test_profil_cache_illisible_par_les_autres(c):
    """Un invité qui n'a pas accepté « Qui vient » n'a pas de profil lisible."""
    from db import SessionLocal
    from models import ProfilFil
    _, ev, ja, jb = _fete(c)
    c.get(f"/api/fil/{ja}")
    s = SessionLocal()
    try:
        pid = s.query(ProfilFil).filter(ProfilFil.evenement_id == ev["id"]).first().id
    finally:
        SessionLocal.remove()
    assert c.get(f"/api/fil/{jb}/invites/{pid}").status_code == 404
    assert c.get(f"/api/fil/{ja}/invites/{pid}").status_code == 200  # soi-même, oui



def test_le_mur_ne_montre_que_le_publie(c):
    h, ev, ja, jb = _fete(c)
    attente = c.post(f"/api/fil/{ja}/publications", data={"texte": "pas encore", "photos": (_photo(), "a.png")}, content_type="multipart/form-data").get_json()
    ok = c.post(f"/api/fil/{jb}/publications", data={"texte": "Félicitations !", "photos": (_photo(), "b.png")}, content_type="multipart/form-data").get_json()
    c.post(f"/api/evenements/{ev['id']}/fil/publications/{ok['id']}/decision", headers=h, json={"decision": "publier"})
    m = c.get(f"/api/evenements/{ev['id']}/fil/mur", headers=h).get_json()
    assert [p["id"] for p in m["photos"]] == [ok["photos"][0]["id"]]
    assert m["dernier_mot"] == {"texte": "Félicitations !", "auteur": "Kwame Mensah"} and m["nb_photos"] == 1
    assert attente["photos"][0]["id"] not in str(m)
    assert c.get(f"/api/evenements/{ev['id']}/fil/mur").status_code in (401, 403)



def _admin(c):
    from db import get_session
    from models import Compte
    r = c.post("/api/auth/inscription", json={"email": "equipe-fil@exemple.ca", "mot_de_passe": "motdepasse123"})
    if r.status_code != 201 and r.status_code != 200:
        r = c.post("/api/auth/connexion", json={"email": "equipe-fil@exemple.ca", "mot_de_passe": "motdepasse123"})
    s = get_session()
    s.query(Compte).filter_by(email="equipe-fil@exemple.ca").one().role = "admin"
    s.commit()
    return {"Authorization": f"Bearer {r.get_json()['jeton']}"}


def _signalee(c):
    h, ev, ja, jb = _fete(c)
    c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"fil_validation": False})
    pub = c.post(f"/api/fil/{ja}/publications", data={"texte": "hum", "photos": (_photo(), "p.png")}, content_type="multipart/form-data").get_json()
    c.post(f"/api/fil/{jb}/publications/{pub['id']}/signaler", json={"motif": "moi_sans_accord"})
    return h, ev, ja, jb, pub


def test_les_hotes_confient_un_signalement_a_l_equipe(c):
    h, ev, ja, jb, pub = _signalee(c)
    adm = _admin(c)
    assert c.get("/api/admin/signalements", headers=adm).get_json() == [] or all(x["id"] != pub["id"] for x in c.get("/api/admin/signalements", headers=adm).get_json())
    m = c.post(f"/api/evenements/{ev['id']}/fil/publications/{pub['id']}/aide", headers=h).get_json()
    assert m["signalees"][0]["aide_demandee"] is True
    ouverts = c.get("/api/admin/signalements", headers=adm).get_json()
    assert pub["id"] in [x["id"] for x in ouverts]
    d = c.get(f"/api/admin/signalements/{pub['id']}", headers=adm).get_json()
    assert d["auteur"] == "Mariam Koné" and d["motifs"] == ["moi_sans_accord"]
    assert "Kwame" not in str(d)  # le signalant reste anonyme, même pour l'équipe
    # Une publication non signalée ne se confie pas.
    autre = c.post(f"/api/fil/{ja}/publications", data={"texte": "rien"}).get_json()
    assert c.post(f"/api/evenements/{ev['id']}/fil/publications/{autre['id']}/aide", headers=h).status_code == 400


def test_la_photo_nette_est_journalisee_et_reservee_a_l_equipe(c):
    from db import get_session
    from models import EntreeJournal
    h, ev, ja, jb, pub = _signalee(c)
    adm = _admin(c)
    c.post(f"/api/evenements/{ev['id']}/fil/publications/{pub['id']}/aide", headers=h)
    mid = pub["photos"][0]["id"]
    for hh in ({}, h):
        assert c.get(f"/api/admin/signalements/{pub['id']}/photo/{mid}", headers=hh).status_code in (401, 403, 404)
    # La photo d'une AUTRE publication (non confiée) ne passe pas par celle-ci.
    autre = c.post(f"/api/fil/{jb}/publications", data={"texte": "x", "photos": (_photo(), "q.png")}, content_type="multipart/form-data").get_json()
    assert c.get(f"/api/admin/signalements/{pub['id']}/photo/{autre['photos'][0]['id']}", headers=adm).status_code == 404
    r = c.get(f"/api/admin/signalements/{pub['id']}/photo/{mid}", headers=adm)
    assert r.status_code == 200 and r.headers["Cache-Control"] == "no-store"
    assert get_session().query(EntreeJournal).filter_by(action="signalement_photo_vue").count() >= 1


def test_retirer_et_suspendre_l_auteur(c):
    h, ev, ja, jb, pub = _signalee(c)
    adm = _admin(c)
    c.post(f"/api/evenements/{ev['id']}/fil/publications/{pub['id']}/aide", headers=h)
    d = c.post(f"/api/admin/signalements/{pub['id']}/decision", headers=adm, json={"decision": "suspendre"}).get_json()
    assert d["etat"] == "retiree" and d["auteur_suspendu"] is True and d["aide_decidee_le"]
    assert c.get(f"/api/fil/{jb}").get_json()["publications"] == []
    assert c.post(f"/api/fil/{ja}/publications", data={"texte": "encore"}).status_code == 403
    # Commenter une publication encore visible : refusé aussi (et pas masqué par un 404).
    visible = c.post(f"/api/fil/{jb}/publications", data={"texte": "bonjour"}).get_json()
    assert c.post(f"/api/fil/{ja}/publications/{visible['id']}/commentaires", json={"texte": "x"}).status_code == 403
    assert c.post(f"/api/fil/{jb}/publications/{visible['id']}/commentaires", json={"texte": "x"}).status_code == 201
    assert pub["id"] in [x["id"] for x in c.get("/api/admin/signalements?etat=traites", headers=adm).get_json()]
    assert pub["id"] not in [x["id"] for x in c.get("/api/admin/signalements", headers=adm).get_json()]


def test_garder_laisse_visible(c):
    h, ev, ja, jb, pub = _signalee(c)
    adm = _admin(c)
    c.post(f"/api/evenements/{ev['id']}/fil/publications/{pub['id']}/aide", headers=h)
    c.post(f"/api/admin/signalements/{pub['id']}/decision", headers=adm, json={"decision": "garder"})
    assert [p["id"] for p in c.get(f"/api/fil/{jb}").get_json()["publications"]] == [pub["id"]]
    assert c.post(f"/api/fil/{ja}/publications", data={"texte": "ok"}).status_code == 201
