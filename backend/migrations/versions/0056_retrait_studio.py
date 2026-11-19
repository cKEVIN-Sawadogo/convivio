"""Le studio de cartes est retiré (ADR-010, D3) : ses quatre colonnes partent.

Retire de `evenements` :
  · `carte_doc`        — le document de carte (migration 0033) ;
  · `carte_maj_le`     — sa garde de concurrence (0033) ;
  · `carte_structure`, `carte_habillage` — le modèle d'origine (0034).

Plus aucun code ne les lit ni ne les écrit. Une colonne que plus rien
n'écrit est une invitation à la réutiliser pour autre chose (même raison que
la 0035 pour `gabarit_config`).

Ce qu'on perd, compté avant (production, 2026-11-19) : 4 fêtes avaient une
carte du studio, toutes des fêtes d'essai de Christian, 1 invité chacune ;
aucune commande de carte imprimée. Christian a confirmé qu'elles pouvaient
partir. Le code du studio reste sous l'étiquette git `studio-v1`.

DESCENTE : remet les quatre colonnes, VIDES. Les documents ne reviennent pas
(sauvegarde de `deployer.sh` si besoin).

Revision ID: 0056_retrait_studio
Revises: 0055_porte_sans_oui
Create Date: 2026-11-19
"""
import sqlalchemy as sa
from alembic import op

revision = "0056_retrait_studio"
down_revision = "0055_porte_sans_oui"
branch_labels = None
depends_on = None

COLONNES = ("carte_doc", "carte_maj_le", "carte_structure", "carte_habillage")


def _colonnes():
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns("evenements")}


def upgrade():
    presentes = [c for c in COLONNES if c in _colonnes()]
    if presentes:
        with op.batch_alter_table("evenements") as b:
            for c in presentes:
                b.drop_column(c)


def downgrade():
    existantes = _colonnes()
    if "carte_doc" not in existantes:
        op.add_column("evenements", sa.Column("carte_doc", sa.Text(), nullable=False,
                                              server_default=""))
    if "carte_maj_le" not in existantes:
        op.add_column("evenements", sa.Column("carte_maj_le", sa.DateTime(timezone=True),
                                              nullable=True))
    for nom in ("carte_structure", "carte_habillage"):
        if nom not in existantes:
            op.add_column("evenements", sa.Column(nom, sa.String(length=40), nullable=False,
                                                  server_default=""))
