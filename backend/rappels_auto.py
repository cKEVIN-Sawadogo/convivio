"""Les rappels automatiques par courriel (refonte ; promesse de l'étape
« L'envoi » de la création, `Evenement.rappels`).

Défaut trouvé le 2026-11-12 : la création proposait trois rappels
automatiques (cochés par défaut), le récapitulatif du paiement disait
« Relances et carte d'entrée programmées »… et rien ne les envoyait : la
production n'avait aucune tâche planifiée. Ce module est cette tâche.

    python -m rappels_auto --dry-run   # montre sans envoyer
    python -m rappels_auto             # envoie (cron quotidien, RUNBOOK_OPS)

Les trois rappels, aux mêmes dates que celles proposées aux hôtes
(messages_fete.rappels_suggeres) :
- « relance » : 15 jours avant la date limite (à défaut, 3 semaines avant la
  fête), à ceux dont l'invitation est partie et qui n'ont pas répondu ;
- « veille » : la veille, la carte d'entrée et l'itinéraire, à ceux qui
  viennent ;
- « lendemain » : le merci et l'invitation à déposer ses photos, à ceux qui
  sont venus (ou, sans pointage, qui avaient dit oui).

Règles :
- par COURRIEL seulement, aux invités qui en ont un (décision 5) ; les autres
  reçoivent ces messages des hôtes, depuis Messages ;
- une seule fois par invité et par rappel, même si la tâche tourne deux fois
  ou rattrape un jour manqué (table `rappels_envoyes`) ; un échec d'envoi
  n'est pas noté, il sera retenté le lendemain dans la fenêtre ;
- une fenêtre de rattrapage courte : un serveur arrêté un jour ne fait pas
  perdre le rappel, mais un rappel n'arrive jamais à contretemps (pas de
  « c'est demain » le lendemain de la fête) ;
- une fête supprimée ou passée depuis plus de 3 jours n'envoie plus rien.

Le quatrième rappel, « étapes » (lot V1 de la vitrine, 2026-11-23) : la
vitrine du baptême promettait « un rappel part une heure avant chaque
étape » et rien ne le faisait. Il part par courriel, environ une heure avant
CHAQUE moment de la journée (`moments.py`), à ceux qui viennent et qui sont
conviés à ce moment (leur groupe). Il exige :
- l'heure du moment ET le fuseau de la fête : sans fuseau, on ne sait pas
  quand tombe « une heure avant » — on n'envoie pas plutôt que d'envoyer à
  contretemps ;
- une tâche qui tourne souvent (toutes les 10 minutes, RUNBOOK_OPS) :
  `python -m rappels_auto --etapes`. La fenêtre (de 75 à 30 minutes avant)
  laisse rattraper un passage manqué, jamais après le début du moment.

    python -m rappels_auto --etapes --dry-run
"""
import datetime
import logging
from html import escape
from urllib.parse import quote

from sqlalchemy import select

import config
import mailer
from mes_fetes import titre_affiche
from models import Arrivee, Compte, Evenement, Invite, RappelEnvoye

log = logging.getLogger(__name__)

TYPES = ("relance", "veille", "lendemain")
ETAPES = "etapes"
# La fenêtre d'envoi avant le début d'un moment, en minutes.
ETAPE_AU_PLUS_TOT, ETAPE_AU_PLUS_TARD = 75, 30

