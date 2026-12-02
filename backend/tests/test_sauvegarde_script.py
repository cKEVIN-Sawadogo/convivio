"""scripts/backup.sh : un échec de la copie hors-site se voit (2026-12-01).

Le bucket Backblaze, resté en « Conserver toutes les versions », s'est rempli
(10,1 Go) et a refusé les envois. backup.sh écrivait `rclone copy … && rclone
copy … && echo OK` : l'échec passait sans bruit, le script finissait
« Sauvegarde terminée » avec le code 0. Ces tests lancent le VRAI script avec
de faux `docker` et `rclone` placés en tête du PATH.

Bash requis : sautés sous Windows (le script ne tourne que sur le VPS Linux).
"""
import os
import shutil
import stat
import subprocess
import sys
import textwrap

import pytest

ICI = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(ICI, "..", "..", "scripts", "backup.sh"))

pytestmark = pytest.mark.skipif(
    sys.platform.startswith("win") or shutil.which("bash") is None,
    reason="backup.sh ne tourne que sous Linux (VPS)",
)


def _outil(dossier, nom, corps):
    chemin = os.path.join(dossier, nom)
    with open(chemin, "w", newline="\n") as f:
        f.write("#!/usr/bin/env bash\n" + textwrap.dedent(corps))
    os.chmod(chemin, os.stat(chemin).st_mode | stat.S_IXUSR)


def _lancer(tmp_path, rclone_reussit):
    bin_ = tmp_path / "bin"
    bin_.mkdir()
    # Faux docker : `pg_dump` et `tar` écrivent quelques octets sur la sortie.
    _outil(bin_, "docker", 'echo "contenu de sauvegarde factice"\n')
    # Faux rclone : `copy` réussit ou échoue (quota plein) ; il note ses appels.
    _outil(bin_, "rclone", f"""
        echo "$@" >> "{tmp_path}/appels_rclone"
        if [ "$1" = "copy" ] && [ "{int(rclone_reussit)}" = "0" ]; then
          echo "storage cap exceeded" >&2; exit 7
        fi
        exit 0
    """)
    sauvegardes = tmp_path / "sauvegardes"
    env = dict(os.environ, PATH=f"{bin_}:{os.environ['PATH']}",
               DIR_SAUVEGARDE=str(sauvegardes), RCLONE_DEST="faux:bucket/convivio")
    r = subprocess.run(["bash", SCRIPT], env=env, capture_output=True, text=True, timeout=60)
    return r, sauvegardes / ".hors-site-ok"


def test_copie_hors_site_reussie_laisse_un_temoin_date(tmp_path):
    r, temoin = _lancer(tmp_path, rclone_reussit=True)
    assert r.returncode == 0, r.stderr
    assert "Copie hors-site OK" in r.stdout
    assert temoin.exists() and temoin.read_text().strip().isdigit()


def test_copie_hors_site_en_echec_sort_en_erreur_sans_temoin(tmp_path):
    r, temoin = _lancer(tmp_path, rclone_reussit=False)
    assert r.returncode != 0, "un échec hors-site ne doit pas finir en succès"
    assert "copie hors-site en ÉCHEC" in r.stderr
    assert "Copie hors-site OK" not in r.stdout
    assert "Sauvegarde terminée" not in r.stdout
    assert not temoin.exists(), "pas de témoin : la dernière copie réussie reste l'ancienne"
    # La sauvegarde LOCALE, elle, est faite : l'échec hors-site ne la perd pas.
    assert list((tmp_path / "sauvegardes").glob("convivio-*.sql.gz"))
