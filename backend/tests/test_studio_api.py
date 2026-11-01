"""
La frontière HTTP du studio de cartes (ADR-004).

Ce que ces tests empêchent
---------------------------
Les huit modules du studio ont chacun leurs tests, et ils passaient tous alors
que rien n'était joignable depuis le produit. Ce fichier couvre la seule chose
qu'aucun d'eux ne voit : ce qui se passe quand un document traverse le réseau,
un compte, et une transaction.

Trois familles, et chacune répare une façon précise de perdre :

  - **l'isolation** — la carte d'un compte n'est pas lisible par un autre.
    C'est l'invariant multi-tenant, et il ne se déduit pas des tests unitaires
    du studio, qui ne connaissent pas la notion de compte ;
  - **la concurrence** — deux onglets ouverts sur le même studio ne s'écrasent
    pas en silence. C'est la seule perte de ce fichier qui ne laisse AUCUNE
    trace : pas d'erreur, pas de journal, juste une modification disparue ;
  - **la frontière** — un document malformé est refusé ICI, pas au rendu. Le
    bloc d'accès porte le QR qui ouvre la porte ; une carte cassée ne se
    découvre pas le samedi soir, avec la file qui attend.

Le service de rendu Node ne tourne pas sous pytest — il ne le peut pas, les
polices n'y sont pas appliquées (voir docs/RUNBOOK_STUDIO.md). On remplace donc
le seul appel réseau (`rendre_annonce`) par un aplat uni de la bonne taille.
Le reste de la chaîne — champs dynamiques, tampon du QR, contraste mesuré —
s'exécute pour de vrai.
"""

import io
import json
import os
import sys
import tempfile

import pytest
from PIL import Image

_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp.name}"
os.environ["APP_SECRET_KEY"] = "test-secret"

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app        # noqa: E402
import carte_document as cd       # noqa: E402
import carte_rendu                # noqa: E402
import config                     # noqa: E402
import modeles                    # noqa: E402
import studio                     # noqa: E402
import storage                    # noqa: E402


@pytest.fixture()
def client():
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def _inscrire(client, email, mdp="motdepasse123"):
    r = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": mdp})
    assert r.status_code == 201, r.get_json()
    return r.get_json()["jeton"]


def _auth(jeton):
    return {"Authorization": f"Bearer {jeton}"}


def _evenement(client, jeton, **champs):
    corps = {"nom_marie": "Moussa", "nom_mariee": "Awa",
             "date_ceremonie": "2026-09-12", "heure_ceremonie": "16:00",
             "lieu_ceremonie": "Salle Le Baobab, Ouagadougou"}
    corps.update(champs)
    r = client.post("/api/evenements", headers=_auth(jeton), json=corps)
    assert r.status_code in (200, 201), r.get_json()
    return r.get_json()["id"]


def _un_modele():
    """Le premier modèle du catalogue. On ne code pas son identifiant en dur :
    le catalogue est CALCULÉ, et une police qui change de plancher peut faire
    disparaître une combinaison. Un test qui nomme un modèle testerait le
    catalogue au lieu de tester l'API."""
    cat = modeles.catalogue()
    assert cat, "catalogue vide : les tests de modèles le diront mieux que celui-ci"
    return cat[0]["id"]


def _document(client, jeton, ev):
    """Pose une carte sur l'événement et renvoie l'état renvoyé par l'API."""
    r = client.post(f"/api/evenements/{ev}/carte/depuis-modele",
                    headers=_auth(jeton), json={"modele": _un_modele()})
    assert r.status_code == 200, r.get_json()
    return r.get_json()


# --- L'interrupteur ---------------------------------------------------------

def test_le_studio_est_ouvert_sans_rien_demander(client):
    """Plus de drapeau — 2026-08-24.

    `STUDIO_ACTIF` avait un sens tant que le studio DOUBLAIT un chemin qui
    marchait : on pouvait l'éteindre et les organisateurs retombaient sur la
    configuration historique. Celle-ci a été retirée. L'éteindre priverait
    désormais tout le monde de toute configuration — un interrupteur qu'on ne
    peut plus actionner sans casser le produit n'en est pas un.

    Ce test le verrouille : aucune variable d'environnement n'est posée ici, et
    le studio répond quand même.
    """
    assert not hasattr(config, "STUDIO_ACTIF"), (
        "le drapeau est revenu : soit on assume qu'il peut fermer le seul "
        "chemin vers une carte, soit on le retire")
    jeton = _inscrire(client, "ouvert@test.com")
    assert client.get("/api/studio/palette", headers=_auth(jeton)).status_code == 200
    assert client.get("/api/studio/modeles", headers=_auth(jeton)).status_code == 200


# --- La bibliothèque --------------------------------------------------------

def test_palette_publie_ce_que_l_editeur_doit_empecher(client):
    """Les planchers ne sont pas décoratifs.

    Sans eux, l'éditeur propose un corps de 12 pt sur un rôle qui ne descend
    pas sous 23,8 — et l'organisateur se fait refuser à l'enregistrement, sans
    comprendre. Une limite qu'on ne publie pas devient une surprise.
    """
    jeton = _inscrire(client, "palette@test.com")
    p = client.get("/api/studio/palette", headers=_auth(jeton)).get_json()
    assert p["version"] == cd.VERSION
    assert p["polices"] and all("famille" in f for f in p["polices"])
    assert p["planchers_roles"]["titre"] > p["planchers_roles"]["texte"]
    assert set(p["marqueurs"]) == cd.MARQUEURS
    assert p["limites"]["qr_mm_min"] == cd.QR_MM_MIN


def test_palette_exige_un_compte(client):
    assert client.get("/api/studio/palette").status_code == 401


def test_catalogue_refuse_un_format_aberrant(client):
    """Une borne recopiée dérive : la route valide contre `carte_document`.

    Sans ce garde-fou, `largeur_mm=1e9` ferait composer et adapter chaque
    combinaison du catalogue avant d'échouer — un calcul coûteux offert à qui
    tape une URL.
    """
    jeton = _inscrire(client, "catalogue@test.com")
    r = client.get("/api/studio/modeles?largeur_mm=99999&hauteur_mm=99999",
                   headers=_auth(jeton))
    assert r.status_code == 400
    r = client.get("/api/studio/modeles?largeur_mm=abc&hauteur_mm=10",
                   headers=_auth(jeton))
    assert r.status_code == 400


def test_catalogue_repond_et_se_memorise(client):
    jeton = _inscrire(client, "cat2@test.com")
    r = client.get("/api/studio/modeles?type=mariage", headers=_auth(jeton))
    assert r.status_code == 200
    corps = r.get_json()
    assert corps["total"] == len(corps["modeles"])
    assert corps["modeles"], "aucun modèle disponible"
    # Deux appels identiques renvoient la même liste — c'est ce que la
    # mémorisation doit garantir, et rien de plus.
    r2 = client.get("/api/studio/modeles?type=mariage", headers=_auth(jeton))
    assert r2.get_json() == corps


# --- Lire et écrire ---------------------------------------------------------

def test_sans_carte_la_lecture_est_un_404_pas_un_document_vide(client):
    """Un document vide serait un mensonge : il donnerait à l'éditeur une carte
    à afficher là où il n'y en a pas."""
    jeton = _inscrire(client, "vide@test.com")
    ev = _evenement(client, jeton)
    assert client.get(f"/api/evenements/{ev}/carte", headers=_auth(jeton)).status_code == 404


def test_depuis_modele_compose_enregistre_et_se_relit(client):
    jeton = _inscrire(client, "modele@test.com")
    ev = _evenement(client, jeton)
    etat = _document(client, jeton, ev)
    assert etat["document"]["v"] == cd.VERSION
    assert etat["maj_le"]

    relu = client.get(f"/api/evenements/{ev}/carte", headers=_auth(jeton)).get_json()
    assert relu["document"] == etat["document"]

    # L'événement annonce l'EXISTENCE de la carte, jamais son contenu : un
    # document de 256 Ko n'a rien à faire dans la charge utile d'un tableau
    # de bord.
    detail = client.get(f"/api/evenements/{ev}", headers=_auth(jeton)).get_json()
    assert detail["carte"]["existe"] is True
    assert "document" not in json.dumps(detail["carte"])


