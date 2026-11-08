"""
La liste d'attente de la refonte (ADR-006, lot 1·b).

Le formulaire vit sur la page d'attente (`maintenance/index.html`), servie par
Caddy, SANS script. Ce module reçoit donc un formulaire HTML classique et
répond par des pages HTML complètes — pas du JSON qu'aucun code ne lirait.

Ce que ce module décide, et pourquoi
--------------------------------------
DOUBLE CONFIRMATION. On n'inscrit une adresse qu'après un clic dans le courriel
reçu. Le marché visé (ADR-006 §2.2) l'exige en pratique : la LCAP canadienne et
le RGPD demandent de PROUVER le consentement, et seule la confirmation prouve
que la personne qui a coché la case est bien la titulaire de l'adresse. Sans
elle, n'importe qui inscrit n'importe qui, et chaque envoi de lancement devient
un pourriel envoyé en notre nom.

LE LIEN DU COURRIEL NE CONFIRME PAS À LUI SEUL. Il ouvre une page avec un
bouton ; c'est le bouton (POST) qui confirme. Les passerelles de messagerie
d'entreprise et certains antivirus OUVRENT les liens des courriels pour les
inspecter : un GET qui confirmerait serait « confirmé » par un robot, et la
preuve ne vaudrait plus rien. Même règle pour le retrait.

LA PREUVE CONSERVÉE : la date du consentement, la VERSION du texte accepté
(`CONSENTEMENT_VERSION`, le texte lui-même vit dans ce module et dans l'historique
git), la date de confirmation. Pas d'adresse IP : elle n'ajoute rien à la
preuve que la confirmation n'apporte déjà, et c'est une donnée de plus à
protéger (minimisation, RGPD art. 5).

LE JETON N'EST PAS STOCKÉ EN CLAIR, seulement son empreinte SHA-256. Une base
qui fuit ne permet donc ni de confirmer ni de retirer qui que ce soit.

PAS D'ÉNUMÉRATION : la réponse à une inscription est la même, que l'adresse
soit nouvelle, déjà en attente ou déjà confirmée. Sinon le formulaire dirait à
qui le demande si telle adresse est cliente.

LE RETRAIT SUPPRIME LA LIGNE. Retirer son consentement, c'est sortir de la
liste : on ne garde pas une adresse « désinscrite » qu'il faudrait protéger
pour rien.

LES ADRESSES NON CONFIRMÉES PARTENT APRÈS `JOURS_SANS_CONFIRMATION` jours
(purge quotidienne, `purge_rgpd.py`) : une adresse qui ne confirme pas n'a
jamais consenti. Les confirmées partent au plus tard après
`JOURS_CONSERVATION_CONFIRMEE` jours : un consentement n'est pas éternel, et la
politique de confidentialité promet ce plafond.

Ce que ce module ne fait PAS : envoyer le courriel de lancement. Celui-là
(un message commercial) devra porter l'adresse postale de l'expéditeur, exigée
par la LCAP et CAN-SPAM — voir ADR-006 §5.
"""

import hashlib
import html
import re
import secrets
from datetime import datetime, timedelta, timezone

EMAIL_MAX = 200
# Même règle que le formulaire de contact : on refuse l'absurde, l'envoi
# tranchera le reste.
_EMAIL = re.compile(r"^[^@\s]+@[^@\s.]+\.[^@\s]+$")

# Changer le texte du consentement = changer cette version. La preuve d'une
# inscription, c'est cette version + le texte qu'elle désignait dans git.
CONSENTEMENT_VERSION = "2026-11-08"
CONSENTEMENT_TEXTE = {
    "fr": ("J'accepte que Convivio m'écrive pour m'annoncer l'ouverture du "
           "nouveau site. Je peux me retirer à tout moment."),
    "en": ("I agree that Convivio may email me to announce the opening of the "
           "new site. I can unsubscribe at any time."),
}

# Un même destinataire ne reçoit pas deux courriels de confirmation dans cet
# intervalle. Sans lui, la limite par adresse IP ne protège pas une victime :
# il suffit de changer d'IP pour inonder sa boîte avec notre nom.
DELAI_RENVOI = timedelta(minutes=10)

