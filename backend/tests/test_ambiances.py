"""La page de l'invité : ambiances, ouvertures, formules d'accueil (ADR-010, D4/D5).

Ce que ces tests protègent :
  · chaque ambiance est LISIBLE (WCAG AA mesuré, pas supposé) : le texte sur
    le fond, la formule et les filets (accent) sur le fond, le libellé du
    bouton (fond) sur l'accent, le texte sur le papier ;
  · chaque type et chaque genre de fête a une ambiance et une ouverture ; le
    genre prime (un hommage ne lève pas de rideau) ;
  · les formules proposées existent dans les six langues, portent le
    prénom, et n'ont pas de genre ;
  · la formule rendue : la langue de l'invité, le repli, l'invité sans nom ;
  · un réglage inconnu est refusé ; la page invité reçoit sa carte.
"""
import json
import os
import re
import sys
import tempfile

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import ambiances as a          # noqa: E402
import genres                  # noqa: E402
import types_evenement         # noqa: E402
from tests.liens import jeton as _jeton, signe as _signe  # noqa: E402,F401

AA = 4.5


class _Ev:
    def __init__(self, **k):
        self.type, self.genre, self.ambiance, self.tete, self.formule, self.ouverture = (
            k.get("type", "mariage"), k.get("genre", ""), k.get("ambiance", ""),
            k.get("tete", "ornement"), k.get("formule", ""), k.get("ouverture", "auto"))


# --- Le registre -------------------------------------------------------------

@pytest.mark.parametrize("aid", sorted(a.AMBIANCES))
def test_chaque_ambiance_est_complete(aid):
    f = a.AMBIANCES[aid]
    for c in a.COULEURS:
        assert re.fullmatch(r"#[0-9A-Fa-f]{6}", f[c]), (aid, c)
    assert f["titre"] and f["texte"] and f["ornement"]
    assert f["nom"]["fr"] and f["nom"]["en"]


@pytest.mark.parametrize("aid", sorted(a.AMBIANCES))
def test_chaque_ambiance_est_lisible(aid):
    f = a.AMBIANCES[aid]
    assert a.contraste(f["encre"], f["fond"]) >= AA, "texte sur le fond"
    # La formule (petites capitales) et la date s'écrivent en accent.
    assert a.contraste(f["accent"], f["fond"]) >= AA, "accent sur le fond"
    # « Je serai là » : le fond écrit sur l'accent.
    assert a.contraste(f["fond"], f["accent"]) >= AA, "bouton"
    # Le bandeau « mis à jour » : le texte sur le papier.
    assert a.contraste(f["encre"], f["papier"]) >= AA, "texte sur le papier"


def test_le_contraste_est_bien_mesure():
    assert round(a.contraste("#000000", "#FFFFFF"), 1) == 21.0
    assert a.contraste("#777777", "#FFFFFF") < AA < a.contraste("#595959", "#FFFFFF")


def _fetes():
    return set(types_evenement.TYPES) | set(genres.GENRES)


def test_chaque_fete_a_une_ambiance_et_une_ouverture():
    for f in _fetes():
        assert a.PAR_DEFAUT.get(f) in a.AMBIANCES, f
        assert a.OUVERTURES.get(f) in {"enveloppe", "bougie", "voile", "rideau", "pagne",
                                         "parchemin", "lumiere", "directe"}, f


def test_les_ouvertures_validees_par_christian():
    """ADR-010 §9 (2026-11-19). Le genre prime sur le type."""
    attendu = {("mariage", ""): "enveloppe", ("mariage", "fiancailles"): "enveloppe",
               ("anniversaire", ""): "bougie", ("bapteme", ""): "voile",
               ("bapteme", "prenatal"): "voile", ("gala", ""): "rideau",
               ("mariage", "dot"): "pagne", ("anniversaire", "diplome"): "parchemin",
               ("conference", "hommage"): "lumiere", ("anniversaire", "retraite"): "directe"}
    for (t, g), o in attendu.items():
        assert a.ouverture(_Ev(type=t, genre=g)) == o, (t, g)
    assert a.ouverture(_Ev(type="mariage", ouverture="directe")) == "directe"


