"""
Le tableau de bord d'une fête (ADR-006, lot 6·a).

Ce que l'organisateur doit lire en dix secondes, d'après la maquette validée
par Christian (toile « Convivio — le site », écran « Après l'envoi · Tableau
de bord ») : où en sont les réponses, ce qui reste à faire, qui vient de
répondre, et ce qu'il faut dire au traiteur.

Pourquoi un calcul côté serveur, et pas dans le navigateur à partir de la
liste des invités : la liste envoyée au navigateur ne porte pas la date des
réponses (`rsvp_le`), et le compte du traiteur doit être LE MÊME partout où
on l'affichera (tableau de bord, liste envoyée au traiteur, rapport PDF). Une
seule fonction pure, testée, et chaque écran la lit.

Rien n'est inventé : la maquette montrait « relance prévue le 16 avril » et
« date limite le 1er mai » ; Convivio n'a encore ni relance automatique ni
date limite de réponse (promesses du lot 6, registre `promesses.js`). Le
tableau de bord n'affiche donc que ce qui existe.
"""

import datetime
import json

# Combien de réponses récentes on montre : assez pour sentir le mouvement,
# trop peu pour devenir une deuxième liste d'invités.
NB_EN_DIRECT = 6


def _json(texte, defaut):
    try:
        v = json.loads(texte or "")
    except (TypeError, ValueError):
        return defaut
    return v if isinstance(v, type(defaut)) else defaut


def jours_restants(date_iso, aujourdhui=None):
    """Jours entre aujourd'hui et la fête ; None si la date manque ou est illisible."""
    aujourdhui = aujourdhui or datetime.date.today()
    try:
        fete = datetime.date.fromisoformat((date_iso or "")[:10])
    except ValueError:
        return None
    return (fete - aujourdhui).days


def _iso_utc(moment):
    """La date d'une réponse, TOUJOURS avec son fuseau.

    Défaut trouvé à l'écran le 2026-11-09 : SQLite rend les dates sans fuseau
    (« 2026-11-09T17:02:00 »), et le navigateur lit une date sans fuseau comme
    une heure LOCALE. À Montréal, une réponse arrivée il y a 12 minutes
    s'affichait « dans 5 heures ». PostgreSQL (la production) garde le fuseau,
    mais la règle ne doit pas dépendre de la base : on enregistre en UTC, on
    le dit en UTC.
    """
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=datetime.timezone.utc)
    return moment.isoformat()


def _nom(inv):
    return " ".join(p for p in (inv.prenom, inv.nom) if p).strip() or inv.code


def _mot(inv):
    """Le mot laissé avec la réponse.

    Celui qui ne vient pas laisse une bénédiction (benedictions.py) ; si les
    mariés l'ont masquée, elle ne remonte pas ici non plus : le tableau de
    bord ne doit pas ressortir ce qu'on a choisi de cacher.
    """
    if inv.rsvp_reponse == "absent" and inv.benediction and not inv.benediction_masquee:
        return inv.benediction
    return inv.rsvp_message or ""


def _traiteur(questions, presents):
    """Les comptes pour le traiteur, question par question.

    On compte des INVITATIONS (une réponse par lien envoyé), pas des
    couverts : un invité répond une fois pour son foyer. Le libellé du front
    le dit (« réponses »), pour que le traiteur ne prenne pas 142 réponses
    pour 142 assiettes.
    """
    import reponse_invite
    menu = reponse_invite.question_menu([q for q in questions if isinstance(q, dict)])
    resultat = []
    for q in questions:
        if not isinstance(q, dict) or not q.get("id") or not (q.get("label") or "").strip():
            continue
        reponses = [(_json(i.rsvp_extra, {}).get(q["id"]) or "").strip() for i in presents]
        # Refonte, phase 4 : la question « menu » se répond PAR PERSONNE
        # (reponse_invite.py, `_menus`). Pour elle on compte donc des
        # assiettes ; une réponse d'avant la refonte compte pour une.
        if menu is not None and q.get("id") == menu.get("id"):
            reponses = []
            for i in presents:
                menus = _json(i.rsvp_extra, {}).get("_menus")
                if isinstance(menus, list) and any(menus):
                    reponses += [str(m).strip() for m in menus]
                else:
                    reponses.append((_json(i.rsvp_extra, {}).get(q["id"]) or "").strip())
        if q.get("type") == "choix":
            options = [o for o in (q.get("options") or []) if isinstance(o, str) and o.strip()]
            comptes = [{"option": o, "n": sum(1 for r in reponses if r == o)} for o in options]
            # Une réponse qui ne correspond plus à aucune option (l'organisateur
            # a renommé « Poulet » en « Poulet yassa » après coup) ne disparaît
            # pas en silence : elle est comptée à part.
            autres = sum(1 for r in reponses if r and r not in options)
            resultat.append({"id": q["id"], "question": q["label"], "type": "choix",
                             "options": comptes, "autres": autres})
        else:
            resultat.append({"id": q["id"], "question": q["label"], "type": "texte",
                             "n": sum(1 for r in reponses if r)})
    return resultat