JOURS_SANS_CONFIRMATION = 30
# Durée maximale promise par la politique de confidentialité pour une adresse
# CONFIRMÉE. Le chiffre est écrit dans Confidentialite.jsx : les deux bougent
# ensemble, sinon la page promet ce que le code ne fait pas.
JOURS_CONSERVATION_CONFIRMEE = 730


class InscriptionRefusee(ValueError):
    """Le formulaire est invalide. Le texte est destiné au visiteur (fr / en)."""


class InscriptionIgnoree(Exception):
    """Le piège à robots a fonctionné. On ne le dit pas au visiteur."""


def maintenant():
    return datetime.now(timezone.utc)


def empreinte(jeton):
    return hashlib.sha256(jeton.encode("utf-8")).hexdigest()


def nouveau_jeton():
    return secrets.token_urlsafe(24)


def langue_preferee(accept_language):
    """« fr » si le navigateur le demande en premier, sinon « en ».

    Seule la PREMIÈRE langue compte : un navigateur anglais qui accepte aussi le
    français (`en-CA,en;q=0.9,fr;q=0.8`) est un lecteur anglais.
    """
    premiere = (accept_language or "").split(",")[0].strip().lower()
    return "fr" if premiere.startswith("fr") else "en"


def valider(brut):
    """Renvoie l'adresse normalisée, ou lève. `brut` vient d'un formulaire."""
    if (brut.get("site") or "").strip():
        raise InscriptionIgnoree()

    email = (brut.get("email") or "").strip().lower()
    if not email or len(email) > EMAIL_MAX or not _EMAIL.match(email):
        raise InscriptionRefusee(
            "Cette adresse de courriel ne semble pas valide. / "
            "This email address does not look valid.")

    # La case n'est pas cochée par défaut, et sans elle on n'écrit rien : un
    # consentement présumé n'est pas un consentement (LCAP, RGPD art. 7).
    if (brut.get("consentement") or "") != "oui":
        raise InscriptionRefusee(
            "Cochez la case pour accepter de recevoir l'annonce. / "
            "Please tick the box to agree to receive the announcement.")
    return email


def peut_renvoyer(envoye_le, a=None):
    if envoye_le is None:
        return True
    if envoye_le.tzinfo is None:          # SQLite rend des dates naïves
        envoye_le = envoye_le.replace(tzinfo=timezone.utc)
    return (a or maintenant()) - envoye_le >= DELAI_RENVOI


def composer_confirmation(base_url, jeton):
    """Le courriel de confirmation, bilingue. Renvoie `(sujet, corps)`."""
    confirmer = f"{base_url}/api/liste-attente/confirmer?j={jeton}"
    retirer = f"{base_url}/api/liste-attente/retrait?j={jeton}"
    sujet = "Confirmez votre inscription · Confirm your sign-up — Convivio"
    corps = (
        "Bonjour,\n\n"
        "Vous avez demandé à être prévenu(e) de l'ouverture du nouveau site "
        "Convivio. Pour confirmer, ouvrez ce lien puis cliquez sur « Confirmer » :\n\n"
        f"{confirmer}\n\n"
        "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : "
        f"sans confirmation, votre adresse sera effacée sous {JOURS_SANS_CONFIRMATION} jours.\n\n"
        "— — —\n\n"
        "Hello,\n\n"
        "You asked to be notified when the new Convivio site opens. To confirm, "
        "open this link and click \"Confirm\":\n\n"
        f"{confirmer}\n\n"
        "If you did not make this request, just ignore this message: without "
        f"confirmation, your address will be deleted within {JOURS_SANS_CONFIRMATION} days.\n\n"
        "— — —\n"
        f"Se retirer · Unsubscribe : {retirer}\n"
        "Convivio · conviviotech.com · contact@conviviotech.com\n"
    )
    return sujet, corps


# --- Les pages HTML ----------------------------------------------------------
# Même allure que la page d'attente : le visiteur ne doit pas sentir qu'il a
# changé de site. Tout est en ligne (aucune ressource à charger, aucun script).

