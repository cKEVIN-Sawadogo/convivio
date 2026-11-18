"""
Purge RGPD automatique post-événement (LEG-01 / N4).

Politique de conservation (configurable via variables d'environnement) :
  - Données invités (liste nominative, réponses RSVP, pointage jour J) :
    supprimées PURGE_INVITES_MOIS (défaut 6) mois après la date de l'événement.
    Les fichiers d'invitations générés (les noms y figurent) sont supprimés aussi.
  - Photos de galerie : supprimées PURGE_PHOTOS_MOIS (défaut 13) mois après
    l'événement — la fenêtre couvre la relance anniversaire J+365 (ADR-003).
  - Contributions de cagnotte : NON purgées (pièces comptables, 10 ans).
  - Liste d'attente (ADR-006) : une adresse NON confirmée part
    liste_attente.JOURS_SANS_CONFIRMATION jours après la demande — sans
    confirmation, personne n'a consenti.
  - Journal des connexions (ADR-006, lot 2) : lignes effacées après
    JOURNAL_JOURS (défaut 90) jours. Une adresse confirmée reste jusqu'au
    retrait de la personne, et au plus tard JOURS_CONSERVATION_CONFIRMEE jours.
  - Avant la purge des invités, les statistiques agrégées (sans PII) sont
    figées dans evenements.stats_archive : l'organisateur garde ses chiffres.

Un e-mail d'avertissement part à l'organisateur PURGE_AVERTISSEMENT_JOURS
(défaut 14) jours avant la purge des invités, avec un lien vers l'export.

Exécution (cron quotidien sur le VPS — voir GUIDE_DEPLOIEMENT.md) :
    python -m purge_rgpd            # purge réelle
    python -m purge_rgpd --dry-run  # montre ce qui serait fait, sans rien toucher
"""

from html import escape
import json
import logging
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select, func

import config
import mailer
import notif_i18n
import storage
from models import (Arrivee, Compte, EntreeJournal, EnvoiMessage, Evenement,
                    InscriptionAttente, Interaction, Invite, Media, MessageFete)

log = logging.getLogger("purge_rgpd")


def _date_evenement(ev):
    """Date de l'événement (objet date), ou None si absente/illisible."""
    try:
        a, m, j = (int(x) for x in (ev.date_ceremonie or "").split("-"))
        return date(a, m, j)
    except (ValueError, AttributeError):
        return None


def _echeance(ev, quoi):
    """Date à partir de laquelle la purge est due, ou None."""
    prevue = ev.purge_prevue(quoi)
    if not prevue:
        return None
    a, m, j = (int(x) for x in prevue.split("-"))
    return date(a, m, j)


def _figer_stats(s, ev):
    """Copie les statistiques agrégées (sans donnée nominative) sur l'événement."""
    invs = s.scalars(select(Invite).where(Invite.evenement_id == ev.id)).all()
    total = len(invs)
    confirmes = sum(1 for i in invs if i.rsvp_reponse == "present")
    absents = sum(1 for i in invs if i.rsvp_reponse == "absent")
    # ADR-009 : une arrivée PAR MOMENT. On compte des invités distincts, et
    # pour chacun le plus grand nombre de personnes entrées sous son QR à un
    # même moment : sommer les moments compterait deux fois l'invité de la
    # cérémonie revenu au dîner.
    arrives = s.scalar(select(func.count(func.distinct(Arrivee.invite_id)))
                       .where(Arrivee.evenement_id == ev.id)) or 0
    par_invite = (select(func.max(Arrivee.nb_presents).label("n"))
                  .where(Arrivee.evenement_id == ev.id).group_by(Arrivee.invite_id).subquery())
    personnes_entrees = s.scalar(select(func.coalesce(func.sum(par_invite.c.n), 0))) or 0
    ev.stats_archive = json.dumps({
        "total_invites": total,
        "confirmes": confirmes,
        "absents": absents,
        "sans_reponse": total - confirmes - absents,
        "personnes_attendues": sum(1 + (i.rsvp_nb or 0) for i in invs
                                   if i.rsvp_reponse == "present"),
        "arrives": int(arrives),
        "personnes_entrees": int(personnes_entrees),
        "taux_presence": (arrives / total) if total else 0,
        "taux_reponse": ((confirmes + absents) / total) if total else 0,
        "archive_le": datetime.now(timezone.utc).isoformat(),
    }, ensure_ascii=False)


def _purger_adresses_cartons(s, ev):
    """Efface les adresses postales des commandes de cartons de cet événement.

    L'adresse entre dans le produit pour une seule raison : expédier un colis.
    Cette raison a une fin. On vide les champs de contact et on horodate ;
    la commande elle-même (montant, nombre, référence) survit — c'est une
    pièce comptable, pas un carnet d'adresses.
    """
    try:
        from models import CommandeCarton
    except ImportError:
        return
    for c in s.query(CommandeCarton).filter(
            CommandeCarton.evenement_id == ev.id,
            CommandeCarton.adresse_purgee_le.is_(None)).all():
        c.dest_nom = c.dest_ligne1 = c.dest_ligne2 = ""
        c.dest_ville = c.dest_code_postal = c.dest_pays = ""
        c.adresse_purgee_le = datetime.now(timezone.utc)


