"""La connexion par lien envoyé par courriel (REFONTE.md §6 ; ADR-007, phase 1·c).

Les règles :
- **Usage unique.** Un lien consommé ne sert plus jamais.
- **Expiration.** La durée vient de valeurs.lien_connexion_minutes() (15 min
  par défaut).
- **Rien d'exploitable en base.** On stocke l'empreinte SHA-256 du jeton,
  jamais le jeton. Une fuite de la base ne donne aucun lien utilisable.
- **Un nouveau lien annule les précédents encore valides** du même compte.
  Seul le dernier courriel reçu fonctionne, ce qui évite la confusion et
  limite la fenêtre d'attaque.
- **La consommation se fait par POST, jamais au simple GET du lien.** Les
  messageries d'entreprise (Outlook « liens sécurisés », antivirus) ouvrent
  les liens des courriels pour les inspecter. Un GET qui consommerait le
  jeton brûlerait le lien avant que la personne ne clique. La page
  /connexion/lien du site fait le POST, en JavaScript, une fois ouverte par
  un humain.
"""
from html import escape
import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update

from models import Compte, LienConnexion
import valeurs


def empreinte(jeton: str) -> str:
    return hashlib.sha256(jeton.encode("utf-8")).hexdigest()


def _utc(d):
    # SQLite rend des dates naïves : elles ont été écrites en UTC.
    return d if d is None or d.tzinfo else d.replace(tzinfo=timezone.utc)


def creer(s, compte: Compte, maintenant: datetime = None, ip: str = "") -> str:
    """Crée un lien pour ce compte et renvoie le jeton EN CLAIR (à envoyer, jamais à stocker)."""
    maintenant = maintenant or datetime.now(timezone.utc)
    s.execute(update(LienConnexion)
              .where(LienConnexion.compte_id == compte.id, LienConnexion.utilise_le.is_(None),
                     LienConnexion.annule_le.is_(None))
              .values(annule_le=maintenant))
    jeton = secrets.token_urlsafe(32)
    s.add(LienConnexion(
        compte_id=compte.id, empreinte=empreinte(jeton), cree_le=maintenant,
        expire_le=maintenant + timedelta(minutes=valeurs.lien_connexion_minutes()), ip=(ip or "")[:64]))
    s.commit()
    return jeton


def consommer(s, jeton: str, maintenant: datetime = None):
    """Renvoie (compte, None) si le lien est bon, sinon (None, raison).

    raison : « invalide » (inconnu ou mal formé), « utilise », « annule »,
    « expire ». La page dit la même chose pour les quatre (« ce lien a
    expiré, recevez-en un nouveau ») ; la raison sert au journal.
    """
    maintenant = maintenant or datetime.now(timezone.utc)
    if not jeton or len(jeton) > 200:
        return None, "invalide"
    lien = s.scalar(select(LienConnexion).where(LienConnexion.empreinte == empreinte(jeton)))
    if not lien:
        return None, "invalide"
    # Un lien déjà utilisé n'est pas testé ici : la consommation atomique
    # plus bas le refuse (« utilise »). Vu le 2026-11-10 : un test préalable
    # faisait double emploi, sa suppression (mutation L1) ne cassait rien.
    if lien.annule_le is not None:
        return None, "annule"
    if _utc(lien.expire_le) <= maintenant:
        return None, "expire"
    # Consommation atomique : si deux onglets postent le même jeton en même
    # temps, un seul UPDATE trouve la ligne encore libre.
    r = s.execute(update(LienConnexion)
                  .where(LienConnexion.id == lien.id, LienConnexion.utilise_le.is_(None))
                  .values(utilise_le=maintenant))
    s.commit()
    if r.rowcount != 1:
        return None, "utilise"
    return s.get(Compte, lien.compte_id), None



def envoyer(s, compte: Compte, langue: str = "fr", suite: str = "", ip: str = "") -> bool:
    """Crée un lien et l'envoie par courriel. Renvoie False si l'envoi a
    échoué (le lien existe quand même ; un nouveau l'annulera).

    Sorti de /api/auth/lien le 2026-11-12 pour que le support (phase 10·c)
    renvoie EXACTEMENT le même courriel, avec les mêmes garde-fous. Ne
    vérifie pas le statut du compte : c'est à l'appelant de refuser un compte
    suspendu ou banni.
    """
    from urllib.parse import quote
    import config
    import mailer
    jeton = creer(s, compte, ip=ip)
    # Seule une adresse INTERNE peut servir de suite : sinon le lien
    # deviendrait une redirection ouverte vers n'importe quel site.
    if not (suite.startswith("/") and not suite.startswith("//") and "\\" not in suite):
        suite = ""
    lien = f"{config.PUBLIC_BASE_URL}/connexion/lien?jeton={jeton}" + (f"&suite={quote(suite)}" if suite else "")
    minutes = valeurs.lien_connexion_minutes()
    en = (compte.langue or langue or "fr").startswith("en")
    salut = f" {compte.prenom}" if compte.prenom else ""
    if en:
        sujet = "Your Convivio sign-in link"
        paragraphes = [f"Hello{salut},", "Here is your link to sign in to Convivio. No password needed."]
        bouton = ("Sign in to Convivio", lien)
        pied = (f"This link is valid for {minutes} minutes and works only once. "
                "If you did not ask for it, ignore this email: nobody can sign in without it.")
    else:
        sujet = "Votre lien de connexion Convivio"
        paragraphes = [f"Bonjour{salut},",
                       "Voici votre lien pour vous connecter à Convivio. Pas de mot de passe à retenir."]
        bouton = ("Me connecter à Convivio", lien)
        pied = (f"Ce lien est valable {minutes} minutes et ne sert qu'une fois. "
                "Si vous n'êtes pas à l'origine de cette demande, ignorez ce courriel : "
                "personne ne peut se connecter sans lui.")
    corps = "\n\n".join(paragraphes + [lien, pied])
    # Le prénom est choisi par QUI DEMANDE le lien, pas par le titulaire de
    # l'adresse : n'importe qui peut ouvrir un compte au nom d'une adresse
    # tierce. Non échappé, il glissait du HTML (un faux lien) dans un vrai
    # courriel Convivio envoyé à la victime (trouvé le 2026-11-12, en revoyant
    # la connexion). Échappé pour la version HTML ; le texte brut le garde.
    paragraphes_html = [escape(p) for p in paragraphes]
    try:
        mailer.get_mailer().envoyer(compte.email, sujet, corps,
                                    html=mailer.gabarit_html(sujet, paragraphes_html, bouton=bouton, pied=pied))
        return True
    except Exception as e:
        # La CAUSE est journalisée (type et message du fournisseur), jamais le
        # lien : il contient le jeton, utilisable tel quel. Défaut trouvé le
        # 2026-11-13 : la création de compte « ne fonctionnait pas » (courriel
        # jamais reçu) et l'exception était avalée ; le journal ne disait que
        # « Echec envoi », sans raison, et l'écran dit « envoyé » par
        # conception (pas d'énumération des comptes). On cherchait à l'aveugle.
        import logging
        message = str(e).replace(jeton, "***")[:300]
        logging.getLogger("liens_connexion").error(
            "Envoi du lien de connexion refusé : %s : %s", type(e).__name__, message)
        return False
