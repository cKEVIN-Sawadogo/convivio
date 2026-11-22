"""La migration 0059 (pilote mesuré, ADR-010), aller et retour : les fêtes
existantes n'entrent PAS au pilote. PostgreSQL : commandes de fin de chantier."""
import sqlite3

import pytest

from tests.test_migration_0055 import _alembic, _ligne


def _colonnes(c):
    return {r[1] for r in c.execute("pragma table_info(evenements)")}


@pytest.fixture()
def base(tmp_path):
    b = str(tmp_path / "m.db")
    _alembic(b, "upgrade", "head")
    _alembic(b, "downgrade", "0058_carte_importee")
    c = sqlite3.connect(b)
    assert "pilote" not in _colonnes(c)
    _ligne(c, "comptes", id="c1", email="a@b.c")
    _ligne(c, "evenements", id="e1", compte_id="c1", cle_hmac="k", titre="Noces")
    c.commit()
    c.close()
    return b


def test_une_fete_d_avant_n_est_pas_au_pilote(base):
    _alembic(base, "upgrade", "head")
    c = sqlite3.connect(base)
    assert c.execute("select pilote from evenements where id='e1'").fetchone() == (0,)


def test_la_descente_retire_la_colonne(base):
    _alembic(base, "upgrade", "head")
    _alembic(base, "downgrade", "0058_carte_importee")
    c = sqlite3.connect(base)
    assert "pilote" not in _colonnes(c)
    assert c.execute("select titre from evenements where id='e1'").fetchone() == ("Noces",)
