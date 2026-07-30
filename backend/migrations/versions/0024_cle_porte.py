"""Le trousseau : clés de porte nominatives, liées à un appareil. Idempotente.

Crée `cles_porte` (une clé = une personne à qui l'on confie la porte) et
ajoute `arrivees.cle_id` — le lendemain, « qui a fait entrer les 14 personnes
hors liste ? » a une réponse.

⚠ À LIRE AVANT DE FUSIONNER
---------------------------
Cette branche part de `idee/hygiene-porte` (dont elle est le volet b), et non
de `main`. `down_revision` pointe vers `0021_consentement_impression`, la
dernière migration de `main`.

Les branches `idee/parole-des-absents` (0022) et `idee/couleurs-des-tiens`
(0023) portent aussi des migrations qui pointent vers 0021. À la fusion, elles
doivent être rechaînées dans l'ordre choisi — sinon alembic se retrouve avec
plusieurs têtes. Correctif : une ligne `down_revision` par fichier.

Revision ID: 0024_cle_porte
Revises: 0021_consentement_impression (à rechaîner à la fusion — voir ci-dessus)
Create Date: 2026-07-30
"""
import sqlalchemy as sa
from alembic import op

revision = "0024_cle_porte"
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

    if "cles_porte" not in tables:
        op.create_table(
            "cles_porte",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("evenement_id", sa.String(32),
                      sa.ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False),
            # Le nom de la personne à qui l'on confie la porte (« Ali — entrée
            # principale »). Donnée personnelle : finalité ATTRIBUTION, jamais
            # surveillance. Part avec la purge des invités (purge_rgpd.py).
            sa.Column("nom", sa.String(80), nullable=False, server_default=""),
            # Empreinte de l'appareil, posée au PREMIER scan : la clé se lie
            # alors à ce téléphone. Une capture d'écran renvoyée plus tard dans
            # un groupe WhatsApp n'ouvre plus rien.
            sa.Column("empreinte", sa.String(64), nullable=False, server_default=""),
            # Patron de révocation déjà livré en SEC-01 (`jeton_version` par
            # compte) : incrémenter invalide immédiatement les jetons émis.
            sa.Column("cle_version", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("revoquee_le", sa.DateTime(timezone=True), nullable=True),
            sa.Column("derniere_vue_le", sa.DateTime(timezone=True), nullable=True),
            sa.Column("cree_le", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_cles_porte_evenement", "cles_porte", ["evenement_id"])

    if "arrivees" in tables and "cle_id" not in _colonnes(inspector, "arrivees"):
        # Pas de contrainte de clé étrangère : une arrivée doit survivre à la
        # suppression de la clé qui l'a laissée entrer. La trace compte plus
        # que le lien.
        op.add_column("arrivees", sa.Column("cle_id", sa.String(32),
                                            nullable=False, server_default=""))


def downgrade():
    pass