TEXTES = {
    "relance": {
        "fr": {"sujet": "{titre} : votre réponse est attendue",
               "corps": "{titre} attendent votre réponse. Elle se donne en deux touches depuis votre invitation.",
               "bouton": "Répondre", "section": ""},
        "en": {"sujet": "{titre}: your reply is awaited",
               "corps": "{titre} are waiting for your reply. It only takes two taps from your invitation.",
               "bouton": "Reply", "section": ""},
    },
    "veille": {
        "fr": {"sujet": "{titre} : c'est demain",
               "corps": "C'est demain ! Votre carte d'entrée et l'itinéraire vous attendent dans votre invitation : montrez la carte à l'accueil.",
               "bouton": "Ma carte d'entrée", "section": "entree"},
        "en": {"sujet": "{titre}: it's tomorrow",
               "corps": "It's tomorrow! Your entry card and directions are waiting in your invitation: show the card at the door.",
               "bouton": "My entry card", "section": "entree"},
    },
    "lendemain": {
        "fr": {"sujet": "{titre} : merci d'avoir été là",
               "corps": "Merci d'avoir été là. Si vous avez des photos de la fête, déposez-les : elles rejoindront les souvenirs.",
               "bouton": "Déposer mes photos", "section": "souvenirs"},
        "en": {"sujet": "{titre}: thank you for being there",
               "corps": "Thank you for being there. If you took photos of the celebration, add them: they will join the memories.",
               "bouton": "Add my photos", "section": "souvenirs"},
    },
    # Décision 21 (droits.py) : une formule sans scan n'a pas de « carte à
    # montrer à l'accueil », une formule sans mur de souvenirs n'invite pas à
    # déposer des photos là où il n'y a rien pour les recevoir.
    "veille_sans_scan": {
        "fr": {"sujet": "{titre} : c'est demain",
               "corps": "C'est demain ! L'heure, le lieu et l'itinéraire vous attendent dans votre invitation.",
               "bouton": "Mon invitation", "section": ""},
        "en": {"sujet": "{titre}: it's tomorrow",
               "corps": "It's tomorrow! The time, the place and directions are waiting in your invitation.",
               "bouton": "My invitation", "section": ""},
    },
    "lendemain_sans_souvenirs": {
        "fr": {"sujet": "{titre} : merci d'avoir été là",
               "corps": "Merci d'avoir été là. Votre présence a compté.",
               "bouton": "Revoir l'invitation", "section": ""},
        "en": {"sujet": "{titre}: thank you for being there",
               "corps": "Thank you for being there. Your presence meant a lot.",
               "bouton": "See the invitation again", "section": ""},
    },
}
BONJOUR = {"fr": "Bonjour {prenom},", "en": "Hello {prenom},"}
PIED = {"fr": "Ce lien est personnel : il vous est réservé. Vous recevez ce courriel parce que {titre} vous ont invité.",
        "en": "This link is personal and reserved for you. You are receiving this email because {titre} invited you."}


def _date(iso):
    try:
        return datetime.date.fromisoformat((iso or "")[:10])
    except ValueError:
        return None


def fenetre(ev, type_):
    """(premier jour, dernier jour) où le rappel peut partir ; None sinon."""
    fete = _date(ev.date_ceremonie)
    if not fete:
        return None
    J = datetime.timedelta
    if type_ == "relance":
        limite = _date(ev.date_limite_reponse)
        debut = limite - J(days=15) if limite else fete - J(days=21)
        # Jamais après la date limite, ni à l'avant-veille de la fête.
        fin = min(limite or fete, fete - J(days=2))
        return (debut, fin) if debut <= fin else None
    if type_ == "veille":
        return fete - J(days=1), fete - J(days=1)
    if type_ == "lendemain":
        return fete + J(days=1), fete + J(days=3)
    return None


def destinataires(s, ev, type_):
    invs = [i for i in s.scalars(select(Invite).where(Invite.evenement_id == ev.id)).all() if (i.courriel or "").strip()]
    if type_ == "relance":
        return [i for i in invs if i.envoyee_par and i.rsvp_reponse not in ("present", "absent")]
    if type_ == "veille":
        return [i for i in invs if i.rsvp_reponse == "present"]
    # Le lendemain : ceux qui sont entrés ; sans aucun pointage à la porte,
    # ceux qui avaient dit oui.
    entres = set(s.scalars(select(Arrivee.invite_id).where(Arrivee.evenement_id == ev.id)).all())
    return [i for i in invs if i.id in entres] if entres else [i for i in invs if i.rsvp_reponse == "present"]


