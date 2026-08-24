"""Retrait du mode « mon visuel » (ADR-004 §11, étape 4). Idempotente.

Pourquoi la colonne part avec le code
--------------------------------------
Le mode gabarit est supprimé : `generer_depuis_gabarit`, `_composer_face`, les
routes de dépôt et de lecture, l'interface. `evenements.gabarit_config` n'a
plus personne pour l'écrire ni pour la lire.

Une colonne que plus rien n'écrit est une invitation à la réutiliser pour autre
chose — et c'est exactement ainsi qu'un schéma devient illisible : au bout de
deux ans, `gabarit_config` contient trois formats différents et personne ne
sait lequel est vivant.

Pourquoi maintenant, et pas « plus tard par prudence »
-------------------------------------------------------
L'ADR-004 §11.1 impose un ordre, et il a été suivi :

    1. mesurer   `python -m mesure_gabarit` — AUCUN organisateur concerné ;
    2. fermer l'entrée   fait le 2026-08-11 ;
    3. prévenir   sans objet : il n'y avait personne à prévenir ;
    4. supprimer le code   le studio l'ayant remplacé — c'est ici ;
    5. purger le stockage   `{evenement}/gabarit/` part avec la purge RGPD
                            (voir purge_rgpd._purger_stockage_invites).

⚠ CETTE MIGRATION EST DESTRUCTIVE, et c'est la seule du projet à l'être.
Elle supprime une colonne, donc son contenu. Ce contenu est aujourd'hui vide
partout — c'est ce que l'étape 1 a établi, sur la production, avant. Elle ne
doit PAS être appliquée sur une base où `mesure_gabarit` n'a pas été lancé :
`deployer.sh` sauvegarde avant de migrer, et c'est cette sauvegarde qui est le
vrai chemin de retour.

Le `downgrade` recrée la colonne, vide. Il rend le schéma, pas les données —
et le dire vaut mieux que de laisser croire le contraire.

Revision ID: 0035_retrait_gabarit
Revises: 0034_modele_origine
Create Date: 2026-08-11
"""
import sqlalchemy as sa
from alembic import op

revision = "0035_retrait_gabarit"
down_revision = "0034_modele_origine"
branch_labels = None
depends_on = None


def _colonnes(table):
    bind = op.get_bind()
    inspecteur = sa.inspect(bind)
    if table not in inspecteur.get_table_names():
        return None
    return {c["name"] for c in inspecteur.get_columns(table)}


def upgrade():
    colonnes = _colonnes("evenements")
    if colonnes is None or "gabarit_config" not in colonnes:
        return
    op.drop_column("evenements", "gabarit_config")


def downgrade():
    colonnes = _colonnes("evenements")
    if colonnes is None or "gabarit_config" in colonnes:
        return
    # Le schéma revient, pas les visuels : ils ont été purgés du stockage.
    op.add_column(
        "evenements",
        sa.Column("gabarit_config", sa.Text(), nullable=False, server_default=""),
    )
