"""La facture au nom de l'entreprise du client (lot V1 de la vitrine, 2026-11-23).

La vitrine du gala et l'aide promettaient : « Indiquez la raison sociale et
l'adresse de facturation dans Compte et factures ; chaque paiement donne une
facture à ce nom. » Rien ne le faisait. Deux champs sur le compte ; la facture
elle-même est calculée à la demande (facture.py), rien d'autre n'est gardé.
"""
import sqlalchemy as sa
from alembic import op

revision = "0061_facturation"
down_revision = "0060_invite_de_marque"
branch_labels = None
depends_on = None


def _colonnes():
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns("comptes")}


def upgrade():
    deja = _colonnes()
    if "facturation_nom" not in deja:
        op.add_column("comptes", sa.Column("facturation_nom", sa.String(160), nullable=False, server_default=""))
    if "facturation_adresse" not in deja:
        op.add_column("comptes", sa.Column("facturation_adresse", sa.String(400), nullable=False, server_default=""))


def downgrade():
    deja = _colonnes()
    with op.batch_alter_table("comptes") as b:
        for c in ("facturation_adresse", "facturation_nom"):
            if c in deja:
                b.drop_column(c)
