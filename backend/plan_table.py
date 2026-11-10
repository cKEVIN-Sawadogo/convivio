"""
Le plan de table (ADR-006, lot 6·c).

D'après la maquette « Après l'envoi · Plan de table » : les invités à placer
rangés par groupe, la salle et ses tables rondes, la table choisie avec ses
convives, et « Placer automatiquement par groupe ».

Fonctions pures, testées ; app.py ne fait que les appeler.
"""

# Ce qu'occupe un invité à sa table. Défaut corrigé le 2026-11-09 : l'ancien
# plan comptait 1 + accompagnants CONFIRMÉS pour tout le monde. Un invité qui
# avait décliné gardait donc sa chaise, et un invité sans réponse autorisé à
# venir à quatre n'en occupait qu'une — le plan se disait complet ou à moitié
# vide à tort.
#   - il vient : lui + les accompagnants qu'il a confirmés ;
#   - pas encore de réponse : lui + tous ceux qu'on lui a autorisés (on
#     réserve, sinon la table déborde le jour où il répond oui) ;
#   - il ne vient pas : rien.


def places(inv):
    if inv.rsvp_reponse == "absent":
        return 0
    if inv.rsvp_reponse == "present":
        return 1 + (inv.rsvp_nb or 0)
    return 1 + (inv.accompagnants_max or 0)


def occupation(table_id, invites):
    return sum(places(i) for i in invites if i.table_id == table_id)


def placer_auto(tables, invites):
    """Place les invités CONFIRMÉS sans table, groupe par groupe.

    Ne déplace jamais quelqu'un déjà placé (l'organisateur a peut-être pesé
    chaque voisinage) et ne remplit jamais une table d'honneur (on n'y assoit
    pas un inconnu par algorithme). Un foyer n'est jamais coupé.

    Pour chaque foyer, du plus grand groupe au plus petit, du plus grand foyer
    au plus petit : la table qui a de la place et le plus de membres du même
    groupe. Sinon, le groupe ouvre une table : la plus petite où TOUT le reste
    du groupe tient (on ne gaspille pas une grande table pour quatre
    personnes), et à défaut la plus libre. À égalité, l'ordre des tables
    (la grande salle avant la terrasse).

    Défaut vu à l'écran le 2026-11-09 : « la plus libre » seule envoyait
    chaque nouveau groupe aux tables de 6 de la terrasse et laissait vides les
    tables de 4 de la grande salle.

    Renvoie (placements, restes) : la liste des (invite_id, table_id) et les
    invités qui n'ont trouvé aucune place.
    """
    libres = {t.id: t.capacite - occupation(t.id, invites)
              for t in tables if not getattr(t, "honneur", False)}
    membres = {}   # (table_id, groupe) -> nombre de foyers du groupe à cette table
    for i in invites:
        if i.table_id:
            cle = (i.table_id, (i.cote or "").strip())
            membres[cle] = membres.get(cle, 0) + 1

    a_placer = [i for i in invites if i.rsvp_reponse == "present" and not i.table_id]
    groupes = {}
    for i in a_placer:
        groupes.setdefault((i.cote or "").strip(), []).append(i)
    # Les grands groupes d'abord (ils ont le plus besoin de tables entières) ;
    # les invités sans groupe en dernier. Tri stable : à taille égale, l'ordre
    # alphabétique, pour qu'un même plan donne toujours le même résultat.
    ordre = sorted(groupes.items(),
                   key=lambda g: (g[0] == "", -sum(places(i) for i in g[1]), g[0]))

    rang = {tid: k for k, tid in enumerate(libres)}
    placements, restes = [], []
    for groupe, foyers in ordre:
        reste_groupe = sum(places(i) for i in foyers)
        for inv in sorted(foyers, key=lambda i: (-places(i), i.nom or "", i.id)):
            besoin = places(inv)
            candidates = [tid for tid, libre in libres.items() if libre >= besoin]
            if not candidates:
                restes.append(inv)
                reste_groupe -= besoin
                continue
            avec_groupe = [t for t in candidates if membres.get((t, groupe), 0)]
            if avec_groupe:
                tid = max(avec_groupe, key=lambda t: (membres[(t, groupe)], libres[t], -rang[t]))
            else:
                tiennent = [t for t in candidates if libres[t] >= reste_groupe]
                tid = (min(tiennent, key=lambda t: (libres[t], rang[t])) if tiennent
                       else max(candidates, key=lambda t: (libres[t], -rang[t])))
            reste_groupe -= besoin
            libres[tid] -= besoin
            membres[(tid, groupe)] = membres.get((tid, groupe), 0) + 1
            placements.append((inv.id, tid))
    return placements, restes
