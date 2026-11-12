"""Refonte, phase 9·a (ADR-007, décision 16) : les artisans et leur
vérification. Les preuves sont chiffrées, jamais publiques, lues par
l'administration seulement (journalisé), supprimables en tout temps ; seule
une fiche vérifiée paraît dans l'annuaire."""
import io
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

PIECE = b"%PDF-1.4 piece d'identite factice"


@pytest.fixture()
def c():
    app = create_app()
    app.testing = True
    with app.test_client() as client:
        yield client


_n = [0]


def _compte(c, admin=False):
    _n[0] += 1
    email = f"art{_n[0]}@exemple.ca"
    r = c.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "motdepasse123"})
    if admin:
        from db import get_session
        from models import Compte
        s = get_session()
        s.query(Compte).filter_by(email=email).one().role = "admin"
        s.commit()
    return {"Authorization": f"Bearer {r.get_json()['jeton']}"}


def _artisan(c, h):
    r = c.post("/api/artisan/moi", headers=h, json={"nom": "Studio Lumière d'Ébène", "metier": "photographe", "ville": "Montréal"})
    assert r.status_code == 201
    return r.get_json()["artisan"]


def _soumettre(c, h, **kw):
    data = {"consentement": "oui", "nom_legal": "Fatou Diallo", "telephone": "+15145550101", "adresse": "1 rue X",
            "type_piece": "passeport", "fichier": (io.BytesIO(PIECE), "passeport.pdf", "application/pdf")}
    data.update(kw)
    return c.post("/api/artisan/moi/verification", headers=h, data=data, content_type="multipart/form-data")


def test_le_chemin_brouillon_verification_annuaire(c):
    h, adm = _compte(c), _compte(c, admin=True)
    a = _artisan(c, h)
    assert a["etat"] == "brouillon" and a["slug"] == "studio-lumiere-d-ebene"
    assert c.get("/api/artisans").get_json() == []
    assert _soumettre(c, h).get_json()["artisan"]["etat"] == "a_verifier"
    assert c.get(f"/api/artisans/{a['slug']}").status_code == 404  # pas encore vérifié
    liste = c.get("/api/admin/artisans", headers=adm).get_json()
    assert [x["slug"] for x in liste] == [a["slug"]]
    c.post(f"/api/admin/artisans/{a['id']}/decision", headers=adm, json={"decision": "verifier"})
    assert [x["nom"] for x in c.get("/api/artisans?metier=photographe&ville=montr").get_json()] == ["Studio Lumière d'Ébène"]
    fiche = c.get(f"/api/artisans/{a['slug']}").get_json()
    assert "etat" not in fiche and "id" not in fiche  # la fiche publique ne dit rien de la vérification


def test_la_piece_est_chiffree_et_lue_seulement_par_l_administration(c):
    from db import get_session
    from models import PieceArtisan
    import storage
    h, adm, autre = _compte(c), _compte(c, admin=True), _compte(c)
    a = _artisan(c, h)
    _soumettre(c, h)
    s = get_session()
    p = s.query(PieceArtisan).filter_by(artisan_id=a["id"]).one()
    brut = storage.get_storage().read(p.fichier_cle)
    assert PIECE not in brut and b"Fatou" not in p.renseignements.encode()  # chiffré au repos
    # Ni l'artisan, ni un autre compte, ni personne sans session ne lit la pièce.
    for hh in (h, autre, {}):
        assert c.get(f"/api/admin/artisans/{a['id']}/pieces/{p.id}", headers=hh).status_code in (401, 403, 404)
        assert c.get(f"/api/admin/artisans/{a['id']}", headers=hh).status_code in (401, 403, 404)
    r = c.get(f"/api/admin/artisans/{a['id']}/pieces/{p.id}", headers=adm)
    assert r.status_code == 200 and r.data == PIECE and r.headers["Cache-Control"] == "no-store"
    d = c.get(f"/api/admin/artisans/{a['id']}", headers=adm).get_json()
    assert d["pieces"][0]["renseignements"]["nom_legal"] == "Fatou Diallo"
    # Ce que l'artisan voit de ses pièces : le type et la date, rien d'autre.
    moi = c.get("/api/artisan/moi", headers=h).get_json()
    assert set(moi["pieces"][0]) == {"id", "type", "cree_le"}


def test_l_artisan_supprime_ses_pieces_en_tout_temps(c):
    from db import get_session
    from models import PieceArtisan
    import storage
    h = _compte(c)
    a = _artisan(c, h)
    _soumettre(c, h)
    cle = get_session().query(PieceArtisan).filter_by(artisan_id=a["id"]).one().fichier_cle
    r = c.delete("/api/artisan/moi/pieces", headers=h).get_json()
    assert r["supprimees"] == 1 and r["artisan"]["etat"] == "brouillon"
    assert get_session().query(PieceArtisan).filter_by(artisan_id=a["id"]).count() == 0
    assert storage.get_storage().read(cle) is None


