"""Suivi des invités (ADR-006, lot 6·b). Idempotente.

Quatre questions que l'organisateur se pose devant sa liste, et auxquelles la
base ne savait pas répondre :
- « a-t-il ouvert sa carte ? »  → `ouverte_nb`, `ouverte_le` ;
- « par où l'ai-je envoyée ? »  → `envoyee_par`, `envoyee_le` (le suivi des
  envois vivait dans le localStorage d'UN navigateur : changer de téléphone
  faisait tout oublier) ;
- « cette réponse, c'est lui ou moi qui l'ai notée ? » → `reponse_par`.

Revision ID: 0039_suivi_invites
Revises: 0038_cagnotte_controle
Create Date: 2026-11-09
"""
import sqlalchemy as sa
from alembic import op

revision = "0039_suivi_invites"
down_revision = "0038_cagnotte_controle"
branch_labels = None
depends_on = None


def upgrade():
    colonnes = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("invites")}
    if "ouverte_nb" not in colonnes:
        op.add_column("invites", sa.Column("ouverte_nb", sa.Integer(),
                                           nullable=False, server_default="0"))
    if "ouverte_le" not in colonnes:
        op.add_column("invites", sa.Column("ouverte_le", sa.DateTime(timezone=True), nullable=True))
    if "envoyee_par" not in colonnes:
        op.add_column("invites", sa.Column("envoyee_par", sa.String(12),
                                           nullable=False, server_default=""))
    if "envoyee_le" not in colonnes:
        op.add_column("invites", sa.Column("envoyee_le", sa.DateTime(timezone=True), nullable=True))
    if "reponse_par" not in colonnes:
        op.add_column("invites", sa.Column("reponse_par", sa.String(12),
                                           nullable=False, server_default=""))


def downgrade():
    pass
