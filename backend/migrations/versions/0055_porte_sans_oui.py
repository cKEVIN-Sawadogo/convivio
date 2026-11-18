"""La porte de l'ADR-009 : la règle sans « oui », une entrée par moment, le passage forcé.

Ajoute :
  · `evenements.porte_sans_oui` — « avertir » | « refuser », posé à « avertir »
    pour TOUTES les fêtes existantes : c'est leur comportement d'avant (tout
    QR valide entrait), plus un avertissement à l'agent. Décision de
    Christian, 2026-11-17 ;
  · `arrivees.moment_id` ('' pour les arrivées existantes et les fêtes sans
    moment), `arrivees.force`, `arrivees.motif` ;
  · `cles_porte.peut_forcer` (faux pour les clés existantes).

Remplace l'unicité de l'arrivée : `(invite_id)` devient
`(invite_id, moment_id)`. Un QR unique vaut pour toute la journée, et
l'invité de la cérémonie doit pouvoir entrer au dîner.

L'ancienne unicité peut exister sous deux formes, selon l'histoire de la
base : un INDEX unique (migration 0012, bases montées par Alembic) ou une
CONTRAINTE unique (bases créées par `create_all`, qui lit le modèle). On
retire celle qui est là, sans supposer.

DESCENTE : réversible, avec une perte DITE : on ne garde que la première
arrivée de chaque invité (l'ancienne unicité ne peut pas en tenir plusieurs).
Les colonnes ajoutées disparaissent.

Revision ID: 0055_porte_sans_oui
Revises: 0054_droits_complets
Create Date: 2026-11-17
"""
import sqlalchemy as sa
from alembic import op

revision = "0055_porte_sans_oui"
down_revision = "0054_droits_complets"
branch_labels = None
depends_on = None

ANCIEN = "uq_arrivee_invite"
NOUVEAU = "uq_arrivee_invite_moment"


def _colonnes(table):
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}


def _index_uniques(table):
    insp = sa.inspect(op.get_bind())
    return {i["name"] for i in insp.get_indexes(table) if i.get("unique")}


def _contraintes_uniques(table):
    insp = sa.inspect(op.get_bind())
    return {c["name"] for c in insp.get_unique_constraints(table) if c.get("name")}


def _retirer_unicite(nom):
    """Retire l'unicité `nom`, qu'elle soit un index ou une contrainte."""
    if nom in _contraintes_uniques("arrivees"):
        with op.batch_alter_table("arrivees") as b:
            b.drop_constraint(nom, type_="unique")
    if nom in _index_uniques("arrivees"):
        op.drop_index(nom, table_name="arrivees")


def upgrade():
    if "porte_sans_oui" not in _colonnes("evenements"):
        op.add_column("evenements", sa.Column("porte_sans_oui", sa.String(10), nullable=False,
                                              server_default="avertir"))
    if "peut_forcer" not in _colonnes("cles_porte"):
        op.add_column("cles_porte", sa.Column("peut_forcer", sa.Boolean(), nullable=False,
                                              server_default=sa.false()))
    cols = _colonnes("arrivees")
    if "moment_id" not in cols:
        op.add_column("arrivees", sa.Column("moment_id", sa.String(32), nullable=False,
                                            server_default=""))
    if "force" not in cols:
        op.add_column("arrivees", sa.Column("force", sa.Boolean(), nullable=False,
                                            server_default=sa.false()))
    if "motif" not in cols:
        op.add_column("arrivees", sa.Column("motif", sa.String(40), nullable=False,
                                            server_default=""))
    # L'ancienne unicité est TOUJOURS retirée, même si la nouvelle existe
    # déjà. Trouvé en essayant la chaîne sur une base neuve (2026-11-17) : la
    # migration initiale crée les tables d'après les modèles ACTUELS, donc
    # avec la nouvelle contrainte — et la 0012 y ajoute l'ancien index. Sauter
    # l'étape quand la nouvelle existait laissait l'ancien index en place : la
    # base refusait l'invité de la cérémonie au dîner.
    _retirer_unicite(ANCIEN)
    if NOUVEAU not in _index_uniques("arrivees") | _contraintes_uniques("arrivees"):
        op.create_index(NOUVEAU, "arrivees", ["invite_id", "moment_id"], unique=True)


def downgrade():
    bind = op.get_bind()
    # L'ancienne unicité ne tient qu'UNE arrivée par invité : on garde la
    # plus ancienne (même règle que la migration 0012), on retire les autres.
    bind.execute(sa.text(
        "DELETE FROM arrivees WHERE id NOT IN "
        "(SELECT min_id FROM (SELECT MIN(id) AS min_id FROM arrivees GROUP BY invite_id) t)"
    ))
    _retirer_unicite(NOUVEAU)
    if ANCIEN not in _index_uniques("arrivees") | _contraintes_uniques("arrivees"):
        op.create_index(ANCIEN, "arrivees", ["invite_id"], unique=True)
    with op.batch_alter_table("arrivees") as b:
        for c in ("motif", "force", "moment_id"):
            if c in _colonnes("arrivees"):
                b.drop_column(c)
    if "peut_forcer" in _colonnes("cles_porte"):
        with op.batch_alter_table("cles_porte") as b:
            b.drop_column("peut_forcer")
    if "porte_sans_oui" in _colonnes("evenements"):
        with op.batch_alter_table("evenements") as b:
            b.drop_column("porte_sans_oui")
