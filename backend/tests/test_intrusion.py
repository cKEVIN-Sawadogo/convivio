"""Test d'intrusion automatisé (audit de sécurité du 2026-11-22).

Pas quelques essais choisis à la main : TOUTES les routes de l'application,
lues dans `app.url_map`, sont attaquées. Une route ajoutée demain sans
contrôle d'accès fait tomber ce test sans qu'on ait pensé à l'y inscrire.

  1. Accès à la fête d'un AUTRE organisateur (IDOR) : chaque route
     `/api/evenements/<evenement_id>/…`, avec le jeton d'un intrus, ne doit
     jamais réussir (2xx) ni planter (5xx).
  2. Sans connexion : chaque route d'organisateur, de console ou d'admin
     refuse.
  3. Traversée de chemin sur les routes qui servent des fichiers.
  4. Corps trop volumineux : refusé avant d'être lu.
"""
import os
import re
import sys
import tempfile

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Routes de fête PUBLIQUES par conception (ni compte, ni fête d'un autre) :
# elles sont couvertes par leurs propres tests (lien signé, PIN, jeton de
# scanner, clé de porte…). Toute autre route de fête doit refuser l'intrus.
PUBLIQUES = re.compile(r"^/api/(rsvp|public|og|scan|cle|fil|cagnotte|livraison|demo|a-ton-tour|galerie|paiement)/")


@pytest.fixture(scope="module")
def banc():
    from app import create_app
    app = create_app()
    app.testing = True
    c = app.test_client()

    def compte(email):
        j = c.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "Intrusion-2031!"}).get_json()["jeton"]
        return {"Authorization": f"Bearer {j}"}

    proprio, intrus = compte("intrusion-proprio@test.com"), compte("intrusion-intrus@test.com")
    ev = c.post("/api/evenements", headers=proprio, json={"type": "mariage", "date_ceremonie": "2031-06-14"}).get_json()
    inv = c.post(f"/api/evenements/{ev['id']}/invites", headers=proprio, json={"nom": "Ba", "prenom": "Awa", "code": "INT1"}).get_json()
    return app, c, proprio, intrus, ev["id"], inv.get("id", "x")


def _remplir(regle, ev_id, inv_id):
    """Une adresse concrète pour une règle Flask : la fête du propriétaire,
    et des valeurs plausibles pour les autres paramètres."""
    url = regle.rule
    for arg in regle.arguments:
        valeur = {"evenement_id": ev_id, "invite_id": inv_id, "code": "INT1"}.get(arg, "x")
        url = re.sub(rf"<(?:[a-z]+:)?{arg}>", valeur, url)
    return url


def _routes(app, prefixe):
    for r in app.url_map.iter_rules():
        if r.rule.startswith(prefixe) and not PUBLIQUES.match(r.rule):
            for m in sorted((r.methods or set()) - {"HEAD", "OPTIONS"}):
                yield r, m


def test_aucune_route_de_fete_ne_s_ouvre_a_un_autre_organisateur(banc):
    app, c, proprio, intrus, ev_id, inv_id = banc
    fautes, vues = [], 0
    for regle, m in _routes(app, "/api/evenements/<"):
        url = _remplir(regle, ev_id, inv_id)
        r = getattr(c, m.lower())(url, headers=intrus, json={})
        vues += 1
        if r.status_code < 400 or r.status_code >= 500:
            fautes.append(f"{m} {regle.rule} → {r.status_code}")
    assert vues > 80, f"trop peu de routes vues ({vues}) : le test ne voit plus l'application"
    assert not fautes, "accès à la fête d'un autre :\n" + "\n".join(fautes)


def test_aucune_route_privee_sans_connexion(banc):
    app, c, proprio, intrus, ev_id, inv_id = banc
    fautes = []
    for prefixe in ("/api/evenements", "/api/console", "/api/admin", "/api/compte"):
        for regle, m in _routes(app, prefixe):
            url = _remplir(regle, ev_id, inv_id)
            if m == "POST" and regle.rule == "/api/evenements":
                pass   # créer une fête exige un compte : vérifié ci-dessous comme les autres
            r = getattr(c, m.lower())(url, json={})
            if r.status_code < 400 or r.status_code >= 500:
                fautes.append(f"{m} {regle.rule} → {r.status_code}")
    assert not fautes, "routes privées ouvertes sans connexion :\n" + "\n".join(fautes)


