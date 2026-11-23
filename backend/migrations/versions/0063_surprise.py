"""Le mode surprise et la liste « Qui vient » (lot V2 de la vitrine, 2026-11-23 ; surprise.py)."""
import sqlalchemy as sa
from alembic import op

revision = "0063_surprise"
down_revision = "0062_ordre_passage"
branch_labels = None
depends_on = None


def _colonnes():
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns("evenements")}


def upgrade():
    deja = _colonnes()
    if "surprise" not in deja:
        op.add_column("evenements", sa.Column("surprise", sa.Boolean(), nullable=False, server_default=sa.false()))
    if "qui_vient_visible" not in deja:
        # Vrai par défaut : rien ne change pour les fêtes existantes.
        op.add_column("evenements", sa.Column("qui_vient_visible", sa.Boolean(), nullable=False, server_default=sa.true()))


def downgrade():
    deja = _colonnes()
    with op.batch_alter_table("evenements") as b:
        for c in ("qui_vient_visible", "surprise"):
            if c in deja:
                b.drop_column(c)
