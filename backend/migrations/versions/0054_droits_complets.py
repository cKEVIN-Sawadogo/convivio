"""Les droits d'une fête selon sa formule (droits.py, ADR-007 décision 21).

Ajoute `evenements.droits_complets` et le pose à VRAI pour toutes les fêtes
qui existent au moment de la migration : leurs conditions promettaient
« toutes fonctionnalités incluses », elles gardent tout. Les fêtes créées
ensuite valent faux (la formule payée décide).

Réversible : la descente retire la colonne (elle ne porte que ce drapeau).

Revision ID: 0054_droits_complets
Revises: 0053_rappels_envoyes
Create Date: 2026-11-12
"""
import sqlalchemy as sa
from alembic import op

revision = "0054_droits_complets"
down_revision = "0053_rappels_envoyes"
branch_labels = None
depends_on = None


def upgrade():
    colonnes = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("evenements")}
    if "droits_complets" in colonnes:
        return
    op.add_column("evenements", sa.Column("droits_complets", sa.Boolean(), nullable=False,
                                          server_default=sa.false()))
    op.execute(sa.text("UPDATE evenements SET droits_complets = :vrai").bindparams(vrai=True))


def downgrade():
    colonnes = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("evenements")}
    if "droits_complets" in colonnes:
        with op.batch_alter_table("evenements") as b:
            b.drop_column("droits_complets")
