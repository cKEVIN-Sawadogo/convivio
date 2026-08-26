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


def gabarit_html(titre, paragraphes, bouton=None, pied=None):
    """Construit un e-mail HTML simple, sobre et responsive, aux couleurs Convivio.

    paragraphes : liste de chaînes (chaque élément = un paragraphe).
    bouton      : (texte, url) optionnel.
    pied        : note de bas de page optionnelle.
    """
    corps = "".join(
        f'<p style="margin:0 0 16px;color:#334155;font-size:15px;line-height:1.6">{p}</p>'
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
            f'<tr><td style="border-radius:10px;background:#2563EB">'
            f'<a href="{url}" style="display:inline-block;padding:12px 22px;color:#ffffff;'
            f'text-decoration:none;font-weight:600;font-size:15px;border-radius:10px">{texte}</a>'
            f'</td></tr></table>'
            f'<p style="margin:0 0 20px;color:#94a3b8;font-size:12px;line-height:1.5">'
            f'Le bouton ne fonctionne pas ? Copiez cette adresse dans votre navigateur :<br>'
            f'<a href="{url}" style="color:#2563EB;word-break:break-all">{url}</a></p>'
        )
    note = (f'<p style="margin:18px 0 0;color:#94a3b8;font-size:12px;line-height:1.5">{pied}</p>'
            if pied else "")
    return f"""\
<!doctype html><html><body style="margin:0;background:#f6f8fb;padding:24px;
font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
    <tr><td align="center">
      <table role="presentation" width="520" cellspacing="0" cellpadding="0"
        style="max-width:520px;width:100%;background:#ffffff;border-radius:16px;
        box-shadow:0 6px 24px rgba(15,23,42,0.06);overflow:hidden">
        <tr><td style="background:#0F172A;padding:20px 28px">
          <span style="color:#ffffff;font-weight:700;font-size:18px;letter-spacing:.3px">Convivio</span>
        </td></tr>
        <tr><td style="padding:28px">
          <h1 style="margin:0 0 16px;color:#0F172A;font-size:20px">{titre}</h1>
          {corps}{btn}{note}
        </td></tr>
        <tr><td style="padding:16px 28px;border-top:1px solid #e2e8f0">
          <span style="color:#94a3b8;font-size:12px">Convivio — invitations &amp; contrôle d'accès</span>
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
