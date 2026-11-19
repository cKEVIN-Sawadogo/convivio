"""La migration 0056 (ADR-010) sur une vraie chaîne Alembic, aller et retour.

Même méthode que test_migration_0055 (Alembic dans un sous-processus, base
SQLite jetable). Ce qui est vérifié :
  · une fête d'avant, avec une carte du studio, perd les quatre colonnes du
    studio et garde tout le reste (son titre, sa règle de porte) ;
  · la chaîne entière monte sur une base neuve sans les colonnes ;
  · la descente remet les colonnes, VIDES (perte dite dans la migration).

Non vérifié ici : PostgreSQL — vérification sur la base de production dans
les commandes de fin de lot (ADR-010, journal).
"""
import sqlite3

import pytest

from tests.test_migration_0055 import _alembic, _ligne

STUDIO = {"carte_doc", "carte_maj_le", "carte_structure", "carte_habillage"}


def _colonnes(c):
    return {r[1] for r in c.execute("pragma table_info(evenements)")}


@pytest.fixture()
def base_d_avant(tmp_path):
    base = str(tmp_path / "m.db")
    _alembic(base, "upgrade", "head")
    _alembic(base, "downgrade", "0055_porte_sans_oui")
    c = sqlite3.connect(base)
    assert STUDIO <= _colonnes(c)
    _ligne(c, "comptes", id="c1", email="a@b.c")
    _ligne(c, "evenements", id="e1", compte_id="c1", cle_hmac="k", titre="Noces d'essai",
           carte_doc='{"version": 1}', carte_structure="croix", carte_habillage="or_ivoire",
           porte_sans_oui="refuser")
    c.commit()
    c.close()
    return base


def test_la_montee_retire_le_studio_et_garde_la_fete(base_d_avant):
    _alembic(base_d_avant, "upgrade", "head")
    c = sqlite3.connect(base_d_avant)
    assert not (STUDIO & _colonnes(c))
    assert c.execute("select titre, porte_sans_oui from evenements where id='e1'").fetchone() \
        == ("Noces d'essai", "refuser")


def test_une_base_neuve_n_a_pas_les_colonnes(tmp_path):
    base = str(tmp_path / "neuve.db")
    _alembic(base, "upgrade", "head")
    assert not (STUDIO & _colonnes(sqlite3.connect(base)))


def test_la_descente_remet_les_colonnes_vides(base_d_avant):
    _alembic(base_d_avant, "upgrade", "head")
    _alembic(base_d_avant, "downgrade", "0055_porte_sans_oui")
    c = sqlite3.connect(base_d_avant)
    assert STUDIO <= _colonnes(c)
    assert c.execute("select carte_doc, carte_structure from evenements where id='e1'").fetchone() \
        == ("", "")
