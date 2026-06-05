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


def get_mailer() -> Mailer:
    if config.MAIL_BACKEND == "smtp" and config.SMTP_HOST:
        return SmtpMailer()
    return ConsoleMailer()
