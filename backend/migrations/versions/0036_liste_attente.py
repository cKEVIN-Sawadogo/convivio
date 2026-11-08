"""La liste d'attente de la refonte (ADR-006, lot 1·b). Idempotente.

Une table à part, sans lien avec `comptes` : une personne en liste d'attente
n'est pas cliente, et ne doit pas le devenir par un effet de bord. Le jour du
lancement, elle crée son compte comme tout le monde.

Pas d'adresse IP, pas de nom : seulement ce que la preuve du consentement
exige (voir liste_attente.py).

Revision ID: 0036_liste_attente
Revises: 0035_retrait_gabarit
Create Date: 2026-11-08
"""
import sqlalchemy as sa
from alembic import op

revision = "0036_liste_attente"
down_revision = "0035_retrait_gabarit"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    if "liste_attente" in sa.inspect(bind).get_table_names():
        return
    op.create_table(
        "liste_attente",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("email", sa.String(200), nullable=False),
        sa.Column("langue", sa.String(5), nullable=False, server_default="fr"),
        sa.Column("consentement_version", sa.String(20), nullable=False),
        sa.Column("consenti_le", sa.DateTime(timezone=True), nullable=False),
        sa.Column("confirme_le", sa.DateTime(timezone=True), nullable=True),
        sa.Column("jeton_hash", sa.String(64), nullable=False),
        sa.Column("envoye_le", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cree_le", sa.DateTime(timezone=True),
                  nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ux_liste_attente_email", "liste_attente", ["email"], unique=True)
    op.create_index("ix_liste_attente_jeton", "liste_attente", ["jeton_hash"])


def downgrade():
    # La table ne contient que des adresses de contact : la supprimer, c'est
    # perdre la liste. On ne le fait pas par une migration descendante.
    pass
