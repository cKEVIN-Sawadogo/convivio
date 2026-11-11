"""La galerie publique des modèles (refonte, ADR-007) : le vrai catalogue,
sans rien d'interne, et sans compte."""
import os, sys, tempfile
_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp.name}"
os.environ["APP_SECRET_KEY"] = "test-secret"
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app  # noqa: E402
import modeles  # noqa: E402


def test_vitrine_publique_et_complete():
    app = create_app()
    with app.test_client() as c:
        r = c.get("/api/modeles/vitrine")
    assert r.status_code == 200
    ms = r.get_json()["modeles"]
    assert len(ms) == len(modeles.catalogue()) and len(ms) > 0
    ids = {m["id"] for m in modeles.catalogue()}
    assert {m["id"] for m in ms} == ids


def test_vitrine_ne_montre_rien_d_interne():
    autorises = {"id", "structure", "structure_nom", "habillage", "habillage_nom", "types", "fond", "encre", "filet", "police", "cadre"}
    for m in modeles.vitrine():
        assert set(m) == autorises
        for c in ("fond", "encre", "filet"):
            assert m[c].startswith("#") and len(m[c]) == 7