_STYLE = """
:root{--nuit:#0d0a12;--or:#e9c77b;--ivoire:#faf6ef;--texte:#f6f1ea;--doux:#b8b0ad}
*{box-sizing:border-box;margin:0}
body{min-height:100vh;background:radial-gradient(120% 90% at 50% 0%,#241933 0%,var(--nuit) 60%);
color:var(--texte);font-family:Outfit,"Segoe UI",system-ui,-apple-system,sans-serif;line-height:1.6;
display:flex;align-items:center;justify-content:center;padding:32px 16px}
main{max-width:520px;width:100%;text-align:center}
.marque{font-family:"Cormorant Garamond",Georgia,serif;color:var(--or);letter-spacing:.22em;
text-transform:uppercase;font-size:13px;margin-bottom:32px}
h1{font-family:"Cormorant Garamond",Georgia,serif;font-weight:500;color:var(--ivoire);
font-size:clamp(24px,5vw,32px);line-height:1.25;margin-bottom:12px}
p{font-size:16px;margin-bottom:8px}
.en{color:var(--doux);margin-top:24px}
button{margin-top:28px;background:var(--or);color:var(--nuit);border:0;border-radius:999px;
padding:14px 28px;font:600 16px Outfit,system-ui,sans-serif;cursor:pointer}
button:focus-visible,a:focus-visible{outline:2px solid var(--ivoire);outline-offset:3px}
a{color:var(--or)}
.retour{display:inline-block;margin-top:32px;font-size:14px}
"""


def page(titre_fr, texte_fr, titre_en, texte_en, formulaire=None):
    """Une page complète. `formulaire` = (action, jeton, libellé du bouton)."""
    e = html.escape
    bouton = ""
    if formulaire:
        action, jeton, libelle = formulaire
        bouton = (
            f'<form method="post" action="{e(action)}">'
            f'<input type="hidden" name="j" value="{e(jeton)}">'
            f'<button type="submit">{e(libelle)}</button></form>')
    return (
        '<!doctype html><html lang="fr"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        '<meta name="robots" content="noindex">'
        f"<title>Convivio — {e(titre_fr)}</title>"
        # Les polices de la marque (ADR-006 §6) ; la CSP permet Google Fonts.
        '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&amp;family=Outfit:wght@300;400;600&amp;display=swap">'
        f"<style>{_STYLE}</style></head>"
        '<body><main><div class="marque">Convivio</div>'
        f"<h1>{e(titre_fr)}</h1><p>{e(texte_fr)}</p>"
        f'<div class="en" lang="en"><h1>{e(titre_en)}</h1><p>{e(texte_en)}</p></div>'
        f'{bouton}<a class="retour" href="/">conviviotech.com</a>'
        "</main></body></html>")


def page_merci_inscription():
    return page(
        "Vérifiez votre boîte de réception.",
        "Nous venons de vous écrire. Cliquez sur le lien du courriel pour "
        "confirmer votre inscription (pensez aux indésirables).",
        "Check your inbox.",
        "We just emailed you. Click the link in that email to confirm your "
        "sign-up (check your spam folder too).")


def page_refus(message):
    fr, _, en = message.partition(" / ")
    return page("Un instant…", fr, "One moment…", en or fr)


def page_lien_invalide():
    return page(
        "Ce lien n'est plus valable.",
        "Il a peut-être déjà servi, ou l'inscription a été retirée.",
        "This link is no longer valid.",
        "It may have been used already, or the sign-up was withdrawn.")


def page_confirmer(jeton):
    return page(
        "Une dernière étape.",
        "Cliquez sur le bouton pour confirmer : nous vous écrirons à l'ouverture.",
        "One last step.",
        "Click the button to confirm: we will email you when we open.",
        formulaire=("/api/liste-attente/confirmer", jeton, "Confirmer · Confirm"))


def page_confirme():
    return page(
        "C'est confirmé. Merci !",
        "Vous serez parmi les premiers prévenus de l'ouverture.",
        "You're confirmed. Thank you!",
        "You'll be among the first to know when we open.")


def page_retirer(jeton):
    return page(
        "Se retirer de la liste ?",
        "Votre adresse sera effacée tout de suite, et nous ne vous écrirons plus.",
        "Leave the list?",
        "Your address will be deleted right away, and we won't email you again.",
        formulaire=("/api/liste-attente/retrait", jeton, "Me retirer · Unsubscribe"))


def page_retire():
    return page(
        "C'est fait.",
        "Votre adresse a été effacée de la liste.",
        "Done.",
        "Your address has been deleted from the list.")
