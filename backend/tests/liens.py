"""Les liens d'invités SIGNÉS, pour les tests (audit de sécurité H1).

Un vrai invité reçoit `/i/<fête>-<code>~<signature>` ; les tests ouvrent la
page comme lui. Le refus des liens NON signés a ses propres tests
(test_liens_invite.py). Les imports sont dans les fonctions : importé au
ramassage, ce module figerait la configuration (piège noté dans CLAUDE.md).
"""


def signe(evenement_id, code):
    """« <code>~<signature> » : ce que porte le lien après « <fête>- »."""
    import liens_invite
    from db import get_session
    from models import Evenement
    ev = get_session().get(Evenement, evenement_id)
    return liens_invite.code_signe(code, ev.cle_hmac) if ev else code


def jeton(evenement_id, code):
    return f"{evenement_id}-{signe(evenement_id, code)}"
