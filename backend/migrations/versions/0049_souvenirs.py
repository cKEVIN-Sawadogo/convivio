"""Refonte, phase 8 : les souvenirs (ADR-007). Réversible.

`medias.invite_id` : l'invité qui a déposé la photo par SON lien (« Les
miennes », et ce qu'il peut retirer). Les anciennes photos de la galerie,
déposées sans lien, n'en ont pas.

Revision ID: 0049_souvenirs
Revises: 0048_profil_fil
Create Date: 2026-11-11
"""
import sqlalchemy as sa
from alembic import op

revision = "0049_souvenirs"
down_revision = "0048_profil_fil"
branch_labels = None
depends_on = None


def upgrade():
    if "invite_id" not in {c["name"] for c in sa.inspect(op.get_bind()).get_columns("medias")}:
        with op.batch_alter_table("medias") as b:
            b.add_column(sa.Column("invite_id", sa.String(32), nullable=True))


def downgrade():
    if "invite_id" in {c["name"] for c in sa.inspect(op.get_bind()).get_columns("medias")}:
        with op.batch_alter_table("medias") as b:
            b.drop_column("invite_id")
