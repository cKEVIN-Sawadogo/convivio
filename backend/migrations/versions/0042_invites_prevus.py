"""Création en 4 étapes : le nombre d'invités prévu (ADR-006, lot 6·e). Idempotente.

`evenements.invites_prevus` : la fourchette donnée à la première étape
(« 50 à 200 »…), en nombre. Elle sert à l'étape de l'envoi à dire si la
formule choisie suffit — jamais à facturer : le quota reste celui de la
formule, compté sur les vrais invités.

Revision ID: 0042_invites_prevus
Revises: 0041_messages_fete
Create Date: 2026-11-09
"""
import sqlalchemy as sa
from alembic import op

revision = "0042_invites_prevus"
down_revision = "0041_messages_fete"
branch_labels = None
depends_on = None


def upgrade():
    colonnes = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("evenements")}
    if "invites_prevus" not in colonnes:
        op.add_column("evenements", sa.Column("invites_prevus", sa.Integer(),
                                              nullable=False, server_default="0"))


def downgrade():
    pass
