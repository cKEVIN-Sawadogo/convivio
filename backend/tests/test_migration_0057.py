"""La migration 0057 (ADR-010, lot 3) : la carte de la page invité, aller et retour.

Une fête d'avant reçoit les valeurs par défaut (ambiance de son type, tête
« ornement », formule « voici », ouverture « auto ») ; la descente retire les
quatre colonnes. Même méthode que test_migration_0055. PostgreSQL : commandes
de fin de lot.
"""
import sqlite3

import pytest

from tests.test_migration_0055 import _alembic, _ligne

CARTE = {"ambiance", "tete", "formule", "ouverture"}


def _colonnes(c):
    return {r[1] for r in c.execute("pragma table_info(evenements)")}


@pytest.fixture()
def base_d_avant(tmp_path):
    base = str(tmp_path / "m.db")
    _alembic(base, "upgrade", "head")
    _alembic(base, "downgrade", "0056_retrait_studio")
    c = sqlite3.connect(base)
    assert not (CARTE & _colonnes(c))
    _ligne(c, "comptes", id="c1", email="a@b.c")
    _ligne(c, "evenements", id="e1", compte_id="c1", cle_hmac="k", titre="Noces")
    c.commit()
    c.close()
    return base


def test_la_fete_d_avant_recoit_les_valeurs_par_defaut(base_d_avant):
    _alembic(base_d_avant, "upgrade", "head")
    c = sqlite3.connect(base_d_avant)
    assert c.execute("select ambiance, tete, formule, ouverture from evenements where id='e1'").fetchone() \
        == ("", "ornement", "", "auto")


def test_la_descente_retire_les_colonnes(base_d_avant):
    _alembic(base_d_avant, "upgrade", "head")
    _alembic(base_d_avant, "downgrade", "0056_retrait_studio")
    c = sqlite3.connect(base_d_avant)
    assert not (CARTE & _colonnes(c))
    assert c.execute("select titre from evenements where id='e1'").fetchone() == ("Noces",)
