"""Refonte, phase 10·b : les signalements que les hôtes confient à
l'équipe Convivio (ADR-007). Réversible.

- `publications.aide_demandee_le` : les hôtes ont demandé l'aide de
  Convivio pour cette publication signalée ; `aide_decidee_le` : l'équipe
  a décidé (la décision elle-même est au journal).
- `profils_fil.suspendu` : l'équipe a suspendu cet invité du fil (il lit,
  il ne publie plus) — en cas de récidive.

Revision ID: 0052_escalade
Revises: 0051_demandes_artisan
Create Date: 2026-11-12
"""
import sqlalchemy as sa
from alembic import op

revision = "0052_escalade"
down_revision = "0051_demandes_artisan"
branch_labels = None
depends_on = None


def _cols(table):
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade():
    cols = _cols("publications")
    if "aide_demandee_le" not in cols:
        op.add_column("publications", sa.Column("aide_demandee_le", sa.DateTime(timezone=True), nullable=True))
    if "aide_decidee_le" not in cols:
        op.add_column("publications", sa.Column("aide_decidee_le", sa.DateTime(timezone=True), nullable=True))
    if "suspendu" not in _cols("profils_fil"):
        op.add_column("profils_fil", sa.Column("suspendu", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade():
    cols = _cols("publications")
    with op.batch_alter_table("publications") as b:
        for nom in ("aide_decidee_le", "aide_demandee_le"):
            if nom in cols:
                b.drop_column(nom)
    if "suspendu" in _cols("profils_fil"):
        with op.batch_alter_table("profils_fil") as b:
            b.drop_column("suspendu")
