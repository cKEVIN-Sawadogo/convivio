"""Refonte, phase 7·b : les salons de discussion (ADR-007). Réversible.

Une seule table, `messages_salon`. Les salons ne sont pas des lignes : ils
découlent de la fête (« annonces », « tous ») et du plan de table
(« table:<id> » : ceux qui y sont assis). Ainsi, changer quelqu'un de table
change ses salons, sans rien à resynchroniser. Aucun message privé.

Revision ID: 0047_salons
Revises: 0046_le_fil
Create Date: 2026-11-11
"""
import sqlalchemy as sa
from alembic import op

revision = "0047_salons"
down_revision = "0046_le_fil"
branch_labels = None
depends_on = None


def upgrade():
    if "messages_salon" not in sa.inspect(op.get_bind()).get_table_names():
        op.create_table(
            "messages_salon",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("evenement_id", sa.String(32), sa.ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False),
            sa.Column("salon", sa.String(48), nullable=False),
            sa.Column("invite_id", sa.String(32), sa.ForeignKey("invites.id", ondelete="CASCADE"), nullable=True),
            sa.Column("par_hotes", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("texte", sa.Text(), nullable=False, server_default=""),
            sa.Column("retire", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_messages_salon_evenement_salon", "messages_salon", ["evenement_id", "salon"])


def downgrade():
    insp = sa.inspect(op.get_bind())
    if "messages_salon" in insp.get_table_names():
        # L'index n'existe pas si la table a été créée par les modèles
        # (base neuve) : on ne le retire que s'il est là.
        if "ix_messages_salon_evenement_salon" in {i["name"] for i in insp.get_indexes("messages_salon")}:
            op.drop_index("ix_messages_salon_evenement_salon", table_name="messages_salon")
        op.drop_table("messages_salon")
