"""
La grille tarifaire — une seule source, et un garde-fou pour le prouver.

Le défaut qu'on répare ici
--------------------------
Les prix vivaient à trois endroits : `config.TARIFS_PAR_DEVISE` (la vérité,
celle qui débite la carte), deux nombres écrits en dur dans la page d'accueil,
et deux tables dans la page d'événement. Les quotas, eux, étaient recopiés en
toutes lettres dans les traductions des six langues.

Rien ne les tenait ensemble. Le jour où l'un dérive, c'est une page PUBLIQUE
qui annonce un prix que le serveur ne pratique pas. Ce n'est plus un défaut
d'affichage, c'est un litige.

Le seul endroit où un prix reste écrit en dur
----------------------------------------------
Le repli de `frontend/src/tarifs.js`, qui sert quand l'API ne répond pas — une
section « Nos tarifs » sans prix ferait conclure au visiteur que le produit est
cassé. Ce repli est donc SURVEILLÉ ici : le test le lit et le compare à
`config`. Il tombe le jour où les deux divergent.

C'est la leçon de `mesure_gabarit` (ADR-004 §11.1), retournée dans le bon
sens : un garde-fou ne vaut que s'il regarde vraiment ce qu'il prétend
protéger. Celui-ci ne relit pas une copie de la valeur — il ouvre le fichier
que le navigateur va servir.
"""

import json
import os
import pathlib
import re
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

RACINE = pathlib.Path(__file__).resolve().parents[2]
TARIFS_JS = RACINE / "frontend" / "src" / "tarifs.js"


@pytest.fixture()
def client():
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


# --- La route ---------------------------------------------------------------

def test_la_route_est_publique(client):
    """On choisit un plan AVANT d'avoir un compte. Exiger un jeton ici
    reviendrait à cacher le prix jusqu'à l'inscription."""
    r = client.get("/api/tarifs")
    assert r.status_code == 200


def test_elle_annonce_ce_que_le_serveur_facture(client):
    """Le point entier de ce chantier : la route ne récite pas une table à
    elle, elle expose `config.tarif()` — la fonction que la route de paiement
    appelle pour débiter."""
    grille = client.get("/api/tarifs").get_json()
    for p in grille["plans"]:
        for devise, montant in p["prix"].items():
            assert montant == config.tarif(p["id"], devise), (
                f"{p['id']}/{devise} : la vitrine annonce {montant}, "
                f"la caisse débite {config.tarif(p['id'], devise)}")


def test_les_quotas_sont_ceux_qui_bloquent_reellement(client):
    """« jusqu'à 150 invités » doit être le nombre qui refuse le 151e."""
    grille = client.get("/api/tarifs").get_json()
    assert {p["id"]: p["quota"] for p in grille["plans"]} == {f: config.QUOTAS[f] for f in config.FORMULES}


def test_les_trois_plans_sont_la_dans_l_ordre_de_lecture(client):
    """Décision 21 : trois formules payantes ; « gratuit » n'est plus vendu
    (c'est l'état d'une fête qui n'a pas encore payé)."""
    grille = client.get("/api/tarifs").get_json()
    assert [p["id"] for p in grille["plans"]] == ["essentiel", "signature", "prestige"]


def test_toutes_les_devises_sont_servies_pour_tous_les_plans(client):
    """Une devise absente d'un seul plan, et la page affiche un trou à
    l'endroit exact où le visiteur décide."""
    grille = client.get("/api/tarifs").get_json()
    for p in grille["plans"]:
        assert set(p["prix"]) == set(grille["devises"]), p["id"]


def test_la_devise_par_defaut_est_servie(client):
    grille = client.get("/api/tarifs").get_json()
    assert grille["devise_defaut"] in grille["devises"]


def test_aucune_formule_vendue_n_est_a_zero(client):
    """Une formule à 0 dans une devise serait un envoi gratuit par la porte
    de derrière (décision 21) ; et la grille monte avec le quota."""
    grille = client.get("/api/tarifs").get_json()
    for d in grille["devises"]:
        prix = [p["prix"][d] for p in grille["plans"]]
        assert all(x > 0 for x in prix) and prix == sorted(prix), (d, prix)


def test_rien_de_secret_ne_fuit(client):
    """Une route publique ajoutée à la hâte est une occasion de laisser
    passer autre chose. Elle ne doit exposer QUE la grille."""
    grille = client.get("/api/tarifs").get_json()
    assert set(grille) == {"devise_defaut", "devises", "plans"}
    for p in grille["plans"]:
        assert set(p) == {"id", "quota", "prix"}


# --- Le garde-fou sur le repli du frontend ---------------------------------

def _lire_repli():
    """Extrait l'objet `REPLI` de tarifs.js sans exécuter de JavaScript.

    On ne relit pas une copie : on ouvre le fichier que Vite va empaqueter et
    que le navigateur servira.
    """
    source = TARIFS_JS.read_text(encoding="utf-8")
    m = re.search(r"export const REPLI = (\{.*?\n\});", source, re.S)
    assert m, "REPLI introuvable dans tarifs.js — le format a changé"
    js = m.group(1)
    js = re.sub(r"//.*", "", js)                       # commentaires
    js = re.sub(r"(\w+):", r'"\1":', js)               # clés sans guillemets
    js = re.sub(r",(\s*[}\]])", r"\1", js)             # virgules traînantes
    return json.loads(js)


