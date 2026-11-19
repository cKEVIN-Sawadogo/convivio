"""La migration 0058 (ADR-010, lot 4) : l'état de « Ma propre carte », aller et retour.

La descente retire la colonne ET ramène la tête « importee » à l'ornement :
sans état, une tête « importee » montrerait un trou. Même méthode que
test_migration_0055. PostgreSQL : commandes de fin de lot.
"""
import sqlite3

import pytest

from tests.test_migration_0055 import _alembic, _ligne


def _colonnes(c):
    return {r[1] for r in c.execute("pragma table_info(evenements)")}


@pytest.fixture()
def base(tmp_path):
    b = str(tmp_path / "m.db")
    _alembic(b, "upgrade", "head")
    c = sqlite3.connect(b)
    assert "carte_importee" in _colonnes(c)
    _ligne(c, "comptes", id="c1", email="a@b.c")
    _ligne(c, "evenements", id="e1", compte_id="c1", cle_hmac="k", titre="Noces", tete="importee",
           carte_importee='{"recto": {"cle": "e1/importee/recto-x.jpg"}}')
    c.commit()
    c.close()
    return b


def test_la_descente_retire_l_etat_et_rend_l_ornement(base):
    _alembic(base, "downgrade", "0057_carte_page_invite")
    c = sqlite3.connect(base)
    assert "carte_importee" not in _colonnes(c)
    assert c.execute("select tete from evenements where id='e1'").fetchone() == ("ornement",)


def test_la_remontee_rend_une_colonne_vide(base):
    _alembic(base, "downgrade", "0057_carte_page_invite")
    _alembic(base, "upgrade", "head")
    c = sqlite3.connect(base)
    assert c.execute("select carte_importee from evenements where id='e1'").fetchone() == ("",)
