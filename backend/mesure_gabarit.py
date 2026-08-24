"""
Qui se sert du mode « mon visuel » ? (ADR-004 §11.1, étape 1)

Pourquoi cette requête vient AVANT tout le reste
--------------------------------------------------
L'ADR-004 §11 a tranché : le mode gabarit est supprimé, le studio devient le
seul chemin vers une carte. Mais §11.1 pose l'ordre des gestes, et il est
inhabituel dans le bon sens :

    1. MESURER   combien d'événements s'en servent — « probablement zéro ou un ;
                 il faut le SAVOIR, pas le supposer » ;
    2. fermer l'entrée (réversible, aucune donnée touchée) ;
    3. prévenir les organisateurs concernés, avec une date ;
    4. supprimer le code, le jour où le studio le remplace.

Supprimer avant d'avoir mesuré, c'est décider du sort de gens qu'on n'a pas
comptés. Cette requête est ce qui transforme « probablement zéro » en un
nombre — et si ce nombre n'est pas zéro, elle donne les adresses à prévenir.

Ce que ce module ne fait pas
-----------------------------
Il ne modifie rien, il n'envoie aucun message. Il lit et il compte. Prévenir
est l'étape 3, et elle demande une date que seul Christian peut fixer.

Exécution, sur le VPS :

    docker compose -f docker-compose.prod.yml exec backend python -m mesure_gabarit
"""

import json

from sqlalchemy import select

from db import get_session
from models import Compte, Evenement
import storage


def _config(evenement):
    try:
        return json.loads(evenement.gabarit_config) if evenement.gabarit_config else {}
    except (ValueError, TypeError):
        return {}


def relever(session):
    """Les événements concernés, et ceux qui ne le sont qu'à moitié.

    On distingue trois états, parce qu'ils n'appellent pas la même décision :

      ACTIF AVEC VISUEL    le mode est allumé ET un recto est déposé. Ces
                           organisateurs recevront une carte différente le jour
                           de la bascule : ce sont eux qu'il faut prévenir ;
      ACTIF SANS VISUEL    le mode est allumé mais rien n'est déposé. Leur
                           génération échoue DÉJÀ aujourd'hui (« Mode mon visuel
                           activé mais aucun recto importé ») : on ne leur
                           retire rien, on répare ;
      VISUEL SANS ACTIF    un fichier traîne dans le stockage, le mode est
                           éteint. Rien à prévenir, mais des octets à purger.
    """
    store = storage.get_storage()
    evenements = session.scalars(select(Evenement)).all()

    actifs_avec, actifs_sans, visuels_orphelins = [], [], []
    for ev in evenements:
        cfg = _config(ev)
        a_recto = store.exists(f"{ev.id}/gabarit/recto.png")
        if cfg.get("actif"):
            (actifs_avec if a_recto else actifs_sans).append(ev)
        elif a_recto:
            visuels_orphelins.append(ev)

    return {
        "evenements": len(evenements),
        "actifs_avec_visuel": actifs_avec,
        "actifs_sans_visuel": actifs_sans,
        "visuels_orphelins": visuels_orphelins,
    }


def _ligne(session, ev):
    compte = session.get(Compte, ev.compte_id)
    return (f"    {ev.id}  {ev.date_ceremonie or '(sans date)':<12} "
            f"{(ev.titre or ev.nom_marie or '(sans titre)')[:26]:<28} "
            f"{compte.email if compte else '(compte introuvable)'}")


def afficher(session):
    r = relever(session)
    avec, sans, orphelins = (r["actifs_avec_visuel"], r["actifs_sans_visuel"],
                             r["visuels_orphelins"])

    print("=" * 74)
    print("  Mode « mon visuel » — qui s'en sert (ADR-004 §11.1, étape 1)")
    print("=" * 74)
    print(f"\n  {r['evenements']} événement(s) au total.\n")

    print(f"  À PRÉVENIR — mode actif ET visuel déposé : {len(avec)}")
    if avec:
        print("    Ceux-là recevront une carte DIFFÉRENTE le jour de la bascule.")
        for ev in avec:
            print(_ligne(session, ev))
    else:
        print("    (aucun — la suppression ne prive personne)")

    print(f"\n  DÉJÀ CASSÉS — mode actif, aucun visuel déposé : {len(sans)}")
    if sans:
        print("    Leur génération échoue aujourd'hui. On ne leur retire rien.")
        for ev in sans:
            print(_ligne(session, ev))

    print(f"\n  OCTETS À PURGER — visuel déposé, mode éteint : {len(orphelins)}")
    if orphelins:
        print("    Rien à prévenir. À emporter par la purge RGPD (§11.1 étape 5).")

    print("\n  CE QUE ÇA DÉCIDE")
    if not avec:
        print("    Zéro organisateur à prévenir : l'étape 3 de §11.1 est sans objet,")
        print("    et la suppression du code peut suivre la bascule directement.")
    else:
        print(f"    {len(avec)} organisateur(s) à prévenir AVEC UNE DATE avant que")
        print("    le code ne parte. C'est l'étape 3, et elle n'est pas automatisable :")
        print("    la date est une décision, pas un calcul.")
    print()


def main():
    session = get_session()
    try:
        afficher(session)
    finally:
        session.remove()


if __name__ == "__main__":
    main()
