"""Venir de loin : hébergement et covoiturage (lot V2 de la vitrine, 2026-11-23 ; hebergement.py)."""
import sqlalchemy as sa
from alembic import op

revision = "0064_venir_de_loin"
down_revision = "0063_surprise"
branch_labels = None
depends_on = None


def _colonnes():
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns("evenements")}


def upgrade():
    deja = _colonnes()
    if "hebergements" not in deja:
        op.add_column("evenements", sa.Column("hebergements", sa.Text(), nullable=False, server_default=""))
    if "covoiturage" not in deja:
        op.add_column("evenements", sa.Column("covoiturage", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade():
    deja = _colonnes()
    with op.batch_alter_table("evenements") as b:
        for c in ("covoiturage", "hebergements"):
            if c in deja:
                b.drop_column(c)
