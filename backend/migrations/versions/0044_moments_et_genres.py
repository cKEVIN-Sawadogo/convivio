"""Refonte, phase 3 : moments de la journée, qui est convié à quoi, genre de
fête, ville, étape de création, langues de la carte, rappels choisis,
courriel et langue de l'invité (ADR-007).
Réversible et idempotente.

Revision ID: 0044_moments_et_genres
Revises: 0043_connexion_par_lien
Create Date: 2026-11-11
"""
import sqlalchemy as sa
from alembic import op

revision = "0044_moments_et_genres"
down_revision = "0043_connexion_par_lien"
branch_labels = None
depends_on = None

# langues : les langues de la carte, « fr,en » ; rappels : les rappels
# automatiques choisis à l'envoi, « relance,veille,lendemain ».
COLONNES_EV = [("genre", 20), ("ville", 120), ("creation_etape", 12), ("langues", 40), ("rappels", 60)]
COLONNES_INV = [("courriel", 255), ("langue", 5)]


def upgrade():
    insp = sa.inspect(op.get_bind())
    tables = insp.get_table_names()
    if "moments" not in tables:
        op.create_table(
            "moments",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("evenement_id", sa.String(32), sa.ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False),
            sa.Column("nom", sa.String(80), nullable=False),
            sa.Column("date", sa.String(10), nullable=False, server_default=""),
            sa.Column("heure", sa.String(5), nullable=False, server_default=""),
            sa.Column("lieu", sa.String(255), nullable=False, server_default=""),
            sa.Column("ordre", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_moments_evenement_id", "moments", ["evenement_id"])
    if "moments_groupes" not in tables:
        op.create_table(
            "moments_groupes",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("moment_id", sa.String(32), sa.ForeignKey("moments.id", ondelete="CASCADE"), nullable=False),
            sa.Column("groupe", sa.String(20), nullable=False),
            sa.UniqueConstraint("moment_id", "groupe", name="uq_moment_groupe"),
        )
        op.create_index("ix_moments_groupes_moment_id", "moments_groupes", ["moment_id"])
    ev = {c["name"] for c in insp.get_columns("evenements")}
    for nom, taille in COLONNES_EV:
        if nom not in ev:
            op.add_column("evenements", sa.Column(nom, sa.String(taille), nullable=False, server_default=""))
    inv = {c["name"] for c in insp.get_columns("invites")}
    for nom, taille in COLONNES_INV:
        if nom not in inv:
            op.add_column("invites", sa.Column(nom, sa.String(taille), nullable=False, server_default=""))


def downgrade():
    insp = sa.inspect(op.get_bind())
    inv = {c["name"] for c in insp.get_columns("invites")}
    with op.batch_alter_table("invites") as b:
        for nom, _ in reversed(COLONNES_INV):
            if nom in inv:
                b.drop_column(nom)
    ev = {c["name"] for c in insp.get_columns("evenements")}
    with op.batch_alter_table("evenements") as b:
        for nom, _ in reversed(COLONNES_EV):
            if nom in ev:
                b.drop_column(nom)
    tables = insp.get_table_names()
    if "moments_groupes" in tables:
        op.drop_index("ix_moments_groupes_moment_id", table_name="moments_groupes")
        op.drop_table("moments_groupes")
    if "moments" in tables:
        op.drop_index("ix_moments_evenement_id", table_name="moments")
        op.drop_table("moments")