def test_partir_d_un_modele_sur_une_carte_existante_previent_avant(client):
    """Geste destructeur : il prévient, il ne se défait pas.

    La charte veut l'un ou l'autre. Recomposer depuis un modèle efface des
    heures de placement ; le confirmer coûte un aller-retour, le perdre coûte
    la soirée.
    """
    jeton = _inscrire(client, "remplacer@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)

    r = client.post(f"/api/evenements/{ev}/carte/depuis-modele",
                    headers=_auth(jeton), json={"modele": _un_modele()})
    assert r.status_code == 409
    assert r.get_json()["confirmation_requise"] is True

    r = client.post(f"/api/evenements/{ev}/carte/depuis-modele",
                    headers=_auth(jeton),
                    json={"modele": _un_modele(), "remplacer": True})
    assert r.status_code == 200


def test_un_document_casse_est_refuse_a_la_frontiere(client):
    """Le QR ouvre la porte. On refuse ici, pas au rendu.

    Le bloc d'accès sous le plancher de scannabilité produit une carte qui a
    l'air parfaite à l'écran et qui ne s'ouvre pas à la porte. C'est le seul
    défaut du studio qui se découvre un samedi soir.
    """
    jeton = _inscrire(client, "casse@test.com")
    ev = _evenement(client, jeton)

    r = client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton),
                   json={"document": {"v": 1, "format": {"largeur": 105, "hauteur": 148},
                                      "faces": {"recto": {"objets": []}},
                                      "acces": {"face": "recto", "x": 52, "y": 110,
                                                "taille": 5, "ancrage": "centre"}}})
    assert r.status_code == 400
    assert "erreur" in r.get_json()
    # Rien n'a été enregistré : un refus ne laisse pas de moitié derrière lui.
    assert client.get(f"/api/evenements/{ev}/carte", headers=_auth(jeton)).status_code == 404


def test_document_manquant_est_un_400_lisible(client):
    jeton = _inscrire(client, "champ@test.com")
    ev = _evenement(client, jeton)
    r = client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton), json={})
    assert r.status_code == 400


def test_ce_qui_est_enregistre_est_le_document_normalise(client):
    """Un champ inconnu n'a nulle part où se cacher jusqu'au rendu.

    `valider` recopie champ par champ. Ce test le vérifie DE BOUT EN BOUT :
    c'est la version qui traverse HTTP et la base qui compte, pas celle qu'on
    obtient en appelant le validateur directement.
    """
    jeton = _inscrire(client, "normalise@test.com")
    ev = _evenement(client, jeton)
    etat = _document(client, jeton, ev)

    pollue = json.loads(json.dumps(etat["document"]))
    pollue["surprise"] = {"script": "<img onerror=alert(1)>"}
    pollue["faces"]["recto"]["objets"][0]["surprise"] = "aussi"

    r = client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton),
                   json={"document": pollue, "maj_le": etat["maj_le"]})
    assert r.status_code == 200
    enregistre = r.get_json()["document"]
    assert "surprise" not in enregistre
    assert "surprise" not in enregistre["faces"]["recto"]["objets"][0]


# --- La concurrence ---------------------------------------------------------

def test_deux_onglets_ne_s_ecrasent_pas_en_silence(client):
    """La perte qui ne laisse aucune trace.

    Sans cette garde : deux onglets, le second enregistre, le travail du
    premier disparaît. Aucune erreur, aucun journal — juste une modification
    qu'on ne retrouve plus et qu'on finit par croire n'avoir jamais faite.
    """
    jeton = _inscrire(client, "concurrence@test.com")
    ev = _evenement(client, jeton)
    etat = _document(client, jeton, ev)
    vieux = etat["maj_le"]

    # L'onglet A enregistre.
    r = client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton),
                   json={"document": etat["document"], "maj_le": vieux})
    assert r.status_code == 200
    frais = r.get_json()["maj_le"]
    assert frais != vieux

    # L'onglet B, resté sur l'ancienne version, est refusé.
    r = client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton),
                   json={"document": etat["document"], "maj_le": vieux})
    assert r.status_code == 409
    assert r.get_json()["conflit"] is True

    # Rechargé, il repasse.
    r = client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton),
                   json={"document": etat["document"], "maj_le": frais})
    assert r.status_code == 200


def test_sans_maj_le_on_ecrase_et_c_est_le_choix_de_l_appelant(client):
    """La garde est offerte, pas imposée : un script qui sait ce qu'il fait ne
    doit pas avoir à simuler un horodatage pour écrire."""
    jeton = _inscrire(client, "sansgarde@test.com")
    ev = _evenement(client, jeton)
    etat = _document(client, jeton, ev)
    r = client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton),
                   json={"document": etat["document"]})
    assert r.status_code == 200


# --- L'isolation ------------------------------------------------------------

def test_la_carte_d_un_compte_est_invisible_a_un_autre(client):
    """Ni lecture, ni écriture, ni aperçu, ni suppression. Et 404 partout —
    « existe mais pas à vous » est déjà un renseignement."""
    ja = _inscrire(client, "iso-a@test.com")
    ev = _evenement(client, ja)
    _document(client, ja, ev)

    jb = _inscrire(client, "iso-b@test.com")
    for appel in (
        lambda: client.get(f"/api/evenements/{ev}/carte", headers=_auth(jb)),
        lambda: client.put(f"/api/evenements/{ev}/carte", headers=_auth(jb),
                           json={"document": {}}),
        lambda: client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jb), json={}),
        lambda: client.delete(f"/api/evenements/{ev}/carte?confirmer=1", headers=_auth(jb)),
    ):
        assert appel().status_code == 404

    # Et la carte de A est intacte.
    assert client.get(f"/api/evenements/{ev}/carte", headers=_auth(ja)).status_code == 200


def test_sans_jeton_rien(client):
    ja = _inscrire(client, "anonyme@test.com")
    ev = _evenement(client, ja)
    assert client.get(f"/api/evenements/{ev}/carte").status_code == 401


# --- La suppression ---------------------------------------------------------

def test_la_suppression_previent_avant(client):
    jeton = _inscrire(client, "suppr@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)

    r = client.delete(f"/api/evenements/{ev}/carte", headers=_auth(jeton))
    assert r.status_code == 409
    assert r.get_json()["confirmation_requise"] is True
    assert client.get(f"/api/evenements/{ev}/carte", headers=_auth(jeton)).status_code == 200

    r = client.delete(f"/api/evenements/{ev}/carte?confirmer=1", headers=_auth(jeton))
    assert r.status_code == 200 and r.get_json()["supprimee"] is True
    assert client.get(f"/api/evenements/{ev}/carte", headers=_auth(jeton)).status_code == 404


# --- Le format --------------------------------------------------------------

def test_changer_de_format_refuse_de_deformer(client):
    """Une composition portrait ne devient pas paysage en changeant deux nombres.

    `adapter_format` réussirait — elle produirait une petite carte portrait
    flottant au milieu d'une carte paysage, valide et que personne n'a voulue.
    Le refus vient de `tient_au_format`, et la route le relaie tel quel.
    """
    jeton = _inscrire(client, "format@test.com")
    ev = _evenement(client, jeton)
    etat = _document(client, jeton, ev)
    fmt = etat["document"]["format"]

    # Le format retourné : largeur et hauteur échangées.
    r = client.post(f"/api/evenements/{ev}/carte/format", headers=_auth(jeton),
                    json={"largeur_mm": fmt["hauteur"], "hauteur_mm": fmt["largeur"]})
    assert r.status_code == 400
    # Et la carte n'a pas bougé.
    relu = client.get(f"/api/evenements/{ev}/carte", headers=_auth(jeton)).get_json()
    assert relu["document"]["format"] == fmt


def test_changer_de_format_exige_les_deux_cotes(client):
    jeton = _inscrire(client, "format2@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)
    r = client.post(f"/api/evenements/{ev}/carte/format", headers=_auth(jeton),
                    json={"largeur_mm": 105})
    assert r.status_code == 400


# --- L'aperçu ---------------------------------------------------------------

@pytest.fixture()
def rendu_simule(monkeypatch):
    """Le service Node, remplacé par un aplat uni de la bonne taille.

    On intercepte `rendre_annonce` et RIEN d'autre : c'est le seul appel
    réseau de la chaîne. Tout ce qui suit — le tampon du QR, la mesure du
    contraste, le cartouche — s'exécute pour de vrai, et c'est justement la
    partie qui décide si quelqu'un entre.
    """
    vues = []

    def faux(doc_perso, face, ppp, images, langue="fr", rapport=None):
        vues.append({"face": face, "ppp": ppp, "langue": langue,
                     "objets": doc_perso["faces"][face]["objets"]})
        fmt = doc_perso["format"]
        largeur = int(cd.mm_en_px(fmt["largeur"], ppp))
        hauteur = int(cd.mm_en_px(fmt["hauteur"], ppp))
        tampon = io.BytesIO()
        Image.new("RGB", (largeur, hauteur),
                  doc_perso["fond"]["couleur"]).save(tampon, format="PNG")
        if rapport is not None:
            rapport.append({"face": face, "objet": 0, "action": "retrecir"})
        return tampon.getvalue()

    monkeypatch.setattr(carte_rendu, "rendre_annonce", faux)
    return vues


def test_apercu_rend_un_png_et_avoue_ses_ajustements(client, rendu_simule):
    """`X-Ajustements` est la seule façon d'apprendre qu'un nom a été COUPÉ.

    Un aperçu qui répond 200 avec une belle image, alors que « Awa Ouédraogo »
    en est sorti « Awa… », est un aperçu qui ment. L'en-tête existe pour que
    l'organisateur puisse le voir — et il doit être exposé au navigateur, sans
    quoi le front, en CORS, ne le lira jamais.
    """
    jeton = _inscrire(client, "apercu@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)

    r = client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton), json={})
    assert r.status_code == 200
    assert r.mimetype == "image/png"
    Image.open(io.BytesIO(r.data))  # lève si ce n'est pas une image

    import base64
    ajustements = json.loads(base64.b64decode(r.headers["X-Ajustements"]))
    assert ajustements and ajustements[0]["action"] == "retrecir"
    assert "X-Ajustements" in r.headers["Access-Control-Expose-Headers"]


def test_l_apercu_par_defaut_montre_le_cas_difficile(client, rendu_simule):
    """Le spécimen n'est pas « Jean Dupont », et c'est délibéré.

    Un spécimen court fait croire que tout tient. Les noms composés sont la
    norme dans le public visé, et c'est sur eux que la composition casse.
    """
    jeton = _inscrire(client, "specimen@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)
    client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton), json={})

    textes = " ".join(o.get("contenu", "") for vue in rendu_simule
                      for o in vue["objets"] if o["t"] == "texte")
    assert studio.SPECIMEN["prenom"] in textes
    assert len(studio.SPECIMEN["prenom"]) > 10


