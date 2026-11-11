"""L'envoi des invitations PAR COURRIEL (refonte, phase 3 ; décision 5).

Le courriel est le seul canal que Convivio envoie lui-même : WhatsApp et SMS
restent un envoi d'un toucher depuis le téléphone de l'organisateur, tant
qu'aucun fournisseur n'est choisi.

Règles :
- seulement les invités qui ont un courriel et dont l'invitation n'est pas
  encore partie (un renvoi se demande invité par invité) ;
- par lots (LOT) : la page enchaîne les appels, une requête HTTP ne porte
  jamais des centaines d'envois ;
- dans la langue de l'invité, sinon celle de la fête ;
- chaque envoi réussi est noté (`envoyee_par = "courriel"`), un échec ne
  l'est pas : il sera retenté au prochain lot.
"""
from sqlalchemy import select

import config
import mailer
from mes_fetes import titre_affiche
from models import Invite
import suivi_invites

LOT = 40

TEXTES = {
    "fr": {"sujet": "{titre} : votre invitation", "bonjour": "Bonjour {prenom},",
           "corps": "{titre} vous invitent. Votre carte personnelle vous attend : ouvrez-la pour répondre en deux touches.",
           "bouton": "Ouvrir mon invitation",
           "pied": "Ce lien est personnel : il vous est réservé. Vous recevez ce courriel parce que {titre} vous ont invité."},
    "en": {"sujet": "{titre}: your invitation", "bonjour": "Hello {prenom},",
           "corps": "{titre} are inviting you. Your personal card is waiting: open it to reply in two taps.",
           "bouton": "Open my invitation",
           "pied": "This link is personal and reserved for you. You are receiving this email because {titre} invited you."},
}


def lien_invite(ev, inv):
    from urllib.parse import quote
    return f"{config.PUBLIC_BASE_URL}/i/{ev.id}-{quote(inv.code, safe='')}"


def message(ev, inv):
    langue = (inv.langue or ev.langue or "fr")[:2]
    t = TEXTES.get(langue, TEXTES["en"])
    titre = titre_affiche(ev) or "Convivio"
    prenom = (inv.prenom or inv.nom or "").strip()
    lien = lien_invite(ev, inv)
    sujet = t["sujet"].format(titre=titre)
    paragraphes = [t["bonjour"].format(prenom=prenom), t["corps"].format(titre=titre)]
    pied = t["pied"].format(titre=titre)
    corps = "\n\n".join(paragraphes + [lien, pied])
    html = mailer.gabarit_html(sujet, paragraphes, bouton=(t["bouton"], lien), pied=pied)
    return sujet, corps, html


def a_envoyer(s, ev):
    return [i for i in s.scalars(select(Invite).where(Invite.evenement_id == ev.id)).all()
            if (i.courriel or "").strip() and not i.envoyee_par]


def envoyer_lot(s, ev):
    """Envoie un lot ; renvoie {envoyes, echecs, restants}."""
    attente = a_envoyer(s, ev)
    envoyes, echecs = 0, 0
    m = mailer.get_mailer()
    for inv in attente[:LOT]:
        sujet, corps, html = message(ev, inv)
        try:
            m.envoyer(inv.courriel, sujet, corps, html=html)
        except Exception:
            echecs += 1
            continue
        suivi_invites.noter_envoi(inv, "courriel")
        envoyes += 1
    s.commit()
    return {"envoyes": envoyes, "echecs": echecs, "restants": max(0, len(attente) - envoyes - echecs)}
