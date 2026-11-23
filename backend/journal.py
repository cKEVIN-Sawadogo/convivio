"""
Le journal des connexions et des actions sensibles (ADR-006 §2.4, lot 2).

C'est ce qui répond à « je veux savoir qui s'y connecte ». Chaque ligne dit
QUI, QUOI, QUAND et D'OÙ — jamais le contenu (pas de mot de passe tenté, pas
de données d'invités).

Pourquoi une liste FERMÉE d'actions
------------------------------------
Un journal où chacun écrit le libellé qu'il veut devient illisible en six
mois : « login », « connexion », « Connexion OK »… et le filtre de la console
rate la moitié des lignes. `ACTIONS` est la seule source ; `noter` refuse une
action inconnue (en test, une exception ; en production, la ligne est écrite
avec l'action « inconnue » plutôt que perdue).

Pourquoi le journal ne doit JAMAIS faire tomber la requête
-----------------------------------------------------------
Une connexion réussie dont la ligne de journal échoue (base saturée, colonne
trop courte) doit rester une connexion réussie. Le journal est un témoin, pas
un garde-fou : `noter` avale ses propres erreurs et les envoie aux logs.
"""

import json
import logging

import config

log = logging.getLogger("journal")

# action -> libellé lisible dans la console. Ajouter une action = l'ajouter ICI.
ACTIONS = {
    "connexion": "Connexion",
    "connexion_echec": "Échec de connexion",
    "connexion_refusee": "Connexion refusée (compte non actif)",
    "lien_connexion_envoye": "Lien de connexion envoyé",
    "lien_connexion_refuse": "Lien de connexion refusé (expiré, déjà utilisé ou inconnu)",
    "connexion_google": "Lien de connexion délivré par Google",
    "connexion_google_refusee": "Retour de Google refusé (state, jeton ou courriel non vérifié)",
    "pilote_entree": "Fête ajoutée au pilote mesuré (ADR-010)",
    "pilote_sortie": "Fête retirée du pilote mesuré (ADR-010)",
    "passage_force": "Passage forcé à la porte (règle sans « oui » ou moment)",
    "regle_porte_modifiee": "Règle de la porte modifiée (avertir / refuser)",
    "inscription": "Inscription",
    "mdp_oublie": "Demande de réinitialisation",
    "mdp_reinitialise": "Mot de passe réinitialisé",
    "deconnexion_globale": "Déconnexion de tous les appareils",
    "compte_suspendu": "Compte suspendu",
    "compte_banni": "Compte banni",
    "compte_reactive": "Compte réactivé",
    "cagnotte_demandee": "Cagnotte en attente d'approbation",
    "cagnotte_approuvee": "Cagnotte approuvée",
    "cagnotte_refusee": "Cagnotte refusée",
    "versement_note": "Versement aux mariés noté",
    "versements_bloques": "Versements bloqués",
    "versements_debloques": "Versements débloqués",
    "artisan_soumis": "Artisan : vérification demandée",
    "artisan_verifie": "Artisan vérifié",
    "artisan_precisions": "Artisan : précisions demandées",
    "artisan_refuse": "Artisan refusé",
    "artisan_piece_lue": "Artisan : pièce consultée",
    "artisan_pieces_supprimees": "Artisan : pièces supprimées à sa demande",
    "signalement_aide_demandee": "Signalement confié à l'équipe",
    "signalement_photo_vue": "Signalement : photo affichée par l'équipe",
    "signalement_retire": "Signalement : publication retirée",
    "signalement_garde": "Signalement : publication gardée",
    "signalement_suspendu": "Signalement : auteur suspendu du fil",
    "support_lien_renvoye": "Support : lien de connexion renvoyé",
    "support_deconnexion": "Support : appareils déconnectés",
    "coorganisateur_invite": "Co-organisateur invité",
    "coorganisateur_accepte": "Co-organisateur : invitation acceptée",
    "coorganisateur_retire": "Co-organisateur retiré",
    "inconnue": "Action inconnue",
}

# Actions qui demandent l'attention de l'administrateur (mises en avant).
SENSIBLES = {"connexion_echec", "connexion_refusee", "compte_suspendu", "compte_banni",
             "cagnotte_demandee", "versements_bloques",
             # Phase 10 : l'équipe a lu une donnée privée (pièce d'identité,
             # photo signalée) ou retiré quelqu'un du fil. Ces gestes doivent
             # sortir au premier coup d'œil dans le journal des actions.
             "artisan_piece_lue", "signalement_photo_vue", "signalement_suspendu"}


def resumer_appareil(ua):
    """« Chrome · Windows » à partir d'un User-Agent, en 80 caractères au plus.

    On ne garde pas le User-Agent brut : il est long, il change à chaque mise à
    jour du navigateur, et sa précision sert davantage à pister quelqu'un qu'à
    reconnaître son appareil. Le navigateur et le système suffisent à repérer
    « une connexion depuis un appareil que je n'utilise pas ».
    """
    ua = ua or ""
    navigateur = "Autre navigateur"
    # L'ordre compte : Edge et Opera se déclarent aussi « Chrome », et Chrome
    # se déclare aussi « Safari ».
    for motif, nom in (("Edg/", "Edge"), ("OPR/", "Opera"), ("Firefox/", "Firefox"),
                       ("Chrome/", "Chrome"), ("Safari/", "Safari")):
        if motif in ua:
            navigateur = nom
            break
    systeme = "système inconnu"
    for motif, nom in (("iPhone", "iPhone"), ("iPad", "iPad"), ("Android", "Android"),
                       ("Windows", "Windows"), ("Mac OS X", "macOS"), ("Linux", "Linux")):
        if motif in ua:
            systeme = nom
            break
    if not ua:
        return ""
    return f"{navigateur} · {systeme}"[:80]


def noter(s, action, compte=None, email="", acteur=None, details=None, commit=True):
    """Écrit une ligne. Ne lève jamais (voir l'en-tête du module).

    `s` : la session ; `compte` : le compte concerné (ou None pour un échec de
    connexion sur une adresse inconnue — on note alors `email`).
    """
    from models import EntreeJournal
    if action not in ACTIONS:
        if config.ENV == "test":
            raise ValueError(f"action de journal inconnue : {action!r}")
        log.error("Action de journal inconnue : %r", action)
        details = dict(details or {}, action_demandee=str(action)[:40])
        action = "inconnue"
    try:
        ip, ua = "", ""
        try:
            from flask import request, has_request_context
            if has_request_context():
                ip = (request.remote_addr or "")[:45]
                ua = request.headers.get("User-Agent", "")
        except Exception:
            pass
        s.add(EntreeJournal(
            action=action,
            compte_id=getattr(compte, "id", "") or "",
            email=((getattr(compte, "email", "") or email or "").strip().lower())[:255],
            ip=ip,
            appareil=resumer_appareil(ua),
            acteur_id=getattr(acteur, "id", "") or "",
            details=json.dumps(details, ensure_ascii=False) if details else "",
        ))
        if commit:
            s.commit()
    except Exception:
        log.exception("Écriture du journal impossible (%s)", action)
        try:
            s.rollback()
        except Exception:
            pass
