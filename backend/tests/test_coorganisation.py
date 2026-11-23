"""Les co-organisateurs (lot V2 de la vitrine ; coorganisation.py). Registre A (accès).

Protégé : seul un co-organisateur qui a ACCEPTÉ, connecté avec le courriel
invité, entre dans la fête ; il ne peut ni supprimer, ni payer, ni gérer les
co-organisateurs, ni toucher à la cagnotte ; les droits de la formule restent
ceux du créateur ; retiré, il perd l'accès tout de suite."""
import os
import sys
import tempfile

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

_n = [0]


@pytest.fixture()
def client():
    from app import create_app
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


class _Faux:
    def __init__(self):
        self.envoyes = []

    def envoyer(self, dest, sujet, corps, html=None, repondre_a=None):
        self.envoyes.append((dest, sujet, corps))


def _compte(client, nom):
    _n[0] += 1
    email = f"{nom}{_n[0]}-{os.getpid()}@coorg.test"
    j = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "Coorg-2031!"}).get_json()["jeton"]
    return email, {"Authorization": f"Bearer {j}"}


def _jeton_de(courriel):
    import coorganisation
    from db import get_session
    from models import CoOrganisateur
    return coorganisation.jeton(get_session().query(CoOrganisateur).filter_by(courriel=courriel).one())


@pytest.fixture()
def fete(client, monkeypatch):
    import mailer
    faux = _Faux()
    monkeypatch.setattr(mailer, "get_mailer", lambda: faux)
    _, hp = _compte(client, "proprio")
    eb, hb = _compte(client, "bea")
    e = client.post("/api/evenements", headers=hp, json={"type": "mariage", "date_ceremonie": "2031-06-14"}).get_json()["id"]
    r = client.post(f"/api/evenements/{e}/coorganisateurs", headers=hp, json={"courriel": eb.upper()})
    assert r.status_code == 201
    return {"e": e, "hp": hp, "eb": eb, "hb": hb, "faux": faux}


def test_l_invitation_part_et_n_ouvre_rien_avant_d_etre_acceptee(client, fete):
    e, hb = fete["e"], fete["hb"]
    assert [d for d, *_ in fete["faux"].envoyes] == [fete["eb"]]
    assert "/rejoindre/" in fete["faux"].envoyes[0][2]
    assert client.get(f"/api/evenements/{e}", headers=hb).status_code == 404


def test_un_lien_transfere_n_ouvre_la_fete_a_personne_d_autre(client, fete):
    _, hc = _compte(client, "carl")
    r = client.post("/api/coorganisation/accepter", headers=hc, json={"jeton": _jeton_de(fete["eb"])})
    assert r.status_code == 403
    assert client.get(f"/api/evenements/{fete['e']}", headers=hc).status_code == 404
    assert client.post("/api/coorganisation/accepter", headers=hc, json={"jeton": "faux"}).status_code == 404


def test_le_co_organisateur_organise_mais_ne_supprime_ni_ne_paie(client, fete):
    e, hb = fete["e"], fete["hb"]
    assert client.post("/api/coorganisation/accepter", headers=hb, json={"jeton": _jeton_de(fete["eb"])}).status_code == 200
    d = client.get(f"/api/evenements/{e}", headers=hb).get_json()
    assert d["mon_role"] == "coorganisateur"
    assert client.get(f"/api/evenements/{e}", headers=fete["hp"]).get_json()["mon_role"] == "proprietaire"
    # Il organise.
    assert client.patch(f"/api/evenements/{e}", headers=hb, json={"titre": "Awa & Kofi"}).status_code == 200
    assert client.post(f"/api/evenements/{e}/invites", headers=hb, json={"nom": "Ba", "code": "CO1"}).status_code == 201
    assert e in str(client.get("/api/mes-fetes", headers=hb).get_json())
    # Il ne supprime pas, ne paie pas, ne gère pas les co-organisateurs, ne touche pas à la cagnotte.
    assert client.delete(f"/api/evenements/{e}", headers=hb).status_code == 403
    assert client.post(f"/api/evenements/{e}/payer", headers=hb, json={"plan": "signature"}).status_code == 403
    assert client.post(f"/api/evenements/{e}/livre/checkout", headers=hb, json={}).status_code == 403
    assert client.post(f"/api/evenements/{e}/coorganisateurs", headers=hb, json={"courriel": "x@y.ca"}).status_code == 403
    assert client.patch(f"/api/evenements/{e}", headers=hb, json={"cagnotte_active": True}).status_code == 403
    assert client.get(f"/api/evenements/{e}", headers=fete["hp"]).status_code == 200   # la fête est toujours là


