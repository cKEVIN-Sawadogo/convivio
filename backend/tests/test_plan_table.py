"""
Le plan de table (ADR-006, lot 6·c — plan_table.py).

Ce que ces tests protègent
---------------------------
  - les places réelles : celui qui décline libère sa chaise, celui qui n'a
    pas répondu garde celles qu'on lui a autorisées ;
  - le placement automatique ne coupe jamais un foyer, ne déplace jamais
    quelqu'un déjà placé, ne touche pas à la table d'honneur, n'assoit que
    les confirmés, garde un groupe ensemble, et ne dépasse jamais une table ;
  - « 24 tables de 10 » d'un geste, numérotées à la suite ;
  - un autre compte ne place rien.
"""

import os
import sys
import tempfile
import uuid
from types import SimpleNamespace as N

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault(
    "DATABASE_URL",
    "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app          # noqa: E402
import plan_table                   # noqa: E402
from tests.liens import jeton as _jeton, signe as _signe  # noqa: E402,F401

MDP = "un-mot-de-passe-solide"


def inv(id, reponse="present", nb=0, alloc=0, table=None, cote=""):
    return N(id=id, nom=id, rsvp_reponse=reponse, rsvp_nb=nb, accompagnants_max=alloc,
             table_id=table, cote=cote)


def tab(id, cap, honneur=False):
    return N(id=id, capacite=cap, honneur=honneur)


@pytest.fixture()
def client():
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def test_les_places_reelles():
    assert plan_table.places(inv("a", "present", nb=2, alloc=3)) == 3
    assert plan_table.places(inv("b", "", alloc=3)) == 4
    assert plan_table.places(inv("c", "absent", nb=2, alloc=3)) == 0
    assert plan_table.occupation("t", [inv("a", table="t", nb=1), inv("c", "absent", table="t")]) == 2


def test_placement_garde_les_groupes_et_les_foyers():
    tables = [tab("t1", 4), tab("t2", 4), tab("h", 10, honneur=True)]
    invites = [
        inv("f1", nb=2, cote="Famille"), inv("f2", cote="Famille"),
        inv("a1", cote="Amis"), inv("a2", nb=1, cote="Amis"),
        inv("x", "", alloc=1),                     # sans réponse : pas placé
        inv("d", "absent", cote="Famille"),        # décliné : pas placé
    ]
    placements, restes = plan_table.placer_auto(tables, invites)
    ou = dict(placements)
    assert ou["f1"] == ou["f2"]                    # le groupe ensemble
    assert ou["a1"] == ou["a2"] != ou["f1"]
    assert "x" not in ou and "d" not in ou and "h" not in ou.values()
    assert restes == []


def test_jamais_au_dela_d_une_table_et_jamais_un_foyer_coupe():
    tables = [tab("t1", 3), tab("t2", 2)]
    invites = [inv("gros", nb=3), inv("p1", nb=1), inv("p2"), inv("p3", nb=1)]
    placements, restes = plan_table.placer_auto(tables, invites)
    for t in tables:
        assert sum(plan_table.places(i) for i in invites if dict(placements).get(i.id) == t.id) <= t.capacite
    assert [r.id for r in restes] == ["gros"]      # 4 personnes : aucune table ne les tient


def test_ne_deplace_personne_et_compte_les_deja_places():
    tables = [tab("t1", 4), tab("t2", 4)]
    invites = [inv("deja", nb=2, table="t1", cote="A"), inv("n", cote="A"), inv("m", nb=1, cote="B")]
    placements, _ = plan_table.placer_auto(tables, invites)
    ou = dict(placements)
    assert "deja" not in ou
    assert ou["n"] == "t1"                         # rejoint son groupe dans la dernière place
    assert ou["m"] == "t2"
    # Le même foyer à deux (il ne tient plus à t1) part ailleurs, entier.
    placements, _ = plan_table.placer_auto(tables, [inv("deja", nb=2, table="t1", cote="A"), inv("n2", nb=1, cote="A")])
    assert dict(placements)["n2"] == "t2"


def test_la_table_d_honneur_reste_libre_meme_s_il_n_y_a_plus_qu_elle():
    tables = [tab("h", 10, honneur=True), tab("t", 1)]
    placements, restes = plan_table.placer_auto(tables, [inv("x", nb=2)])
    assert placements == [] and [r.id for r in restes] == ["x"]


def test_on_rejoint_son_groupe_plutot_que_la_table_la_plus_juste():
    # t2 serait la table « la plus juste » pour un foyer de 2, mais un membre
    # du groupe est déjà assis à t1, où il reste de la place.
    tables = [tab("t1", 6), tab("t2", 2)]
    invites = [inv("deja", nb=1, table="t1", cote="A"), inv("n", nb=1, cote="A")]
    assert dict(plan_table.placer_auto(tables, invites)[0])["n"] == "t1"


def test_un_groupe_ne_gaspille_pas_une_grande_table():
    # Défaut du 2026-11-09 : chaque nouveau groupe partait à la table la plus
    # libre (les tables de 6 de la terrasse), la grande salle restait vide.
    tables = [tab("s1", 4), tab("s2", 4), tab("terrasse", 6)]
    invites = [inv("a1", nb=1, cote="Amis"), inv("a2", nb=1, cote="Amis"), inv("f", nb=2, cote="Famille")]
    ou = dict(plan_table.placer_auto(tables, invites)[0])
    assert ou["a1"] == ou["a2"] == "s1"
    assert ou["f"] == "s2"
    # Un groupe de 6 prend la table de 6 plutôt que de se couper.
    ou = dict(plan_table.placer_auto(tables, [inv("g1", nb=2, cote="G"), inv("g2", nb=2, cote="G")])[0])
    assert ou["g1"] == ou["g2"] == "terrasse"


def _compte(client):
    email = f"plan-{uuid.uuid4().hex[:8]}@example.com"
    j = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": MDP}).get_json()["jeton"]
    return {"Authorization": f"Bearer {j}"}


def test_routes_lot_placement_et_isolation(client):
    h = _compte(client)
    eid = client.post("/api/evenements", headers=h, json={"titre": "Noces"}).get_json()["id"]
    client.post(f"/api/evenements/{eid}/tables", headers=h, json={"nom": "Honneur", "honneur": True, "capacite": 8})
    assert client.post(f"/api/evenements/{eid}/tables/lot", headers=h,
                       json={"nombre": 3, "capacite": 4, "espace": "Terrasse"}).status_code == 201
    client.post(f"/api/evenements/{eid}/tables/lot", headers=h, json={"nombre": 1, "capacite": 6})
    for k, cote in enumerate(["Amis", "Amis", "Famille"]):
        client.post(f"/api/evenements/{eid}/invites", headers=h,
                    json={"nom": f"N{k}", "code": f"C{k}", "cote": cote, "accompagnants_max": 1})
        client.post(f"/api/rsvp/{eid}/{_signe(eid, f'C{k}')}", json={"reponse": "present", "nb": 1})
    autre = _compte(client)
    assert client.post(f"/api/evenements/{eid}/tables/placer-auto", headers=autre).status_code in (403, 404)
    r = client.post(f"/api/evenements/{eid}/tables/placer-auto", headers=h).get_json()
    assert r == {"places": 3, "restes": 0, "personnes_restantes": 0}
    d = client.get(f"/api/evenements/{eid}/tables", headers=h).get_json()
    assert [t["nom"] for t in d["tables"]] == ["Honneur", "Table 1", "Table 2", "Table 3", "Table 4"]
    assert [t["espace"] for t in d["tables"]][1:4] == ["Terrasse"] * 3
    assert d["tables"][0]["occupation"] == 0          # la table d'honneur n'est pas remplie
    assert sum(t["occupation"] for t in d["tables"]) == 6
    assert all(t["occupation"] <= t["capacite"] for t in d["tables"])
    assert d["non_places"] == []
