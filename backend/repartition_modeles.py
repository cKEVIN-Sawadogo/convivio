"""
Quels modèles servent réellement (MODELES_CARTE.md §7, ADR-004 §9).

Pourquoi cette mesure existe
-----------------------------
Le socle est passé à huit structures et le catalogue offre quarante
combinaisons. La question suivante n'est pas « quelle est la
quarante-et-unième ? » mais « lesquelles des quarante sont choisies ? ».

Produire huit modèles puis huit autres au jugé serait exactement le **tapis
roulant** que l'ADR-004 §9 nomme comme le risque principal du chantier : un
catalogue qu'il faut nourrir indéfiniment, daté en dix-huit mois, et dont
chaque correction se répète autant de fois qu'il y a de modèles. La sortie
n'est pas de produire plus vite, c'est de produire **ce qui est choisi**.

Ce que la séparation permet, et qu'un identifiant unique interdirait
----------------------------------------------------------------------
`carte_structure` et `carte_habillage` sont deux colonnes, pas une chaîne
« croix.or_ivoire ». Avec une seule, on saurait que la combinaison plaît sans
savoir si c'est la croix ou l'or — et sur quarante combinaisons, on lirait
quarante comptes de un.

Or les deux ne coûtent pas la même chose :

    un HABILLAGE   est de la donnée pure. En ajouter un fait grandir le
                   catalogue de huit modèles sans rien à entretenir de plus ;
    une STRUCTURE  est une composition. En ajouter une, c'est une géométrie
                   de plus à corriger à chaque fois qu'on corrige quelque chose.

Savoir lequel des deux est choisi, c'est savoir si l'on peut faire grandir le
catalogue **sans** augmenter son coût d'entretien. C'est la seule mesure qui
réponde à cette question-là.

Ce que ce module ne fait pas
-----------------------------
Il ne décide rien et il ne touche à rien. Il lit, il compte, il affiche.
En particulier, il n'est JAMAIS appelé par un rendu : l'origine est purement
informative, et le jour où le moteur irait la lire, la copie du modèle
cesserait d'être une copie (MODELES_CARTE.md §2).

Exécution, sur le VPS :

    docker compose -f docker-compose.prod.yml exec backend python -m repartition_modeles
    docker compose -f docker-compose.prod.yml exec backend python -m repartition_modeles --csv
"""

import sys
from collections import Counter

from sqlalchemy import select

from db import get_session
from models import Evenement


def relever(session):
    """Les comptes bruts. Aucun formatage, pour que les tests s'y appuient.

    Ne compte QUE les événements qui ont réellement une carte. Un événement
    dont la carte a été supprimée a vu son origine effacée avec elle — sans
    quoi on compterait des modèles « choisis » par des cartes qui n'existent
    plus, et la mesure surestimerait précisément ce qu'on a abandonné.
    """
    lignes = session.execute(
        select(Evenement.carte_structure, Evenement.carte_habillage,
               Evenement.type)
        .where(Evenement.carte_doc != "")
    ).all()

    par_structure, par_habillage, par_combinaison = Counter(), Counter(), Counter()
    par_type = {}
    a_la_main = 0

    for structure, habillage, type_evt in lignes:
        if not structure:
            # Une carte sans origine : composée à la main, ou héritée d'avant
            # la migration 0034. On la compte à part plutôt que de l'attribuer
            # — une donnée inventée fausserait la mesure pour laquelle ces
            # colonnes existent.
            a_la_main += 1
            continue
        par_structure[structure] += 1
        par_habillage[habillage] += 1
        par_combinaison[f"{structure}.{habillage}"] += 1
        par_type.setdefault(type_evt or "?", Counter())[habillage] += 1

    return {
        "cartes": len(lignes),
        "avec_origine": len(lignes) - a_la_main,
        "a_la_main": a_la_main,
        "structures": par_structure,
        "habillages": par_habillage,
        "combinaisons": par_combinaison,
        "habillages_par_type": par_type,
    }


def jamais_choisis(releve):
    """Ce que le catalogue offre et que personne n'a pris.

    LA MOITIÉ UTILE DE LA MESURE, et celle qu'on oublie d'écrire. Un classement
    des plus choisis dit quoi garder ; seule la liste des jamais choisis dit
    quoi **arrêter de produire**. C'est la même information, mais une seule des
    deux fait baisser le coût d'entretien.

    Tant qu'aucune carte n'a été composée, tout est « jamais choisi » et ne veut
    rien dire — l'appelant affiche le nombre de cartes à côté, pour qu'on ne
    lise jamais ces listes sans savoir sur combien elles portent.
    """
    import modeles as md
    return {
        "structures": sorted(set(md.structures()) - set(releve["structures"])),
        "habillages": sorted(set(md.habillages()) - set(releve["habillages"])),
        "combinaisons": sorted(
            {m["id"] for m in md.catalogue()} - set(releve["combinaisons"])),
    }


def _classement(compteur, total, titre, largeur=22):
    print(f"\n{titre}")
    if not compteur:
        print("  (aucune)")
        return
    for nom, n in compteur.most_common():
        part = 100.0 * n / total if total else 0.0
        barre = "█" * int(round(part / 4))
        print(f"  {nom:<{largeur}} {n:>4}  {part:5.1f} %  {barre}")


def afficher(session):
    releve = relever(session)
    jamais = jamais_choisis(releve)
    total = releve["avec_origine"]

    print("=" * 62)
    print("  D'où partent les cartes — répartition des modèles d'origine")
    print("=" * 62)
    print(f"\n  {releve['cartes']} carte(s) composée(s), "
          f"dont {total} partie(s) d'un modèle "
          f"et {releve['a_la_main']} sans origine connue.")

    if total < 20:
        # Le garde-fou qui manque le plus souvent à ce genre de tableau.
        print("\n  ⚠ Moins de vingt cartes : ce qui suit est une anecdote, pas")
        print("    une mesure. On ne retire pas un modèle du catalogue là-dessus.")

    _classement(releve["structures"], total, "STRUCTURES — la composition choisie")
    _classement(releve["habillages"], total, "HABILLAGES — la palette choisie")
    _classement(releve["combinaisons"], total, "COMBINAISONS", largeur=28)

    print("\nJAMAIS CHOISIS — ce qu'on peut cesser de produire")
    for quoi in ("structures", "habillages", "combinaisons"):
        liste = jamais[quoi]
        print(f"  {quoi:<14} {len(liste):>3} : "
              f"{', '.join(liste[:6])}{' …' if len(liste) > 6 else ''}")

    print("\nCE QUE ÇA DÉCIDE")
    print("  Un habillage très choisi sur plusieurs structures → en ajouter un.")
    print("  Une structure très choisie sur plusieurs habillages → en ajouter une.")
    print("  Le premier est cinq fois moins cher (STRUCTURES_ET_HABILLAGES §8).")
    print()


def afficher_csv(session):
    """Pour recoller à une feuille de calcul sans réécrire la requête."""
    releve = relever(session)
    print("facette,valeur,cartes")
    for facette in ("structures", "habillages", "combinaisons"):
        for nom, n in releve[facette].most_common():
            print(f"{facette},{nom},{n}")


def main():
    session = get_session()
    try:
        if "--csv" in sys.argv:
            afficher_csv(session)
        else:
            afficher(session)
    finally:
        session.remove()


if __name__ == "__main__":
    main()
