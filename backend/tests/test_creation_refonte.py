"""Refonte, phase 3 (ADR-007) : genres de fête, moments de la journée et « qui
est convié à quoi », Mes fêtes, courriel de l'invité."""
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
import genres  # noqa: E402
import moments  # noqa: E402


@pytest.fixture()
def c():
    app = create_app()
    app.testing = True
    with app.test_client() as client:
        yield client


def _compte(c, email):
    r = c.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "motdepasse123"})
    return {"Authorization": f"Bearer {r.get_json()['jeton']}"}


def _fete(c, h, **kw):
    corps = {"type": "mariage", "nom_marie": "Awa", "nom_mariee": "Kofi", "date_ceremonie": (date.today() + timedelta(days=60)).isoformat()}
    corps.update(kw)
    return c.post("/api/evenements", headers=h, json=corps).get_json()


def _payer(c, h, eid, plan="essentiel"):
    """Décision 21 : plus d'envoi gratuit, la première invitation part après
    le paiement (fournisseur factice en test : le webhook confirme)."""
    ref = c.post(f"/api/evenements/{eid}/payer", headers=h, json={"plan": plan}).get_json()["ref"]
    c.post("/api/paiement/webhook", json={"transaction_id": ref})


# --- Genres -------------------------------------------------------------------

def test_un_genre_repose_sur_un_type_du_registre_et_porte_sa_phrase(c):
    h = _compte(c, "genre@exemple.ca")
    ev = _fete(c, h, type="hommage", titre="Joseph Mensah")
    assert ev["type"] == "conference" and ev["genre"] == "hommage"
    assert ev["texte_intro"] == "En mémoire de"
    ev = _fete(c, h, type="mariage", genre="fiancailles", langue="en")
    assert ev["type"] == "mariage" and ev["genre"] == "fiancailles"
    assert ev["texte_intro"] == "You are invited to the engagement of"


def test_la_phrase_ecrite_par_l_organisateur_l_emporte(c):
    h = _compte(c, "phrase@exemple.ca")
    ev = _fete(c, h, genre="retraite", titre="Marie", texte_intro="Marie s'en va !")
    assert ev["texte_intro"] == "Marie s'en va !"


def test_type_inconnu_retombe_sur_le_defaut_et_genre_inconnu_ignore():
    assert genres.resoudre("licorne", "dragon") == ("mariage", "")
    assert genres.resoudre("bapteme", "") == ("bapteme", "")
    for g, (base, _, phrases) in genres.GENRES.items():
        import types_evenement
        assert base in types_evenement.TYPES, g
        assert phrases["fr"] and phrases["en"], g
    assert genres.phrase("hommage", "zh") == "In memory of"


# --- Moments ------------------------------------------------------------------

MOMENTS = [
    {"nom": "Cérémonie civile", "heure": "13:00", "lieu": "Hôtel de ville", "groupes": ["famille"]},
    {"nom": "Vin d'honneur", "heure": "18:00", "lieu": "Domaine des Trois Chênes", "groupes": []},
    {"nom": "Dîner", "heure": "20:00", "lieu": "Grande salle", "groupes": ["famille", "amis"]},
]


def test_moments_remplaces_dans_l_ordre_et_recopies_dans_ceremonie_et_reception(c):
    h = _compte(c, "moments@exemple.ca")
    ev = _fete(c, h)
    r = c.put(f"/api/evenements/{ev['id']}/moments", headers=h, json={"moments": MOMENTS})
    assert r.status_code == 200
    ms = r.get_json()["moments"]
    assert [m["nom"] for m in ms] == ["Cérémonie civile", "Vin d'honneur", "Dîner"]
    assert ms[0]["groupes"] == ["famille"] and ms[1]["groupes"] == [] and ms[2]["groupes"] == ["amis", "famille"]
    e = c.get(f"/api/evenements/{ev['id']}", headers=h).get_json()
    assert (e["heure_ceremonie"], e["lieu_ceremonie"]) == ("13:00", "Hôtel de ville")
    assert (e["heure_reception"], e["lieu_reception"]) == ("20:00", "Grande salle")


