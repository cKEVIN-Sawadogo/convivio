"""
La liste d'attente de la refonte (ADR-006, lot 1·b).

Ce que ces tests protègent
---------------------------
La valeur de cette liste tient à une seule chose : pouvoir PROUVER que chaque
adresse a consenti (LCAP au Canada, RGPD en Europe). D'où les garanties
éprouvées ici :
  - rien n'est inscrit sans la case cochée ;
  - une adresse n'est confirmée que par un clic sur un BOUTON (POST), jamais
    par la simple ouverture du lien, qu'un antivirus de messagerie fait seul ;
  - le formulaire ne dit pas si une adresse est déjà inscrite ;
  - une boîte ne peut pas être inondée de confirmations ;
  - le retrait efface l'adresse ; la purge efface les adresses non confirmées ;
  - le texte du consentement affiché est bien celui qu'on conserve.
"""

import os
import re
import sys
import tempfile
from datetime import timedelta

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault(
    "DATABASE_URL",
    "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app          # noqa: E402
import config                       # noqa: E402
import liste_attente as la          # noqa: E402
import mailer                       # noqa: E402
import purge_rgpd                   # noqa: E402
from db import get_session          # noqa: E402
from models import InscriptionAttente   # noqa: E402

RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


class MailerEspion:
    def __init__(self):
        self.envois = []
        self.en_panne = False

    def envoyer(self, destinataire, sujet, corps, html=None, repondre_a=None):
        if self.en_panne:
            raise RuntimeError("fournisseur d'envoi injoignable")
        self.envois.append({"a": destinataire, "sujet": sujet, "corps": corps})


@pytest.fixture()
def client(monkeypatch):
    espion = MailerEspion()
    monkeypatch.setattr(mailer, "get_mailer", lambda: espion)
    monkeypatch.setattr(config, "PUBLIC_BASE_URL", "https://convivio.test", raising=False)
    app = create_app()
    app.testing = True              # la limite de débit est éteinte en test (app.py)
    s = get_session()
    s.query(InscriptionAttente).delete()
    s.commit()
    with app.test_client() as c:
        c.espion = espion
        yield c


def _inscrire(client, email="awa@example.com", consentement="oui", **extra):
    donnees = {"email": email, "consentement": consentement, "site": ""}
    donnees.update(extra)
    return client.post("/api/liste-attente", data=donnees,
                       headers={"Accept-Language": "fr-CA,fr;q=0.9,en;q=0.8"})


def _jeton(envoi):
    m = re.search(r"confirmer\?j=([A-Za-z0-9_-]+)", envoi["corps"])
    assert m, "le courriel doit porter un lien de confirmation"
    return m.group(1)


def _ligne(email="awa@example.com"):
    s = get_session()
    s.expire_all()
    return s.query(InscriptionAttente).filter_by(email=email).one_or_none()


# --- Le chemin nominal ------------------------------------------------------

def test_inscription_envoie_une_confirmation_et_n_inscrit_pas_encore(client):
    r = _inscrire(client, email="  Awa@Example.com ")
    assert r.status_code == 200 and r.mimetype == "text/html"
    assert "Vérifiez votre boîte" in r.get_data(as_text=True)
    assert len(client.espion.envois) == 1
    assert client.espion.envois[0]["a"] == "awa@example.com", "adresse normalisée"
    ligne = _ligne()
    assert ligne is not None and ligne.confirme_le is None
    assert ligne.consentement_version == la.CONSENTEMENT_VERSION
    assert ligne.langue == "fr"


def test_le_jeton_n_est_pas_stocke_en_clair(client):
    _inscrire(client)
    jeton = _jeton(client.espion.envois[0])
    ligne = _ligne()
    assert ligne.jeton_hash != jeton
    assert ligne.jeton_hash == la.empreinte(jeton)


def test_ouvrir_le_lien_ne_confirme_pas(client):
    """Les passerelles de messagerie ouvrent les liens : un GET n'écrit rien."""
    _inscrire(client)
    jeton = _jeton(client.espion.envois[0])
    r = client.get(f"/api/liste-attente/confirmer?j={jeton}")
    assert r.status_code == 200
    assert 'method="post"' in r.get_data(as_text=True)
    assert _ligne().confirme_le is None


def test_le_bouton_confirme(client):
    _inscrire(client)
    jeton = _jeton(client.espion.envois[0])
    r = client.post("/api/liste-attente/confirmer", data={"j": jeton})
    assert r.status_code == 200 and "confirmé" in r.get_data(as_text=True)
    assert _ligne().confirme_le is not None


# --- Le consentement ---------------------------------------------------------

@pytest.mark.parametrize("consentement", ["", "on", "non"])
def test_sans_la_case_rien_n_est_ecrit(client, consentement):
    r = _inscrire(client, consentement=consentement)
    assert r.status_code == 400
    assert _ligne() is None
    assert client.espion.envois == []


@pytest.mark.parametrize("email", ["", "pas-une-adresse", "a@b", "x" * 200 + "@example.com"])
def test_une_adresse_invalide_est_refusee(client, email):
    r = _inscrire(client, email=email)
    assert r.status_code == 400
    assert client.espion.envois == []


def test_le_piege_a_robots_n_ecrit_rien_et_ne_se_trahit_pas(client):
    r = _inscrire(client, site="https://pourriel.example")
    assert r.status_code == 200 and "Vérifiez votre boîte" in r.get_data(as_text=True)
    assert _ligne() is None
    assert client.espion.envois == []


# --- Pas d'énumération, pas d'inondation -------------------------------------

def test_une_adresse_deja_confirmee_recoit_la_meme_reponse_sans_courriel(client):
    _inscrire(client)
    client.post("/api/liste-attente/confirmer",
                data={"j": _jeton(client.espion.envois[0])})
    # Le délai de renvoi est écoulé : sans ce recul, c'est LUI qui bloquerait
    # le courriel et le test ne verrait pas la règle « déjà confirmée » (essai
    # de casse du 2026-11-08 : la règle retirée, le test passait encore).
    s = get_session()
    ligne = _ligne()
    ligne.envoye_le = la.maintenant() - la.DELAI_RENVOI - timedelta(minutes=1)
    s.commit()
    preuve = (ligne.consenti_le, ligne.confirme_le, ligne.jeton_hash)

    neuve = _inscrire(client, email="neuve@example.com").get_data(as_text=True)
    deja = _inscrire(client).get_data(as_text=True)
    assert deja == neuve, "la réponse ne doit pas dire si l'adresse est inscrite"
    assert [e["a"] for e in client.espion.envois] == ["awa@example.com", "neuve@example.com"]
    ligne = _ligne()
    assert (ligne.consenti_le, ligne.confirme_le, ligne.jeton_hash) == preuve, \
        "un tiers qui ressoumet l'adresse ne doit pas réécrire la preuve"


def test_une_boite_ne_peut_pas_etre_inondee(client):
    for _ in range(5):
        _inscrire(client)
    assert len(client.espion.envois) == 1, "un seul courriel par DELAI_RENVOI"


def test_apres_le_delai_un_nouveau_lien_remplace_l_ancien(client):
    _inscrire(client)
    ancien = _jeton(client.espion.envois[0])
    s = get_session()
    ligne = _ligne()
    ligne.envoye_le = la.maintenant() - la.DELAI_RENVOI - timedelta(seconds=1)
    s.commit()
    _inscrire(client)
    assert len(client.espion.envois) == 2
    nouveau = _jeton(client.espion.envois[1])
    assert client.post("/api/liste-attente/confirmer", data={"j": ancien}).status_code == 404
    assert client.post("/api/liste-attente/confirmer", data={"j": nouveau}).status_code == 200


def test_une_panne_d_envoi_ne_promet_rien_et_laisse_reessayer(client):
    client.espion.en_panne = True
    r = _inscrire(client)
    assert r.status_code == 502
    client.espion.en_panne = False
    _inscrire(client)
    assert len(client.espion.envois) == 1, "le renvoi n'attend pas DELAI_RENVOI après un échec"


# --- Retrait et jetons --------------------------------------------------------

def test_le_retrait_efface_l_adresse(client):
    _inscrire(client)
    corps = client.espion.envois[0]["corps"]
    jeton = re.search(r"retrait\?j=([A-Za-z0-9_-]+)", corps).group(1)
    assert client.get(f"/api/liste-attente/retrait?j={jeton}").status_code == 200
    assert _ligne() is not None, "ouvrir le lien de retrait n'efface rien"
    r = client.post("/api/liste-attente/retrait", data={"j": jeton})
    assert r.status_code == 200
    assert _ligne() is None


@pytest.mark.parametrize("chemin", ["/api/liste-attente/confirmer", "/api/liste-attente/retrait"])
def test_un_jeton_inconnu_est_refuse(client, chemin):
    assert client.get(f"{chemin}?j=inconnu").status_code == 404
    assert client.post(chemin, data={"j": "inconnu"}).status_code == 404
    assert client.post(chemin, data={"j": ""}).status_code == 404


def test_les_pages_echappent_ce_qu_elles_recoivent(client):
    """Le jeton revient dans la page (champ caché) : il ne doit rien injecter."""
    page = la.page_confirmer('"><script>alert(1)</script>')
    assert "<script>" not in page


# --- La purge ------------------------------------------------------------------

def test_la_purge_respecte_les_deux_durees(client):
    emails = ("vieille@example.com", "recente@example.com",
              "confirmee@example.com", "hors-plafond@example.com")
    for email in emails:
        _inscrire(client, email=email)
    s = get_session()
    trop_vieux = la.maintenant() - timedelta(days=la.JOURS_SANS_CONFIRMATION + 1)
    hors_plafond = la.maintenant() - timedelta(days=la.JOURS_CONSERVATION_CONFIRMEE + 1)
    # Charger d'abord, modifier ensuite : `_ligne` fait un `expire_all`, qui
    # jetterait une modification pas encore enregistrée.
    vieille, confirmee, ancienne = (_ligne(e) for e in (emails[0], emails[2], emails[3]))
    vieille.consenti_le = confirmee.consenti_le = trop_vieux
    confirmee.confirme_le = trop_vieux
    ancienne.consenti_le = ancienne.confirme_le = hors_plafond
    s.commit()

    assert purge_rgpd.purger_liste_attente(s, dry_run=True) == 2
    assert _ligne("vieille@example.com") is not None, "le dry-run ne touche à rien"
    assert purge_rgpd.purger_liste_attente(s) == 2
    assert _ligne("vieille@example.com") is None, "non confirmée depuis trop longtemps"
    assert _ligne("hors-plafond@example.com") is None, "confirmée, mais au-delà du plafond"
    assert _ligne("recente@example.com") is not None
    assert _ligne("confirmee@example.com") is not None


def test_la_politique_de_confidentialite_dit_ce_que_fait_la_purge():
    """La politique promet des durées ; la purge les applique. Si l'un bouge
    sans l'autre, la page ment."""
    page = open(os.path.join(RACINE, "frontend", "src", "public", "legal", "PolitiqueEnVigueur.jsx"),  # portée mot pour mot de l'ancienne pages/Confidentialite.jsx (retirée au retrait 2)
                encoding="utf-8").read()
    assert la.JOURS_SANS_CONFIRMATION == 30 and la.JOURS_CONSERVATION_CONFIRMEE == 730
    assert "effacée 30 jours après la demande" in page
    assert "au plus tard 24 mois après la confirmation" in page
    assert "deleted 30 days after the request" in page
    assert "most 24 months after confirmation" in page


# --- La page d'attente ----------------------------------------------------------

def test_le_formulaire_de_la_page_d_attente_parle_au_backend():
    """La page est servie par Caddy, hors de l'application : rien ne relie son
    formulaire à ce code, sauf ce test."""
    page = open(os.path.join(RACINE, "maintenance", "index.html"), encoding="utf-8").read()
    assert 'action="/api/liste-attente"' in page
    assert 'method="post"' in page
    for champ in ('name="email"', 'name="consentement" value="oui"', 'name="site"'):
        assert champ in page, champ
    case = re.search(r'<input type="checkbox"[^>]*>', page).group(0)
    assert "checked" not in case, "la case ne doit pas être cochée d'avance"


def test_le_texte_affiche_est_celui_qu_on_conserve():
    """La preuve conservée est `CONSENTEMENT_VERSION` : elle ne vaut que si le
    texte à l'écran est bien celui que la version désigne."""
    page = open(os.path.join(RACINE, "maintenance", "index.html"), encoding="utf-8").read()
    texte = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", page))
    for langue, phrase in la.CONSENTEMENT_TEXTE.items():
        assert phrase in texte, f"texte du consentement ({langue}) différent de la page"
