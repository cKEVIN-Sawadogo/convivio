"""Messages de la fête (ADR-006, lot 6·d). Idempotente.

- `evenements.date_limite_reponse` : la date avant laquelle répondre.
- table `messages_fete` : les messages de la fête (texte, destinataires,
  date de rappel) ;
- table `envois_message` : à qui chaque message est parti, et par où.

Revision ID: 0041_messages_fete
Revises: 0040_tables_espaces
Create Date: 2026-11-09
"""
import sqlalchemy as sa
from alembic import op

revision = "0041_messages_fete"
down_revision = "0040_tables_espaces"
branch_labels = None
depends_on = None


def upgrade():
    inspecteur = sa.inspect(op.get_bind())
    colonnes = {c["name"] for c in inspecteur.get_columns("evenements")}
    if "date_limite_reponse" not in colonnes:
        op.add_column("evenements", sa.Column("date_limite_reponse", sa.String(10),
                                              nullable=False, server_default=""))
    tables = inspecteur.get_table_names()
    if "messages_fete" not in tables:
        op.create_table(
            "messages_fete",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("evenement_id", sa.String(32),
                      sa.ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False),
            sa.Column("cle", sa.String(40), nullable=False),
            sa.Column("titre", sa.String(120), nullable=False, server_default=""),
            sa.Column("cible", sa.Text(), nullable=False, server_default="{}"),
            sa.Column("texte", sa.Text(), nullable=False, server_default=""),
            sa.Column("rappel_le", sa.String(10), nullable=False, server_default=""),
            sa.Column("cree_le", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("modifie_le", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.UniqueConstraint("evenement_id", "cle", name="uq_message_fete_cle"),
        )
        op.create_index("ix_messages_fete_evenement_id", "messages_fete", ["evenement_id"])
    if "envois_message" not in tables:
        op.create_table(
            "envois_message",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("message_id", sa.String(32),
                      sa.ForeignKey("messages_fete.id", ondelete="CASCADE"), nullable=False),
            sa.Column("invite_id", sa.String(32),
                      sa.ForeignKey("invites.id", ondelete="CASCADE"), nullable=False),
            sa.Column("canal", sa.String(12), nullable=False, server_default=""),
            sa.Column("le", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.UniqueConstraint("message_id", "invite_id", name="uq_envoi_message_invite"),
        )
        op.create_index("ix_envois_message_message_id", "envois_message", ["message_id"])
        op.create_index("ix_envois_message_invite_id", "envois_message", ["invite_id"])


def downgrade():
    pass
