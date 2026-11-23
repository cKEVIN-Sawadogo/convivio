"""L'ordre de passage des groupes (lot V2 de la vitrine, 2026-11-23 ; ordre_passage.py)."""
import sqlalchemy as sa
from alembic import op

revision = "0062_ordre_passage"
down_revision = "0061_facturation"
branch_labels = None
depends_on = None


def _colonnes():
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns("evenements")}


def upgrade():
    if "ordre_passage" not in _colonnes():
        op.add_column("evenements", sa.Column("ordre_passage", sa.Text(), nullable=False, server_default=""))


def downgrade():
    if "ordre_passage" in _colonnes():
        with op.batch_alter_table("evenements") as b:
            b.drop_column("ordre_passage")