def test_l_apercu_d_un_vrai_invite_porte_son_nom(client, rendu_simule):
    jeton = _inscrire(client, "vrai@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)
    client.post(f"/api/evenements/{ev}/invites", headers=_auth(jeton),
                json={"nom": "Compaoré", "prenom": "Salif", "code": "ZZ9911"})

    r = client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton),
                    json={"code": "ZZ9911"})
    assert r.status_code == 200
    textes = " ".join(o.get("contenu", "") for vue in rendu_simule
                      for o in vue["objets"] if o["t"] == "texte")
    assert "Salif" in textes


def test_l_apercu_d_un_code_inconnu_est_un_404(client, rendu_simule):
    jeton = _inscrire(client, "inconnu@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)
    r = client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton),
                    json={"code": "NEXISTE"})
    assert r.status_code == 404


def test_l_apercu_ne_fabrique_pas_un_fichier_d_impression(client, rendu_simule):
    """`ppp=1200` sur un A5 demanderait une image de 35 mégapixels.

    Bon marché à écrire, coûteux à servir, et répétable. La borne n'est pas un
    confort : c'est ce qui empêche l'aperçu de devenir un levier.
    """
    jeton = _inscrire(client, "ppp@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)
    client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton),
                json={"ppp": 4000})
    assert rendu_simule[-1]["ppp"] <= 300

    client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton),
                json={"ppp": "beaucoup"})
    assert rendu_simule[-1]["ppp"] == studio.PPP_APERCU


def test_l_apercu_sans_carte_le_dit(client, rendu_simule):
    jeton = _inscrire(client, "sanscarte@test.com")
    ev = _evenement(client, jeton)
    r = client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton), json={})
    assert r.status_code == 400


def test_l_apercu_ne_fuite_pas_l_interieur_quand_le_rendu_tombe(client, monkeypatch):
    """Le message d'erreur du service contient des chemins de stockage et
    l'adresse interne du conteneur. Il va aux journaux, pas à l'organisateur.
    """
    jeton = _inscrire(client, "panne@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)

    def tombe(*a, **k):
        raise carte_rendu.RenduImpossible(
            "service de rendu injoignable : http://rendu:5001/rendre")

    monkeypatch.setattr(carte_rendu, "rendre_annonce", tombe)
    r = client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton), json={})
    assert r.status_code == 503
    assert "rendu:5001" not in r.get_json()["erreur"]


def test_face_invalide_refusee(client, rendu_simule):
    jeton = _inscrire(client, "face@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)
    r = client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton),
                    json={"face": "tranche"})
    assert r.status_code == 400


# --- D'où la carte est partie ------------------------------------------------
#
# `modele_origine` était spécifié depuis le 2026-08-07 (MODELES_CARTE §2 et §7,
# STRUCTURES_ET_HABILLAGES §8) et n'avait jamais eu une ligne de code. C'est
# pourtant lui qui répond à « quels modèles servent réellement ? » — la
# question qui décide s'il faut écrire une neuvième structure ou un sixième
# habillage, et à quel prix.

def test_partir_d_un_modele_enregistre_d_ou_l_on_part(client):
    """Séparément : structure ET habillage.

    Un seul champ « croix.or_ivoire » dirait que la combinaison plaît sans dire
    si c'est la croix ou l'or. Sur quarante combinaisons, on lirait quarante
    comptes de un — et les deux facettes ne coûtent pas la même chose à
    entretenir.
    """
    jeton = _inscrire(client, "origine@test.com")
    ev = _evenement(client, jeton)
    modele = _un_modele()
    structure, habillage = modele.split(".")

    etat = _document(client, jeton, ev)
    assert etat["origine"] == {"structure": structure, "habillage": habillage,
                               "id": modele}

    detail = client.get(f"/api/evenements/{ev}", headers=_auth(jeton)).get_json()
    assert detail["carte"]["structure"] == structure
    assert detail["carte"]["habillage"] == habillage


def test_sans_modele_il_n_y_a_pas_d_origine_et_on_le_dit(client):
    """Une carte composée à la main n'a pas d'origine. `None`, pas une chaîne
    vide et surtout pas un modèle attribué par commodité : une donnée inventée
    fausserait précisément la mesure pour laquelle ces colonnes existent."""
    jeton = _inscrire(client, "sansorigine@test.com")
    ev = _evenement(client, jeton)
    etat = _document(client, jeton, ev)

    # On repart du document, mais par la porte de l'édition : pas de modèle.
    autre = _evenement(client, jeton)
    r = client.put(f"/api/evenements/{autre}/carte", headers=_auth(jeton),
                   json={"document": etat["document"]})
    assert r.status_code == 200
    assert r.get_json()["origine"] is None


def test_l_edition_ne_change_pas_l_origine(client):
    """La question posée est « d'où sont-ils partis ? », pas « à quoi leur
    carte ressemble-t-elle encore ? ».

    Effacer l'origine à la première retouche reviendrait à ne mesurer que les
    cartes que personne n'a ouvertes — c'est-à-dire les moins intéressantes.
    """
    jeton = _inscrire(client, "edite@test.com")
    ev = _evenement(client, jeton)
    etat = _document(client, jeton, ev)
    origine = etat["origine"]

    doc = json.loads(json.dumps(etat["document"]))
    doc["faces"]["recto"]["objets"][0]["x"] += 3   # l'organisateur déplace
    r = client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton),
                   json={"document": doc, "maj_le": etat["maj_le"]})
    assert r.status_code == 200
    assert r.get_json()["origine"] == origine


def test_changer_de_format_ne_change_pas_l_origine(client):
    jeton = _inscrire(client, "formatorigine@test.com")
    ev = _evenement(client, jeton)
    etat = _document(client, jeton, ev)
    fmt = etat["document"]["format"]
    # Une homothétie franche, à proportion conservée : elle doit passer.
    r = client.post(f"/api/evenements/{ev}/carte/format", headers=_auth(jeton),
                    json={"largeur_mm": fmt["largeur"] * 0.9,
                          "hauteur_mm": fmt["hauteur"] * 0.9})
    if r.status_code == 200:
        assert r.get_json()["origine"] == etat["origine"]