@pytest.mark.parametrize("cle", sorted(a.FORMULES))
def test_les_formules_proposees_sont_traduites_et_sans_genre(cle):
    bloc = a.FORMULES[cle]
    assert set(bloc) == set(a.LANGUES)
    for l, texte in bloc.items():
        assert "{prenom}" in texte, (cle, l)
    # Pas d'écriture inclusive ni d'accord : on ne sait pas qui lit.
    assert not re.search(r"·|\(e\)|\bcher\b|\bchère\b|attendu|invité", bloc["fr"]), bloc["fr"]


# --- La formule rendue -------------------------------------------------------

def test_formule_proposee_dans_la_langue_de_l_invite():
    ev = _Ev()
    assert a.formule(ev, "fr", "Mariam") == "Mariam, voici votre invitation"
    assert a.formule(ev, "en", "Mariam") == "Mariam, here is your invitation"
    assert a.formule(ev, "de", "Mariam") == "Mariam, voici votre invitation"   # langue inconnue


def test_formule_libre_par_langue_avec_repli():
    ev = _Ev(formule=json.dumps({"mode": "libre", "textes": {"fr": "Chère famille de {Prénom}", "en": "Dear {prénom}"}}))
    assert a.formule(ev, "en", "Ama") == "Dear Ama"
    assert a.formule(ev, "fr", "Ama") == "Chère famille de Ama"
    # Pas écrite en espagnol : la première langue écrite.
    assert a.formule(ev, "es", "Ama") == "Chère famille de Ama"


def test_sans_prenom_le_nom_puis_rien():
    ev = _Ev()
    assert a.formule(ev, "fr", "", "Traoré") == "Traoré, voici votre invitation"
    assert a.formule(ev, "fr", "", "") == ""
    sans = _Ev(formule=json.dumps({"mode": "libre", "textes": {"fr": "Bienvenue !"}}))
    assert a.formule(sans, "fr", "", "") == "Bienvenue !"


def test_aucune_formule_et_reglage_abime():
    assert a.formule(_Ev(formule='{"mode": "aucune"}'), "fr", "Ama") == ""
    assert a.formule(_Ev(formule="pas du json"), "fr", "Ama") == "Ama, voici votre invitation"


def test_valider_refuse_l_inconnu():
    for mauvais in ({"ambiance": "fluo"}, {"tete": "video"}, {"ouverture": "explosion"},
                    {"formule": {"mode": "proposee", "cle": "x"}},
                    {"formule": {"mode": "libre", "textes": {"de": "Hallo"}}},
                    {"formule": {"mode": "libre", "textes": {"fr": "x" * 141}}},
                    {"formule": {"mode": "libre", "textes": {"fr": "   "}}},
                    {"formule": "voici"}):
        with pytest.raises(a.ReglageInvalide):
            a.valider(mauvais)
    ok = a.valider({"ambiance": "", "tete": "photo", "ouverture": "directe",
                    "formule": {"mode": "libre", "textes": {"fr": "  Pour   {prénom} "}}})
    assert json.loads(ok["formule"]) == {"mode": "libre", "textes": {"fr": "Pour {prénom}"}}


# --- Par l'API -----------------------------------------------------------------

@pytest.fixture()
def client():
    from app import create_app
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def _fete(client, email, **corps):
    j = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "motdepasse123"}).get_json()["jeton"]
    h = {"Authorization": f"Bearer {j}"}
    # Une date lointaine par défaut : la base de test est partagée, et une fête
    # sans date tomberait dans la fenêtre du test de purge (test_api.py).
    ev = client.post("/api/evenements", headers=h, json={"type": "mariage", "date_ceremonie": "2031-06-14", **corps}).get_json()
    client.post(f"/api/evenements/{ev['id']}/invites", headers=h, json={"nom": "Ouédraogo", "prenom": "Mariam", "code": "MA1"})
    # Une fête payée : l'envoi (et donc le bandeau « mis à jour ») en dépend.
    from db import get_session
    from models import Evenement
    s = get_session()
    s.get(Evenement, ev["id"]).quota_invites = 150
    s.commit()
    return ev["id"], h