def test_formulaire_incomplet_refuse(c):
    h = _compte(c)
    _artisan(c, h)
    assert _soumettre(c, h, consentement="").status_code == 400
    assert _soumettre(c, h, nom_legal="").status_code == 400
    assert _soumettre(c, h, type_piece="carte_de_fidelite").status_code == 400
    assert _soumettre(c, h, fichier=(io.BytesIO(b"x"), "a.exe", "application/x-msdownload")).status_code == 400
    assert _soumettre(c, h, type_piece="page_officielle", page_url="pas une adresse").status_code == 400
    r = _soumettre(c, h, type_piece="page_officielle", page_url="https://www.studio-ebene.ca")
    assert r.status_code == 200
    assert _soumettre(c, h).status_code == 409  # déjà en vérification


def test_precisions_et_refus_disent_pourquoi_et_sont_journalises(c):
    from db import get_session
    from models import EntreeJournal
    h, adm = _compte(c), _compte(c, admin=True)
    a = _artisan(c, h)
    _soumettre(c, h)
    assert c.post(f"/api/admin/artisans/{a['id']}/decision", headers=adm, json={"decision": "precisions"}).status_code == 400
    r = c.post(f"/api/admin/artisans/{a['id']}/decision", headers=adm, json={"decision": "precisions", "motif": "Pièce illisible"})
    assert r.get_json()["artisan"]["etat"] == "precisions"
    assert c.get("/api/artisan/moi", headers=h).get_json()["artisan"]["motif"] == "Pièce illisible"
    actions = [e.action for e in get_session().query(EntreeJournal).all()]
    assert "artisan_soumis" in actions and "artisan_precisions" in actions
    # Il peut renvoyer après des précisions.
    assert _soumettre(c, h).status_code == 200
    assert c.post(f"/api/admin/artisans/{a['id']}/decision", headers=h, json={"decision": "verifier"}).status_code in (403, 404)


def test_supprimer_le_compte_emporte_les_pieces(c):
    from db import get_session
    from models import PieceArtisan
    import storage
    h = _compte(c)
    a = _artisan(c, h)
    _soumettre(c, h)
    cle = get_session().query(PieceArtisan).filter_by(artisan_id=a["id"]).one().fichier_cle
    assert c.delete("/api/compte", headers=h, json={"mot_de_passe": "motdepasse123"}).status_code == 200
    assert storage.get_storage().read(cle) is None


def test_l_artisan_recoit_un_courriel_a_chaque_decision(c, monkeypatch):
    import mailer
    partis = []

    class Faux:
        def envoyer(self, a, sujet, corps, html=None):
            partis.append((a, sujet, corps))

    monkeypatch.setattr(mailer, "get_mailer", lambda: Faux())
    h, adm = _compte(c), _compte(c, admin=True)
    a = _artisan(c, h)
    _soumettre(c, h)
    c.post(f"/api/admin/artisans/{a['id']}/decision", headers=adm, json={"decision": "precisions", "motif": "Pièce illisible"})
    assert partis[-1][1] == "Convivio : nous avons besoin de précisions" and "Pièce illisible" in partis[-1][2]
    _soumettre(c, h)
    c.post(f"/api/admin/artisans/{a['id']}/decision", headers=adm, json={"decision": "verifier"})
    assert partis[-1][1] == "Convivio : votre fiche est vérifiée"


def test_les_dates_des_artisans_portent_leur_fuseau(c):
    h, adm = _compte(c), _compte(c, admin=True)
    a = _artisan(c, h)
    _soumettre(c, h)
    assert c.get(f"/api/admin/artisans/{a['id']}", headers=adm).get_json()["artisan"]["consentement_le"].endswith("+00:00")



def _fete(c, h):
    from datetime import date, timedelta
    ev = c.post("/api/evenements", headers=h, json={"type": "mariage", "nom_marie": "Awa", "nom_mariee": "Kofi",
                                                     "date_ceremonie": (date.today() + timedelta(days=90)).isoformat(),
                                                     "lieu_ceremonie": "Les Jardins"}).get_json()
    c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Koné", "prenom": "Mariam", "telephone": "+15145550101"})
    return ev


def _verifie(c):
    h, adm = _compte(c), _compte(c, admin=True)
    a = _artisan(c, h)
    _soumettre(c, h)
    c.post(f"/api/admin/artisans/{a['id']}/decision", headers=adm, json={"decision": "verifier"})
    return h, a


