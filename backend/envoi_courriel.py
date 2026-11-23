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

# La relance (refonte, phase 5) : même lien, un mot plus court.
RELANCE = {
    "fr": {"sujet": "{titre} : votre réponse est attendue", "corps": "{titre} attendent votre réponse. Elle se donne en deux touches depuis votre carte."},
    "en": {"sujet": "{titre}: your reply is awaited", "corps": "{titre} are waiting for your reply. It only takes two taps from your card."},
}


def lien_invite(ev, inv):
    # Signé (audit de sécurité H1, liens_invite.py) : le code seul se devinait.
    import liens_invite
    return liens_invite.url(ev, inv.code)


def message(ev, inv, relance=False):
    langue = (inv.langue or ev.langue or "fr")[:2]
    t = dict(TEXTES.get(langue, TEXTES["en"]))
    if relance:
        t.update(RELANCE.get(langue, RELANCE["en"]))
    titre = titre_affiche(ev) or "Convivio"
    prenom = (inv.prenom or inv.nom or "").strip()
    lien = lien_invite(ev, inv)
    sujet = t["sujet"].format(titre=titre)
    paragraphes = [t["bonjour"].format(prenom=prenom), t["corps"].format(titre=titre)]
    import surprise   # la consigne de discrétion d'une fête surprise
    if surprise.mot(ev, langue):
        paragraphes.append(surprise.mot(ev, langue))
    pied = t["pied"].format(titre=titre)
    corps = "\n\n".join(paragraphes + [lien, pied])
    # Le prénom et le titre viennent de l'organisateur : échappés.
    from html import escape
    html = mailer.gabarit_html(escape(sujet), [escape(p) for p in paragraphes], bouton=(t["bouton"], lien), pied=escape(pied))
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


MAX_RELANCE = LOT


def relancer(s, ev, ids):
    """Relance par courriel les invités choisis (au plus MAX_RELANCE par
    appel) : seulement ceux qui n'ont pas répondu et ont un courriel ; les
    autres sont comptés à part, jamais écrits en silence."""
    voulus = set(ids or [])
    invs = [i for i in s.scalars(select(Invite).where(Invite.evenement_id == ev.id)).all() if i.id in voulus]
    ok = [i for i in invs if (i.courriel or "").strip() and i.rsvp_reponse not in ("present", "absent")]
    envoyes, echecs = 0, 0
    m = mailer.get_mailer()
    for inv in ok[:MAX_RELANCE]:
        sujet, corps, html = message(ev, inv, relance=True)
        try:
            m.envoyer(inv.courriel, sujet, corps, html=html)
            envoyes += 1
        except Exception:
            echecs += 1
    return {"envoyes": envoyes, "echecs": echecs, "ignores": len(invs) - len(ok)}
