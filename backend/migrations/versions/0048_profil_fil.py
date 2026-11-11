"""Refonte, phase 7·c : le profil du fil s'étoffe (ADR-007). Réversible.

- `dans_liste` : l'invité apparaît dans « Qui vient » SEULEMENT s'il l'a
  accepté (maquette Fil-invites : « Seuls les invités qui l'ont accepté
  apparaissent ici ») — non par défaut ;
- `lien_hotes` (« Amie d'enfance d'Awa ») et `ville`, qu'il écrit lui-même ;
- `accueilli` : il a vu l'écran de bienvenue du fil.

Revision ID: 0048_profil_fil
Revises: 0047_salons
Create Date: 2026-11-11
"""
import sqlalchemy as sa
from alembic import op

revision = "0048_profil_fil"
down_revision = "0047_salons"
branch_labels = None
depends_on = None

COLONNES = (
    ("dans_liste", lambda: sa.Column("dans_liste", sa.Boolean(), nullable=False, server_default=sa.false())),
    ("lien_hotes", lambda: sa.Column("lien_hotes", sa.String(80), nullable=False, server_default="")),
    ("ville", lambda: sa.Column("ville", sa.String(80), nullable=False, server_default="")),
    ("accueilli", lambda: sa.Column("accueilli", sa.Boolean(), nullable=False, server_default=sa.false())),
)


def upgrade():
    cols = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("profils_fil")}
    for nom, colonne in COLONNES:
        if nom not in cols:
            op.add_column("profils_fil", colonne())


def downgrade():
    cols = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("profils_fil")}
    with op.batch_alter_table("profils_fil") as b:
        for nom, _ in reversed(COLONNES):
            if nom in cols:
                b.drop_column(nom)
