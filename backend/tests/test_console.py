"""
La console de contrôle (ADR-006 §2.4, lot 2).

Ce qui est protégé ici
-----------------------
- Le journal dit vrai : chaque connexion, échec, refus est noté, avec la
  VRAIE adresse du visiteur derrière les deux relais de production.
- La console est fermée à tout autre compte qu'un admin — et ne le dit pas.
- Aucune route ne fait d'un compte un admin.
- Une suspension a un effet immédiat (sessions ouvertes comprises), est
  motivée, et ne peut pas fermer la console à l'admin lui-même.
- Le journal ne vit pas plus longtemps que ce que promet la politique.
"""

import os
import sys
import tempfile
from datetime import datetime, timedelta, timezone

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault(
    "DATABASE_URL",
    "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app          # noqa: E402
import config                       # noqa: E402
import console                      # noqa: E402
import journal                      # noqa: E402
import purge_rgpd                   # noqa: E402
from db import get_session          # noqa: E402
from models import Compte, EntreeJournal   # noqa: E402
from tests.liens import jeton as _jeton, signe as _signe  # noqa: E402,F401

RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MDP = "un-mot-de-passe-solide"


@pytest.fixture()
def client():
    app = create_app()
    app.testing = True
    s = get_session()
    s.query(EntreeJournal).delete()
    s.commit()
    with app.test_client() as c:
        yield c


def _email(prefixe):
    import uuid
    return f"{prefixe}-{uuid.uuid4().hex[:8]}@example.com"


def _inscrire(client, email):
    r = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": MDP})
    assert r.status_code == 201, r.get_json()
    return r.get_json()["jeton"]


def _compte(email):
    s = get_session()
    s.expire_all()
    return s.query(Compte).filter_by(email=email).one()


def _admin(client):
    email = _email("admin")
    _inscrire(client, email)
    s = get_session()
    c = _compte(email)
    c.role = "admin"
    s.commit()
    r = client.post("/api/auth/connexion", json={"email": email, "mot_de_passe": MDP})
    return email, {"Authorization": f"Bearer {r.get_json()['jeton']}"}


def _lignes(action, email=None):
    s = get_session()
    s.expire_all()
    q = s.query(EntreeJournal).filter_by(action=action)
    if email:
        q = q.filter_by(email=email)
    return q.all()


# --- Le journal --------------------------------------------------------------

def test_inscription_connexion_et_echec_sont_notes(client):
    email = _email("awa")
    _inscrire(client, email)
    client.post("/api/auth/connexion", json={"email": email, "mot_de_passe": MDP},
                headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537"})
    client.post("/api/auth/connexion", json={"email": email, "mot_de_passe": "faux"})
    assert len(_lignes("inscription", email)) == 1
    ok = _lignes("connexion", email)
    assert len(ok) == 1 and ok[0].appareil == "Chrome · Windows"
    assert ok[0].compte_id == _compte(email).id
    assert len(_lignes("connexion_echec", email)) == 1


def test_un_echec_sur_une_adresse_inconnue_est_note(client):
    """Une rafale d'échecs sur des adresses inventées : un robot qui essaie
    des listes volées ailleurs. Il faut la voir."""
    client.post("/api/auth/connexion", json={"email": "Inconnu@Example.com", "mot_de_passe": "x"})
    lignes = _lignes("connexion_echec", "inconnu@example.com")
    assert len(lignes) == 1 and lignes[0].compte_id == ""


def test_le_journal_ne_garde_jamais_le_mot_de_passe_tente(client):
    client.post("/api/auth/connexion", json={"email": "x@example.com",
                                             "mot_de_passe": "secret-tres-reconnaissable"})
    s = get_session()
    for l in s.query(EntreeJournal).all():
        assert "secret-tres-reconnaissable" not in (l.details or "") + l.email + l.appareil


@pytest.mark.parametrize("relais,attendu", [(2, "203.0.113.7"), (1, "172.18.0.5")])
def test_la_vraie_ip_derriere_caddy_et_nginx(monkeypatch, relais, attendu):
    """Production : Caddy écrit l'IP du client, nginx ajoute celle de Caddy.
    Avec PROXY_RELAIS=2, c'est le client qu'on note (défaut corrigé le
    2026-11-08 : avec 1, tout le monde avait l'IP de Caddy)."""
    monkeypatch.setattr(config, "PROXY_RELAIS", relais)
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        c.post("/api/auth/connexion", json={"email": "ip@example.com", "mot_de_passe": "x"},
               headers={"X-Forwarded-For": "203.0.113.7, 172.18.0.5"},
               environ_base={"REMOTE_ADDR": "172.18.0.9"})
    lignes = _lignes("connexion_echec", "ip@example.com")
    assert lignes[-1].ip == attendu


def test_une_action_inconnue_est_refusee_en_test():
    with pytest.raises(ValueError):
        journal.noter(get_session(), "connexoin")


@pytest.mark.parametrize("ua,attendu", [
    ("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit Version/17.0 Mobile Safari/604", "Safari · iPhone"),
    ("Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36 Edg/130.0", "Edge · Windows"),
    ("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Gecko/20100101 Firefox/131.0", "Firefox · macOS"),
    ("", ""),
])
def test_l_appareil_est_resume(ua, attendu):
    assert journal.resumer_appareil(ua) == attendu


# --- L'accès à la console -----------------------------------------------------

def test_la_console_est_invisible_pour_un_client(client):
    jeton = _inscrire(client, _email("client"))
    h = {"Authorization": f"Bearer {jeton}"}
    for chemin in ("/api/console/resume", "/api/console/journal", "/api/console/comptes"):
        assert client.get(chemin, headers=h).status_code == 404, chemin
        assert client.get(chemin).status_code == 401, chemin


def test_l_admin_voit_resume_journal_et_comptes(client):
    email_admin, h = _admin(client)
    _inscrire(client, _email("cliente"))
    r = client.get("/api/console/resume", headers=h)
    assert r.status_code == 200
    d = r.get_json()
    assert d["comptes"] >= 2 and d["connexions_24h"] >= 1
    assert len(d["serie_connexions"]) == 14 and len(d["serie_inscriptions"]) == 14
    assert d["serie_inscriptions"][-1]["n"] >= 2, "le jour courant est le dernier de la série"
    j = client.get("/api/console/journal?action=inscription", headers=h).get_json()
    assert j and all(l["action"] == "inscription" for l in j)
    assert j[0]["libelle"] == "Inscription"
    comptes = client.get(f"/api/console/comptes?q={email_admin}", headers=h).get_json()
    assert comptes[0]["role"] == "admin" and comptes[0]["derniere_connexion"]


def test_aucune_route_ne_donne_le_role_admin(client):
    """Le rôle ne s'accorde que sur le serveur. Une route qui le ferait serait
    la première cible d'un attaquant."""
    app = client.application
    for regle in app.url_map.iter_rules():
        assert "role" not in regle.rule and "promouv" not in regle.rule, regle.rule
    _, h = _admin(client)
    email = _email("ambitieux")
    _inscrire(client, email)
    cid = _compte(email).id
    client.post(f"/api/console/comptes/{cid}/statut", headers=h,
                json={"statut": "suspendu", "motif": "essai de rôle", "role": "admin"})
    assert _compte(email).role == "client"


def test_la_commande_serveur_promeut_et_retrograde(client, capsys):
    email = _email("futur-admin")
    _inscrire(client, email)
    version = _compte(email).jeton_version
    assert console._cli(["promouvoir", email]) == 0
    c = _compte(email)
    assert c.role == "admin" and c.jeton_version == version + 1, "changer de rôle déconnecte"
    assert console._cli(["retrograder", email]) == 0
    assert _compte(email).role == "client"
    assert console._cli(["promouvoir", "personne@example.com"]) == 1


# --- Suspendre, bannir, réactiver ---------------------------------------------

def test_suspendre_coupe_les_sessions_ouvertes_et_la_connexion(client):
    _, h = _admin(client)
    email = _email("fraude")
    jeton = _inscrire(client, email)
    hc = {"Authorization": f"Bearer {jeton}"}
    assert client.get("/api/evenements", headers=hc).status_code == 200

    version = _compte(email).jeton_version
    r = client.post(f"/api/console/comptes/{_compte(email).id}/statut", headers=h,
                    json={"statut": "suspendu", "motif": "Carte volée signalée par Stripe"})
    assert r.status_code == 200 and r.get_json()["statut"] == "suspendu"
    # Deux verrous indépendants : le statut (vérifié à chaque requête) ET les
    # jetons révoqués. Si l'un saute un jour, l'autre tient encore.
    assert _compte(email).jeton_version == version + 1

    assert client.get("/api/evenements", headers=hc).status_code in (401, 403)
    r = client.post("/api/auth/connexion", json={"email": email, "mot_de_passe": MDP})
    assert r.status_code == 403 and r.get_json()["code"] == "compte_non_actif"
    assert "Carte volée" not in r.get_json()["erreur"], "le motif interne n'est pas montré"
    assert len(_lignes("connexion_refusee", email)) == 1
    suspension = _lignes("compte_suspendu", email)
    assert suspension and suspension[0].acteur_id, "on sait QUI a suspendu"


def test_une_session_ouverte_est_refusee_meme_sans_changement_de_version(client):
    """Le statut fait foi à chaque requête, indépendamment de `jeton_version`."""
    email = _email("statut")
    jeton = _inscrire(client, email)
    s = get_session()
    c = _compte(email)
    c.statut = "banni"          # sans toucher jeton_version
    s.commit()
    r = client.get("/api/evenements", headers={"Authorization": f"Bearer {jeton}"})
    assert r.status_code == 403


def test_un_mauvais_mot_de_passe_ne_revele_pas_la_suspension(client):
    email = _email("discret")
    _inscrire(client, email)
    s = get_session()
    _compte(email).statut = "suspendu"
    s.commit()
    r = client.post("/api/auth/connexion", json={"email": email, "mot_de_passe": "faux"})
    assert r.status_code == 401


def test_reactiver_rouvre_la_connexion(client):
    _, h = _admin(client)
    email = _email("pardon")
    _inscrire(client, email)
    cid = _compte(email).id
    client.post(f"/api/console/comptes/{cid}/statut", headers=h,
                json={"statut": "banni", "motif": "Pourriel massif"})
    r = client.post(f"/api/console/comptes/{cid}/statut", headers=h, json={"statut": "actif"})
    assert r.status_code == 200 and r.get_json()["statut_motif"] == ""
    assert client.post("/api/auth/connexion",
                       json={"email": email, "mot_de_passe": MDP}).status_code == 200
    assert len(_lignes("compte_reactive", email)) == 1


@pytest.mark.parametrize("corps,message", [
    ({"statut": "suspendu", "motif": ""}, "motif"),
    ({"statut": "suspendu", "motif": "abc"}, "motif"),
    ({"statut": "suspendu", "motif": "x" * 501}, "500"),
    ({"statut": "supprime", "motif": "motif valable"}, "inconnu"),
])
def test_une_suspension_sans_motif_valable_est_refusee(client, corps, message):
    _, h = _admin(client)
    email = _email("motif")
    _inscrire(client, email)
    r = client.post(f"/api/console/comptes/{_compte(email).id}/statut", headers=h, json=corps)
    assert r.status_code == 400 and message in r.get_json()["erreur"]
    assert _compte(email).statut == "actif"


def test_l_admin_ne_peut_pas_se_fermer_la_porte(client):
    email_admin, h = _admin(client)
    autre_admin, _ = _admin(client)
    for cible in (email_admin, autre_admin):
        r = client.post(f"/api/console/comptes/{_compte(cible).id}/statut", headers=h,
                        json={"statut": "suspendu", "motif": "fausse manœuvre"})
        assert r.status_code == 400
        assert _compte(cible).statut == "actif"


# --- Conservation ---------------------------------------------------------------

def test_le_journal_est_purge_apres_la_duree_promise(client):
    s = get_session()
    vieux = datetime.now(timezone.utc) - timedelta(days=config.JOURNAL_JOURS + 1)
    recent = datetime.now(timezone.utc) - timedelta(days=config.JOURNAL_JOURS - 1)
    s.add(EntreeJournal(action="connexion", email="vieux@example.com", quand=vieux))
    s.add(EntreeJournal(action="connexion", email="recent@example.com", quand=recent))
    s.commit()
    assert purge_rgpd.purger_journal(s, dry_run=True) == 1
    assert purge_rgpd.purger_journal(s) == 1
    assert not _lignes("connexion", "vieux@example.com")
    assert _lignes("connexion", "recent@example.com")


def test_supprimer_son_compte_efface_son_journal(client):
    email = _email("efface")
    jeton = _inscrire(client, email)
    assert _lignes("inscription", email)
    r = client.delete("/api/compte", headers={"Authorization": f"Bearer {jeton}"},
                      json={"mot_de_passe": MDP, "confirmation": "SUPPRIMER"})
    assert r.status_code == 200, r.get_json()
    s = get_session()
    s.expire_all()
    assert not s.query(EntreeJournal).filter_by(email=email).all()


def test_la_politique_annonce_la_duree_du_journal():
    page = open(os.path.join(RACINE, "frontend", "src", "public", "legal", "PolitiqueEnVigueur.jsx"),  # portée mot pour mot de l'ancienne pages/Confidentialite.jsx (retirée au retrait 2)
                encoding="utf-8").read()
    assert config.JOURNAL_JOURS == 90
    assert "journal des connexions" in page and "90 jours" in page
    assert "connection log" in page and "90 days" in page


def test_un_proprietaire_suspendu_redevient_un_visiteur(client):
    """`est_proprietaire` sert aux routes publiques (la galerie) : un compte
    suspendu ne doit plus y voir ce que seul l'organisateur voit."""
    import security as sec
    email = _email("galerie")
    jeton = _inscrire(client, email)
    h = {"Authorization": f"Bearer {jeton}"}
    ev = client.post("/api/evenements", headers=h, json={"titre": "Fête"}).get_json()
    app = client.application
    with app.test_request_context(headers=h):
        assert sec.est_proprietaire(ev["id"]) is True
    s = get_session()
    _compte(email).statut = "suspendu"
    s.commit()
    with app.test_request_context(headers=h):
        assert sec.est_proprietaire(ev["id"]) is False


def test_les_dates_du_journal_portent_leur_fuseau(client):
    """Sans fuseau, le navigateur prend l'heure pour de l'heure locale : à
    Québec, tout le journal paraissait « à l'instant » (vu le 2026-11-08)."""
    _, h = _admin(client)
    for ligne in client.get("/api/console/journal", headers=h).get_json():
        assert ligne["quand"].endswith("+00:00"), ligne["quand"]
    for c in client.get("/api/console/comptes", headers=h).get_json():
        assert c["cree_le"].endswith("+00:00"), c["cree_le"]


# --- Les fêtes d'un compte banni (décision du 2026-11-08) -------------------------

def _fete(client, email):
    jeton = _inscrire(client, email)
    h = {"Authorization": f"Bearer {jeton}"}
    ev = client.post("/api/evenements", headers=h, json={"titre": "Grande fête"}).get_json()
    return ev["id"]


ROUTES_INVITES = [
    "/api/public/evenement/{id}",
    "/api/rsvp/{id}/CODE-INCONNU",
    "/api/og/{id}",
]


def test_les_fetes_d_un_compte_banni_ne_sont_plus_servies(client):
    _, h = _admin(client)
    email = _email("fraudeur")
    eid = _fete(client, email)
    assert client.get(f"/api/public/evenement/{eid}").status_code == 200

    client.post(f"/api/console/comptes/{_compte(email).id}/statut", headers=h,
                json={"statut": "banni", "motif": "Fraude à la carte avérée"})
    for modele in ROUTES_INVITES:
        r = client.get(modele.format(id=eid))
        assert r.status_code == 410, modele
        assert r.get_json()["code"] == "evenement_indisponible"
        assert "plus disponible" in r.get_json()["erreur"]
    # Le jour J aussi : le scan délégué ne s'ouvre plus.
    r = client.post(f"/api/scan/{eid}/ouvrir", json={"pin": "0000"})
    assert r.status_code == 410


def test_une_suspension_ne_gache_pas_la_fete(client):
    _, h = _admin(client)
    email = _email("en-attente")
    eid = _fete(client, email)
    client.post(f"/api/console/comptes/{_compte(email).id}/statut", headers=h,
                json={"statut": "suspendu", "motif": "Vérification en cours"})
    assert client.get(f"/api/public/evenement/{eid}").status_code == 200


def test_reactiver_rend_la_fete_intacte(client):
    _, h = _admin(client)
    email = _email("pardonne")
    eid = _fete(client, email)
    cid = _compte(email).id
    client.post(f"/api/console/comptes/{cid}/statut", headers=h,
                json={"statut": "banni", "motif": "Erreur de jugement"})
    assert client.get(f"/api/public/evenement/{eid}").status_code == 410
    client.post(f"/api/console/comptes/{cid}/statut", headers=h, json={"statut": "actif"})
    r = client.get(f"/api/public/evenement/{eid}")
    assert r.status_code == 200, "rien n'a été effacé"


def test_une_fete_inconnue_reste_un_404_et_pas_un_410(client):
    """Le contrôle ne doit pas transformer « n'existe pas » en « annulée »."""
    assert client.get("/api/public/evenement/inexistant").status_code == 404