def test_le_repli_du_frontend_dit_la_meme_chose_que_config():
    """LE test de ce fichier.

    Si tu changes un prix dans `config.py` sans le changer dans `tarifs.js`,
    ce test tombe. Sans lui, la page d'accueil annoncerait l'ancien prix à
    chaque fois que l'API met une seconde à répondre — et personne ne le
    verrait, puisque tout le reste fonctionnerait.
    """
    repli = _lire_repli()
    # La devise PAR DÉFAUT n'est pas comparée à `config.DEVISE` : c'est un
    # choix de déploiement (la production tourne en XOF, un poste de
    # développement en CAD), et l'API la fournit à l'exécution. Exiger
    # l'égalité rendrait ce test dépendant du `.env` de qui le lance.
    assert repli["devise_defaut"] in repli["devises"]
    assert sorted(repli["devises"]) == sorted(config.TARIFS_PAR_DEVISE)
    for p in repli["plans"]:
        assert p["quota"] == config.QUOTAS[p["id"]], f"quota de {p['id']}"
        for devise, montant in p["prix"].items():
            assert montant == config.tarif(p["id"], devise), (
                f"repli {p['id']}/{devise} = {montant}, "
                f"config = {config.tarif(p['id'], devise)}")


def test_le_repli_a_exactement_les_memes_plans_que_la_route(client):
    repli = _lire_repli()
    grille = client.get("/api/tarifs").get_json()
    assert [p["id"] for p in repli["plans"]] == [p["id"] for p in grille["plans"]]


# --- Ce que les traductions n'ont plus le droit de faire --------------------

LOCALES = (RACINE / "frontend" / "src" / "i18n" / "locales")


@pytest.mark.parametrize("langue", ["fr", "en", "es", "pt", "ar", "zh"])
def test_aucun_quota_n_est_recopie_dans_les_traductions(langue):
    """Les quotas étaient écrits en toutes lettres dans six langues :
    « jusqu'à 25 invités », « up to 150 guests », « 最多 150 位宾客 ».
    Changer `QUOTAS` faisait mentir dix-huit chaînes d'un coup, sans qu'aucun
    test ne bouge. Le nombre vient de l'API ; la phrase porte un `{n}`.

    2026-11-24 : les clés de forfait d'avant la refonte (`plan.*.detail`,
    `plan.essential.pts`) ont été retirées avec les clés mortes — plus aucun
    écran ne les affichait. Le garde porte désormais sur TOUTES les phrases :
    anciens dictionnaires et textes de la refonte.
    """
    sources = [(LOCALES / f"{langue}.js").read_text(encoding="utf-8")]
    sources += [f.read_text(encoding="utf-8") for f in (LOCALES.parent.parent / "textes").glob("*.js")]
    # Un PLAFOND (« jusqu'à 150 invités »), pas un récit (« 150 invités dans
    # 5 pays », le fil d'exemple) : le garde porte sur les formulations de
    # limite, dans chaque langue.
    mots = r"(?:invités?|guests?|invitados?|convidados?|ضيف|ضيوف|宾客|位)"
    plafond = r"(?:jusqu.à|up to|hasta|até|حتى|最多|max(?:imum)?\.?)\s*"
    quotas = {25, config.QUOTAS["essentiel"], config.QUOTAS["signature"]}
    for texte in sources:
        for m in re.finditer(rf"{plafond}(?<![\d{{])(\d+)\s*{mots}", texte):
            assert int(m.group(1)) not in quotas, f"quota {m.group(1)} écrit en dur : « {texte[max(0, m.start()-30):m.end()]} »"


# --- Les conditions de vente disent les prix que la caisse débite ------------

CONDITIONS = RACINE / "frontend" / "src" / "public" / "legal" / "ConditionsEnVigueur.jsx"


def test_les_conditions_de_vente_annoncent_la_grille_reelle():
    """Décision 21 (2026-11-12) : les CGV écrivaient « Essentiel (39 $ CAD) »
    et un plan gratuit de 25 invités. Un prix contractuel qui diverge de la
    caisse est un litige ; ce test tombe le jour où l'un bouge sans l'autre."""
    texte = re.sub(r"\s+", " ", CONDITIONS.read_text(encoding="utf-8"))
    noms_en = {"essentiel": "Essential", "signature": "Signature", "prestige": "Prestige"}
    for f in config.FORMULES:
        prix = config.tarif(f, "CAD")
        assert f"{f.capitalize()} ({prix} $ CAD" in texte, f"CGV FR : {f} à {prix} $"
        assert f"{noms_en[f]} (CAD {prix}" in texte, f"CGV EN : {f} à {prix} $"
    for f in ("essentiel", "signature"):
        assert f"jusqu'à {config.QUOTAS[f]} invités" in texte
        assert f"up to {config.QUOTAS[f]} guests" in texte
    assert "plan gratuit" not in texte and "free plan" not in texte
