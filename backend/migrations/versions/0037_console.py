"""Console de contrôle (ADR-006 §2.4, lot 2). Idempotente.

- `comptes` : `role`, `statut`, `statut_motif`, `statut_le`. Valeurs par défaut
  « client » / « actif » : tous les comptes existants restent exactement ce
  qu'ils étaient. Aucun compte ne devient admin par une migration — c'est la
  commande `python -m console promouvoir` qui le fait, à la main.
- `journal` : les connexions et actions sensibles, conservées
  JOURNAL_JOURS jours (purge_rgpd.py).

Revision ID: 0037_console
Revises: 0036_liste_attente
Create Date: 2026-11-08
"""
import sqlalchemy as sa
from alembic import op

revision = "0037_console"
down_revision = "0036_liste_attente"
branch_labels = None
depends_on = None


def upgrade():
    inspecteur = sa.inspect(op.get_bind())
    colonnes = {c["name"] for c in inspecteur.get_columns("comptes")}
    ajouts = [
        ("role", sa.Column("role", sa.String(20), nullable=False, server_default="client")),
        ("statut", sa.Column("statut", sa.String(20), nullable=False, server_default="actif")),
        ("statut_motif", sa.Column("statut_motif", sa.String(500), nullable=False,
                                   server_default="")),
        ("statut_le", sa.Column("statut_le", sa.DateTime(timezone=True), nullable=True)),
    ]
    for nom, colonne in ajouts:
        if nom not in colonnes:
            op.add_column("comptes", colonne)

    if "journal" not in inspecteur.get_table_names():
        op.create_table(
            "journal",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("quand", sa.DateTime(timezone=True), nullable=False,
                      server_default=sa.func.now()),
            sa.Column("action", sa.String(40), nullable=False),
            sa.Column("compte_id", sa.String(32), nullable=False, server_default=""),
            sa.Column("email", sa.String(255), nullable=False, server_default=""),
            sa.Column("ip", sa.String(45), nullable=False, server_default=""),
            sa.Column("appareil", sa.String(80), nullable=False, server_default=""),
            sa.Column("acteur_id", sa.String(32), nullable=False, server_default=""),
            sa.Column("details", sa.Text(), nullable=False, server_default=""),
        )
        op.create_index("ix_journal_quand", "journal", ["quand"])
        op.create_index("ix_journal_compte", "journal", ["compte_id"])
        op.create_index("ix_journal_action", "journal", ["action"])


def downgrade():
    # Le journal est une pièce de sécurité : on ne l'efface pas par une
    # migration descendante. Les colonnes restent (valeurs par défaut sûres).
    pass
