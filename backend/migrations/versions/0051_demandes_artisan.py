"""Refonte, phase 9·b : les demandes des hôtes aux artisans (ADR-007).
Réversible.

- `demandes_artisan` : un hôte écrit à un artisan VÉRIFIÉ pour une de SES
  fêtes ; une seule demande ouverte par artisan et par fête. L'artisan
  répond disponible ou pas. Aucune réservation ni paiement (REFONTE.md).
- `messages_demande` : la conversation de cette demande, et rien d'autre ;
  ni l'artisan ni l'hôte ne voient le courriel de l'autre.

Revision ID: 0051_demandes_artisan
Revises: 0050_artisans
Create Date: 2026-11-12
"""
import sqlalchemy as sa
from alembic import op

revision = "0051_demandes_artisan"
down_revision = "0050_artisans"
branch_labels = None
depends_on = None


def upgrade():
    t = set(sa.inspect(op.get_bind()).get_table_names())
    if "demandes_artisan" not in t:
        op.create_table(
            "demandes_artisan",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("artisan_id", sa.String(32), sa.ForeignKey("artisans.id", ondelete="CASCADE"), nullable=False),
            sa.Column("evenement_id", sa.String(32), sa.ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False),
            sa.Column("besoin", sa.Text(), nullable=False, server_default=""),
            sa.Column("etat", sa.String(16), nullable=False, server_default="nouvelle"),
            sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
            sa.Column("repondue_le", sa.DateTime(timezone=True), nullable=True),
        )
    if "messages_demande" not in t:
        op.create_table(
            "messages_demande",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("demande_id", sa.String(32), sa.ForeignKey("demandes_artisan.id", ondelete="CASCADE"), nullable=False),
            sa.Column("de", sa.String(10), nullable=False),
            sa.Column("texte", sa.Text(), nullable=False, server_default=""),
            sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
        )


def downgrade():
    t = set(sa.inspect(op.get_bind()).get_table_names())
    for nom in ("messages_demande", "demandes_artisan"):
        if nom in t:
            op.drop_table(nom)
