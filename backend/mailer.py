"""
Couche d'envoi d'e-mails abstraite.

- ConsoleMailer : développement — écrit l'e-mail dans les logs (aucun envoi).
- SmtpMailer    : production — envoie via un serveur SMTP.

Le reste de l'application appelle envoyer() sans connaître le backend
(même principe que les couches paiement et stockage).
"""

import logging
import smtplib
from email.message import EmailMessage

import config

log = logging.getLogger("mailer")


class Mailer:
    def envoyer(self, destinataire: str, sujet: str, corps: str, html: str = None,
                repondre_a: str = None):
        """`repondre_a` : l'adresse à laquelle la RÉPONSE doit partir.

        L'expéditeur reste MAIL_FROM — c'est lui qui est authentifié par SPF et
        DKIM. Mettre l'adresse d'un visiteur en `From` ferait tomber le message
        dans les indésirables, quand il ne serait pas rejeté d'emblée. Le
        Reply-To donne le bon comportement sans usurper personne : on clique
        « Répondre », et ça part au visiteur.
        """
        raise NotImplementedError


class ConsoleMailer(Mailer):
    def envoyer(self, destinataire, sujet, corps, html=None, repondre_a=None):
        log.info("=== E-MAIL (console) ===\nÀ : %s\nRépondre à : %s\nSujet : %s\n\n%s\n========================",
                 destinataire, repondre_a or "(aucun)", sujet, corps)


class SmtpMailer(Mailer):
    def envoyer(self, destinataire, sujet, corps, html=None, repondre_a=None):
        msg = EmailMessage()
        msg["From"] = config.MAIL_FROM
        msg["To"] = destinataire
        if repondre_a:
            msg["Reply-To"] = repondre_a
        msg["Subject"] = sujet
        msg.set_content(corps)            # version texte (repli)
        if html:
            msg.add_alternative(html, subtype="html")
        with smtplib.SMTP(config.SMTP_HOST, config.SMTP_PORT, timeout=20) as s:
            if config.SMTP_TLS:
                s.starttls()
            if config.SMTP_USER:
                s.login(config.SMTP_USER, config.SMTP_PASSWORD)
            s.send_message(msg)


class BrevoMailer(Mailer):
    """Envoi via l'API HTTP de Brevo (port 443) — robuste, non bloqué par l'hébergeur."""

    URL = "https://api.brevo.com/v3/smtp/email"

    def envoyer(self, destinataire, sujet, corps, html=None, repondre_a=None):
        import requests
        # Expéditeur : "Nom <email>" ou juste l'email.
        exp = config.MAIL_FROM
        nom, email = ("Convivio", exp)
        if "<" in exp and ">" in exp:
            nom = exp.split("<")[0].strip() or "Convivio"
            email = exp.split("<")[1].split(">")[0].strip()
        payload = {
            "sender": {"name": nom, "email": email},
            "to": [{"email": destinataire}],
            "subject": sujet,
            "textContent": corps,
        }
        if html:
            payload["htmlContent"] = html
        if repondre_a:
            payload["replyTo"] = {"email": repondre_a}
        r = requests.post(self.URL, json=payload, timeout=20,
                          headers={"api-key": config.BREVO_API_KEY,
                                   "accept": "application/json",
                                   "content-type": "application/json"})
        if r.status_code >= 300:
            raise RuntimeError(f"Brevo a refusé l'envoi ({r.status_code}) : {r.text[:300]}")


def paragraphes_surs(texte):
    """Un texte libre (message de l'organisateur, prénom d'un invité) en
    paragraphes HTML SÛRS : échappé, puis seules les adresses web
    redeviennent des liens. `gabarit_html` insère ses paragraphes tels
    quels ; tout texte qui ne vient pas de nous passe par ici (2026-11-11 :
    un prénom ou un message contenant du HTML partait tel quel)."""
    import html as _html
    import re as _re
    sortie = []
    fin = chr(10)  # le saut de ligne, sans echappement dans la source
    for p in str(texte or "").replace(chr(13), "").split(fin + fin):
        if not p.strip():
            continue
        e = _html.escape(p.strip()).replace(fin, "<br>")
        e = _re.sub(r"(https?://[^\s<]+)", r'<a href="\1" style="color:#7a5410">\1</a>', e)
        sortie.append(e)
    return sortie