def test_les_droits_de_la_formule_restent_ceux_du_createur(client, fete):
    from db import get_session
    from models import Compte, Evenement
    e, hb = fete["e"], fete["hb"]
    client.post("/api/coorganisation/accepter", headers=hb, json={"jeton": _jeton_de(fete["eb"])})
    s = get_session()
    ev = s.get(Evenement, e)
    ev.statut_paiement, ev.plan = "paye", "essentiel"         # l'Essentiel n'a pas le scan
    s.query(Compte).filter_by(email=fete["eb"]).one().abonnement_actif = True   # Béa est une agence abonnée
    s.commit()
    assert client.get(f"/api/evenements/{e}/porte/codes", headers=fete["hp"]).status_code == 402
    assert client.get(f"/api/evenements/{e}/porte/codes", headers=hb).status_code == 402   # rien débloqué


def test_retire_il_perd_l_acces_tout_de_suite(client, fete):
    e, hb = fete["e"], fete["hb"]
    client.post("/api/coorganisation/accepter", headers=hb, json={"jeton": _jeton_de(fete["eb"])})
    cid = client.get(f"/api/evenements/{e}/coorganisateurs", headers=fete["hp"]).get_json()["coorganisateurs"][0]["id"]
    assert client.delete(f"/api/evenements/{e}/coorganisateurs/{cid}", headers=fete["hp"]).status_code == 200
    assert client.get(f"/api/evenements/{e}", headers=hb).status_code == 404
    # Et son ancien lien ne le fait pas revenir.
    assert client.post("/api/coorganisation/accepter", headers=hb, json={"jeton": "x"}).status_code == 404


def test_il_peut_se_retirer_lui_meme_mais_pas_un_autre(client, fete, monkeypatch):
    e, hp, hb = fete["e"], fete["hp"], fete["hb"]
    client.post("/api/coorganisation/accepter", headers=hb, json={"jeton": _jeton_de(fete["eb"])})
    ed, hd = _compte(client, "dan")
    client.post(f"/api/evenements/{e}/coorganisateurs", headers=hp, json={"courriel": ed})
    client.post("/api/coorganisation/accepter", headers=hd, json={"jeton": _jeton_de(ed)})
    liste = client.get(f"/api/evenements/{e}/coorganisateurs", headers=hp).get_json()["coorganisateurs"]
    id_b = next(c["id"] for c in liste if c["courriel"] == fete["eb"])
    id_d = next(c["id"] for c in liste if c["courriel"] == ed)
    assert client.delete(f"/api/evenements/{e}/coorganisateurs/{id_d}", headers=hb).status_code == 403
    assert client.delete(f"/api/evenements/{e}/coorganisateurs/{id_b}", headers=hb).status_code == 200
    assert client.get(f"/api/evenements/{e}", headers=hb).status_code == 404
    assert client.get(f"/api/evenements/{e}", headers=hd).status_code == 200


def test_un_lien_expire_est_refuse(client, fete, monkeypatch):
    import coorganisation
    monkeypatch.setattr(coorganisation, "DUREE_S", -1)
    r = client.post("/api/coorganisation/accepter", headers=fete["hb"], json={"jeton": _jeton_de(fete["eb"])})
    assert r.status_code == 410


def test_lie_a_un_compte_mais_pas_accepte_n_ouvre_rien(client, fete):
    """Défense en profondeur : seule l'acceptation ouvre la fête, même si une
    ligne se retrouvait liée à un compte sans date d'acceptation."""
    from db import get_session
    from models import Compte, CoOrganisateur
    s = get_session()
    c = s.query(CoOrganisateur).filter_by(courriel=fete["eb"]).one()
    c.compte_id = s.query(Compte).filter_by(email=fete["eb"]).one().id
    s.commit()
    assert client.get(f"/api/evenements/{fete['e']}", headers=fete["hb"]).status_code == 404
