"""D'où la carte est partie : structure et habillage (ADR-004). Idempotente.

La question à laquelle ces deux colonnes répondent
---------------------------------------------------
« Quels modèles servent réellement ? » — et c'est elle qui décide de la suite du
chantier. `MODELES_CARTE.md` §7 le dit sans détour : produire huit modèles puis
huit autres au jugé serait exactement le tapis roulant que l'ADR-004 §9 signale
comme le risque principal. On mesure d'abord.

Le socle est passé à huit structures le 2026-08-11, et le catalogue offre
quarante combinaisons. Sans cette mesure, la quarante-et-unième s'écrirait à
l'aveugle.

Pourquoi DEUX colonnes et non un identifiant « croix.or_ivoire »
-----------------------------------------------------------------
Un champ unique dirait que la combinaison plaît, sans dire si c'est la croix ou
l'or (`STRUCTURES_ET_HABILLAGES.md` §8). Or les deux ne coûtent pas la même
chose : un habillage est de la donnée pure, une structure est une composition à
entretenir. Savoir lequel des deux est choisi, c'est savoir si l'on peut faire
grandir le catalogue **sans** augmenter son coût d'entretien.

Séparer permet aussi de compter par facette : « la latérale marche partout » et
« le nuit-et-or marche partout » sont deux découvertes différentes, et une
chaîne concaténée les cache toutes les deux derrière vingt-cinq comptes de 1.

⚠ PUREMENT INFORMATIF, et ce n'est pas une précaution de style
---------------------------------------------------------------
Aucun rendu ne doit jamais lire ces colonnes. Choisir un modèle DUPLIQUE son
JSON dans l'événement (`MODELES_CARTE.md` §2) : l'organisateur édite sa copie,
et améliorer un modèle six mois plus tard ne change aucune carte existante.
Une carte validée le mardi et envoyée le samedi doit être la même.

Le jour où le moteur irait chercher quelque chose dans le modèle d'origine, la
copie cesserait d'être une copie et cette garantie tomberait — silencieusement,
pour toutes les cartes déjà composées. Un test le prouve au résultat : la même
carte rendue avec deux origines différentes doit sortir octet pour octet
identique.

Les événements antérieurs reçoivent la chaîne vide — « on ne sait pas ». On
préfère l'écrire que de leur attribuer un modèle par commodité : une donnée
inventée fausserait précisément la mesure pour laquelle ces colonnes existent.

Revision ID: 0034_modele_origine
Revises: 0033_carte_studio
Create Date: 2026-08-11
"""
import sqlalchemy as sa
from alembic import op

revision = "0034_modele_origine"
down_revision = "0033_carte_studio"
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
    for nom in ("carte_structure", "carte_habillage"):
        if nom not in colonnes:
            op.add_column(
                "evenements",
                sa.Column(nom, sa.String(length=40), nullable=False,
                          server_default=""),
            )


def downgrade():
    colonnes = _colonnes("evenements")
    if colonnes is None:
        return
    # Retour arrière = perte de la mesure, pas des cartes. Les documents
    # restent intacts ; c'est le « d'où ils viennent » qui disparaît, et il ne
    # se reconstitue pas — un document édité ne ressemble plus à son modèle.
    for nom in ("carte_habillage", "carte_structure"):
        if nom in colonnes:
            op.drop_column("evenements", nom)