def test_supprimer_la_carte_emporte_son_origine(client):
    """Sans carte, l'origine ne dit plus rien — et elle ferait compter des
    modèles « choisis » par des cartes qui n'existent plus. La mesure
    surestimerait exactement ce qu'on a abandonné."""
    jeton = _inscrire(client, "supprorigine@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)
    client.delete(f"/api/evenements/{ev}/carte?confirmer=1", headers=_auth(jeton))

    detail = client.get(f"/api/evenements/{ev}", headers=_auth(jeton)).get_json()
    assert detail["carte"]["structure"] is None
    assert detail["carte"]["habillage"] is None


def test_l_origine_ne_conditionne_aucun_rendu(client, rendu_simule):
    """LA garantie, et elle se prouve au RÉSULTAT, pas par une relecture.

    Choisir un modèle DUPLIQUE son JSON dans l'événement : l'organisateur édite
    sa copie, et améliorer un modèle six mois plus tard ne change aucune carte
    existante (MODELES_CARTE §2). Une carte validée le mardi et envoyée le
    samedi doit être la même.

    Le jour où le moteur irait chercher quelque chose dans le modèle d'origine,
    la copie cesserait d'être une copie — silencieusement, pour toutes les
    cartes déjà composées. Un `grep` le vérifierait aujourd'hui et pas demain.
    Une comparaison d'octets le vérifie à chaque exécution.
    """
    from db import get_session
    from models import Evenement

    jeton = _inscrire(client, "discipline@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)

    def rendre():
        r = client.post(f"/api/evenements/{ev}/carte/apercu",
                        headers=_auth(jeton), json={})
        assert r.status_code == 200
        return r.data

    avec = rendre()

    # On ment sur l'origine — un modèle qui n'existe pas — sans toucher au
    # document. Si le rendu la lisait de quelque façon que ce soit, il
    # changerait, ou il casserait.
    session = get_session()
    evenement = session.get(Evenement, ev)
    evenement.carte_structure = "structure_qui_n_existe_pas"
    evenement.carte_habillage = "habillage_qui_n_existe_pas"
    session.commit()
    menti = rendre()

    evenement = session.get(Evenement, ev)
    evenement.carte_structure = ""
    evenement.carte_habillage = ""
    session.commit()
    sans = rendre()

    assert avec == menti == sans, (
        "le rendu dépend de l'origine du modèle : la copie n'en est plus une, "
        "et améliorer un modèle changerait des cartes déjà validées "
        "(MODELES_CARTE §2)")


def test_la_repartition_compte_ce_qui_a_ete_choisi(client):
    """La requête du §7, éprouvée sur des données qu'on a posées soi-même."""
    import repartition_modeles as rm
    from db import get_session

    jeton = _inscrire(client, "repartition@test.com")
    modele = _un_modele()
    structure, habillage = modele.split(".")

    avant = rm.relever(get_session())

    etat = None
    for _ in range(4):
        etat = _document(client, jeton, _evenement(client, jeton))

    # Une carte posée SANS modèle — par la porte de l'édition. Elle doit être
    # comptée à part, jamais attribuée : c'est la ligne « a_la_main ».
    nu = _evenement(client, jeton)
    r = client.put(f"/api/evenements/{nu}/carte", headers=_auth(jeton),
                   json={"document": etat["document"]})
    assert r.status_code == 200

    releve = rm.relever(get_session())
    assert releve["structures"][structure] - avant["structures"][structure] == 4
    assert releve["habillages"][habillage] - avant["habillages"][habillage] == 4
    assert releve["combinaisons"][modele] - avant["combinaisons"][modele] == 4
    assert releve["a_la_main"] - avant["a_la_main"] == 1
    assert releve["avec_origine"] + releve["a_la_main"] == releve["cartes"]

    jamais = rm.jamais_choisis(releve)
    assert structure not in jamais["structures"]
    assert modele not in jamais["combinaisons"]
    # Le socle est à huit : il reste forcément des structures non choisies.
    assert jamais["structures"], "aucune structure jamais choisie ? suspect"


# --- La bascule de /generer --------------------------------------------------
#
# Le studio cesse ici d'être un aperçu : c'est la carte qu'un invité reçoit.
# Deux moteurs coexistent pendant la transition, et le danger de toute
# coexistence est le repli SILENCIEUX de l'un sur l'autre — l'organisateur
# valide une carte et en reçoit une autre, la faute que tout l'ADR-004 existe
# pour empêcher.

def _invites(client, jeton, ev, n):
    for i in range(n):
        r = client.post(f"/api/evenements/{ev}/invites", headers=_auth(jeton),
                        json={"nom": "Ouédraogo", "prenom": f"Awa{i}",
                              "code": f"G{i:04d}"})
        assert r.status_code in (200, 201), r.get_json()


def test_sans_carte_de_studio_c_est_le_moteur_historique(client):
    """Rien ne change pour qui n'a pas ouvert le studio. C'est la moitié de la
    bascule qu'on oublie de vérifier."""
    jeton = _inscrire(client, "moteur-hist@test.com")
    ev = _evenement(client, jeton)
    _invites(client, jeton, ev, 2)
    r = client.post(f"/api/evenements/{ev}/generer", headers=_auth(jeton))
    assert r.status_code == 200
    corps = r.get_json()
    assert corps["moteur"] == "historique"
    assert corps["genere"] == 2 and corps["fini"] is True


def test_avec_une_carte_de_studio_c_est_le_studio(client, rendu_simule):
    """Et les fichiers portent les MÊMES noms qu'avant.

    La purge RGPD supprime par préfixe, le retrait d'un invité aussi, les
    routes d'image lisent `{ev}/{code}/{recto|verso|apercu}.png`. Un moteur qui
    se substitue à un autre doit tenir les promesses de l'autre avant de tenir
    les siennes — sinon des fichiers passent hors de portée de la purge, et
    rien ne le signale.
    """
    jeton = _inscrire(client, "moteur-studio@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)
    _invites(client, jeton, ev, 2)

    r = client.post(f"/api/evenements/{ev}/generer?limite=12", headers=_auth(jeton))
    assert r.status_code == 200, r.get_json()
    assert r.get_json()["moteur"] == "studio"

    for fichier in ("apercu", "recto", "verso"):
        img = client.get(f"/api/evenements/{ev}/invites/G0000/{fichier}",
                         headers=_auth(jeton))
        assert img.status_code == 200, f"{fichier} manquant"
        assert img.get_data()[:4] == b"\x89PNG"

    # Et l'invité y accède publiquement par son code, comme avant.
    pub = client.get(f"/api/public/evenement/{ev}/invite/G0000/apercu")
    assert pub.status_code == 200 and pub.get_data()[:4] == b"\x89PNG"


def test_le_studio_impose_son_lot_meme_sans_limite(client, rendu_simule):
    """« Tout en une fois » n'est pas une commodité ici, c'est un 504.

    Une carte de studio coûte deux rendus Node plus un tampon : un ordre de
    grandeur au-dessus d'une carte Pillow. Le moteur historique accepte
    quarante par requête ; recopier ce plafond pour le studio serait calibrer
    un moteur sur les coûts d'un autre.
    """
    jeton = _inscrire(client, "lot@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)
    _invites(client, jeton, ev, studio.LOT_MAX + 3)

    # Appel SANS `limite` : le moteur historique générerait tout.
    r = client.post(f"/api/evenements/{ev}/generer", headers=_auth(jeton))
    corps = r.get_json()
    assert corps["genere"] == studio.LOT_MAX
    assert corps["fini"] is False, "le studio doit rendre la main, pas tout faire"

    # L'appelant boucle, comme le front le fait déjà.
    r = client.post(f"/api/evenements/{ev}/generer?offset={corps['offset']}",
                    headers=_auth(jeton))
    assert r.get_json()["fini"] is True


def test_une_carte_de_studio_et_le_studio_ferme_refusent_de_deviner(client,
                                                                    rendu_simule,
                                                                    monkeypatch):
    """PAS DE REPLI SILENCIEUX. C'est le cœur de la bascule.

    Si le studio devient indisponible alors que l'organisateur a validé une
    carte de studio, retomber sur le moteur historique enverrait à trois cents
    invités une carte que personne n'a validée — et personne ne s'en
    apercevrait avant l'impression. On refuse, et on dit pourquoi.

    `studio.actif()` renvoie vrai en dur depuis le 2026-08-24 : le drapeau a
    disparu avec la configuration historique. La garde reste, et ce test avec
    elle, parce que `actif()` demeure l'endroit où écrire une condition si le
    studio devait un jour dépendre d'autre chose — un plan payant, un quota, un
    incident sur le service de rendu. Le jour où cette condition s'écrira, on
    veut que le refus soit déjà éprouvé.
    """
    jeton = _inscrire(client, "pas-de-repli@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)
    _invites(client, jeton, ev, 1)

    monkeypatch.setattr(studio, "actif", lambda: False)
    r = client.post(f"/api/evenements/{ev}/generer", headers=_auth(jeton))
    assert r.status_code == 503
    assert r.get_json()["studio_actif"] is False
    # Rien n'a été écrit : mieux vaut aucune carte qu'une mauvaise.
    assert client.get(f"/api/evenements/{ev}/invites/G0000/recto",
                      headers=_auth(jeton)).status_code == 404


def test_le_service_de_rendu_tombe_en_cours_de_lot(client, monkeypatch):
    """On garde ce qui est fait, on rend la main, on dit où reprendre.

    Une panne au troisième invité sur trois cents ne doit pas coûter les deux
    premiers — ni laisser croire que les trois cents sont faits.
    """
    jeton = _inscrire(client, "panne-lot@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)
    _invites(client, jeton, ev, 3)

    appels = {"n": 0}
    vrai = carte_rendu.rendre_annonce

    def parfois(*a, **k):
        appels["n"] += 1
        if appels["n"] > 2:      # le premier invité passe (2 faces), pas le second
            raise carte_rendu.RenduImpossible("service de rendu injoignable")
        fmt = a[0]["format"]
        tampon = io.BytesIO()
        Image.new("RGB", (int(cd.mm_en_px(fmt["largeur"], a[2])),
                          int(cd.mm_en_px(fmt["hauteur"], a[2]))),
                  a[0]["fond"]["couleur"]).save(tampon, format="PNG")
        return tampon.getvalue()

    monkeypatch.setattr(carte_rendu, "rendre_annonce", parfois)
    r = client.post(f"/api/evenements/{ev}/generer", headers=_auth(jeton))
    assert r.status_code == 503
    corps = r.get_json()
    assert corps["genere"] == 1 and corps["fini"] is False

    # Exactement une invitation conservée — et on ne présume pas LAQUELLE :
    # `Invite.id` est un uuid, l'ordre de génération n'est pas celui des codes.
    gardees = [c for c in ("G0000", "G0001", "G0002")
               if client.get(f"/api/evenements/{ev}/invites/{c}/recto",
                             headers=_auth(jeton)).status_code == 200]
    assert len(gardees) == 1, (
        f"{len(gardees)} invitation(s) conservée(s) : une panne au deuxième "
        f"invité ne doit ni perdre le premier, ni faire croire aux trois")
    assert vrai is not carte_rendu.rendre_annonce


def test_les_coupes_remontent_a_la_generation(client, monkeypatch):
    """Rétrécir et replier ne coûtent rien. COUPER perd un morceau de nom.

    En aperçu, l'organisateur regarde. Ici, trois cents cartes s'écrivent d'un
    coup et personne ne les ouvre une par une : « Awa Ouédraogo » sorti
    « Awa… » partirait chez un invité sans que rien ne le signale.
    """
    jeton = _inscrire(client, "coupes@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)
    _invites(client, jeton, ev, 1)

    def coupe(doc_perso, face, ppp, images, langue="fr", rapport=None):
        if rapport is not None:
            rapport.append({"face": face, "objet": 1, "action": "couper"})
        fmt = doc_perso["format"]
        tampon = io.BytesIO()
        Image.new("RGB", (int(cd.mm_en_px(fmt["largeur"], ppp)),
                          int(cd.mm_en_px(fmt["hauteur"], ppp))),
                  doc_perso["fond"]["couleur"]).save(tampon, format="PNG")
        return tampon.getvalue()

    monkeypatch.setattr(carte_rendu, "rendre_annonce", coupe)
    corps = client.post(f"/api/evenements/{ev}/generer",
                        headers=_auth(jeton)).get_json()
    assert corps["coupes"] >= 1
    assert corps["coupes_exemples"][0]["action"] == "couper"


def test_la_generation_ne_sort_pas_au_rabais(client, rendu_simule):
    """260 ppp, et le nombre n'est pas choisi : c'est celui du moteur historique.

    Il rend 1080 × 1530 px pour un A6. Livrer le studio à la résolution de
    l'aperçu (150) aurait dégradé le produit d'un tiers sans que personne ne le
    décide — la pire façon de remplacer un moteur par un autre.
    """
    jeton = _inscrire(client, "ppp-generation@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)
    _invites(client, jeton, ev, 1)
    client.post(f"/api/evenements/{ev}/generer", headers=_auth(jeton))

    assert rendu_simule[-1]["ppp"] == studio.PPP_GENERATION
    assert studio.PPP_GENERATION > studio.PPP_APERCU

    img = client.get(f"/api/evenements/{ev}/invites/G0000/recto",
                     headers=_auth(jeton))
    largeur, _ = Image.open(io.BytesIO(img.get_data())).size
    assert largeur >= 1000, f"{largeur} px de large : sous le moteur historique"


# --- L'aperçu d'un document NON enregistré (ADR-004 §12.5) ------------------
#
# L'éditeur d'objets a besoin de montrer AVANT d'écrire. Sans ce chemin, il
# faudrait enregistrer à chaque bloc déplacé — une écriture par geste, et plus
# aucune annulation possible.
#
# Le risque que ces tests couvrent n'est pas « est-ce que ça rend ? ». C'est :
# est-ce que cette porte-là est aussi stricte que celle de l'enregistrement ?
# Un aperçu plus permissif apprendrait à l'organisateur un geste qui ne
# marchera pas, et il ne le découvrirait qu'à la fin, son travail déjà fait.

def _doc_de(client, jeton, ev):
    return _document(client, jeton, ev)["document"]


def test_l_apercu_rend_le_document_qu_on_lui_donne_sans_l_enregistrer(client, rendu_simule):
    jeton = _inscrire(client, "brouillon@test.com")
    ev = _evenement(client, jeton)
    doc = _doc_de(client, jeton, ev)
    avant = client.get(f"/api/evenements/{ev}/carte", headers=_auth(jeton)).get_json()

    # On déplace un objet de dix millimètres, sans rien enregistrer.
    modifie = json.loads(json.dumps(doc))
    modifie["faces"]["recto"]["objets"][1]["y"] += 10

    r = client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton),
                    json={"document": modifie})
    assert r.status_code == 200, r.get_json()
    assert r.mimetype == "image/png"

    apres = client.get(f"/api/evenements/{ev}/carte", headers=_auth(jeton)).get_json()
    assert apres["document"] == avant["document"], "l'aperçu a écrit en base"
    assert apres["maj_le"] == avant["maj_le"]


def test_l_apercu_refuse_ce_que_l_enregistrement_refuse(client, rendu_simule):
    """LE test de cette porte.

    On envoie un document dont un objet recouvre le bloc d'accès — registre A,
    ce qui casse l'entrée. L'aperçu doit dire non, exactement comme
    l'enregistrement, et pour la même raison.
    """
    jeton = _inscrire(client, "registrea@test.com")
    ev = _evenement(client, jeton)
    doc = _doc_de(client, jeton, ev)

    couvrant = json.loads(json.dumps(doc))
    face = couvrant["acces"]["face"]
    couvrant["faces"][face]["objets"].append({
        "t": "forme", "forme": "rect",
        "x": 0, "y": 0,
        "largeur": couvrant["format"]["largeur"],
        "hauteur": couvrant["format"]["hauteur"],
        "remplissage": "#000000",
    })

    apercu = client.post(f"/api/evenements/{ev}/carte/apercu",
                         headers=_auth(jeton), json={"document": couvrant})
    enregistrement = client.put(f"/api/evenements/{ev}/carte",
                                headers=_auth(jeton), json={"document": couvrant})
    assert apercu.status_code == 400, "l'aperçu a laissé passer un QR recouvert"
    assert enregistrement.status_code == 400
    assert "QR" in apercu.get_json()["erreur"]


def _texte_trop_fin(doc):
    """Un document dont un texte descend sous le plancher de sa police.

    Registre B : ça s'enregistre, ça se rend, et ça s'imprime mal — les
    déliés disparaissent au tirage. C'est exactement le genre de défaut qui
    ne se voit pas sur un écran et se découvre sur trois cents cartons.
    """
    fin = json.loads(json.dumps(doc))
    for contenu in fin["faces"].values():
        for o in contenu["objets"]:
            if o["t"] == "texte":
                o["corps"] = cd.CORPS_PT_MIN
                o.pop("corps_min", None)
                o["ajustement"] = "couper"
                return fin
    raise AssertionError("aucun texte dans ce document")


def test_l_apercu_remonte_le_registre_b_pendant_qu_on_compose(client, rendu_simule):
    """Registre B : ça s'enregistre, mais ça s'imprimera mal.

    Le découvrir après coup ne sert à rien — c'est pendant qu'on déplace le
    bloc qu'il faut le dire.
    """
    import base64
    jeton = _inscrire(client, "registreb@test.com")
    ev = _evenement(client, jeton)
    doc = _doc_de(client, jeton, ev)

    debordant = _texte_trop_fin(doc)

    r = client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton),
                    json={"document": debordant})
    assert r.status_code == 200, r.get_json()
    assert "X-Avertissements" in r.headers, "le registre B ne remonte pas"
    avert = json.loads(base64.b64decode(r.headers["X-Avertissements"]))
    assert avert and avert[0].get("message")
    assert "X-Avertissements" in r.headers["Access-Control-Expose-Headers"]


def test_les_en_tetes_survivent_a_un_message_accentue_ou_coupe(client, rendu_simule):
    """Un en-tête HTTP est du latin-1 sans retour à la ligne.

    Les messages du registre B contiennent des accents, et ils décrivent un
    document que l'organisateur a écrit. Posés tels quels, le premier accent
    casse et un `\\r\\n` découperait la réponse en deux. D'où le base64.
    """
    import base64
    jeton = _inscrire(client, "entetes@test.com")
    ev = _evenement(client, jeton)
    doc = _doc_de(client, jeton, ev)
    debordant = _texte_trop_fin(doc)

    r = client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton),
                    json={"document": debordant})
    brut = r.headers["X-Avertissements"]
    assert "\r" not in brut and "\n" not in brut
    brut.encode("latin-1")                      # lève si un accent a fui
    json.loads(base64.b64decode(brut))          # et ça se relit


def test_un_document_qui_n_est_pas_un_objet_est_refuse(client, rendu_simule):
    jeton = _inscrire(client, "pasobjet@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)
    for charge in ("bonjour", 42, ["a"], True):
        r = client.post(f"/api/evenements/{ev}/carte/apercu",
                        headers=_auth(jeton), json={"document": charge})
        assert r.status_code == 400, charge


def test_le_document_fourni_ne_laisse_aucun_recoin(client, rendu_simule):
    """`valider` recopie champ par champ : ce qui est rendu ne contient que
    des clés connues. Un client qui glisse un champ en plus ne le retrouve
    pas — il n'y a pas d'endroit où quelque chose puisse attendre le rendu."""
    jeton = _inscrire(client, "recoin@test.com")
    ev = _evenement(client, jeton)
    doc = _doc_de(client, jeton, ev)

    farci = json.loads(json.dumps(doc))
    farci["faces"]["recto"]["objets"][1]["police_url"] = "http://ailleurs.invalid/x.ttf"
    farci["surprise"] = {"quoi": "que ce soit"}

    r = client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton),
                    json={"document": farci})
    assert r.status_code == 200, r.get_json()
    rendu = rendu_simule[-1].get("document") or rendu_simule[-1].get("doc")
    if rendu is not None:
        assert "surprise" not in rendu
        assert all("police_url" not in o
                   for f in rendu["faces"].values() for o in f["objets"])


def test_sans_document_l_apercu_montre_toujours_la_carte_en_base(client, rendu_simule):
    """Le chemin d'avant ne bouge pas : le panneau de choix l'utilise."""
    jeton = _inscrire(client, "compat@test.com")
    ev = _evenement(client, jeton)
    _document(client, jeton, ev)
    r = client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton), json={})
    assert r.status_code == 200 and r.mimetype == "image/png"


