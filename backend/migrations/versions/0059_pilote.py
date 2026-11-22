"""Le pilote mesuré (ADR-010) : `evenements.pilote` (faux pour toutes).

Revision ID: 0059_pilote
Revises: 0058_carte_importee
Create Date: 2026-11-19
"""
import sqlalchemy as sa
from alembic import op

revision = "0059_pilote"
down_revision = "0058_carte_importee"
branch_labels = None
depends_on = None


def _colonnes():
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns("evenements")}


def upgrade():
    if "pilote" not in _colonnes():
        op.add_column("evenements", sa.Column("pilote", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade():
    if "pilote" in _colonnes():
        with op.batch_alter_table("evenements") as b:
            b.drop_column("pilote")