def resume(ev, invites, nb_tables=0, cles_porte_actives=0, aujourdhui=None, messages_du_jour=()):
    """Tout le tableau de bord, en une structure sérialisable.

    `messages_du_jour` (lot 6·d) : les messages dont le rappel est arrivé et
    qui n'ont pas tout envoyé (messages_fete.du_jour) — Convivio n'envoie rien
    tout seul, il dit à l'organisateur que c'est le jour.
    """
    presents = [i for i in invites if i.rsvp_reponse == "present"]
    absents = [i for i in invites if i.rsvp_reponse == "absent"]
    sans_reponse = [i for i in invites if i.rsvp_reponse not in ("present", "absent")]

    places = sum(1 + (i.rsvp_nb or 0) for i in presents)
    a_placer = sum(1 + (i.rsvp_nb or 0) for i in presents if not i.table_id)
    # Sans téléphone, la carte ne part pas par WhatsApp ni SMS ; un invité qui
    # a déjà décliné n'a plus besoin d'être joint.
    sans_contact = [i for i in invites if not (i.telephone or "").strip() and i.rsvp_reponse != "absent"]
    relancables = [i for i in sans_reponse if (i.telephone or "").strip()]
    cartes_faites = any(i.statut and i.statut != "en_attente" for i in invites)

    a_faire = [{"cle": "message", "n": m["destinataires"] - m["envoyes"], "titre": m["titre"]}
               for m in messages_du_jour]
    if invites and not cartes_faites:
        a_faire.append({"cle": "cartes", "n": len(invites)})
    if a_placer:
        a_faire.append({"cle": "placer", "n": a_placer, "sur": places, "tables": nb_tables})
    if sans_contact:
        a_faire.append({"cle": "sans_contact", "n": len(sans_contact)})
    if relancables:
        a_faire.append({"cle": "relancer", "n": len(relancables)})
    if invites and not cles_porte_actives:
        a_faire.append({"cle": "porte", "n": 0})

    recents = sorted((i for i in invites if i.rsvp_le and i.rsvp_reponse),
                     key=lambda i: i.rsvp_le, reverse=True)[:NB_EN_DIRECT]
    en_direct = [{
        "nom": _nom(i), "reponse": i.rsvp_reponse, "nb": i.rsvp_nb or 0,
        "mot": _mot(i)[:280], "le": _iso_utc(i.rsvp_le),
    } for i in recents]

    return {
        "jours_restants": jours_restants(ev.date_ceremonie, aujourdhui),
        "date_limite": getattr(ev, "date_limite_reponse", "") or "",
        "jours_avant_limite": jours_restants(getattr(ev, "date_limite_reponse", ""), aujourdhui),
        "reponses": {
            "total": len(invites),
            "acceptees": len(presents),
            "sans_reponse": len(sans_reponse),
            "declinees": len(absents),
            "places_confirmees": places,
            "declinees_avec_mot": sum(1 for i in absents if _mot(i).strip()),
        },
        "a_faire": a_faire,
        "en_direct": en_direct,
        "traiteur": _traiteur(_json(ev.questions_rsvp, []), presents),
        # Les allergies déclarées AVEC accord (seules gardées) : le traiteur
        # doit savoir combien de foyers en signalent.
        "allergies": sum(1 for i in presents if (getattr(i, "allergies", "") or "").strip()),
        "donnees_purgees": bool(ev.purge_invites_le),
    }
