"""Mode d'admission sur les arrivées (SCAN-01). Idempotente.

Pourquoi cette colonne existe
------------------------------
SCAN-01 répare la saisie manuelle du code, qui ne fonctionnait qu'hors-ligne.
Le correctif fait entrer une seconde façon d'établir une identité à la porte,
et les deux ne se valent pas :

  - un QR signé est ATTESTÉ : la signature HMAC par événement prouve qu'il
    n'a été ni forgé, ni rejoué depuis une autre fête ;
  - un code tapé est AFFIRMÉ : il prouve seulement que quelqu'un connaissait
    le code.

Le produit vend précisément la première garantie (« le QR signé par événement,
l'atout technique central » — AUDIT §1.1). Admettre sur code nu sans le
consigner l'aurait discrètement affaiblie : toutes les entrées auraient eu
l'air attestées. La colonne est ce qui permet à la promesse de rester vraie.

Les arrivées antérieures reçoivent la chaîne vide — « on ne sait pas ». On
préfère l'écrire que de les marquer 'scanne' par commodité : une donnée
inventée vaut moins que l'aveu d'une donnée absente.

Finalité, écrite ici pour qu'elle survive à l'oubli
----------------------------------------------------
Attribution, JAMAIS surveillance — même discipline que `cle_id`
(`trousseau.py`). Cette colonne répond à « comment cette personne est-elle
entrée ? », le lendemain, en cas de litige. Elle ne doit alimenter aucun écran
de « taux de scan par agent ». Un outil qui note les agents de porte n'est pas
le produit qu'on construit.

Revision ID: 0032_mode_admission
Revises: 0031_signalements
Create Date: 2026-08-06
"""
import sqlalchemy as sa
from alembic import op

revision = "0032_mode_admission"
down_revision = "0031_signalements"
branch_labels = None
depends_on = None


def _colonnes(table):
    bind = op.get_bind()
    inspecteur = sa.inspect(bind)
    if table not in inspecteur.get_table_names():
        return None
    return {c["name"] for c in inspecteur.get_columns(table)}


def upgrade():
    colonnes = _colonnes("arrivees")
    if colonnes is None or "mode_admission" in colonnes:
        return
    op.add_column(
        "arrivees",
        sa.Column("mode_admission", sa.String(length=10),
                  nullable=False, server_default=""),
    )


def downgrade():
    colonnes = _colonnes("arrivees")
    if colonnes is None or "mode_admission" not in colonnes:
        return
    op.drop_column("arrivees", "mode_admission")
