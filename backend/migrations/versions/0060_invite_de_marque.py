"""L'invité de marque (lot V1 de la vitrine, 2026-11-23).

La vitrine du gala promettait : « Signalés au scan : l'équipe d'accueil est
prévenue et les conduit à leur place. » Rien ne le faisait. Une case par
invité ; le scanner (en ligne et hors ligne) l'annonce à l'agent.
"""
import sqlalchemy as sa
from alembic import op

revision = "0060_invite_de_marque"
down_revision = "0059_pilote"
branch_labels = None
depends_on = None


def _colonnes():
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns("invites")}


def upgrade():
    if "marque" not in _colonnes():
        op.add_column("invites", sa.Column("marque", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade():
    if "marque" in _colonnes():
        with op.batch_alter_table("invites") as b:
            b.drop_column("marque")
