"""Refonte, phase 4 : la réponse de l'invité par moment, ses allergies avec
son accord, ses souhaits s'il ne vient pas (ADR-007). Réversible, idempotente.

- `reponses_moment` : un invité qui vient choisit ses moments parmi ceux où
  il est convié. Pas de ligne = tous ses moments.
- `invites.allergies`, `invites.allergies_accord_le` : renseignements de
  santé, enregistrés seulement avec l'accord de l'invité (REFONTE.md §6).
- `invites.absent_direct`, `invites.absent_photos` : « être là autrement ».

Revision ID: 0045_reponses_invite
Revises: 0044_moments_et_genres
Create Date: 2026-11-11
"""
import sqlalchemy as sa
from alembic import op

revision = "0045_reponses_invite"
down_revision = "0044_moments_et_genres"
branch_labels = None
depends_on = None


def upgrade():
    insp = sa.inspect(op.get_bind())
    if "reponses_moment" not in insp.get_table_names():
        op.create_table(
            "reponses_moment",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("invite_id", sa.String(32), sa.ForeignKey("invites.id", ondelete="CASCADE"), nullable=False),
            sa.Column("moment_id", sa.String(32), sa.ForeignKey("moments.id", ondelete="CASCADE"), nullable=False),
            sa.UniqueConstraint("invite_id", "moment_id", name="uq_reponse_moment"),
        )
        op.create_index("ix_reponses_moment_invite_id", "reponses_moment", ["invite_id"])
    cols = {c["name"] for c in insp.get_columns("invites")}
    if "allergies" not in cols:
        op.add_column("invites", sa.Column("allergies", sa.String(300), nullable=False, server_default=""))
    if "allergies_accord_le" not in cols:
        op.add_column("invites", sa.Column("allergies_accord_le", sa.DateTime(timezone=True), nullable=True))
    if "absent_direct" not in cols:
        op.add_column("invites", sa.Column("absent_direct", sa.Boolean(), nullable=False, server_default=sa.false()))
    if "absent_photos" not in cols:
        op.add_column("invites", sa.Column("absent_photos", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade():
    insp = sa.inspect(op.get_bind())
    cols = {c["name"] for c in insp.get_columns("invites")}
    with op.batch_alter_table("invites") as b:
        for nom in ("absent_photos", "absent_direct", "allergies_accord_le", "allergies"):
            if nom in cols:
                b.drop_column(nom)
    if "reponses_moment" in insp.get_table_names():
        op.drop_index("ix_reponses_moment_invite_id", table_name="reponses_moment")
        op.drop_table("reponses_moment")
