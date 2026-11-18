"""
Comment les gens sont entrés, un événement à la fois (SCAN-01).

Le trou que ce module bouche
------------------------------
`Arrivee.mode_admission` était ÉCRIT et lu nulle part : ni dans `to_dict()`,
ni dans l'export CSV, ni dans les statistiques, ni dans le rapport. La
migration 0032 dit pourtant que la colonne répond à « comment cette personne
est-elle entrée ? », le lendemain, en cas de litige — et la seule façon de
poser la question était un `SELECT` à la main sur la base de production.

Une donnée qu'on ne sait pas lire n'est pas une donnée, c'est un octet.

Pourquoi un SCRIPT et pas un écran
------------------------------------
La discipline de la colonne est écrite dans sa migration : **attribution,
JAMAIS surveillance.** Un tableau de bord permanent qui afficherait un « taux
de scan » finirait par noter les agents de porte — et un outil qui note les
agents de porte n'est pas le produit qu'on construit.

Mais « pas d'écran » ne doit pas vouloir dire « aucun moyen ». La forme juste
est celle-ci : une lecture seule, sur un événement nommé, lancée à la main le
jour où quelqu'un conteste une entrée. On la demande, on l'obtient, elle ne
regarde personne le reste du temps.

Ce que les deux modes veulent dire
------------------------------------
    scanne   ATTESTÉ. La signature HMAC de l'événement prouve que le QR n'a
             été ni forgé ni rejoué depuis une autre fête.
    saisi    AFFIRMÉ. Le code a été tapé : il prouve seulement que quelqu'un
             connaissait le code. C'est le repli prévu pour l'écran fissuré et
             la mauvaise lumière, et il est légitime — le mode hors-ligne
             admet déjà sur simple correspondance.
    (vide)   Arrivée antérieure à la migration 0032. On ne sait pas, et on
             préfère l'écrire que de la marquer 'scanne' par commodité.

Le produit vend la première garantie. La distinction existe pour que cette
promesse reste vraie ; elle n'existe pas pour reprocher la seconde à qui que
ce soit.

Exécution :

    docker compose -f docker-compose.prod.yml exec backend \\
        python -m registre_admission <evenement_id>
    ... --csv        pour recoller à une feuille de calcul
"""

import sys
from collections import Counter

from sqlalchemy import select

from db import get_session
from models import Arrivee, Evenement, Invite
from scan_admission import SAISI, SCANNE

LIBELLES = {
    SCANNE: "attesté  (QR signé, signature vérifiée)",
    SAISI: "affirmé  (code tapé — QR illisible)",
    "": "inconnu  (avant la migration 0032)",
}


def relever(session, evenement_id):
    """Les arrivées d'un événement, avec le nom de l'invité. Ne modifie rien."""
    lignes = session.execute(
        select(Arrivee, Invite)
        .join(Invite, Invite.id == Arrivee.invite_id)
        .where(Arrivee.evenement_id == evenement_id)
        .order_by(Arrivee.horodatage)
    ).all()

    par_mode = Counter()
    entrees = []
    for arrivee, invite in lignes:
        mode = arrivee.mode_admission or ""
        par_mode[mode] += 1
        entrees.append({
            "code": invite.code,
            "nom": " ".join(x for x in (invite.prenom, invite.nom) if x),
            "mode": mode,
            "heure": arrivee.heure_arrivee or "",
            "presents": arrivee.nb_presents or 1,
            "cle_id": arrivee.cle_id or "",
            # ADR-009 : le moment de l'entrée, le passage forcé et son motif.
            "moment_id": arrivee.moment_id or "",
            "force": bool(arrivee.force),
            "motif": arrivee.motif or "",
        })
    return {"total": len(entrees), "par_mode": par_mode, "entrees": entrees}


def afficher(session, evenement_id):
    evenement = session.get(Evenement, evenement_id)
    if evenement is None:
        print(f"Événement introuvable : {evenement_id}")
        return 1

    releve = relever(session, evenement_id)
    total = releve["total"]
    nom = evenement.titre or " & ".join(
        x for x in (evenement.nom_marie, evenement.nom_mariee) if x) or evenement_id

    print("=" * 70)
    print(f"  Comment on est entré — {nom}")
    print(f"  {evenement.date_ceremonie or '(sans date)'}   ·   {total} arrivée(s)")
    print("=" * 70)

    if not total:
        print("\n  Aucune arrivée pointée.\n")
        return 0

    print()
    for mode in (SCANNE, SAISI, ""):
        n = releve["par_mode"].get(mode, 0)
        if not n:
            continue
        part = 100.0 * n / total
        print(f"  {LIBELLES[mode]:<44} {n:>4}  {part:5.1f} %")

    saisis = [e for e in releve["entrees"] if e["mode"] == SAISI]
    if saisis:
        print(f"\n  LES {len(saisis)} ENTRÉE(S) SUR CODE TAPÉ")
        print("  Le repli prévu pour l'écran fissuré et la mauvaise lumière.")
        print("  Ce n'est pas un reproche : c'est ce qu'il faut savoir si l'une")
        print("  d'elles est un jour contestée.")
        for e in saisis:
            print(f"    {e['heure']:<6} {e['code']:<10} {e['nom'][:30]:<32} "
                  f"{e['presents']} pers.")

    # ADR-009 : ce qui est entré HORS des règles posées par l'organisateur.
    # Forcés, puis admis avec un avertissement (sans « oui », hors moment,
    # places en trop, décidés hors ligne sur une liste ancienne).
    forces = [e for e in releve["entrees"] if e["force"]]
    if forces:
        print()
        print(f"  LES {len(forces)} PASSAGE(S) FORCÉ(S)")
        for e in forces:
            print(f"    {e['heure']:<6} {e['code']:<10} {e['nom'][:30]:<32} {e['motif']}")
    averties = [e for e in releve["entrees"] if e["motif"] and not e["force"]]
    if averties:
        print()
        print(f"  LES {len(averties)} ENTRÉE(S) AVEC UN AVERTISSEMENT")
        for e in averties:
            print(f"    {e['heure']:<6} {e['code']:<10} {e['nom'][:30]:<32} {e['motif']}")

    inconnus = releve["par_mode"].get("", 0)
    if inconnus:
        print(f"\n  ⚠ {inconnus} arrivée(s) sans mode enregistré — antérieures à la")
        print("    migration 0032. Elles ne sont ni attestées ni affirmées : on")
        print("    ne sait pas, et c'est la réponse exacte.")
    print()
    return 0


def afficher_csv(session, evenement_id):
    releve = relever(session, evenement_id)
    print("code,nom,mode,heure,presents,cle_id,moment_id,force,motif")
    for e in releve["entrees"]:
        nom = e["nom"].replace('"', "'")
        print(f'{e["code"]},"{nom}",{e["mode"]},{e["heure"]},'
              f'{e["presents"]},{e["cle_id"]},{e["moment_id"]},'
              f'{int(e["force"])},{e["motif"]}')


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        print(__doc__.strip().splitlines()[-3].strip())
        print("\nUsage : python -m registre_admission <evenement_id> [--csv]")
        return 2
    session = get_session()
    try:
        if "--csv" in sys.argv:
            afficher_csv(session, args[0])
            return 0
        return afficher(session, args[0])
    finally:
        session.remove()


if __name__ == "__main__":
    sys.exit(main())