def _purger_stockage_invites(ev):
    """Supprime les fichiers de l'événement SAUF la galerie (purgée plus tard).

    Les invitations générées contiennent les noms des invités dans les images
    et les chemins : elles relèvent de la même durée que la liste d'invités.

    C'est aussi ce qui emporte `{evenement}/gabarit/` — les visuels du mode
    « mon visuel », supprimé le 2026-08-11. L'ADR-004 §11.1 étape 5 demandait
    que ces octets partent « dans la foulée de la purge RGPD, pas par un script
    à part » : la règle « tout sauf la galerie » le faisait déjà. Un balayage
    dédié aurait été un second endroit à tenir à jour, et le premier à être
    oublié.
    """
    st = storage.get_storage()
    for cle in st.lister_prefix(f"{ev.id}/"):
        if not cle.startswith(f"{ev.id}/galerie/"):
            st.delete_prefix(cle)


def _avertir(s, ev, echeance_invites):
    """E-mail d'avertissement à l'organisateur (langue de l'événement)."""
    proprietaire = s.get(Compte, ev.compte_id)
    if not proprietaire or not proprietaire.email:
        return False
    N = notif_i18n.strings(ev.langue)
    titre_ev = ev.titre or " & ".join(x for x in (ev.nom_marie, ev.nom_mariee) if x) or ev.id
    date_txt = echeance_invites.isoformat()
    lien = f"{config.PUBLIC_BASE_URL}/evenements/{ev.id}"
    corps = N["purge_text"].format(titre=titre_ev, date=date_txt)
    html = mailer.gabarit_html(
        N["purge_title"],
        [N["purge_p1"].format(titre=f"<b>{escape(titre_ev)}</b>", date=f"<b>{date_txt}</b>"),
         N["purge_p2"]],
        bouton=(N["purge_btn"], lien),
        pied=N["purge_pied"])
    mailer.get_mailer().envoyer(proprietaire.email, N["purge_subject"], corps, html=html)
    return True


def purger_liste_attente(s, a=None, dry_run=False):
    """Efface les adresses jamais confirmées à temps, et les confirmées trop
    anciennes (plafond promis par la politique de confidentialité).

    Renvoie le nombre d'adresses concernées (effacées, ou qui le seraient).
    """
    import liste_attente
    a = a or datetime.now(timezone.utc)
    from sqlalchemy import and_, or_
    limite = a - timedelta(days=liste_attente.JOURS_SANS_CONFIRMATION)
    plafond = a - timedelta(days=liste_attente.JOURS_CONSERVATION_CONFIRMEE)
    requete = s.query(InscriptionAttente).filter(or_(
        and_(InscriptionAttente.confirme_le.is_(None),
             InscriptionAttente.consenti_le < limite),
        InscriptionAttente.confirme_le < plafond))
    if dry_run:
        return requete.count()
    n = requete.delete(synchronize_session=False)
    s.commit()
    return n


def purger_journal(s, a=None, dry_run=False):
    """Efface les lignes du journal plus vieilles que JOURNAL_JOURS jours."""
    a = a or datetime.now(timezone.utc)
    requete = s.query(EntreeJournal).filter(
        EntreeJournal.quand < a - timedelta(days=config.JOURNAL_JOURS))
    if dry_run:
        return requete.count()
    n = requete.delete(synchronize_session=False)
    s.commit()
    return n


