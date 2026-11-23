"""
Le suivi des invités (ADR-006, lot 6·b).

D'après la maquette « Après l'envoi · Invités et réponses » : pour chaque
invité, l'organisateur voit si sa carte est partie et par où, s'il l'a
ouverte, et il peut noter lui-même une réponse reçue de vive voix.

Fonctions pures, testées ; les routes de app.py ne font que les appeler.
"""

import datetime

# Deux ouvertures à moins de 30 minutes n'en font qu'une : un invité qui
# recharge sa page, ou qui passe de l'invitation à la réponse, ne l'a pas
# « ouverte deux fois ». Le chiffre doit dire « il y est revenu ».
INTERVALLE_OUVERTURE = datetime.timedelta(minutes=30)

# Par où la carte est partie. « lien » : l'organisateur a copié le lien pour
# l'envoyer ailleurs ; « papier » : remise en main propre ou par la poste.
CANAUX = ("whatsapp", "sms", "courriel", "lien", "papier")


def _utc(moment):
    if moment is not None and moment.tzinfo is None:
        moment = moment.replace(tzinfo=datetime.timezone.utc)
    return moment


def noter_ouverture(inv, maintenant=None):
    """Compte une ouverture du lien personnel. Renvoie True si elle compte."""
    maintenant = maintenant or datetime.datetime.now(datetime.timezone.utc)
    derniere = _utc(inv.ouverte_le)
    if derniere is not None and maintenant - derniere < INTERVALLE_OUVERTURE:
        return False
    inv.ouverte_nb = (inv.ouverte_nb or 0) + 1
    inv.ouverte_le = maintenant
    return True


def noter_envoi(inv, canal, maintenant=None):
    if canal not in CANAUX:
        raise ValueError("canal inconnu")
    inv.envoyee_par = canal
    inv.envoyee_le = maintenant or datetime.datetime.now(datetime.timezone.utc)
    # Le premier envoi fige ce que les invités ont reçu (date, heures, lieux) :
    # le bandeau « mis à jour » de la page invité s'y compare (mises_a_jour.py).
    from sqlalchemy.orm import object_session
    s = object_session(inv)
    if s is not None:
        import mises_a_jour
        import moments as _moments
        from models import Evenement
        ev = s.get(Evenement, inv.evenement_id)
        if ev is not None:
            mises_a_jour.noter_premier_envoi(ev, _moments.lister(s, ev.id))


def noter_reponse(inv, reponse, nb=0, maintenant=None):
    """La réponse notée PAR L'ORGANISATEUR (un appel, un mot à la sortie de
    la messe). Mêmes règles que celle de l'invité : le nombre d'accompagnants
    ne dépasse jamais l'allocation. `reponse` vide efface la réponse."""
    if reponse not in ("present", "absent", ""):
        raise ValueError("réponse inconnue")
    alloc = inv.accompagnants_max or 0
    try:
        demande = max(0, int(nb or 0))
    except (TypeError, ValueError):
        demande = 0
    inv.rsvp_reponse = reponse
    inv.rsvp_nb = min(demande, alloc) if reponse == "present" else 0
    if reponse:
        inv.rsvp_le = maintenant or datetime.datetime.now(datetime.timezone.utc)
        # Un invité déjà scanné à la porte reste « arrivé ».
        if inv.statut != "arrive":
            inv.statut = "confirme" if reponse == "present" else "decline"
        inv.reponse_par = "organisateur"
    else:
        inv.rsvp_le = None
        inv.reponse_par = ""
        # Revenir à l'état d'avant la réponse : la carte existe si elle a été
        # générée ou envoyée ; on ne peut pas savoir mieux, on dit « générée ».
        if inv.statut in ("confirme", "decline"):
            inv.statut = "genere"


# Ce qu'on accepte de modifier sur un invité, et comment on le nettoie.
import re as _re
_COURRIEL = _re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")

CHAMPS_MODIFIABLES = {
    "nom": lambda v: str(v or "").strip()[:120],
    "prenom": lambda v: str(v or "").strip()[:120],
    "cote": lambda v: str(v or "").strip()[:20],
    "telephone": lambda v: str(v or "").strip()[:40],
    # Refonte, phase 3 : le courriel (relances par courriel) et la langue.
    "courriel": lambda v: str(v or "").strip().lower()[:255],
    "langue": lambda v: str(v or "").strip().lower()[:5],
    # L'invité de marque (lot V1) : seul un vrai booléen allume la case.
    "marque": lambda v: v is True,
}


def modifier(inv, data):
    """Applique une modification ; renvoie un message d'erreur ou None."""
    for champ, nettoyer in CHAMPS_MODIFIABLES.items():
        if champ in data:
            setattr(inv, champ, nettoyer(data[champ]))
    if not (inv.nom or "").strip():
        return "Le nom est obligatoire"
    # getattr : la fonction sert aussi à des objets légers (tests, imports)
    # qui n'ont pas de courriel (2026-11-11, régression vue au banc complet).
    courriel = getattr(inv, "courriel", None)
    if courriel and not _COURRIEL.fullmatch(courriel):
        return "Adresse courriel invalide"
    if "accompagnants_max" in data:
        try:
            alloc = max(0, min(20, int(data["accompagnants_max"] or 0)))
        except (TypeError, ValueError):
            return "Nombre d'accompagnants invalide"
        inv.accompagnants_max = alloc
        # Baisser l'allocation ne doit pas laisser une réponse au-dessus du
        # plafond : la porte compterait des places que l'organisateur a retirées.
        if (inv.rsvp_nb or 0) > alloc:
            inv.rsvp_nb = alloc
    return None


# La relance, dans la langue de la FÊTE (celle des invités), pas dans celle
# de l'écran de l'organisateur. Défaut corrigé le 2026-11-09 : le message
# était écrit en français en dur, y compris pour une fête en anglais.
_RELANCE = {
    "fr": "Bonjour {prenom}, vous êtes convié(e) à {titre}. Ouvrez votre invitation et dites-nous si vous serez là : {lien}",
    "en": "Hello {prenom}, you're invited to {titre}. Open your invitation and let us know if you can come: {lien}",
    "es": "Hola, {prenom}: está invitado(a) a {titre}. Abra su invitación y díganos si vendrá: {lien}",
    "pt": "Olá, {prenom}, você está convidado(a) para {titre}. Abra o seu convite e diga-nos se virá: {lien}",
    "ar": "مرحبًا {prenom}، أنت مدعو إلى {titre}. افتح دعوتك وأخبرنا إن كنت ستحضر: {lien}",
    "zh": "{prenom}，您好！诚邀您参加{titre}。请打开您的邀请函并告诉我们您是否出席：{lien}",
}


def message_relance(langue, prenom, titre, lien):
    gabarit = _RELANCE.get((langue or "fr")[:2], _RELANCE["en"])
    return gabarit.format(prenom=prenom, titre=titre, lien=lien)
