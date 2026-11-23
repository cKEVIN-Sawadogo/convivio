"""Le mode surprise (lot V2 de la vitrine, 2026-11-23).

La vitrine (anniversaire) promettait : « La personne fêtée ne voit rien
passer : ni la carte, ni la liste, ni les réponses » et « Surprise ou pas :
vous choisissez qui voit la liste des invités. » Rien ne le faisait.

Ce que fait une fête « surprise » (`evenements.surprise`, migration 0063) :
  · chaque invité est prévenu — sur sa page ET dans chaque courriel — de ne
    pas en parler et de ne pas transférer son lien ;
  · l'aperçu d'un lien partagé (WhatsApp, Messenger…) ne dit ni le titre, ni
    la date, ni le lieu, et ne montre aucune image : un message transféré ou
    vu par-dessus l'épaule ne trahit rien ;
  · la liste « Qui vient » du fil se règle à part (`qui_vient_visible`) ;
    une fête surprise la cache d'office, l'organisateur peut la rouvrir.
La personne fêtée n'est pas une invitée : Convivio ne lui envoie donc rien —
à l'organisateur de ne pas l'ajouter (c'est dit dans les réglages).
"""

CHUT = {
    "fr": "Chut, c'est une surprise : n'en parlez pas à la personne fêtée et ne transférez pas ce lien.",
    "en": "Shh, it's a surprise: don't mention it to the guest of honour and don't forward this link.",
    "es": "Shh, es una sorpresa: no se lo diga a la persona homenajeada y no reenvíe este enlace.",
    "pt": "Shh, é uma surpresa: não conte à pessoa homenageada e não reencaminhe este link.",
    "ar": "Shh, it's a surprise: don't mention it to the guest of honour and don't forward this link.",
    "zh": "嘘，这是一个惊喜：请不要告诉主角，也不要转发此链接。",
}

# L'aperçu d'un lien d'une fête surprise : rien qui la trahisse.
APERCU_TITRE = "Une invitation vous attend"
APERCU_TEXTE = "Ouvrez votre invitation personnelle."


def mot(ev, langue):
    """La consigne de discrétion, ou "" si la fête n'est pas une surprise."""
    if not getattr(ev, "surprise", False):
        return ""
    return CHUT.get((langue or "fr")[:2], CHUT["en"])