def test_un_moment_garde_son_identifiant_quand_on_reordonne(c):
    h = _compte(c, "ordre@exemple.ca")
    ev = _fete(c, h)
    ms = c.put(f"/api/evenements/{ev['id']}/moments", headers=h, json={"moments": MOMENTS}).get_json()["moments"]
    inverse = list(reversed(ms))
    ms2 = c.put(f"/api/evenements/{ev['id']}/moments", headers=h, json={"moments": inverse}).get_json()["moments"]
    assert [m["id"] for m in ms2] == [m["id"] for m in inverse]
    retire = c.put(f"/api/evenements/{ev['id']}/moments", headers=h, json={"moments": ms2[:1]}).get_json()["moments"]
    assert len(retire) == 1


def test_moments_invalides_refuses(c):
    h = _compte(c, "invalides@exemple.ca")
    ev = _fete(c, h)
    for mauvais in [None, [{"nom": ""}], [{"nom": "x", "heure": "25:99"}], [{"nom": "x"}] * 13, [{"nom": "x", "date": "demain"}]]:
        r = c.put(f"/api/evenements/{ev['id']}/moments", headers=h, json={"moments": mauvais})
        assert r.status_code == 400, mauvais


def test_les_moments_d_une_autre_fete_sont_inaccessibles(c):
    h1 = _compte(c, "a@exemple.ca")
    h2 = _compte(c, "b@exemple.ca")
    ev = _fete(c, h1)
    assert c.get(f"/api/evenements/{ev['id']}/moments", headers=h2).status_code in (403, 404)
    assert c.put(f"/api/evenements/{ev['id']}/moments", headers=h2, json={"moments": MOMENTS}).status_code in (403, 404)


def test_qui_est_convie_a_quoi():
    liste = [{"nom": "a", "groupes": ["famille"]}, {"nom": "b", "groupes": []}, {"nom": "c", "groupes": ["amis"]}]
    assert [m["nom"] for m in moments.moments_de(liste, "famille")] == ["a", "b"]
    assert [m["nom"] for m in moments.moments_de(liste, "")] == ["b"]
    assert [m["nom"] for m in moments.moments_de(liste, "collegues")] == ["b"]


# --- Mes fêtes ----------------------------------------------------------------

def test_mes_fetes_range_brouillons_en_cours_et_passees(c):
    h = _compte(c, "mesfetes@exemple.ca")
    brouillon = _fete(c, h, nom_marie="Moussa", nom_mariee="Inès")
    c.patch(f"/api/evenements/{brouillon['id']}", headers=h, json={"creation_etape": "carte", "ville": "Montréal"})
    # Un brouillon peut avoir des invités : tant qu'aucune carte n'est partie, il reste un brouillon.
    c.post(f"/api/evenements/{brouillon['id']}/invites", headers=h, json={"nom": "Fofana"})
    en_cours = _fete(c, h)
    _payer(c, h, en_cours["id"])
    i1 = c.post(f"/api/evenements/{en_cours['id']}/invites", headers=h, json={"nom": "Koné", "prenom": "Mariam"}).get_json()
    c.post(f"/api/evenements/{en_cours['id']}/invites", headers=h, json={"nom": "Diallo"})
    c.post(f"/api/evenements/{en_cours['id']}/invites/{i1['id']}/envoi", headers=h, json={"canal": "whatsapp"})
    c.post(f"/api/evenements/{en_cours['id']}/invites/{i1['id']}/reponse", headers=h, json={"reponse": "present", "nb": 1})
    passee = _fete(c, h, date_ceremonie="2020-01-01", type="anniversaire", titre="Les 70 ans de maman Fanta")
    r = c.get("/api/mes-fetes", headers=h).get_json()
    prep = {f["id"]: f for f in r["preparation"]}
    assert prep[brouillon["id"]]["statut"] == "brouillon" and prep[brouillon["id"]]["etape"] == "carte"
    assert prep[brouillon["id"]]["titre"] == "Moussa & Inès" and prep[brouillon["id"]]["ville"] == "Montréal"
    f = prep[en_cours["id"]]
    assert f["statut"] == "en_cours" and f["etape"] is None
    assert (f["total"], f["acceptees"], f["attente"], f["declinees"]) == (2, 1, 1, 0)
    # Sans accompagnant autorisé, la réponse « 1 de plus » est ramenée à 0 (suivi_invites).
    # Même horloge que le serveur (fuseaux.aujourdhui : UTC pour une fête
    # sans fuseau). Écrit avec date.today(), ce test tombait chaque soir après
    # 19 h à Montréal, quand UTC a déjà changé de jour (constaté le 2026-11-12).
    import fuseaux
    attendu = (date.fromisoformat(en_cours["date_ceremonie"]) - fuseaux.aujourdhui(en_cours.get("fuseau"))).days
    assert f["a_placer"] == 1 and f["jours_restants"] == attendu
    assert [p["id"] for p in r["passees"]] == [passee["id"]]
    assert r["aide"] == []


