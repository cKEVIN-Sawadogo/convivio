"""Refonte, phase 9·a : les artisans et leur vérification (ADR-007, décision
16). Réversible.

- `artisans` : la fiche (nom, métier, ville, présentation…) et son ÉTAT :
  brouillon → a_verifier → verifie | precisions | refuse. Seule une fiche
  vérifiée paraît dans l'annuaire.
- `pieces_artisan` : la preuve fournie avec le consentement — une page
  officielle, ou une pièce gouvernementale valide (permis, identité,
  passeport). Les renseignements et le fichier sont CHIFFRÉS (artisans.py) ;
  l'artisan peut en demander la suppression en tout temps.

Revision ID: 0050_artisans
Revises: 0049_souvenirs
Create Date: 2026-11-11
"""
import sqlalchemy as sa
from alembic import op

revision = "0050_artisans"
down_revision = "0049_souvenirs"
branch_labels = None
depends_on = None


def upgrade():
    t = set(sa.inspect(op.get_bind()).get_table_names())
    if "artisans" not in t:
        op.create_table(
            "artisans",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("compte_id", sa.String(32), sa.ForeignKey("comptes.id", ondelete="CASCADE"), nullable=False, unique=True),
            sa.Column("slug", sa.String(80), nullable=False, unique=True),
            sa.Column("nom", sa.String(120), nullable=False, server_default=""),
            sa.Column("metier", sa.String(40), nullable=False, server_default=""),
            sa.Column("ville", sa.String(80), nullable=False, server_default=""),
            sa.Column("presentation", sa.Text(), nullable=False, server_default=""),
            sa.Column("langues", sa.String(40), nullable=False, server_default=""),
            sa.Column("tarif_indicatif", sa.String(120), nullable=False, server_default=""),
            sa.Column("site", sa.String(255), nullable=False, server_default=""),
            sa.Column("etat", sa.String(12), nullable=False, server_default="brouillon"),
            sa.Column("motif", sa.String(500), nullable=False, server_default=""),
            sa.Column("consentement_le", sa.DateTime(timezone=True), nullable=True),
            sa.Column("verifie_le", sa.DateTime(timezone=True), nullable=True),
            sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
        )
    if "pieces_artisan" not in t:
        op.create_table(
            "pieces_artisan",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("artisan_id", sa.String(32), sa.ForeignKey("artisans.id", ondelete="CASCADE"), nullable=False),
            sa.Column("type", sa.String(20), nullable=False),
            sa.Column("page_url", sa.String(500), nullable=False, server_default=""),
            sa.Column("fichier_cle", sa.String(255), nullable=False, server_default=""),
            sa.Column("fichier_type", sa.String(40), nullable=False, server_default=""),
            sa.Column("renseignements", sa.Text(), nullable=False, server_default=""),
            sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
        )


def downgrade():
    t = set(sa.inspect(op.get_bind()).get_table_names())
    for nom in ("pieces_artisan", "artisans"):
        if nom in t:
            op.drop_table(nom)
