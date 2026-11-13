"""La connexion par lien (refonte, ADR-007 1·c) : usage unique, expiration,
empreinte seule en base, nouveau lien qui annule l'ancien, pas d'énumération
des comptes, pas de redirection ouverte, compte suspendu refusé.

Lancement : cd backend && python -m pytest -q tests/test_liens_connexion.py
"""
import os
import re
import sys
import tempfile
from datetime import datetime, timedelta, timezone

import pytest

_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp.name}"
os.environ["APP_SECRET_KEY"] = "test-secret"
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app  # noqa: E402
import mailer  # noqa: E402
import valeurs  # noqa: E402


class Espion:
    def __init__(self):
        self.envois = []

    def envoyer(self, destinataire, sujet, corps, html=None, repondre_a=None):
        self.envois.append({"a": destinataire, "sujet": sujet, "corps": corps, "html": html})


@pytest.fixture()
def env(monkeypatch):
    espion = Espion()
    monkeypatch.setattr(mailer, "get_mailer", lambda: espion)
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c, espion


def test_un_envoi_refuse_est_journalise_avec_sa_cause_sans_le_jeton(monkeypatch, caplog):
    """2026-11-13 : courriel de création jamais reçu, et le journal muet sur la
    cause (exception avalée). La cause doit apparaître ; le jeton, jamais."""
    import logging

    class Refus:
        def envoyer(self, destinataire, sujet, corps, html=None, repondre_a=None):
            jeton = re.search(r"jeton=([A-Za-z0-9_\-]+)", corps).group(1)
            raise RuntimeError(f"Brevo a refusé l'envoi (401) : Key not found ; lien {jeton}")

    monkeypatch.setattr(mailer, "get_mailer", lambda: Refus())
    app = create_app()
    app.testing = True
    with app.test_client() as c, caplog.at_level(logging.ERROR):
        r = c.post("/api/auth/lien", json={"email": "refus@exemple.ca", "creer": True})
    assert r.status_code == 200 and r.get_json()["ok"] is True  # même réponse : pas d'énumération
    journal = "\n".join(rec.getMessage() for rec in caplog.records)
    assert "RuntimeError" in journal and "Key not found" in journal
    s = _session()
    from models import LienConnexion
    lien = s.query(LienConnexion).order_by(LienConnexion.id.desc()).first()
    assert re.search(r"lien \*\*\*", journal), "le jeton doit être masqué dans le journal"
    assert lien is not None


def test_rideau_baisse_aucune_creation_mais_la_connexion_reste(env):
    """2026-11-13 : rideau baissé, la création par lien restait ouverte.
    Caddy pose X-Convivio-Rideau: 1 ; `creer` est alors refusé, que le compte
    existe ou non (pas d'énumération), sans rien créer ni envoyer. La simple
    connexion d'un compte existant passe toujours."""
    c, espion = env
    rideau = {"X-Convivio-Rideau": "1"}
    c.post("/api/auth/lien", json={"email": "deja@exemple.ca", "creer": True})  # compte existant
    espion.envois.clear()
    for email in ("neuf-rideau@exemple.ca", "deja@exemple.ca"):
        r = c.post("/api/auth/lien", headers=rideau, json={"email": email, "creer": True})
        assert r.status_code == 503 and r.get_json()["code"] == "inscriptions_fermees"
    assert espion.envois == []
    from models import Compte
    assert _session().query(Compte).filter_by(email="neuf-rideau@exemple.ca").first() is None
    r = c.post("/api/auth/lien", headers=rideau, json={"email": "deja@exemple.ca"})
    assert r.status_code == 200 and len(espion.envois) == 1
    # Sans l'en-tête (rideau levé, ou coulisses) : la création marche.
    r = c.post("/api/auth/lien", json={"email": "neuf-rideau@exemple.ca", "creer": True})
    assert r.status_code == 200 and len(espion.envois) == 2


def _jeton(envoi):
    return re.search(r"jeton=([A-Za-z0-9_\-]+)", envoi["corps"]).group(1)


def _session():
    from db import get_session
    return get_session()


def test_creer_un_compte_par_lien_puis_se_connecter(env):
    c, espion = env
    r = c.post("/api/auth/lien", json={"email": "Awa.K@Exemple.ca", "creer": True, "prenom": "Awa", "langue": "fr"})
    assert r.status_code == 200 and r.get_json() == {"ok": True, "minutes": 15}
    assert len(espion.envois) == 1
    e = espion.envois[0]
    assert e["a"] == "awa.k@exemple.ca"
    assert "Bonjour Awa" in e["corps"] and "15 minutes" in e["corps"]
    r = c.post("/api/auth/lien/verifier", json={"jeton": _jeton(e)})
    assert r.status_code == 200
    corps = r.get_json()
    assert corps["compte"]["email"] == "awa.k@exemple.ca" and corps["compte"]["prenom"] == "Awa"
    assert c.get("/api/compte", headers={"Authorization": f"Bearer {corps['jeton']}"}).status_code == 200


def test_le_lien_ne_sert_qu_une_fois(env):
    c, espion = env
    c.post("/api/auth/lien", json={"email": "une.fois@exemple.ca", "creer": True})
    j = _jeton(espion.envois[-1])
    assert c.post("/api/auth/lien/verifier", json={"jeton": j}).status_code == 200
    r = c.post("/api/auth/lien/verifier", json={"jeton": j})
    assert r.status_code == 410 and r.get_json()["raison"] == "utilise"