def test_mes_fetes_ne_montre_que_les_siennes(c):
    h1 = _compte(c, "moi@exemple.ca")
    h2 = _compte(c, "autre@exemple.ca")
    _fete(c, h2)
    assert c.get("/api/mes-fetes", headers=h1).get_json()["preparation"] == []


def test_etape_inconnue_refusee(c):
    h = _compte(c, "etape@exemple.ca")
    ev = _fete(c, h)
    assert c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"creation_etape": "piratage"}).status_code == 400


# --- Invité : courriel ----------------------------------------------------------

def test_courriel_de_l_invite_garde_et_verifie(c):
    h = _compte(c, "courriel@exemple.ca")
    ev = _fete(c, h)
    inv = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Koné", "courriel": "Mariam@Exemple.ca"}).get_json()
    assert inv["courriel"] == "mariam@exemple.ca"
    r = c.patch(f"/api/evenements/{ev['id']}/invites/{inv['id']}", headers=h, json={"courriel": "pas-un-courriel"})
    assert r.status_code == 400


def test_langues_et_rappels_listes_fermees(c):
    h = _compte(c, "langues@exemple.ca")
    ev = _fete(c, h)
    r = c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"langues": ["en", "fr", "klingon", "en"], "rappels": ["veille", "spam", "relance"]}).get_json()
    assert r["langues"] == ["en", "fr"] and r["langue"] == "en"
    assert r["rappels"] == ["veille", "relance"]
    assert c.patch(f"/api/evenements/{ev['id']}", headers=h, json={"langues": []}).status_code == 400


def test_envoi_par_courriel_par_lots_note_et_ne_renvoie_pas(c, monkeypatch):
    import mailer
    envois = []

    class Espion:
        def envoyer(self, a, sujet, corps, html=None, repondre_a=None):
            envois.append((a, sujet, corps))
    monkeypatch.setattr(mailer, "get_mailer", lambda: Espion())
    h = _compte(c, "envoi@exemple.ca")
    ev = _fete(c, h)
    _payer(c, h, ev["id"])
    a = c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Koné", "prenom": "Mariam", "courriel": "mariam@exemple.ca"}).get_json()
    c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Mensah", "prenom": "Kwame", "courriel": "kwame@exemple.ca", "langue": "en"})
    c.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Diallo"})
    r = c.post(f"/api/evenements/{ev['id']}/envoi/courriels", headers=h).get_json()
    assert r == {"envoyes": 2, "echecs": 0, "restants": 0}
    sujets = {a_: (s, corps) for a_, s, corps in envois}
    assert "votre invitation" in sujets["mariam@exemple.ca"][0] and "Bonjour Mariam" in sujets["mariam@exemple.ca"][1]
    assert "your invitation" in sujets["kwame@exemple.ca"][0]
    assert f"/i/{ev['id']}-{a['code']}" in sujets["mariam@exemple.ca"][1]
    # Un second appel ne renvoie rien : les invitations sont notées parties.
    assert c.post(f"/api/evenements/{ev['id']}/envoi/courriels", headers=h).get_json()["envoyes"] == 0
    liste = c.get(f"/api/evenements/{ev['id']}/invites", headers=h).get_json()
    liste = liste.get("invites", liste) if isinstance(liste, dict) else liste
    assert sorted(i["envoyee_par"] for i in liste if i.get("courriel")) == ["courriel", "courriel"]


def test_envoi_par_courriel_respecte_le_quota(c, monkeypatch):
    import mailer
    monkeypatch.setattr(mailer, "get_mailer", lambda: type("M", (), {"envoyer": lambda *a, **k: None})())
    h = _compte(c, "quota@exemple.ca")
    ev = _fete(c, h)
    from db import get_session
    from models import Evenement
    s = get_session()
    s.get(Evenement, ev["id"]).quota_invites = 1
    s.commit()
    for n in ("A", "B"):
        s.add(__import__("models").Invite(evenement_id=ev["id"], code=n, nom=n, courriel=f"{n}@exemple.ca"))
    s.commit()
    r = c.post(f"/api/evenements/{ev['id']}/envoi/courriels", headers=h)
    assert r.status_code == 402 and r.get_json()["code"] == "quota"
