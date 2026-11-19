"""La carte est la page de l'invité (ADR-010, D4) : ambiance, tête, formule, ouverture.

Ajoute à `evenements` (et, pour le bandeau « mis à jour », `infos_envoyees`
et `infos_changees_le` — voir mises_a_jour.py) :
  · `ambiance`  — '' (l'ambiance par défaut du type de fête, ambiances.json) ;
  · `tete`      — 'ornement' (ou 'photo') ;
  · `formule`   — '' (la formule proposée « voici » : « {prénom}, voici votre
    invitation ») ;
  · `ouverture` — 'auto' (l'animation de la fête) ou 'directe'.

Les fêtes existantes reçoivent les valeurs par défaut : leur page invité
prend l'ambiance de leur type et la formule « voici ». Rien n'est perdu : il
n'y avait rien avant.

DESCENTE : retire les quatre colonnes (les réglages faits depuis sont perdus,
dit ici).

Revision ID: 0057_carte_page_invite
Revises: 0056_retrait_studio
Create Date: 2026-11-19
"""
import sqlalchemy as sa
from alembic import op

revision = "0057_carte_page_invite"
down_revision = "0056_retrait_studio"
branch_labels = None
depends_on = None

COLONNES = (
    ("ambiance", sa.String(32), ""),
    ("tete", sa.String(12), "ornement"),
    ("formule", sa.Text(), ""),
    ("ouverture", sa.String(10), "auto"),
    # Le bandeau « mis à jour » : l'instantané du premier envoi (JSON).
    ("infos_envoyees", sa.Text(), ""),
)


def _colonnes():
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns("evenements")}


def upgrade():
    presentes = _colonnes()
    for nom, type_, defaut in COLONNES:
        if nom not in presentes:
            op.add_column("evenements", sa.Column(nom, type_, nullable=False, server_default=defaut))
    if "infos_changees_le" not in presentes:
        op.add_column("evenements", sa.Column("infos_changees_le", sa.DateTime(timezone=True), nullable=True))


def downgrade():
    presentes = [nom for nom in [c[0] for c in COLONNES] + ["infos_changees_le"] if nom in _colonnes()]
    if presentes:
        with op.batch_alter_table("evenements") as b:
            for nom in presentes:
                b.drop_column(nom)