def test_seul_le_dernier_lien_fonctionne(env):
    c, espion = env
    c.post("/api/auth/lien", json={"email": "deux@exemple.ca", "creer": True})
    ancien = _jeton(espion.envois[-1])
    c.post("/api/auth/lien", json={"email": "deux@exemple.ca"})
    nouveau = _jeton(espion.envois[-1])
    r = c.post("/api/auth/lien/verifier", json={"jeton": ancien})
    assert r.status_code == 410 and r.get_json()["raison"] == "annule"
    assert c.post("/api/auth/lien/verifier", json={"jeton": nouveau}).status_code == 200


def test_le_lien_expire(env):
    c, espion = env
    import liens_connexion
    from models import Compte
    c.post("/api/auth/lien", json={"email": "expire@exemple.ca", "creer": True})
    j = _jeton(espion.envois[-1])
    s = _session()
    plus_tard = datetime.now(timezone.utc) + timedelta(minutes=16)
    compte, raison = liens_connexion.consommer(s, j, maintenant=plus_tard)
    assert compte is None and raison == "expire"
    # Juste avant l'échéance, il fonctionne encore.
    c.post("/api/auth/lien", json={"email": "expire@exemple.ca"})
    j2 = _jeton(espion.envois[-1])
    compte, raison = liens_connexion.consommer(s, j2, maintenant=datetime.now(timezone.utc) + timedelta(minutes=14))
    assert isinstance(compte, Compte) and raison is None


def test_la_base_ne_garde_que_l_empreinte(env):
    c, espion = env
    from models import LienConnexion
    from sqlalchemy import select
    c.post("/api/auth/lien", json={"email": "empreinte@exemple.ca", "creer": True})
    j = _jeton(espion.envois[-1])
    s = _session()
    lignes = s.scalars(select(LienConnexion)).all()
    assert lignes
    for l in lignes:
        assert j not in (l.empreinte, l.id, l.ip)
        assert len(l.empreinte) == 64


def test_meme_reponse_que_le_compte_existe_ou_non(env):
    c, espion = env
    c.post("/api/auth/lien", json={"email": "existe@exemple.ca", "creer": True})
    n = len(espion.envois)
    r1 = c.post("/api/auth/lien", json={"email": "existe@exemple.ca"})
    r2 = c.post("/api/auth/lien", json={"email": "personne@exemple.ca"})
    assert r1.status_code == r2.status_code == 200
    assert r1.get_json() == r2.get_json()
    # Sans `creer`, une adresse inconnue ne reçoit rien et aucun compte n'est ouvert.
    assert [e["a"] for e in espion.envois[n:]] == ["existe@exemple.ca"]
    from models import Compte
    from sqlalchemy import select
    assert _session().scalar(select(Compte).where(Compte.email == "personne@exemple.ca")) is None


def test_courriel_invalide_refuse_avec_le_champ(env):
    c, _ = env
    r = c.post("/api/auth/lien", json={"email": "kofi@exemple", "creer": True})
    assert r.status_code == 400 and r.get_json()["champ"] == "email"


def test_pas_de_redirection_ouverte(env):
    c, espion = env
    c.post("/api/auth/lien", json={"email": "suite@exemple.ca", "creer": True, "suite": "/f/abc/invites"})
    assert "suite=/f/abc/invites" in espion.envois[-1]["corps"]
    for mauvaise in ["https://pirate.example", "//pirate.example", "/\\pirate.example"]:
        c.post("/api/auth/lien", json={"email": "suite@exemple.ca", "suite": mauvaise})
        assert "suite=" not in espion.envois[-1]["corps"], mauvaise


def test_compte_suspendu_ne_recoit_rien_et_ne_se_connecte_pas(env):
    c, espion = env
    from models import Compte
    from sqlalchemy import select
    c.post("/api/auth/lien", json={"email": "suspendu@exemple.ca", "creer": True})
    j = _jeton(espion.envois[-1])
    s = _session()
    s.scalar(select(Compte).where(Compte.email == "suspendu@exemple.ca")).statut = "suspendu"
    s.commit()
    r = c.post("/api/auth/lien/verifier", json={"jeton": j})
    assert r.status_code == 403
    n = len(espion.envois)
    assert c.post("/api/auth/lien", json={"email": "suspendu@exemple.ca"}).get_json()["ok"] is True
    assert len(espion.envois) == n


def test_jeton_inconnu_ou_vide(env):
    c, _ = env
    for j in ["", "x" * 300, "inconnu"]:
        r = c.post("/api/auth/lien/verifier", json={"jeton": j})
        assert r.status_code == 410 and r.get_json()["raison"] == "invalide"


def test_duree_lue_dans_les_valeurs_et_bornee(monkeypatch):
    valeurs.tout.cache_clear()
    monkeypatch.setattr(valeurs, "tout", lambda: {"durees": {"lien_connexion_minutes": 30}})
    assert valeurs.lien_connexion_minutes() == 30
    for absurde in [0, -5, 100000, "abc", None]:
        monkeypatch.setattr(valeurs, "tout", lambda a=absurde: {"durees": {"lien_connexion_minutes": a}})
        assert valeurs.lien_connexion_minutes() == 15, absurde


def test_le_fichier_des_valeurs_est_lisible_et_vide_par_defaut():
    valeurs.tout.cache_clear()
    v = valeurs.tout()
    assert "durees" in v and "prix" in v and "legal" in v
    assert valeurs.lire("durees.lien_connexion_minutes") is None
