"""La migration 0055 (ADR-009) sur une vraie chaîne Alembic, aller et retour.

Pourquoi un sous-processus : `config` fige DATABASE_URL à l'import, et les
autres tests ont déjà importé l'application sur leur propre base. Alembic
tourne donc dans son propre processus, sur une base SQLite jetable.

Ce qui est vérifié :
  · une base dans l'état d'AVANT (0054 : une arrivée par invité, index 0012)
    garde ses arrivées, qui reçoivent le moment '' ;
  · après la montée, un invité entre à deux moments, mais pas deux fois au
    même ;
  · les fêtes existantes reçoivent « avertir », les clés existantes ne
    peuvent pas forcer ;
  · la descente rend l'ancienne unicité et ne garde que la première arrivée.

Non vérifié ici : PostgreSQL. La migration y est écrite pour les deux
formes de l'ancienne unicité (index ou contrainte) ; la vérification sur la
base de production est dans les commandes de fin de lot (ADR-009, journal).
"""
import os
import sqlite3
import subprocess
import sys

import pytest

ICI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _alembic(base, *args):
    env = dict(os.environ, DATABASE_URL=f"sqlite:///{base}", APP_ENV="test",
               APP_SECRET_KEY="x")
    r = subprocess.run([sys.executable, "-m", "alembic", *args], cwd=ICI, env=env,
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    assert r.returncode == 0, r.stderr[-2000:]


def _uniques(c):
    return {r[0] for r in c.execute(
        "select name from sqlite_master where tbl_name='arrivees' and sql like '%UNIQUE%'")}


def _ligne(c, table, **valeurs):
    """Insère une ligne en remplissant les colonnes obligatoires non fournies
    (les tables ont des dizaines de colonnes NOT NULL sans défaut SQL : le
    défaut vit dans le modèle Python, que ce test n'emploie pas exprès)."""
    for _, nom, type_, notnull, defaut, pk in c.execute(f"pragma table_info({table})"):
        if notnull and defaut is None and nom not in valeurs:
            valeurs[nom] = 0 if any(x in type_.upper() for x in ("INT", "BOOL", "NUM", "FLOAT")) else ""
    noms = ", ".join(valeurs)
    c.execute(f"insert into {table} ({noms}) values ({', '.join('?' * len(valeurs))})",
              list(valeurs.values()))


@pytest.fixture()
def base_d_avant(tmp_path):
    """Une base dans l'état réel d'avant : on monte tout, puis on redescend
    à 0054 (la migration initiale lit les modèles actuels ; la descente rend
    la vraie forme d'avant)."""
    base = str(tmp_path / "m.db")
    _alembic(base, "upgrade", "head")
    _alembic(base, "downgrade", "0054_droits_complets")
    c = sqlite3.connect(base)
    cols = {r[1] for r in c.execute("pragma table_info(arrivees)")}
    assert "moment_id" not in cols and "uq_arrivee_invite" in _uniques(c)
    _ligne(c, "comptes", id="c1", email="a@b.c")
    _ligne(c, "evenements", id="e1", compte_id="c1", cle_hmac="k")
    _ligne(c, "invites", id="i1", evenement_id="e1", nom="N", code="C1")
    _ligne(c, "cles_porte", id="k1", evenement_id="e1")
    _ligne(c, "arrivees", id="a1", evenement_id="e1", invite_id="i1", heure_arrivee="19:00",
           mode_admission="scanne", nb_presents=1, horodatage="2026-11-17 19:00:00")
    c.commit()
    c.close()
    return base


def _arrivee(c, id_, moment):
    c.execute("insert into arrivees (id, evenement_id, invite_id, cle_id, heure_arrivee, "
              "mode_admission, nb_presents, horodatage, moment_id) values "
              f"('{id_}', 'e1', 'i1', '', '', '', 1, '2026-11-17 20:00:00', '{moment}')")


def test_la_montee_garde_les_arrivees_et_ouvre_un_moment_par_entree(base_d_avant):
    _alembic(base_d_avant, "upgrade", "head")
    c = sqlite3.connect(base_d_avant)
    assert c.execute("select moment_id, force, motif from arrivees where id='a1'").fetchone() == ("", 0, "")
    assert c.execute("select porte_sans_oui from evenements").fetchone() == ("avertir",)
    assert c.execute("select peut_forcer from cles_porte").fetchone() == (0,)
    assert _uniques(c) == {"uq_arrivee_invite_moment"}
    _arrivee(c, "a2", "diner")          # un autre moment : permis
    with pytest.raises(sqlite3.IntegrityError):
        _arrivee(c, "a3", "diner")      # le même moment deux fois : jamais
    c.close()


def test_la_descente_rend_l_ancienne_unicite_avec_la_premiere_arrivee(base_d_avant):
    _alembic(base_d_avant, "upgrade", "head")
    c = sqlite3.connect(base_d_avant)
    _arrivee(c, "a2", "diner")
    c.commit()
    c.close()
    _alembic(base_d_avant, "downgrade", "0054_droits_complets")
    c = sqlite3.connect(base_d_avant)
    assert [r[0] for r in c.execute("select id from arrivees")] == ["a1"]
    assert "uq_arrivee_invite" in _uniques(c)
    assert "porte_sans_oui" not in {r[1] for r in c.execute("pragma table_info(evenements)")}
    c.close()
