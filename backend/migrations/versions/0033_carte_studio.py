"""Le document de carte du studio, sur l'événement (ADR-004). Idempotente.

Pourquoi ces colonnes existent
-------------------------------
Le studio produit un DOCUMENT JSON, et ce document est la seule vérité de ce
qui sera imprimé (ADR-004 §2). Jusqu'ici il n'existait que le temps d'un test :
les huit modules du studio se parlaient, mais rien ne se souvenait de rien
d'une requête à l'autre.

Colonne plutôt que fichier dans le stockage
--------------------------------------------
Le document se modifie à chaque geste de l'éditeur, et il doit changer dans la
MÊME transaction que le reste de l'événement. Un fichier posé à côté de la
transaction finit par diverger — et le jour où il diverge, l'organisateur
valide une carte et en reçoit une autre. C'est précisément la faute que
l'ADR-004 nomme « impardonnable pour un éditeur ».

Le prix est connu et accepté : jusqu'à 256 Ko (`carte_document.MAX_OCTETS`)
dans une colonne Text. Postgres la range hors-ligne (TOAST) et ne la lit que
si on la demande ; `to_dict()` ne la demande jamais.

`carte_maj_le` n'est pas de la décoration
------------------------------------------
C'est la garde de concurrence. Deux onglets ouverts sur le même studio — cas
banal, on ouvre le second pour comparer — et le second enregistrement écrase
le premier sans que personne ne le voie passer. L'horodatage permet de refuser
un enregistrement fondé sur une version périmée (409) au lieu de perdre du
travail en silence.

Les événements antérieurs reçoivent la chaîne vide et NULL : ils n'ont pas de
carte de studio, et c'est exact. Aucune donnée n'est inventée.

Revision ID: 0033_carte_studio
Revises: 0032_mode_admission
Create Date: 2026-08-11
"""
import sqlalchemy as sa
from alembic import op

revision = "0033_carte_studio"
down_revision = "0032_mode_admission"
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
    if colonnes is None:
        return
    if "carte_doc" not in colonnes:
        op.add_column(
            "evenements",
            sa.Column("carte_doc", sa.Text(), nullable=False, server_default=""),
        )
    if "carte_maj_le" not in colonnes:
        op.add_column(
            "evenements",
            sa.Column("carte_maj_le", sa.DateTime(timezone=True), nullable=True),
        )


def downgrade():
    colonnes = _colonnes("evenements")
    if colonnes is None:
        return
    # Retour arrière = PERTE des cartes composées. On ne le fait pas dans le
    # dos de l'exploitant : `deployer.sh` sauvegarde avant toute migration,
    # et c'est cette sauvegarde qui est le vrai chemin de retour.
    if "carte_maj_le" in colonnes:
        op.drop_column("evenements", "carte_maj_le")
    if "carte_doc" in colonnes:
        op.drop_column("evenements", "carte_doc")
