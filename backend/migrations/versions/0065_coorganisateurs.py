"""Les co-organisateurs d'une fête (lot V2 de la vitrine, 2026-11-23 ; coorganisation.py)."""
import sqlalchemy as sa
from alembic import op

revision = "0065_coorganisateurs"
down_revision = "0064_venir_de_loin"
branch_labels = None
depends_on = None


def upgrade():
    if "coorganisateurs" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "coorganisateurs",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("evenement_id", sa.String(32), sa.ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("courriel", sa.String(255), nullable=False),
        sa.Column("compte_id", sa.String(32), sa.ForeignKey("comptes.id", ondelete="CASCADE"), nullable=True, index=True),
        sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
        sa.Column("accepte_le", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("evenement_id", "courriel", name="uq_coorganisateur_evenement_courriel"),
    )


def downgrade():
    op.drop_table("coorganisateurs")
