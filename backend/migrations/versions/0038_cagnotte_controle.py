"""Cagnotte sous contrôle (ADR-006, lot 2·b). Idempotente.

- `comptes.cagnotte_confiance` (+ date) : la première cagnotte d'un compte
  attend l'approbation de l'admin.
- `evenements.versements_bloques` (+ motif).
- table `versements` : chaque virement fait à la main aux mariés.

REPRISE DE L'EXISTANT — sans elle, la mise en production fermerait d'un coup
les cagnottes déjà ouvertes, devant des invités en train de donner : tout
compte qui a DÉJÀ une cagnotte active ou une contribution réussie est marqué
de confiance. Les nouveaux comptes, eux, passeront par l'approbation.

Revision ID: 0038_cagnotte_controle
Revises: 0037_console
Create Date: 2026-11-08
"""
import sqlalchemy as sa
from alembic import op

revision = "0038_cagnotte_controle"
down_revision = "0037_console"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspecteur = sa.inspect(bind)

    colonnes = {c["name"] for c in inspecteur.get_columns("comptes")}
    if "cagnotte_confiance" not in colonnes:
        op.add_column("comptes", sa.Column("cagnotte_confiance", sa.Boolean(),
                                           nullable=False, server_default=sa.false()))
    if "cagnotte_confiance_le" not in colonnes:
        op.add_column("comptes", sa.Column("cagnotte_confiance_le",
                                           sa.DateTime(timezone=True), nullable=True))

    colonnes = {c["name"] for c in inspecteur.get_columns("evenements")}
    if "versements_bloques" not in colonnes:
        op.add_column("evenements", sa.Column("versements_bloques", sa.Boolean(),
                                              nullable=False, server_default=sa.false()))
    if "versements_motif" not in colonnes:
        op.add_column("evenements", sa.Column("versements_motif", sa.String(500),
                                              nullable=False, server_default=""))

    if "versements" not in inspecteur.get_table_names():
        op.create_table(
            "versements",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("evenement_id", sa.String(32),
                      sa.ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False),
            sa.Column("montant", sa.Numeric(12, 2), nullable=False),
            sa.Column("devise", sa.String(10), nullable=False),
            sa.Column("moyen", sa.String(20), nullable=False),
            sa.Column("reference", sa.String(200), nullable=False, server_default=""),
            sa.Column("note", sa.String(500), nullable=False, server_default=""),
            sa.Column("acteur_id", sa.String(32), nullable=False, server_default=""),
            sa.Column("cree_le", sa.DateTime(timezone=True), nullable=False,
                      server_default=sa.func.now()),
        )
        op.create_index("ix_versements_evenement_id", "versements", ["evenement_id"])

    # Reprise : les comptes qui encaissent déjà restent ouverts.
    op.execute(sa.text("""
        UPDATE comptes SET cagnotte_confiance = :vrai
        WHERE id IN (SELECT compte_id FROM evenements WHERE cagnotte_active = :vrai)
           OR id IN (SELECT e.compte_id FROM evenements e
                     JOIN contributions c ON c.evenement_id = e.id
                     WHERE c.statut = 'reussi')
    """).bindparams(vrai=True))


def downgrade():
    pass