def test_la_page_invite_recoit_sa_carte(client):
    e, h = _fete(client, "carte-defaut@test.com")
    c = client.get(f"/api/rsvp/{e}/{_signe(e, 'MA1')}").get_json()["carte"]
    assert c["ambiance"]["id"] == "minuit_champagne" and c["ambiance"]["fond"] == "#15101B"
    assert c["formule"] == "Mariam, voici votre invitation"
    assert c["ouverture"] == "enveloppe" and c["tete"] == "ornement"


def test_l_organisateur_regle_sa_carte(client):
    e, h = _fete(client, "carte-regle@test.com")
    r = client.patch(f"/api/evenements/{e}", headers=h, json={
        "ambiance": "ciel", "ouverture": "directe", "tete": "photo",
        "formule": {"mode": "proposee", "cle": "affection"}})
    assert r.status_code == 200
    assert r.get_json()["carte"]["ambiance"] == "ciel"
    c = client.get(f"/api/rsvp/{e}/{_signe(e, 'MA1')}").get_json()["carte"]
    assert c["ambiance"]["id"] == "ciel" and c["ouverture"] == "directe"
    assert c["formule"] == "Pour Mariam, avec toute notre affection"
    # « photo » sans photo déposée : l'ornement, pas un trou.
    assert c["tete"] == "ornement"


def test_un_reglage_inconnu_est_refuse_et_rien_n_est_ecrit(client):
    e, h = _fete(client, "carte-refus@test.com")
    r = client.patch(f"/api/evenements/{e}", headers=h, json={"titre": "Autre", "ambiance": "fluo"})
    assert r.status_code == 400
    ev = client.get(f"/api/evenements/{e}", headers=h).get_json()
    assert ev["carte"]["ambiance"] == "" and ev["titre"] != "Autre"


# --- « Voir comme » (D6) : l'aperçu est la page, pas une imitation ------------

def test_l_apercu_d_un_invite_est_exactement_sa_page(client):
    e, h = _fete(client, "apercu-exact@test.com")
    page = client.get(f"/api/rsvp/{e}/{_signe(e, 'MA1')}?apercu=1").get_json()
    apercu = client.get(f"/api/evenements/{e}/apercu-invite?code=MA1", headers=h).get_json()
    assert apercu.pop("invites") == [{"code": "MA1", "prenom": "Mariam", "nom": "Ouédraogo"}]
    assert apercu == page


def test_sans_invite_un_exemple_jamais_enregistre(client):
    from db import get_session
    from models import Invite
    e, h = _fete(client, "apercu-exemple@test.com")
    avant = get_session().query(Invite).filter_by(evenement_id=e).count()
    r = client.get(f"/api/evenements/{e}/apercu-invite", headers=h).get_json()
    assert r["carte"]["formule"] == "Mariam, voici votre invitation"
    assert r["invite"]["prenom"] == "Mariam"
    s = get_session()
    s.expire_all()
    assert s.query(Invite).filter_by(evenement_id=e).count() == avant
    assert s.query(Invite).filter_by(evenement_id=e, code="exemple").count() == 0


def test_l_apercu_ne_compte_pas_d_ouverture_et_reste_prive(client):
    e, h = _fete(client, "apercu-prive@test.com")
    client.get(f"/api/evenements/{e}/apercu-invite?code=MA1", headers=h)
    liste = client.get(f"/api/evenements/{e}/invites", headers=h).get_json()
    assert not any(i.get("ouverte_le") for i in liste)
    assert client.get(f"/api/evenements/{e}/apercu-invite").status_code == 401
    autre = client.post("/api/auth/inscription", json={"email": "apercu-intrus@test.com", "mot_de_passe": "motdepasse123"}).get_json()["jeton"]
    assert client.get(f"/api/evenements/{e}/apercu-invite", headers={"Authorization": f"Bearer {autre}"}).status_code in (403, 404)