def gabarit_html(titre, paragraphes, bouton=None, pied=None):
    """Construit un e-mail HTML simple, sobre et responsive, aux couleurs Convivio.

    Couleurs et polices : l'identité « Minuit & Champagne » (ADR-006 §6), recopiées
    de frontend/src/identite/jetons.json ; tests/test_identite.py vérifie qu'elles
    n'ont pas dérivé. Pas de monogramme dessiné : Gmail et Outlook refusent le SVG,
    le nom en Cormorant (repli Georgia) porte la marque.

    paragraphes : liste de chaînes (chaque élément = un paragraphe).
    bouton      : (texte, url) optionnel.
    pied        : note de bas de page optionnelle.
    """
    corps = "".join(
        f'<p style="margin:0 0 16px;color:#1c1424;font-size:15px;line-height:1.6">{p}</p>'
        for p in paragraphes
    )
    btn = ""
    if bouton:
        texte, url = bouton
        # L'ADRESSE EN CLAIR SOUS LE BOUTON, ET CE N'EST PAS DE LA REDONDANCE.
        #
        # Un bouton ne s'ouvre pas toujours : client de messagerie dont
        # l'association au navigateur par défaut est cassée, lecture dans un
        # webmail qui bloque la fenêtre, mode texte, image désactivée. La
        # personne se retrouve alors devant un bouton mort, sans aucun recours
        # — et pour une réinitialisation de mot de passe, elle est dehors.
        #
        # `word-break` est indispensable : sans lui un jeton de 150 caractères
        # déborde de la carte sur mobile et devient illisible.
        btn = (
            f'<table role="presentation" cellspacing="0" cellpadding="0" style="margin:8px 0 12px">'
            f'<tr><td style="border-radius:999px;background:#e9c77b">'
            f'<a href="{url}" style="display:inline-block;padding:13px 26px;color:#1a1020;'
            f'text-decoration:none;font-weight:600;font-size:15px;border-radius:999px">{texte}</a>'
            f'</td></tr></table>'
            f'<p style="margin:0 0 20px;color:#5a4d63;font-size:12px;line-height:1.5">'
            f'Le bouton ne fonctionne pas ? Copiez cette adresse dans votre navigateur :<br>'
            f'<a href="{url}" style="color:#8a6416;word-break:break-all">{url}</a></p>'
        )
    note = (f'<p style="margin:18px 0 0;color:#5a4d63;font-size:12px;line-height:1.5">{pied}</p>'
            if pied else "")
    return f"""\
<!doctype html><html><body style="margin:0;background:#faf6ef;padding:24px;
font-family:Outfit,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
    <tr><td align="center">
      <table role="presentation" width="520" cellspacing="0" cellpadding="0"
        style="max-width:520px;width:100%;background:#ffffff;border-radius:16px;
        box-shadow:0 6px 24px rgba(28,20,36,0.06);overflow:hidden">
        <tr><td style="background:#0d0a12;padding:22px 28px;border-bottom:2px solid #e9c77b">
          <span style="color:#f6f1ea;font-family:'Cormorant Garamond',Georgia,serif;font-weight:600;font-size:24px;letter-spacing:.04em">Convivio</span>
        </td></tr>
        <tr><td style="padding:28px">
          <h1 style="margin:0 0 16px;color:#1c1424;font-family:'Cormorant Garamond',Georgia,serif;font-weight:600;font-size:26px;line-height:1.15">{titre}</h1>
          {corps}{btn}{note}
        </td></tr>
        <tr><td style="padding:16px 28px;border-top:1px solid #e6ddd0">
          <span style="color:#5a4d63;font-size:12px">Convivio · l'hôte des grandes fêtes</span>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>"""


def get_mailer() -> Mailer:
    # Priorité à l'API Brevo si une clé est fournie (contourne les blocages SMTP).
    if config.BREVO_API_KEY:
        return BrevoMailer()
    if config.MAIL_BACKEND == "smtp" and config.SMTP_HOST:
        return SmtpMailer()
    return ConsoleMailer()