@pytest.mark.parametrize("chemin", ["../../etc/passwd", "..%2F..%2Fetc%2Fpasswd", "%2e%2e%2f%2e%2e%2fapp.py", "....//....//app.py"])
def test_traversee_de_chemin(banc, chemin):
    app, c, proprio, intrus, ev_id, inv_id = banc
    for gabarit in (f"/api/evenements/{ev_id}/carte/images/{{}}", f"/api/public/evenement/{ev_id}/carte/{{}}",
                    f"/api/evenements/{ev_id}/souvenirs/{{}}"):
        r = c.get(gabarit.format(chemin), headers=proprio)
        assert r.status_code in (400, 404, 405), (gabarit, chemin, r.status_code)
        assert b"root:" not in r.data and b"create_app" not in r.data


def test_corps_trop_volumineux_refuse(banc):
    app, c, proprio, intrus, ev_id, inv_id = banc
    gros = b"0" * (app.config["MAX_CONTENT_LENGTH"] + 1024)
    r = c.post(f"/api/evenements/{ev_id}/photo", headers=proprio, data=gros, content_type="application/octet-stream")
    assert r.status_code == 413


def test_injection_dans_les_parametres_sans_effet(banc):
    """L'ORM échappe tout ; on le vérifie sur la recherche et le code."""
    app, c, proprio, intrus, ev_id, inv_id = banc
    for charge in ("' OR '1'='1", "1; DROP TABLE invites;--", "\" OR 1=1 --"):
        assert c.get(f"/api/rsvp/{ev_id}/{charge}").status_code == 404
        assert c.post(f"/api/public/evenement/{ev_id}/entrer", json={"code": charge}).status_code == 404
    assert c.get(f"/api/evenements/{ev_id}/invites", headers=proprio).status_code == 200   # la table est intacte


def test_l_api_ne_se_garde_pas_en_cache(banc):
    """ZAP, 2026-11-23 : les réponses de l'API partaient sans Cache-Control.
    Une donnée privée ne doit être gardée ni par un navigateur partagé ni
    par un proxy ; une route qui choisit son cache garde le sien."""
    app, c, proprio, intrus, ev_id, inv_id = banc
    for url, h in ((f"/api/evenements/{ev_id}/invites", proprio), ("/api/compte", proprio),
                   (f"/api/rsvp/{ev_id}/INT1", {})):
        assert c.get(url, headers=h).headers.get("Cache-Control") == "no-store", url


def test_le_co_organisateur_lit_tout_comme_le_createur_et_rien_de_plus(banc):
    """Co-organisateurs (lot V2, coorganisation.py) : sur CHAQUE route de
    lecture de la fête, il obtient la même réponse que le créateur ; sur les
    gestes réservés au créateur, un refus ; jamais une erreur 5xx."""
    import coorganisation
    from db import get_session
    from models import CoOrganisateur
    app, c, proprio, intrus, ev_id, inv_id = banc
    email = "intrusion-coorg@test.com"
    j = c.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "Intrusion-2031!"}).get_json()["jeton"]
    co = {"Authorization": f"Bearer {j}"}
    assert c.post(f"/api/evenements/{ev_id}/coorganisateurs", headers=proprio, json={"courriel": email}).status_code == 201
    row = get_session().query(CoOrganisateur).filter_by(courriel=email).one()
    assert c.post("/api/coorganisation/accepter", headers=co, json={"jeton": coorganisation.jeton(row)}).status_code == 200
    fautes, vues = [], 0
    for regle, m in _routes(app, "/api/evenements/<"):
        if m != "GET":
            continue
        url = _remplir(regle, ev_id, inv_id)
        a, b = c.get(url, headers=proprio).status_code, c.get(url, headers=co).status_code
        vues += 1
        if b >= 500 or a != b:
            fautes.append(f"GET {regle.rule} → créateur {a}, co-organisateur {b}")
    assert vues > 40
    assert not fautes, "le co-organisateur ne voit pas la même fête :\n" + "\n".join(fautes)
    for m, url in (("delete", f"/api/evenements/{ev_id}"), ("post", f"/api/evenements/{ev_id}/payer"),
                   ("post", f"/api/evenements/{ev_id}/livre/checkout"), ("post", f"/api/evenements/{ev_id}/coorganisateurs")):
        assert getattr(c, m)(url, headers=co, json={"courriel": "z@z.ca"}).status_code == 403, url
