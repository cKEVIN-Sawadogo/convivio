"""
Le formulaire de contact — le seul endpoint public qui envoie un courriel.

Ce qu'il faut empêcher, et qui n'a rien à voir avec l'ergonomie
----------------------------------------------------------------
Un formulaire public relié à un envoyeur de courriel est deux choses à la
fois : un service rendu au visiteur, et un relais de pourriel offert à qui
passe. Ces tests portent sur la seconde.

Et une garantie que la page promet en toutes lettres sous le bouton : « rien
n'est enregistré ». Une promesse écrite à l'écran doit être éprouvée quelque
part, sinon c'est une intention.
"""

import os
import sys
import tempfile

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault(
    "DATABASE_URL",
    "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app          # noqa: E402
import config                       # noqa: E402
import contact                      # noqa: E402
import mailer                       # noqa: E402


class MailerEspion:
    """Retient ce qui serait parti, au lieu de l'envoyer."""
    def __init__(self):
        self.envois = []

    def envoyer(self, destinataire, sujet, corps, html=None, repondre_a=None):
        self.envois.append({"a": destinataire, "sujet": sujet, "corps": corps,
                            "repondre_a": repondre_a})


# L'adresse réelle vit dans le `.env` du serveur, jamais dans le dépôt : un
# courriel écrit en dur entre dans l'historique git pour toujours, et les
# moissonneurs de pourriel lisent les dépôts. Le test n'a besoin que d'une
# adresse dont il puisse vérifier qu'elle est bien celle qui a été configurée.
BOITE = "boite-de-test@example.invalid"


@pytest.fixture()
def client(monkeypatch):
    espion = MailerEspion()
    monkeypatch.setattr(mailer, "get_mailer", lambda: espion)
    monkeypatch.setattr(config, "CONTACT_EMAIL", BOITE, raising=False)
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        c.espion = espion
        yield c


def _message(**extra):
    m = {"nom": "Aïssata Traoré", "email": "aissata@example.com",
         "motif": "agence", "sujet": "Trois mariages en juin",
         "message": "Bonjour, je gère une agence à Montréal et j'aimerais voir une démonstration."}
    m.update(extra)
    return m


# --- Le chemin nominal ------------------------------------------------------

def test_le_message_arrive_dans_la_bonne_boite(client):
    r = client.post("/api/contact", json=_message())
    assert r.status_code == 200 and r.get_json()["envoye"] is True
    assert len(client.espion.envois) == 1
    envoi = client.espion.envois[0]
    assert envoi["a"] == BOITE
    assert "Aïssata Traoré" in envoi["corps"]
    assert "démonstration" in envoi["corps"]


def test_le_sujet_permet_de_trier_sans_ouvrir(client):
    """Le motif voyage jusqu'au sujet : la boîte se trie d'un coup d'œil."""
    client.post("/api/contact", json=_message(motif="agence"))
    assert "Agence" in client.espion.envois[0]["sujet"]


def test_on_repond_au_visiteur_pas_a_soi_meme(client):
    """`Reply-To`, et surtout PAS `From`.

    Mettre l'adresse du visiteur en expéditeur ferait tomber le message dans
    les indésirables : SPF et DKIM authentifient notre domaine, pas le sien.
    Sans Reply-To, il faudrait recopier l'adresse à la main à chaque réponse.
    """
    client.post("/api/contact", json=_message(email="aissata@example.com"))
    assert client.espion.envois[0]["repondre_a"] == "aissata@example.com"


# --- Ce qu'on refuse --------------------------------------------------------

@pytest.mark.parametrize("champ,valeur", [
    ("email", "pas-une-adresse"),
    ("email", ""),
    ("nom", ""),
    ("message", "salut"),   # sous MESSAGE_MIN : un robot, ou un doigt qui glisse
])
def test_les_entrees_invalides_sont_refusees_avec_un_motif(client, champ, valeur):
    r = client.post("/api/contact", json=_message(**{champ: valeur}))
    assert r.status_code == 400
    assert r.get_json()["erreur"]
    assert client.espion.envois == [], "rien ne doit partir sur un refus"


def test_un_message_demesure_est_refuse(client):
    r = client.post("/api/contact", json=_message(message="x" * 5000))
    assert r.status_code == 400
    assert client.espion.envois == []


def test_un_motif_inconnu_ne_casse_rien(client):
    """Un client qui invente une valeur ne provoque ni erreur ni fuite : on
    retombe sur « Autre ». Une liste blanche vaut mieux qu'un refus ici — le
    visiteur n'y est pour rien."""
    r = client.post("/api/contact", json=_message(motif="<script>"))
    assert r.status_code == 200
    assert "Autre" in client.espion.envois[0]["sujet"]


# --- Le piège ---------------------------------------------------------------

def test_le_piege_ne_dit_pas_qu_il_a_fonctionne(client):
    """Un champ caché rempli = un robot. On répond 200 SANS RIEN ENVOYER.

    Dire « refusé » apprendrait au robot à ne plus remplir le champ. Le
    silence est ce qui rend le piège durable.
    """
    r = client.post("/api/contact", json=_message(site="http://pourriel.example"))
    assert r.status_code == 200 and r.get_json()["envoye"] is True
    assert client.espion.envois == [], "le message d'un robot ne doit pas partir"


# --- La promesse écrite sous le bouton --------------------------------------

def test_rien_n_est_enregistre(client):
    """La page dit « rien n'est enregistré : ni votre nom, ni votre adresse ».

    On le vérifie par le seul moyen honnête : le module de contact ne connaît
    aucun modèle de base de données. S'il en importait un un jour, ce test
    tomberait — et la phrase sous le bouton deviendrait fausse au même moment.
    """
    source = open(contact.__file__, encoding="utf-8").read()
    for interdit in ("import models", "from models", "get_session", "session"):
        assert interdit not in source, (
            f"contact.py touche à « {interdit} » : la promesse « rien n'est "
            f"enregistré » ne tient plus")


def test_sans_boite_de_reception_on_le_dit_au_lieu_de_perdre_le_message(client, monkeypatch):
    monkeypatch.setattr(config, "CONTACT_EMAIL", "", raising=False)
    r = client.post("/api/contact", json=_message())
    assert r.status_code == 503
    assert "conviviotech.com" in r.get_json()["erreur"]


def test_une_panne_d_envoi_ne_fuite_pas_l_interieur(client, monkeypatch):
    def tombe(*a, **k):
        raise RuntimeError("Brevo a refusé l'envoi (401) : clé api-key invalide")
    monkeypatch.setattr(client.espion, "envoyer", tombe)
    r = client.post("/api/contact", json=_message())
    assert r.status_code == 502
    erreur = r.get_json()["erreur"]
    assert "Brevo" not in erreur and "api-key" not in erreur
