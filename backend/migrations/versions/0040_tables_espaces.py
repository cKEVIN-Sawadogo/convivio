"""Plan de table : espaces et table d'honneur (ADR-006, lot 6·c). Idempotente.

- `tables.espace` : la salle où se trouve la table (« Grande salle »,
  « Terrasse ») ; vide = une seule salle.
- `tables.honneur` : la table d'honneur, dessinée à part en tête de salle et
  jamais remplie par le placement automatique.

Revision ID: 0040_tables_espaces
Revises: 0039_suivi_invites
Create Date: 2026-11-09
"""
import sqlalchemy as sa
from alembic import op

revision = "0040_tables_espaces"
down_revision = "0039_suivi_invites"
branch_labels = None
depends_on = None


def upgrade():
    colonnes = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("tables")}
    if "espace" not in colonnes:
        op.add_column("tables", sa.Column("espace", sa.String(40), nullable=False, server_default=""))
    if "honneur" not in colonnes:
        op.add_column("tables", sa.Column("honneur", sa.Boolean(), nullable=False,
                                          server_default=sa.false()))


def downgrade():
    pass