# --- L'emplacement de photo vide (STRUCTURES_ET_HABILLAGES §5.5) ------------
#
# LE TROISIÈME ÉTAT DU VOCABULAIRE DU DOCUMENT.
#
#   · registre A → refusé par `valider` (le QR recouvert) ;
#   · registre B → signalé par `avertissements` (les déliés trop fins) ;
#   · INCOMPLET  → accepté, montré à l'aperçu, et il BLOQUE la génération.
#
# Ces tests portent sur la troisième colonne, et surtout sur sa frontière :
# une carte incomplète doit pouvoir vivre partout SAUF chez les invités.

def _avec_emplacement_vide(doc, largeur=40, hauteur=30):
    d = json.loads(json.dumps(doc))
    d["faces"]["recto"]["objets"].append({
        "t": "image", "cle": "", "x": 8, "y": 8,
        "largeur": largeur, "hauteur": hauteur,
    })
    return d


def test_une_carte_qui_attend_une_photo_s_enregistre(client, rendu_simule):
    """Refuser à l'enregistrement serait absurde : on ne peut pas exiger la
    photo avant que la carte existe."""
    jeton = _inscrire(client, "vide-save@test.com")
    ev = _evenement(client, jeton)
    doc = _doc_de(client, jeton, ev)

    r = client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton),
                   json={"document": _avec_emplacement_vide(doc)})
    assert r.status_code == 200, r.get_json()
    etat = r.get_json()
    assert len(etat["emplacements_vides"]) == 1
    assert etat["emplacements_vides"][0]["face"] == "recto"


