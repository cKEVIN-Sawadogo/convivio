"""« Ma propre carte » (ADR-010, D7 ; lot 4) : l'état de la carte importée.

Ajoute `evenements.carte_importee` (JSON, '' = aucune carte importée). Les
octets de l'image vivent dans le stockage (`{evenement}/importee/…`), purgés
avec la fête (purge_rgpd.py efface tout `{evenement}/` sauf la galerie).

DESCENTE : retire la colonne ; une fête dont la tête était « importee »
retombe sur l'ornement (ambiances.carte) — les images restent dans le
stockage jusqu'à la purge, inertes.

Revision ID: 0058_carte_importee
Revises: 0057_carte_page_invite
Create Date: 2026-11-19
"""
import sqlalchemy as sa
from alembic import op

revision = "0058_carte_importee"
down_revision = "0057_carte_page_invite"
branch_labels = None
depends_on = None


def _colonnes():
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns("evenements")}


def upgrade():
    if "carte_importee" not in _colonnes():
        op.add_column("evenements", sa.Column("carte_importee", sa.Text(), nullable=False, server_default=""))


def downgrade():
    if "carte_importee" in _colonnes():
        with op.batch_alter_table("evenements") as b:
            b.drop_column("carte_importee")
    op.execute("UPDATE evenements SET tete = 'ornement' WHERE tete = 'importee'")