def test_l_apercu_whatsapp_change_d_adresse_quand_la_photo_change(client):
    import io
    from PIL import Image
    e, h = _fete(client, "og-version@test.com")
    assert "og:image" not in client.get(f"/api/og/{e}").get_data(as_text=True)

    def deposer(couleur):
        b = io.BytesIO()
        Image.new("RGB", (400, 300), couleur).save(b, "JPEG")
        b.seek(0)
        r = client.post(f"/api/evenements/{e}/photo", headers=h, data={"photo": (b, "p.jpg")},
                        content_type="multipart/form-data")
        assert r.status_code in (200, 201), r.get_data(as_text=True)
        page = client.get(f"/api/og/{e}").get_data(as_text=True)
        return re.search(r'og:image" content="([^"]+)"', page).group(1)

    un, deux = deposer("red"), deposer("blue")
    assert "cover?v=" in un and un != deux


# --- Le bandeau « mis à jour » (D5) ---------------------------------------------

def test_le_bandeau_ne_parait_que_si_l_info_change_apres_l_envoi(client):
    e, h = _fete(client, "maj-bandeau@test.com", date_ceremonie="2031-06-12", lieu_ceremonie="Mairie")
    inv = client.get(f"/api/evenements/{e}/invites", headers=h).get_json()[0]
    # Avant tout envoi : changer n'est pas un « changement » pour l'invité.
    client.patch(f"/api/evenements/{e}", headers=h, json={"lieu_ceremonie": "Mairie du 4e"})
    assert client.get(f"/api/rsvp/{e}/{_signe(e, 'MA1')}").get_json()["changements"] == []
    # L'invitation part, puis la date change : le bandeau le dit.
    assert client.post(f"/api/evenements/{e}/invites/{inv['id']}/envoi", headers=h, json={"canal": "whatsapp"}).status_code == 200
    assert client.get(f"/api/rsvp/{e}/{_signe(e, 'MA1')}").get_json()["changements"] == []
    client.patch(f"/api/evenements/{e}", headers=h, json={"date_ceremonie": "2031-06-19"})
    ch = client.get(f"/api/rsvp/{e}/{_signe(e, 'MA1')}").get_json()["changements"]
    assert ch == [{"champ": "date_ceremonie", "apres": "2031-06-19"}]
    # Un invité prévenu APRÈS le changement a reçu la bonne date : rien.
    client.post(f"/api/evenements/{e}/invites", headers=h, json={"nom": "Ba", "prenom": "Awa", "code": "AW2"})
    awa = [i for i in client.get(f"/api/evenements/{e}/invites", headers=h).get_json() if i["code"] == "AW2"][0]
    client.post(f"/api/evenements/{e}/invites/{awa['id']}/envoi", headers=h, json={"canal": "whatsapp"})
    assert client.get(f"/api/rsvp/{e}/{_signe(e, 'AW2')}").get_json()["changements"] == []


def test_un_moment_deplace_apres_l_envoi(client):
    e, h = _fete(client, "maj-moment@test.com")
    client.put(f"/api/evenements/{e}/moments", headers=h, json={"moments": [{"nom": "Dîner", "heure": "19:00", "lieu": "Salle A"}]})
    inv = client.get(f"/api/evenements/{e}/invites", headers=h).get_json()[0]
    assert client.post(f"/api/evenements/{e}/invites/{inv['id']}/envoi", headers=h, json={"canal": "whatsapp"}).status_code == 200
    m = client.get(f"/api/evenements/{e}/moments", headers=h).get_json()["moments"][0]
    client.put(f"/api/evenements/{e}/moments", headers=h, json={"moments": [{**m, "heure": "21:00"}]})
    ch = client.get(f"/api/rsvp/{e}/{_signe(e, 'MA1')}").get_json()["changements"]
    assert ch == [{"champ": "heure", "moment": "Dîner", "apres": "21:00"}]