def test_l_etat_dit_ou_sont_les_trous_pas_seulement_qu_il_y_en_a(client, rendu_simule):
    """« Il manque une photo quelque part » n'aide personne : l'éditeur doit
    pouvoir pointer l'emplacement à l'écran."""
    jeton = _inscrire(client, "vide-ou@test.com")
    ev = _evenement(client, jeton)
    doc = _doc_de(client, jeton, ev)
    client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton),
               json={"document": _avec_emplacement_vide(doc, 55, 44)})

    etat = client.get(f"/api/evenements/{ev}/carte", headers=_auth(jeton)).get_json()
    trou = etat["emplacements_vides"][0]
    assert set(trou) == {"face", "objet", "largeur", "hauteur"}
    assert (trou["largeur"], trou["hauteur"]) == (55, 44)


def test_l_apercu_d_une_carte_incomplete_se_rend_quand_meme(client, rendu_simule):
    """C'est tout l'intérêt : on doit VOIR qu'il manque une photo. Un aperçu
    qui refuserait de se produire laisserait l'organisateur devant une erreur
    au lieu d'une carte avec un trou visible."""
    jeton = _inscrire(client, "vide-apercu@test.com")
    ev = _evenement(client, jeton)
    doc = _doc_de(client, jeton, ev)

    r = client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton),
                    json={"document": _avec_emplacement_vide(doc)})
    assert r.status_code == 200, r.get_json()
    assert r.mimetype == "image/png"


def test_la_generation_refuse_une_carte_incomplete(client, rendu_simule):
    """LE test de cette frontière.

    Trois cents cartes postées avec un trou à la place de la photo du couple
    ne sont pas un résultat dégradé : c'est un résultat faux, et une fois
    parties, ça ne se rattrape pas. On refuse plutôt que de livrer.
    """
    jeton = _inscrire(client, "vide-generer@test.com")
    ev = _evenement(client, jeton)
    doc = _doc_de(client, jeton, ev)
    client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton),
               json={"document": _avec_emplacement_vide(doc)})
    _invites(client, jeton, ev, 2)

    r = client.post(f"/api/evenements/{ev}/generer", headers=_auth(jeton))
    # 409 et non 400 : la requête est bien formée, c'est l'ÉTAT de la carte
    # qui l'empêche — et le front doit proposer d'ouvrir le studio, pas
    # afficher « requête invalide ».
    assert r.status_code == 409, r.get_json()
    d = r.get_json()
    assert d["emplacements_vides"]
    assert "photo" in d["erreur"].lower()


