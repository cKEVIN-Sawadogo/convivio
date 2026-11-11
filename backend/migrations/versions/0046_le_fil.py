"""Refonte, phase 7·a : le fil de la fête (ADR-007). Réversible, idempotente.

- `profils_fil` : comment l'invité paraît dans le fil (nom affiché, choix
  d'identification sur les photos, langue), et la confiance des hôtes
  (publié sans validation).
- `publications` : un message ou des photos, en attente, publié ou retiré.
  Les photos SONT des `medias` (colonne `publication_id`), rangées à part
  (`statut = "fil"`, préfixe de stockage `<fête>/fil/`) : la galerie
  publique ne peut ni les lister ni les servir.
- `reactions_fil` : j'aime et commentaires d'une publication (l'ancienne
  table `interactions` reste celle de la galerie, sans y toucher).
- `signalements_fil` : le signalant reste anonyme pour les hôtes (seul son
  invité est gardé, pour empêcher les doublons) ; la décision est datée.
- `evenements.fil_validation` : les hôtes valident avant publication
  (par défaut) ou après.

Aucune table de message privé entre invités (REFONTE.md).

Revision ID: 0046_le_fil
Revises: 0045_reponses_invite
Create Date: 2026-11-11
"""
import sqlalchemy as sa
from alembic import op

revision = "0046_le_fil"
down_revision = "0045_reponses_invite"
branch_labels = None
depends_on = None


def _tables():
    return set(sa.inspect(op.get_bind()).get_table_names())


def upgrade():
    t = _tables()
    if "profils_fil" not in t:
        op.create_table(
            "profils_fil",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("evenement_id", sa.String(32), sa.ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False),
            sa.Column("invite_id", sa.String(32), sa.ForeignKey("invites.id", ondelete="CASCADE"), nullable=False, unique=True),
            sa.Column("nom_affiche", sa.String(80), nullable=False, server_default=""),
            sa.Column("identification", sa.String(10), nullable=False, server_default="demander"),
            sa.Column("langue", sa.String(5), nullable=False, server_default=""),
            sa.Column("confiance", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_profils_fil_evenement_id", "profils_fil", ["evenement_id"])
    if "publications" not in t:
        op.create_table(
            "publications",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("evenement_id", sa.String(32), sa.ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False),
            sa.Column("invite_id", sa.String(32), sa.ForeignKey("invites.id", ondelete="CASCADE"), nullable=True),
            sa.Column("par_hotes", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("type", sa.String(12), nullable=False, server_default="message"),
            sa.Column("texte", sa.Text(), nullable=False, server_default=""),
            sa.Column("etat", sa.String(10), nullable=False, server_default="attente"),
            sa.Column("epinglee", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
            sa.Column("decide_le", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_publications_evenement_id", "publications", ["evenement_id"])
    if "reactions_fil" not in t:
        op.create_table(
            "reactions_fil",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("publication_id", sa.String(32), sa.ForeignKey("publications.id", ondelete="CASCADE"), nullable=False),
            sa.Column("invite_id", sa.String(32), sa.ForeignKey("invites.id", ondelete="CASCADE"), nullable=True),
            sa.Column("par_hotes", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("type", sa.String(12), nullable=False, server_default="aime"),
            sa.Column("texte", sa.Text(), nullable=False, server_default=""),
            sa.Column("retire", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_reactions_fil_publication_id", "reactions_fil", ["publication_id"])
    if "signalements_fil" not in t:
        op.create_table(
            "signalements_fil",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("publication_id", sa.String(32), sa.ForeignKey("publications.id", ondelete="CASCADE"), nullable=False),
            sa.Column("invite_id", sa.String(32), sa.ForeignKey("invites.id", ondelete="CASCADE"), nullable=True),
            sa.Column("motif", sa.String(40), nullable=False, server_default=""),
            sa.Column("decision", sa.String(10), nullable=False, server_default=""),
            sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
            sa.Column("decide_le", sa.DateTime(timezone=True), nullable=True),
            sa.UniqueConstraint("publication_id", "invite_id", name="uq_signalement_fil"),
        )
    cols = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("medias")}
    if "publication_id" not in cols:
        with op.batch_alter_table("medias") as b:
            b.add_column(sa.Column("publication_id", sa.String(32), nullable=True))
    cols = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("evenements")}
    if "fil_validation" not in cols:
        op.add_column("evenements", sa.Column("fil_validation", sa.Boolean(), nullable=False, server_default=sa.true()))


def downgrade():
    insp = sa.inspect(op.get_bind())
    if "fil_validation" in {c["name"] for c in insp.get_columns("evenements")}:
        with op.batch_alter_table("evenements") as b:
            b.drop_column("fil_validation")
    if "publication_id" in {c["name"] for c in insp.get_columns("medias")}:
        with op.batch_alter_table("medias") as b:
            b.drop_column("publication_id")
    t = _tables()
    for nom in ("signalements_fil", "reactions_fil", "publications", "profils_fil"):
        if nom in t:
            op.drop_table(nom)
