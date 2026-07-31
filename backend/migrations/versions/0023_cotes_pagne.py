"""Aux couleurs des tiens : identité visuelle par groupe (aso-ebi). Idempotente.

Ajoute :
  - `evenements.cotes_config`  : JSON {cote: {couleur, pagne, limite}} —
    la couleur et le tissu de chaque groupe, plus la date limite « avant la
    couturière ».
  - `invites.pagne_confirme`   : l'invité a-t-il dit avoir son pagne ? C'est
    ce qui alimente la jauge « 40 pagnes confirmés / 55 » et met fin à la
    relance manuelle sur WhatsApp.

Aucune donnée personnelle nouvelle : une couleur de tissu n'en est pas une, et
`pagne_confirme` est un booléen déclaratif de plus sur une fiche qui en porte
déjà (RSVP, accompagnants). Il part avec la purge des invités.

⚠ À LIRE AVANT DE FUSIONNER
---------------------------
Cette branche part de `main`, dont la dernière migration est
`0021_consentement_impression` — c'est donc là que pointe `down_revision`.
La migration `0022_benediction` vit sur la branche `idee/parole-des-absents`,
qui n'est pas fusionnée.

Si `idee/parole-des-absents` est fusionnée AVANT celle-ci, alembic se
retrouvera avec deux têtes (0022 et 0023 pointant tous deux vers 0021).
Correctif : une ligne — remplacer ci-dessous par
`down_revision = "0022_benediction"`. À faire au moment de la fusion, pas
avant : tant que les branches sont indépendantes, chacune doit pouvoir
tourner seule.

Revision ID: 0023_cotes_pagne
Revises: 0021_consentement_impression (à rechaîner à la fusion — voir ci-dessus)
Create Date: 2026-07-30
"""
import sqlalchemy as sa
from alembic import op

revision = "0023_cotes_pagne"
down_revision = "0021_consentement_impression"
branch_labels = None
depends_on = None


def _colonnes(inspector, table):
    try:
        return {c["name"] for c in inspector.get_columns(table)}
    except Exception:
        return set()


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    if "evenements" in tables and "cotes_config" not in _colonnes(inspector, "evenements"):
        op.add_column("evenements", sa.Column("cotes_config", sa.Text(),
                                              nullable=False, server_default=""))
    if "invites" in tables and "pagne_confirme" not in _colonnes(inspector, "invites"):
        op.add_column("invites", sa.Column("pagne_confirme", sa.Boolean(),
                                           nullable=False, server_default=sa.false()))


def downgrade():
    pass
