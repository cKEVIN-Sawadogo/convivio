"""
Les mots de passe trop faibles (audit de sécurité du 2026-11-22, F1).

Huit caractères restent le minimum, mais « 12345678 » en a huit. On refuse,
sans service extérieur (aucune empreinte de mot de passe ne quitte le
serveur) :
  · les mots de passe les plus employés (liste ci-dessous, en français,
    anglais, espagnol et portugais — les langues de Convivio) ;
  · un seul caractère répété (« aaaaaaaa ») ;
  · une suite de clavier ou de chiffres (« 12345678 », « azertyui ») ;
  · l'adresse de courriel, ou sa partie avant « @ ».

La plupart des comptes se connectent par lien ou par Google : ce contrôle
protège ceux qui choisissent un mot de passe.
"""
import re

LONGUEUR_MIN = 8

COURANTS = frozenset("""
password password1 password12 password123 passw0rd motdepasse motdepasse1 motdepasse!
12345678 123456789 1234567890 0123456789 87654321 11111111 00000000 12341234 11223344
azertyui azertyuiop qwertyui qwertyuiop qwerty123 azerty123 azerty12 qwerty12 asdfghjk
iloveyou jetaime1 jetaime123 soleil123 bonjour1 bonjour123 doudou123 chouchou loulou123
admin123 administrator welcome1 welcome123 bienvenue bienvenue1 letmein1 trustno1 monkey12
sunshine princess football baseball superman starwars dragon12 shadow12 master12 michael1
contrasena contraseña senha123 123mudar mudar123 brasil123 portugal espana123 amor1234
mariage1 mariage123 mariage2026 mariage2027 wedding1 wedding123 convivio convivio1 convivio123
""".split())

_SUITES = ("0123456789", "9876543210", "azertyuiop", "qwertyuiop", "abcdefghijklmnopqrstuvwxyz", "qsdfghjklm", "asdfghjkl")


def motif(mdp, email=""):
    """La raison du refus, ou "" si le mot de passe est accepté."""
    if not isinstance(mdp, str) or len(mdp) < LONGUEUR_MIN:
        return "court"
    bas = mdp.lower()
    if bas in COURANTS:
        return "courant"
    if len(set(bas)) == 1:
        return "repetition"
    if any(bas in suite for suite in _SUITES):
        return "suite"
    email = (email or "").lower()
    if email and (bas == email or bas == email.split("@")[0]):
        return "courriel"
    return ""


MESSAGES = {
    "court": f"Mot de passe trop court ({LONGUEUR_MIN} caractères au moins).",
    "courant": "Ce mot de passe fait partie des plus employés : choisissez-en un autre.",
    "repetition": "Un mot de passe d'un seul caractère répété se devine tout de suite.",
    "suite": "Une suite de touches ou de chiffres se devine tout de suite.",
    "courriel": "Votre mot de passe ne doit pas être votre adresse de courriel.",
}