def executer(s, aujourd_hui=None, dry_run=False):
    """Passe de purge : avertissements, purge invités, purge photos.

    Idempotente (les horodatages sur l'événement empêchent tout double envoi
    ou double purge) et sûre à relancer chaque jour.
    Retourne un dict de compteurs pour les logs/tests.
    """
    aujourd_hui = aujourd_hui or date.today()
    bilan = {"avertis": 0, "invites_purges": 0, "photos_purgees": 0,
             "attente_purgees": 0, "journal_purge": 0, "erreurs": 0}

    # La liste d'attente d'abord, et à part : elle ne dépend d'aucun événement,
    # et un événement en échec plus bas ne doit pas la laisser grossir.
    try:
        # Même horloge que le reste de la passe : `aujourd_hui` (minuit UTC).
        a = datetime.combine(aujourd_hui, datetime.min.time(), tzinfo=timezone.utc)
        bilan["attente_purgees"] = purger_liste_attente(s, a=a, dry_run=dry_run)
        bilan["journal_purge"] = purger_journal(s, a=a, dry_run=dry_run)
    except Exception:
        s.rollback()
        log.exception("Purge de la liste d'attente en echec")
        bilan["erreurs"] += 1

    for ev in s.scalars(select(Evenement)).all():
        try:
            echeance_inv = _echeance(ev, "invites")
            echeance_pho = _echeance(ev, "photos")
            if not echeance_inv:      # pas de date d'événement : rien à purger
                continue

            # 1. Avertissement J-N avant la purge des invités.
            if (not ev.purge_invites_le and not ev.purge_avertie_le
                    and echeance_inv - timedelta(days=config.PURGE_AVERTISSEMENT_JOURS)
                    <= aujourd_hui < echeance_inv):
                log.info("Avertissement purge -> evenement %s (purge le %s)%s",
                         ev.id, echeance_inv, " [dry-run]" if dry_run else "")
                if not dry_run and _avertir(s, ev, echeance_inv):
                    ev.purge_avertie_le = datetime.now(timezone.utc)
                    s.commit()
                bilan["avertis"] += 1

            # 2. Purge des données invités (liste, RSVP, pointage, invitations générées).
            if not ev.purge_invites_le and aujourd_hui >= echeance_inv:
                log.info("Purge invites -> evenement %s%s", ev.id,
                         " [dry-run]" if dry_run else "")
                if not dry_run:
                    _figer_stats(s, ev)
                    s.query(Arrivee).filter(Arrivee.evenement_id == ev.id).delete()
                    # Les envois de messages (lot 6·d) disent à qui on a écrit
                    # et par où : ils partent avec les invités. Effacés à la
                    # main — un `delete()` en masse ne déclenche pas la
                    # cascade de l'ORM, et SQLite n'applique pas celle de la base.
                    ids_messages = select(MessageFete.id).where(MessageFete.evenement_id == ev.id)
                    s.query(EnvoiMessage).filter(EnvoiMessage.message_id.in_(ids_messages)).delete(
                        synchronize_session=False)
                    # Le fil (refonte, phase 7·a) : publications, réactions,
                    # signalements, profils — à la main, même raison.
                    import fil as _fil
                    _fil.purger(s, ev.id)
                    import salons as _salons
                    _salons.purger(s, ev.id)
                    # Les moments choisis (refonte, phase 4) partent aussi, à la main,
                    # pour la même raison ; les allergies vivent sur l'invité.
                    from models import ReponseMoment
                    ids_invites = select(Invite.id).where(Invite.evenement_id == ev.id)
                    s.query(ReponseMoment).filter(ReponseMoment.invite_id.in_(ids_invites)).delete(
                        synchronize_session=False)
                    # La trace des rappels automatiques (rappels_auto.py), même raison.
                    from models import RappelEnvoye
                    s.query(RappelEnvoye).filter(RappelEnvoye.evenement_id == ev.id).delete(synchronize_session=False)
                    s.query(Invite).filter(Invite.evenement_id == ev.id).delete()
                    # Adresses postales des commandes de cartons : la finalité
                    # (expédier ce colis) est éteinte depuis longtemps. On
                    # efface l'adresse mais on garde la ligne de commande —
                    # une trace comptable n'est pas une donnée de contact.
                    _purger_adresses_cartons(s, ev)
                    ev.purge_invites_le = datetime.now(timezone.utc)
                    s.commit()
                    _purger_stockage_invites(ev)
                bilan["invites_purges"] += 1

            # 3. Purge des photos de galerie — SAUF coffre opt-in (Phase 2) :
            # l'organisateur a consenti explicitement à la conservation longue.
            if echeance_pho and not ev.purge_photos_le and aujourd_hui >= echeance_pho \
                    and not ev.conservation_etendue:
                log.info("Purge photos -> evenement %s%s", ev.id,
                         " [dry-run]" if dry_run else "")
                if not dry_run:
                    storage.get_storage().delete_prefix(f"{ev.id}/galerie/")
                    # Le PDF du livre contient les mêmes photos : il part aussi.
                    storage.get_storage().delete_prefix(f"{ev.id}/livre/")
                    # Mur de Souvenirs : index des photos ET interactions
                    # (likes/commentaires = données personnelles) partent avec.
                    s.query(Interaction).filter(Interaction.evenement_id == ev.id).delete()
                    s.query(Media).filter(Media.evenement_id == ev.id).delete()
                    ev.purge_photos_le = datetime.now(timezone.utc)
                    s.commit()
                bilan["photos_purgees"] += 1
        except Exception:
            # Un événement en échec ne bloque pas les autres.
            s.rollback()
            log.exception("Purge en echec pour l'evenement %s", ev.id)
            bilan["erreurs"] += 1

    return bilan


def main():
    import argparse
    logging.basicConfig(level=logging.INFO, format="[%(asctime)s] %(levelname)s %(message)s")
    p = argparse.ArgumentParser(description="Purge RGPD post-evenement (LEG-01 / N4)")
    p.add_argument("--dry-run", action="store_true",
                   help="montre ce qui serait purge, sans rien modifier")
    args = p.parse_args()
    from db import SessionLocal
    s = SessionLocal()
    try:
        bilan = executer(s, dry_run=args.dry_run)
        log.info("Bilan purge : %s", bilan)
    finally:
        SessionLocal.remove()


if __name__ == "__main__":
    main()
