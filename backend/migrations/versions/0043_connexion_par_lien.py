"""Refonte, phase 1·c : la connexion par lien (ADR-007). Réversible.

- `liens_connexion` : un lien envoyé par courriel. On y garde l'empreinte
  SHA-256 du jeton, jamais le jeton lui-même. Le lien sert une fois et
  expire.
- `comptes.prenom`, `comptes.langue` : « Bonjour Awa », et la langue de
  l'interface et des courriels.

À partir de cette migration, chaque migration de la refonte a un vrai
`downgrade()`. Elle reste idempotente comme les précédentes : elle ne refait
pas ce qui existe déjà.

Revision ID: 0043_connexion_par_lien
Revises: 0042_invites_prevus
Create Date: 2026-11-10
"""
import sqlalchemy as sa
from alembic import op

revision = "0043_connexion_par_lien"
down_revision = "0042_invites_prevus"
branch_labels = None
depends_on = None


def upgrade():
    insp = sa.inspect(op.get_bind())
    if "liens_connexion" not in insp.get_table_names():
        op.create_table(
            "liens_connexion",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("compte_id", sa.String(32), sa.ForeignKey("comptes.id", ondelete="CASCADE"), nullable=False),
            sa.Column("empreinte", sa.String(64), nullable=False),
            sa.Column("cree_le", sa.DateTime(timezone=True), nullable=False),
            sa.Column("expire_le", sa.DateTime(timezone=True), nullable=False),
            sa.Column("utilise_le", sa.DateTime(timezone=True), nullable=True),
            sa.Column("annule_le", sa.DateTime(timezone=True), nullable=True),
            sa.Column("ip", sa.String(64), nullable=False, server_default=""),
        )
        op.create_index("ix_liens_connexion_empreinte", "liens_connexion", ["empreinte"], unique=True)
        op.create_index("ix_liens_connexion_compte_id", "liens_connexion", ["compte_id"])
    colonnes = {c["name"] for c in insp.get_columns("comptes")}
    if "prenom" not in colonnes:
        op.add_column("comptes", sa.Column("prenom", sa.String(120), nullable=False, server_default=""))
    if "langue" not in colonnes:
        op.add_column("comptes", sa.Column("langue", sa.String(5), nullable=False, server_default=""))


def downgrade():
    insp = sa.inspect(op.get_bind())
    colonnes = {c["name"] for c in insp.get_columns("comptes")}
    with op.batch_alter_table("comptes") as b:
        if "langue" in colonnes:
            b.drop_column("langue")
        if "prenom" in colonnes:
            b.drop_column("prenom")
    if "liens_connexion" in insp.get_table_names():
        op.drop_index("ix_liens_connexion_compte_id", table_name="liens_connexion")
        op.drop_index("ix_liens_connexion_empreinte", table_name="liens_connexion")
        op.drop_table("liens_connexion")
