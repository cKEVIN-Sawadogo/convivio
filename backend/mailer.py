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
    def envoyer(self, destinataire: str, sujet: str, corps: str):
        raise NotImplementedError


class ConsoleMailer(Mailer):
    def envoyer(self, destinataire, sujet, corps):
        log.info("=== E-MAIL (console) ===\nÀ : %s\nSujet : %s\n\n%s\n========================",
                 destinataire, sujet, corps)


class SmtpMailer(Mailer):
    def envoyer(self, destinataire, sujet, corps):
        msg = EmailMessage()
        msg["From"] = config.MAIL_FROM
        msg["To"] = destinataire
        msg["Subject"] = sujet
        msg.set_content(corps)
        with smtplib.SMTP(config.SMTP_HOST, config.SMTP_PORT, timeout=20) as s:
            if config.SMTP_TLS:
                s.starttls()
            if config.SMTP_USER:
                s.login(config.SMTP_USER, config.SMTP_PASSWORD)
            s.send_message(msg)


class BrevoMailer(Mailer):
    """Envoi via l'API HTTP de Brevo (port 443) — robuste, non bloqué par l'hébergeur."""

    URL = "https://api.brevo.com/v3/smtp/email"

    def envoyer(self, destinataire, sujet, corps):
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
        r = requests.post(self.URL, json=payload, timeout=20,
                          headers={"api-key": config.BREVO_API_KEY,
                                   "accept": "application/json",
                                   "content-type": "application/json"})
        if r.status_code >= 300:
            raise RuntimeError(f"Brevo a refusé l'envoi ({r.status_code}) : {r.text[:300]}")


def get_mailer() -> Mailer:
    # Priorité à l'API Brevo si une clé est fournie (contourne les blocages SMTP).
    if config.BREVO_API_KEY:
        return BrevoMailer()
    if config.MAIL_BACKEND == "smtp" and config.SMTP_HOST:
        return SmtpMailer()
    return ConsoleMailer()