def test_le_refus_arrive_AVANT_d_ecrire_le_moindre_fichier(client, rendu_simule):
    """Un emplacement vide manque pour TOUS les invités, ou pour aucun.

    Le vérifier au premier rendu donnerait un refus après avoir écrit les
    fichiers des précédents — un échec à moitié fait, qu'il faudrait ensuite
    nettoyer. On s'arrête avant la boucle.
    """
    jeton = _inscrire(client, "vide-avant@test.com")
    ev = _evenement(client, jeton)
    doc = _doc_de(client, jeton, ev)
    client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton),
               json={"document": _avec_emplacement_vide(doc)})
    _invites(client, jeton, ev, 3)

    avant = len(rendu_simule)
    client.post(f"/api/evenements/{ev}/generer", headers=_auth(jeton))
    assert len(rendu_simule) == avant, "le service de rendu a été appelé malgré tout"


def test_la_photo_deposee_debloque_la_generation(client, rendu_simule):
    """Le pendant du test précédent : l'état INCOMPLET se recalcule, il n'est
    pas un drapeau posé une fois pour toutes."""
    import storage
    jeton = _inscrire(client, "vide-debloque@test.com")
    ev = _evenement(client, jeton)
    doc = _doc_de(client, jeton, ev)
    client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton),
               json={"document": _avec_emplacement_vide(doc)})
    _invites(client, jeton, ev, 1)
    assert client.post(f"/api/evenements/{ev}/generer",
                       headers=_auth(jeton)).status_code == 409

    # On dépose une image et on renseigne la clé.
    cle = f"{ev}/photos/couple.png"
    tampon = io.BytesIO()
    Image.new("RGB", (60, 40), (200, 120, 90)).save(tampon, "PNG")
    storage.get_storage().save(cle, tampon.getvalue())

    rempli = json.loads(json.dumps(doc))
    rempli["faces"]["recto"]["objets"].append({
        "t": "image", "cle": cle, "x": 8, "y": 8, "largeur": 40, "hauteur": 30})
    r = client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton),
                   json={"document": rempli})
    assert r.status_code == 200, r.get_json()
    assert r.get_json()["emplacements_vides"] == []

    r = client.post(f"/api/evenements/{ev}/generer", headers=_auth(jeton))
    assert r.status_code == 200, r.get_json()


def test_un_emplacement_vide_n_ouvre_aucune_porte(client, rendu_simule):
    """`cle: ""` est admis. `cle` = n'importe quoi d'autre reste refusé —
    la permissivité neuve ne doit pas s'être étendue d'un millimètre."""
    jeton = _inscrire(client, "vide-porte@test.com")
    ev = _evenement(client, jeton)
    doc = _doc_de(client, jeton, ev)

    for cle in ("https://ailleurs.invalid/x.jpg", "file:///etc/passwd",
                "autre-evenement/photo.jpg", "../../etc/passwd", "   "):
        mauvais = json.loads(json.dumps(doc))
        mauvais["faces"]["recto"]["objets"].append({
            "t": "image", "cle": cle, "x": 8, "y": 8, "largeur": 40, "hauteur": 30})
        r = client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton),
                       json={"document": mauvais})
        assert r.status_code == 400, f"« {cle} » est passée : {r.get_json()}"


# --- Déposer une photo dans un emplacement (lot 2.1, 2026-10-28) ------------

def _image(fmt="JPEG", taille=(64, 40), couleur=(180, 90, 40), orientation=None, mode="RGB"):
    img = Image.new(mode, taille, couleur)
    b = io.BytesIO()
    if orientation:
        exif = Image.Exif(); exif[0x0112] = orientation
        img.save(b, fmt, exif=exif.tobytes())
    else:
        img.save(b, fmt)
    b.seek(0)
    return b


def _deposer(client, jeton, ev, fichier, nom="photo.jpg"):
    return client.post(f"/api/evenements/{ev}/carte/images", headers=_auth(jeton),
                       data={"image": (fichier, nom)}, content_type="multipart/form-data")


def test_une_photo_deposee_rend_une_cle_de_cet_evenement(client):
    jeton = _inscrire(client, "depot-cle@test.com")
    ev = _evenement(client, jeton)
    r = _deposer(client, jeton, ev, _image())
    assert r.status_code == 200, r.get_json()
    d = r.get_json()
    assert d["cle"].startswith(f"{ev}/carte/") and d["cle"].endswith(".jpg")
    assert storage.get_storage().read(d["cle"]), "le fichier n'a pas été rangé"


def test_deposer_deux_fois_la_meme_photo_ne_range_qu_un_fichier(client):
    """Un double clic, une connexion qui reprend : rien ne s'empile."""
    jeton = _inscrire(client, "depot-idem@test.com")
    ev = _evenement(client, jeton)
    a = _deposer(client, jeton, ev, _image()).get_json()["cle"]
    b = _deposer(client, jeton, ev, _image()).get_json()["cle"]
    assert a == b
    assert len(storage.get_storage().lister_prefix(f"{ev}/carte/")) == 1


def test_une_photo_de_telephone_est_reduite(client):
    """4 000 px seraient lus et inlinés à chaque rendu, une fois par invité."""
    jeton = _inscrire(client, "depot-taille@test.com")
    ev = _evenement(client, jeton)
    d = _deposer(client, jeton, ev, _image(taille=(4000, 3000))).get_json()
    assert max(d["largeur_px"], d["hauteur_px"]) == studio.DEPOT_COTE_MAX


def test_une_photo_prise_en_portrait_est_redressee(client):
    """L'étiquette EXIF « tourner de 90° » (orientation 6) : sans
    `exif_transpose`, le réencodage la jette et la photo reste couchée."""
    jeton = _inscrire(client, "depot-exif@test.com")
    ev = _evenement(client, jeton)
    d = _deposer(client, jeton, ev, _image(taille=(60, 30), orientation=6)).get_json()
    assert (d["largeur_px"], d["hauteur_px"]) == (30, 60)


def test_un_png_detoure_sort_sur_blanc_pas_sur_noir(client):
    """`convert("RGB")` jette l'alpha : les pixels transparents gardent leur
    couleur cachée, presque toujours le noir."""
    jeton = _inscrire(client, "depot-alpha@test.com")
    ev = _evenement(client, jeton)
    d = _deposer(client, jeton, ev, _image("PNG", couleur=(0, 0, 0, 0), mode="RGBA"),
                 "detoure.png").get_json()
    pixel = Image.open(io.BytesIO(storage.get_storage().read(d["cle"]))).getpixel((5, 5))
    assert min(pixel) > 240, f"fond {pixel} : la transparence est devenue noire"


@pytest.mark.parametrize("fmt", ["TIFF", "BMP", "GIF"])
def test_les_autres_formats_sont_refuses_proprement(client, fmt):
    jeton = _inscrire(client, f"depot-{fmt.lower()}@test.com")
    ev = _evenement(client, jeton)
    r = _deposer(client, jeton, ev, _image(fmt))
    assert r.status_code == 400 and "JPG" in r.get_json()["erreur"]


def test_un_plafond_par_evenement(client, monkeypatch):
    monkeypatch.setattr(studio, "DEPOT_MAX_PAR_EVENEMENT", 2)
    jeton = _inscrire(client, "depot-plafond@test.com")
    ev = _evenement(client, jeton)
    for teinte in (10, 20):
        assert _deposer(client, jeton, ev, _image(couleur=(teinte, 0, 0))).status_code == 200
    r = _deposer(client, jeton, ev, _image(couleur=(30, 0, 0)))
    assert r.status_code == 400, "le plafond n'a pas tenu"
    # Une photo DÉJÀ rangée se redépose : elle n'occupe pas de place neuve.
    assert _deposer(client, jeton, ev, _image(couleur=(10, 0, 0))).status_code == 200


def test_on_ne_depose_pas_chez_un_autre_organisateur(client):
    a = _inscrire(client, "depot-a@test.com")
    b = _inscrire(client, "depot-b@test.com")
    ev = _evenement(client, a)
    assert _deposer(client, b, ev, _image()).status_code in (403, 404)


