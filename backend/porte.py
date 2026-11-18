"""
La règle de la porte (ADR-009, 2026-11-17). Registre A.

CE QUI A CHANGÉ, ET POURQUOI CE MODULE EXISTE
---------------------------------------------
Jusqu'ici, l'invitation ÉTAIT le titre d'accès : la carte portait le QR signé,
et un QR signé faisait entrer (ADR-004 §3). Une invitation transférée sur
WhatsApp transférait donc le droit d'entrer, et un invité qui avait répondu
« non » entrait comme les autres.

L'ADR-009 renverse cela :
  · le QR n'est remis qu'APRÈS un « oui » (la carte d'entrée) ;
  · pour un invité qui n'a pas dit « oui » (cartes déjà parties, QR gardé
    puis réponse changée, code tapé), c'est l'ORGANISATEUR qui a choisi :
    AVERTIR l'agent, ou REFUSER ;
  · la porte vérifie les MOMENTS de l'invité : un QR unique pour toute la
    journée, mais une entrée par moment.

UNE SEULE RÈGLE, ÉCRITE UNE FOIS
--------------------------------
La décision se prenait à quatre routes (scanner délégué : vérifier,
confirmer ; organisateur : vérifier, confirmer) et une cinquième fois dans
le navigateur hors ligne. Une règle de registre A recopiée cinq fois finit
par diverger, et la divergence se découvre un samedi soir. Ici, la règle est
PURE (aucune base, aucune heure lue en douce) : les routes rassemblent les
faits, `decider` tranche. Le navigateur en a une réécriture
(`frontend/src/scan/porte.js`), tenue identique par `vecteurs_porte.py`.

CE QUE LA RÈGLE NE FAIT PAS
---------------------------
Elle n'établit pas l'identité : c'est `scan_admission.resoudre` (signature,
code tapé). Elle ne lit pas la base. Elle ne refuse jamais SANS nommer la
personne : l'agent voit toujours qui est devant lui, refus compris.
"""

AVERTIR = "avertir"
REFUSER = "refuser"
REGLES = (AVERTIR, REFUSER)
# « avertir » par défaut, y compris pour les fêtes existantes (décision de
# Christian, 2026-11-17) : c'est exactement le comportement d'avant (tout QR
# valide entrait), plus un avertissement. « refuser » par défaut aurait pu
# bloquer, le samedi suivant la mise en ligne, un invité qui tenait une carte
# du studio sans avoir jamais répondu.
DEFAUT = AVERTIR

# Les verdicts.
ADMETTRE = "admettre"
# AVERTIR (même mot que la règle) : l'agent voit pourquoi, et confirme.
# REFUSER (même mot que la règle) : seul un passage forcé fait entrer.

# Les raisons, affichées à l'agent (traduites côté écran).
OK = "ok"
SANS_REPONSE = "sans_reponse"
A_DECLINE = "a_decline"
HORS_MOMENT = "hors_moment"
# « deja_scanne » et non « deja_entre » : c'est le mot que les écrans du
# scanner reconnaissent depuis l'origine. Un scanner encore ouvert avec
# l'ancien code au moment du déploiement doit continuer d'afficher « déjà
# entré », pas un refus incompris.
DEJA_ENTRE = "deja_scanne"

# Une fête sans moment n'a qu'une entrée. On la note '' et non NULL :
# PostgreSQL tient deux NULL pour distincts, et l'unicité (invité, moment)
# ne garderait alors plus rien.
SANS_MOMENT = ""

# Un moment « commence » pour la porte une heure avant son heure annoncée :
# on arrive en avance à une cérémonie, jamais en retard d'une heure.
AVANCE_MIN = 60


def regle_valide(valeur):
    """La règle de la fête, ou le défaut si elle est absente ou inconnue.

    Une valeur inconnue (base modifiée à la main, colonne vide d'une fête
    restaurée) retombe sur « avertir » : la porte ne doit pas se fermer sur
    une faute de frappe — ni s'ouvrir plus grand que l'organisateur ne l'a
    voulu, ce que « avertir » ne fait pas (il montre tout à l'agent)."""
    return valeur if valeur in REGLES else DEFAUT


