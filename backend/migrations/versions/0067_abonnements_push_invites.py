"""Les notifications du téléphone des INVITÉS (ADR-012, 2026-11-24)."""
import sqlalchemy as sa
from alembic import op

revision = "0067_abonnements_push_invites"
down_revision = "0066_abonnements_push"
branch_labels = None
depends_on = None


def upgrade():
    if "abonnements_push_invites" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "abonnements_push_invites",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("evenement_id", sa.String(32), sa.ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("invite_id", sa.String(32), sa.ForeignKey("invites.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("endpoint", sa.Text(), nullable=False),
        sa.Column("p256dh", sa.String(120), nullable=False),
        sa.Column("auth", sa.String(40), nullable=False),
        sa.Column("langue", sa.String(5), nullable=False, server_default=""),
        sa.Column("annonces", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("changements", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("publications", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade():
    op.drop_table("abonnements_push_invites")