def variante(ev, type_, compte=None):
    """Le texte à envoyer selon ce que la formule comprend (droits.py)."""
    import droits
    if type_ == "veille" and not droits.permis(ev, "scan", compte):
        return "veille_sans_scan"
    if type_ == "lendemain" and not droits.permis(ev, "souvenirs", compte):
        return "lendemain_sans_souvenirs"
    return type_


def message(ev, inv, type_, compte=None):
    langue = (inv.langue or ev.langue or "fr")[:2]
    langue = langue if langue in ("fr", "en") else "en"
    t = TEXTES[variante(ev, type_, compte)][langue]
    titre = titre_affiche(ev) or "Convivio"
    import liens_invite   # signé (audit de sécurité H1)
    lien = liens_invite.url(ev, inv.code, t["section"] or "")
    sujet = t["sujet"].format(titre=titre)
    paragraphes = [BONJOUR[langue].format(prenom=(inv.prenom or inv.nom or "").strip()), t["corps"].format(titre=titre)]
    import surprise
    if surprise.mot(ev, langue):
        paragraphes.append(surprise.mot(ev, langue))
    pied = PIED[langue].format(titre=titre)
    corps = "\n\n".join(paragraphes + [lien, pied])
    # Le prénom et le titre viennent de l'organisateur : échappés.
    html = mailer.gabarit_html(escape(sujet), [escape(p) for p in paragraphes], bouton=(t["bouton"], lien), pied=escape(pied))
    return sujet, corps, html


def executer(s, aujourd_hui=None, dry_run=False):
    """Envoie les rappels dus aujourd'hui. Renvoie le bilan par type."""
    aujourd_hui = aujourd_hui or datetime.date.today()
    bilan = {t: {"envoyes": 0, "echecs": 0} for t in TYPES}
    deja = {(r.invite_id, r.type) for r in s.scalars(select(RappelEnvoye)).all()}
    m = None if dry_run else mailer.get_mailer()
    for ev in s.scalars(select(Evenement).where(Evenement.rappels != "")).all():
        voulus = [r for r in (ev.rappels or "").split(",") if r in TYPES]
        for type_ in voulus:
            f = fenetre(ev, type_)
            if not f or not (f[0] <= aujourd_hui <= f[1]):
                continue
            for inv in destinataires(s, ev, type_):
                if (inv.id, type_) in deja:
                    continue
                if dry_run:
                    bilan[type_]["envoyes"] += 1
                    continue
                sujet, corps, html = message(ev, inv, type_, s.get(Compte, ev.compte_id))
                try:
                    m.envoyer(inv.courriel, sujet, corps, html=html)
                except Exception:
                    bilan[type_]["echecs"] += 1
                    continue
                s.add(RappelEnvoye(evenement_id=ev.id, invite_id=inv.id, type=type_))
                deja.add((inv.id, type_))
                bilan[type_]["envoyes"] += 1
            if not dry_run:
                s.commit()
    return bilan


def _type_etape(moment_id):
    # `rappels_envoyes.type` tient 20 caractères : « etape: » + 14 caractères
    # de l'identifiant du moment (56 bits, uniques dans une fête).
    return "etape:" + (moment_id or "")[:14]


def message_etape(ev, inv, moment):
    langue = (inv.langue or ev.langue or "fr")[:2]
    langue = langue if langue in ("fr", "en") else "en"
    titre = titre_affiche(ev) or "Convivio"
    import liens_invite
    lien = liens_invite.url(ev, inv.code)
    nom, lieu, heure = moment.nom or "", (moment.lieu or "").strip(), moment.heure or ""
    if langue == "fr":
        sujet = f"{titre} : {nom} dans une heure"
        corps = f"{nom} commence à {heure}" + (f", {lieu}" if lieu else "") + ". L'itinéraire est dans votre invitation."
        bouton, pied = "Mon invitation", PIED["fr"].format(titre=titre)
    else:
        sujet = f"{titre}: {nom} in one hour"
        corps = f"{nom} starts at {heure}" + (f", {lieu}" if lieu else "") + ". Directions are in your invitation."
        bouton, pied = "My invitation", PIED["en"].format(titre=titre)
    paragraphes = [BONJOUR[langue].format(prenom=(inv.prenom or inv.nom or "").strip()), corps]
    import surprise
    if surprise.mot(ev, langue):
        paragraphes.append(surprise.mot(ev, langue))
    texte = "\n\n".join(paragraphes + [lien, pied])
    html = mailer.gabarit_html(escape(sujet), [escape(p) for p in paragraphes], bouton=(bouton, lien), pied=escape(pied))
    return sujet, texte, html