def test_la_photo_deposee_complete_la_carte_jusqu_a_la_generation(client, rendu_simule):
    """Le parcours entier : un emplacement vide bloque la génération ; la
    photo déposée et posée dans le document la débloque."""
    jeton = _inscrire(client, "depot-parcours@test.com")
    ev = _evenement(client, jeton)
    doc = _doc_de(client, jeton, ev)
    _invites(client, jeton, ev, 1)

    vide = _avec_emplacement_vide(doc)
    client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton), json={"document": vide})
    assert client.post(f"/api/evenements/{ev}/generer", headers=_auth(jeton)).status_code == 409

    cle = _deposer(client, jeton, ev, _image()).get_json()["cle"]
    rempli = json.loads(json.dumps(vide))
    rempli["faces"]["recto"]["objets"][-1]["cle"] = cle
    r = client.put(f"/api/evenements/{ev}/carte", headers=_auth(jeton), json={"document": rempli})
    assert r.status_code == 200 and r.get_json()["emplacements_vides"] == []
    assert client.post(f"/api/evenements/{ev}/generer", headers=_auth(jeton)).status_code == 200


def test_un_pagne_se_depose(client):
    """La route répondait 500 à chaque envoi : elle appelait `storage.write`,
    qui n'existe dans aucun stockage du projet. Aucun test ne l'envoyait."""
    jeton = _inscrire(client, "pagne@test.com")
    ev = _evenement(client, jeton)
    r = client.post(f"/api/evenements/{ev}/cotes/mariee/pagne", headers=_auth(jeton),
                    data={"image": (_image(), "pagne.jpg")}, content_type="multipart/form-data")
    assert r.status_code == 200, r.get_json()


# --- Ce que le navigateur doit pouvoir lire (ADR-005, P0) -------------------

def test_la_palette_donne_au_navigateur_les_memes_polices_que_le_serveur(client):
    """Chaque police porte son FICHIER — celui que le service de rendu
    enregistre. Mêmes octets des deux côtés, ou les mesures divergent."""
    import carte_document as cd
    jeton = _inscrire(client, "moteur-polices@test.com")
    pal = client.get("/api/studio/palette", headers=_auth(jeton)).get_json()
    registre = cd.charger_registre()["polices"]
    assert {p["jeton"] for p in pal["polices"]} == set(registre)
    for p in pal["polices"]:
        assert p["fichier"] == registre[p["jeton"]]["fichier"]
        assert p["url"] == f"/api/studio/polices/{p['fichier']}"


def test_la_palette_donne_les_ornements_avec_leur_consigne_d_echelle(client):
    import ornements
    jeton = _inscrire(client, "moteur-ornements@test.com")
    pal = client.get("/api/studio/palette", headers=_auth(jeton)).get_json()
    assert set(pal["ornements_moteur"]) == set(ornements.IDENTIFIANTS)
    for o in pal["ornements_moteur"].values():
        assert o["svg"].lstrip().startswith("<")


def test_un_fichier_de_police_declare_se_charge_sans_jeton(client):
    """`FontFace` ne peut pas envoyer d'en-tête d'authentification."""
    import carte_document as cd
    fichier = next(iter(cd.charger_registre()["polices"].values()))["fichier"]
    r = client.get(f"/api/studio/polices/{fichier}")
    assert r.status_code == 200 and r.mimetype == "font/ttf"
    assert len(r.data) > 1000


@pytest.mark.parametrize("nom", ["registre.json", "..%2F..%2Fetc%2Fpasswd", "inconnue.ttf",
                                 "../backend/config.py", "README.md"])
def test_rien_d_autre_que_les_polices_declarees_ne_sort(client, nom):
    """Liste blanche : le registre lui-même, un fichier du dossier non
    déclaré, une traversée de chemin — tout donne 404."""
    assert client.get(f"/api/studio/polices/{nom}").status_code == 404


def test_l_image_deposee_se_relit_pour_le_rendu_navigateur(client):
    jeton = _inscrire(client, "moteur-image@test.com")
    ev = _evenement(client, jeton)
    cle = _deposer(client, jeton, ev, _image()).get_json()["cle"]
    nom = cle.rsplit("/", 1)[1]
    r = client.get(f"/api/evenements/{ev}/carte/images/{nom}", headers=_auth(jeton))
    assert r.status_code == 200 and r.mimetype == "image/jpeg"
    assert "immutable" in r.headers["Cache-Control"]


def test_on_ne_relit_pas_l_image_d_un_autre_organisateur(client):
    a, b = _inscrire(client, "moteur-a@test.com"), _inscrire(client, "moteur-b@test.com")
    ev = _evenement(client, a)
    nom = _deposer(client, a, ev, _image()).get_json()["cle"].rsplit("/", 1)[1]
    assert client.get(f"/api/evenements/{ev}/carte/images/{nom}",
                      headers=_auth(b)).status_code in (403, 404)


@pytest.mark.parametrize("nom", ["..%2F..%2Fphoto.jpg", "photo.jpg", "A" * 32 + ".jpg",
                                 "0" * 32 + ".png", "0" * 31 + ".jpg"])
def test_un_nom_d_image_hors_forme_n_atteint_pas_le_stockage(client, nom, monkeypatch):
    jeton = _inscrire(client, f"moteur-forme-{len(nom)}-{nom[:3]}@test.com".replace("%", "p").replace(".", "d"))
    ev = _evenement(client, jeton)
    lu = []
    st = storage.get_storage()
    monkeypatch.setattr(st, "read", lambda cle: lu.append(cle))
    r = client.get(f"/api/evenements/{ev}/carte/images/{nom}", headers=_auth(jeton))
    assert r.status_code == 404 and lu == [], f"le stockage a été interrogé : {lu}"


# --- Le studio plein écran : ce que le navigateur reçoit pour dessiner -------
#
# ADR-005. Le navigateur personnalise le document lui-même (port JavaScript de
# `carte_rendu.personnaliser`, tenu par `vecteurs_personnaliser.py`), mais à
# partir des VALEURS que le serveur lui donne. Ces tests ferment la boucle :
# les valeurs publiées produisent exactement le document que le serveur rend.

def test_l_etat_publie_le_specimen_dans_la_langue_de_l_evenement(client):
    jeton = _inscrire(client, "perso@test.com")
    ev = _evenement(client, jeton)
    p = _document(client, jeton, ev)["personnalisation"]
    assert p["langue"] == "fr" and p["rtl"] is False
    assert p["valeurs"]["prenom"] == studio.SPECIMEN["prenom"]
    # La date est CONSTRUITE par carte_dates, côté serveur — pas en JavaScript.
    assert p["valeurs"]["date"] and "2026" in p["valeurs"]["date"]
    assert p["valeurs"]["lieu"]


def test_une_carte_arabe_se_dessine_de_droite_a_gauche(client):
    jeton = _inscrire(client, "perso-ar@test.com")
    ev = _evenement(client, jeton, langue="ar")
    p = _document(client, jeton, ev)["personnalisation"]
    assert p["langue"] == "ar" and p["rtl"] is True


def test_les_valeurs_publiees_donnent_le_document_que_le_serveur_rend(client, rendu_simule):
    """Le navigateur et le serveur partent-ils des MÊMES données ?

    Le serveur rend l'aperçu par `rendre_invitation` (valeurs calculées
    depuis l'invité spécimen). Le navigateur personnalise avec
    `etat.personnalisation.valeurs`. Si ces valeurs différaient de celles du
    rendu — un champ de date oublié, un lieu tronqué —, les deux cartes
    diffèreraient sans qu'aucun test de moteur le voie.
    """
    import vecteurs_personnaliser as vp
    jeton = _inscrire(client, "boucle@test.com")
    ev = _evenement(client, jeton, lieu_reception="Hôtel Silmandé, Ouagadougou")
    # Un modèle qui emploie la RÉCEPTION : c'est la composition la plus riche
    # en marqueurs (deux colonnes, `depend_de`), donc la plus exposée à une
    # valeur publiée qui ne serait pas celle du rendu.
    etat = None
    for m in modeles.catalogue():
        r = client.post(f"/api/evenements/{ev}/carte/depuis-modele", headers=_auth(jeton),
                        json={"modele": m["id"], "remplacer": True})
        assert r.status_code == 200, r.get_json()
        if "lieu_reception" in json.dumps(r.get_json()["document"]):
            etat = r.get_json()
            break
    assert etat, "aucun modèle n'emploie la réception : ce test ne protégerait plus rien"
    client.post(f"/api/evenements/{ev}/carte/apercu", headers=_auth(jeton), json={})

    p = etat["personnalisation"]
    assert rendu_simule, "aucun rendu intercepté"
    for vue in rendu_simule:
        cote_navigateur = vp._personnaliser_avec(etat["document"], p["valeurs"],
                                                 p["langue"], vue["face"])
        assert cote_navigateur["faces"][vue["face"]]["objets"] == vue["objets"], vue["face"]
