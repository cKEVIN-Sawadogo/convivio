"""Les notifications du téléphone de l'organisateur (ADR-011, 2026-11-24)."""
import sqlalchemy as sa
from alembic import op

revision = "0066_abonnements_push"
down_revision = "0065_coorganisateurs"
branch_labels = None
depends_on = None


def upgrade():
    if "abonnements_push" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "abonnements_push",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("compte_id", sa.String(32), sa.ForeignKey("comptes.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("endpoint", sa.Text(), nullable=False, unique=True),
        sa.Column("p256dh", sa.String(120), nullable=False),
        sa.Column("auth", sa.String(40), nullable=False),
        sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade():
    op.drop_table("abonnements_push")