def etapes_dues(s, ev, maintenant):
    """[(moment, [invités])] dont le début tombe dans la fenêtre d'envoi."""
    import fuseaux
    import moments as _moments
    from models import Moment
    if not (ev.fuseau or "").strip():
        return []
    listes = {m["id"]: m for m in _moments.lister(s, ev.id)}
    invs = [i for i in s.scalars(select(Invite).where(Invite.evenement_id == ev.id)).all()
            if (i.courriel or "").strip() and i.rsvp_reponse == "present"]
    dus = []
    for m in s.scalars(select(Moment).where(Moment.evenement_id == ev.id)).all():
        if not m.heure:
            continue
        debut = fuseaux.instant(m.date or ev.date_ceremonie, m.heure, ev.fuseau)
        if not debut:
            continue
        avant = (debut - maintenant).total_seconds() / 60
        if not (ETAPE_AU_PLUS_TARD <= avant <= ETAPE_AU_PLUS_TOT):
            continue
        groupes = listes.get(m.id, {}).get("groupes") or []
        dus.append((m, [i for i in invs if not groupes or (i.cote or "") in groupes]))
    return dus


def executer_etapes(s, maintenant=None, dry_run=False):
    """Envoie les rappels « une heure avant » dus maintenant. Bilan."""
    maintenant = maintenant or datetime.datetime.now(datetime.timezone.utc)
    bilan = {"envoyes": 0, "echecs": 0}
    m_ = None if dry_run else mailer.get_mailer()
    for ev in s.scalars(select(Evenement).where(Evenement.rappels.like(f"%{ETAPES}%"))).all():
        if ETAPES not in (ev.rappels or "").split(","):
            continue
        for moment, invites in etapes_dues(s, ev, maintenant):
            type_ = _type_etape(moment.id)
            deja = set(s.scalars(select(RappelEnvoye.invite_id).where(RappelEnvoye.type == type_,
                                                                       RappelEnvoye.evenement_id == ev.id)).all())
            for inv in invites:
                if inv.id in deja:
                    continue
                if dry_run:
                    bilan["envoyes"] += 1
                    continue
                sujet, corps, html = message_etape(ev, inv, moment)
                try:
                    m_.envoyer(inv.courriel, sujet, corps, html=html)
                except Exception:
                    bilan["echecs"] += 1
                    continue
                s.add(RappelEnvoye(evenement_id=ev.id, invite_id=inv.id, type=type_))
                bilan["envoyes"] += 1
            if not dry_run:
                s.commit()
    return bilan


def main():
    import argparse
    from db import SessionLocal
    logging.basicConfig(level=logging.INFO, format="[%(asctime)s] %(levelname)s %(message)s")
    p = argparse.ArgumentParser(description="Rappels automatiques par courriel")
    p.add_argument("--dry-run", action="store_true")
    p.add_argument("--etapes", action="store_true", help="les rappels « une heure avant chaque étape » (toutes les 10 min)")
    args = p.parse_args()
    s = SessionLocal()
    try:
        if args.etapes:
            log.info("Rappels d'étape%s : %s", " (a blanc)" if args.dry_run else "", executer_etapes(s, dry_run=args.dry_run))
            return
        log.info("Rappels automatiques%s : %s", " (a blanc)" if args.dry_run else "", executer(s, dry_run=args.dry_run))
    finally:
        SessionLocal.remove()


if __name__ == "__main__":
    main()
