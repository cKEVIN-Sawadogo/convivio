"""Les rappels automatiques partis (rappels_auto.py) — une ligne par invité
et par rappel, pour l'idempotence. Réversible : la descente supprime la table
(elle ne contient que la trace des envois, rien d'autre).

Revision ID: 0053_rappels_envoyes
Revises: 0052_escalade
Create Date: 2026-11-12
"""
import sqlalchemy as sa
from alembic import op

revision = "0053_rappels_envoyes"
down_revision = "0052_escalade"
branch_labels = None
depends_on = None


def upgrade():
    if "rappels_envoyes" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "rappels_envoyes",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("evenement_id", sa.String(32), sa.ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False),
        sa.Column("invite_id", sa.String(32), sa.ForeignKey("invites.id", ondelete="CASCADE"), nullable=False),
        sa.Column("type", sa.String(20), nullable=False),
        sa.Column("envoye_le", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("invite_id", "type", name="uq_rappel_invite_type"),
    )
    op.create_index("ix_rappels_envoyes_evenement_id", "rappels_envoyes", ["evenement_id"])


def downgrade():
    if "rappels_envoyes" in sa.inspect(op.get_bind()).get_table_names():
        op.drop_table("rappels_envoyes")
