"""Le menu des messages (ADR-013, 2026-11-24) : six réactions au lieu du seul
« J'aime », réponses citées, réactions et signalements dans les salons."""
import sqlalchemy as sa
from alembic import op

revision = "0068_reactions_et_reponses"
down_revision = "0067_abonnements_push_invites"
branch_labels = None
depends_on = None


def upgrade():
    insp = sa.inspect(op.get_bind())
    if "reaction" not in [c["name"] for c in insp.get_columns("reactions_fil")]:
        op.add_column("reactions_fil", sa.Column("reaction", sa.String(12), nullable=False, server_default=""))
        # Chaque « J'aime » d'avant devient un ❤️ : rien ne se perd.
        op.execute("UPDATE reactions_fil SET reaction = 'coeur' WHERE type = 'aime'")
    if "repond_a" not in [c["name"] for c in insp.get_columns("messages_salon")]:
        op.add_column("messages_salon", sa.Column("repond_a", sa.String(32), nullable=True))
    tables = insp.get_table_names()
    if "reactions_salon" not in tables:
        op.create_table(
            "reactions_salon",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("message_id", sa.String(32), sa.ForeignKey("messages_salon.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("invite_id", sa.String(32), sa.ForeignKey("invites.id", ondelete="CASCADE"), nullable=False),
            sa.Column("reaction", sa.String(12), nullable=False),
            sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
            sa.UniqueConstraint("message_id", "invite_id", name="uq_reaction_salon_message_invite"),
        )
    if "signalements_salon" not in tables:
        op.create_table(
            "signalements_salon",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("message_id", sa.String(32), sa.ForeignKey("messages_salon.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("invite_id", sa.String(32), sa.ForeignKey("invites.id", ondelete="CASCADE"), nullable=False),
            sa.Column("motif", sa.String(20), nullable=False),
            sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
            sa.UniqueConstraint("message_id", "invite_id", name="uq_signalement_salon_message_invite"),
        )


def downgrade():
    op.drop_table("signalements_salon")
    op.drop_table("reactions_salon")
    op.drop_column("messages_salon", "repond_a")
    op.drop_column("reactions_fil", "reaction")