def moments_de_l_invite(moments_de_la_fete, groupe, reponse, choisis):
    """Les identifiants des moments où cet invité peut entrer.

    `moments_de_la_fete` : la liste de `moments.lister` (chaque moment porte
    ses `groupes` ; aucun groupe = ouvert à tous).
    `choisis` : ses lignes `ReponseMoment`. Aucune ligne = tous ses moments
    (règle de `reponse_invite.enregistrer`, qui suit les moments ajoutés
    plus tard par les hôtes). Les choix ne valent que pour un « oui » : un
    invité qui n'a pas répondu est convié à tous ses moments.
    """
    siens = [m["id"] for m in moments_de_la_fete
             if not m.get("groupes") or (groupe or "") in m["groupes"]]
    if reponse == "present" and choisis:
        retenus = [m for m in siens if m in set(choisis)]
        # Des choix qui ne correspondent plus à rien (moment supprimé puis
        # recréé) ne doivent pas laisser l'invité sans aucun moment.
        return retenus or siens
    return siens


def decider(reponse, moments_invite, moment, regle, deja_entre):
    """Le verdict de la porte : {verdict, raison, forcable}.

    `reponse` : 'present' | 'absent' | '' (Invite.rsvp_reponse).
    `moments_invite` : ce que renvoie `moments_de_l_invite`.
    `moment` : l'entrée où se tient l'agent ('' pour une fête sans moment).
    `regle` : 'avertir' | 'refuser' (Evenement.porte_sans_oui).
    `deja_entre` : une arrivée existe déjà pour (cet invité, ce moment).

    L'ordre compte :
      1. Déjà entré à CE moment : refus, jamais forçable. C'est l'usage
         unique — une capture du QR partagée ne fait entrer qu'une fois.
         Forcer ici n'aurait pas de sens : la personne est déjà comptée.
      2. Pas de « oui » : la règle de l'organisateur. « A décliné » prime sur
         « sans réponse » et sur le moment : c'est l'information la plus
         utile à l'agent.
      3. Pas convié à ce moment : la même règle. Avec « avertir », l'agent
         voit les moments de l'invité et confirme ; avec « refuser », seul un
         passage forcé fait entrer.
    """
    regle = regle_valide(regle)
    if deja_entre:
        return {"verdict": REFUSER, "raison": DEJA_ENTRE, "forcable": False}
    if reponse != "present":
        raison = A_DECLINE if reponse == "absent" else SANS_REPONSE
        return {"verdict": regle, "raison": raison, "forcable": regle == REFUSER}
    if moment and moment not in moments_invite:
        return {"verdict": regle, "raison": HORS_MOMENT, "forcable": regle == REFUSER}
    return {"verdict": ADMETTRE, "raison": OK, "forcable": False}


def _debut(moment, date_fete):
    """(date, heure) de début d'un moment, pour trier et comparer en texte."""
    return (moment.get("date") or date_fete or "", moment.get("heure") or "00:00")


def moment_courant(moments_de_la_fete, date_fete, maintenant_local):
    """Le moment dont l'agent tient probablement l'entrée, à cette heure.

    `maintenant_local` : 'YYYY-MM-DD HH:MM', heure LOCALE de la fête (le
    fuseau est appliqué par l'appelant, jamais ici : la règle reste pure).

    Le dernier moment déjà commencé (avec AVANCE_MIN d'avance) ; avant le
    premier, le premier. Ce n'est qu'une PROPOSITION : l'agent la voit et la
    change en haut de son écran. Le serveur ne s'en sert que pour un client
    qui n'envoie pas de moment (ancien écran, route de l'organisateur).
    """
    if not moments_de_la_fete:
        return SANS_MOMENT
    tries = sorted(moments_de_la_fete,
                   key=lambda m: (*_debut(m, date_fete), m.get("ordre", 0)))
    choisi = tries[0]
    for m in tries:
        d, h = _debut(m, date_fete)
        if _moins_avance(d, h) <= maintenant_local:
            choisi = m
    return choisi["id"]


def _moins_avance(date, heure):
    """'YYYY-MM-DD HH:MM' décalé de AVANCE_MIN minutes plus tôt (même jour au
    plus tôt à 00:00 : une cérémonie à 00:30 ne déborde pas sur la veille)."""
    try:
        h, m = (int(x) for x in heure.split(":")[:2])
    except ValueError:
        h, m = 0, 0
    total = max(0, h * 60 + m - AVANCE_MIN)
    return f"{date} {total // 60:02d}:{total % 60:02d}"


def places_depassees(presents, accompagnants):
    """Plus de personnes que l'invité et ses accompagnants confirmés.
    Jamais un refus : l'agent compte, l'organisateur lira la mention."""
    return int(presents or 1) > 1 + int(accompagnants or 0)