def test_une_demande_arrive_preparee_sans_contact_ni_liste(c, monkeypatch):
    import mailer
    partis = []

    class Faux:
        def envoyer(self, a, sujet, corps, html=None):
            partis.append((a, sujet, corps))

    monkeypatch.setattr(mailer, "get_mailer", lambda: Faux())
    ha, a = _verifie(c)
    hh = _compte(c)
    ev = _fete(c, hh)
    r = c.post(f"/api/artisans/{a['slug']}/demande", headers=hh, json={"evenement_id": ev["id"], "besoin": "Reportage de la journée"})
    assert r.status_code == 201
    vue = c.get("/api/artisan/demandes", headers=ha).get_json()[0]
    assert vue["fete"]["date"] == ev["date_ceremonie"] and vue["fete"]["lieu"] == "Les Jardins" and vue["fete"]["places"] == 1
    assert "Mariam" not in str(vue) and "5145550101" not in str(vue) and "@" not in str(vue)  # ni liste ni contact
    assert "@" not in str(c.get(f"/api/evenements/{ev['id']}/artisans", headers=hh).get_json())
    # L'artisan est prévenu ; le courriel de l'hôte n'apparaît pas dans le message.
    assert partis and partis[-1][1] == "Convivio : une nouvelle demande"
    # Une seule demande ouverte par artisan et par fête.
    assert c.post(f"/api/artisans/{a['slug']}/demande", headers=hh, json={"evenement_id": ev["id"], "besoin": "x"}).status_code == 409


def test_on_ne_demande_que_pour_sa_fete_et_qu_a_un_artisan_verifie(c):
    ha, a = _verifie(c)
    hh, intrus = _compte(c), _compte(c)
    ev = _fete(c, hh)
    assert c.post(f"/api/artisans/{a['slug']}/demande", headers=intrus, json={"evenement_id": ev["id"], "besoin": "x"}).status_code == 404
    assert c.post(f"/api/artisans/{a['slug']}/demande", headers=hh, json={"evenement_id": ev["id"], "besoin": " "}).status_code == 400
    hb = _compte(c)
    b = _artisan(c, hb)  # brouillon, pas vérifié
    assert c.post(f"/api/artisans/{b['slug']}/demande", headers=hh, json={"evenement_id": ev["id"], "besoin": "x"}).status_code == 404
    assert c.post(f"/api/artisans/{a['slug']}/demande", json={"evenement_id": ev["id"], "besoin": "x"}).status_code in (401, 403)


def test_repondre_et_converser_entre_eux_seulement(c):
    ha, a = _verifie(c)
    hh, intrus = _compte(c), _compte(c)
    ev = _fete(c, hh)
    did = c.post(f"/api/artisans/{a['slug']}/demande", headers=hh, json={"evenement_id": ev["id"], "besoin": "Reportage"}).get_json()["id"]
    r = c.post(f"/api/artisan/demandes/{did}/reponse", headers=ha, json={"disponible": True, "texte": "Avec plaisir !"}).get_json()
    assert r["etat"] == "disponible" and r["messages"][0]["de"] == "artisan"
    assert c.post(f"/api/artisan/demandes/{did}/reponse", headers=hh, json={"disponible": True}).status_code == 404  # l'hôte ne répond pas à sa place
    c.post(f"/api/demandes/{did}/messages", headers=hh, json={"texte": "Quel est votre tarif ?"})
    msgs = c.get(f"/api/evenements/{ev['id']}/artisans", headers=hh).get_json()[0]["messages"]
    assert [(m["de"], m["de_moi"]) for m in msgs] == [("artisan", False), ("hote", True)]
    assert c.post(f"/api/demandes/{did}/messages", headers=intrus, json={"texte": "coucou"}).status_code == 404
    c.post(f"/api/demandes/{did}/clore", headers=hh)
    assert c.post(f"/api/demandes/{did}/messages", headers=ha, json={"texte": "?"}).status_code == 409


def test_les_gestes_de_l_administration_sont_au_journal_de_l_artisan(c):
    """Défaut corrigé le 2026-11-12 (phase 10·c) : la lecture d'une pièce et
    la décision notaient l'ADMIN comme compte concerné ; le support ne les
    voyait pas dans le journal de l'artisan."""
    from db import get_session
    from models import EntreeJournal, PieceArtisan
    h, adm = _compte(c), _compte(c, admin=True)
    a = _artisan(c, h)
    _soumettre(c, h)
    s = get_session()
    p = s.query(PieceArtisan).filter_by(artisan_id=a["id"]).one()
    c.get(f"/api/admin/artisans/{a['id']}/pieces/{p.id}", headers=adm)
    c.post(f"/api/admin/artisans/{a['id']}/decision", headers=adm, json={"decision": "verifier"})
    cid, aid = c.get("/api/compte", headers=h).get_json()["id"], c.get("/api/compte", headers=adm).get_json()["id"]
    for action in ("artisan_piece_lue", "artisan_verifie"):
        l = s.query(EntreeJournal).filter_by(action=action, compte_id=cid).one()
        assert l.acteur_id == aid
