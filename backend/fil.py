"""Le fil de la fête (refonte, phase 7·a ; ADR-007).

Ce qui le garde :
- il n'est JAMAIS public : on y entre par le lien personnel de l'invité
  (« <fête>-<code> »), et ses photos ne se servent que par ce lien ou par
  la session des hôtes (REFONTE.md) ;
- une publication d'invité attend la validation des hôtes, sauf si la fête
  ne la demande pas (`fil_validation`) ou si les hôtes ont fait confiance
  à cet invité ;
- le signalant reste anonyme pour les hôtes ; signaler deux fois ne compte
  qu'une ;
- aucun message privé entre invités.
"""
import io
import uuid
from datetime import datetime, timezone

from sqlalchemy import func, select

from models import Evenement, Invite, Media, ProfilFil, Publication, ReactionFil, SignalementFil

MAX_PHOTOS = 10
MAX_TEXTE = 2000
MAX_COMMENTAIRE = 500
IDENTIFICATIONS = ("oui", "demander", "jamais")
MOTIFS = ("inapproprie", "moi_sans_accord", "indesirable", "autre")


class FilErreur(ValueError):
    def __init__(self, message, statut=400):
        super().__init__(message)
        self.statut = statut


def _maintenant():
    return datetime.now(timezone.utc)


def _iso(moment):
    """En ISO avec le fuseau : SQLite rend des dates sans fuseau, que le
    navigateur lirait comme de l'heure LOCALE (« dans 5 heures », vu le
    2026-11-11). Nos dates sont toutes enregistrées en UTC."""
    if not moment:
        return None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.isoformat()


def invite_par_jeton(s, jeton):
    """Le jeton est « <id de la fête>-<code> » (le même que /i/:jeton)."""
    from urllib.parse import unquote
    jeton = str(jeton or "")
    i = jeton.find("-")
    if i < 1:
        return None, None
    eid, brut = jeton[:i], unquote(jeton[i + 1:])
    ev = s.get(Evenement, eid)
    if not ev or not brut:
        return None, None
    # Le même contrôle que la page de l'invité (audit de sécurité H1).
    import liens_invite
    code, raison = liens_invite.verifier(ev, brut)
    if raison:
        return None, None
    inv = s.scalar(select(Invite).where(Invite.evenement_id == eid, Invite.code == code))
    return (ev, inv) if inv else (None, None)


def profil(s, ev, inv, creer=True):
    p = s.scalar(select(ProfilFil).where(ProfilFil.invite_id == inv.id))
    if not p and creer:
        p = ProfilFil(evenement_id=ev.id, invite_id=inv.id,
                      nom_affiche=(f"{inv.prenom} {inv.nom}".strip() or inv.nom)[:80],
                      langue=inv.langue or "")
        s.add(p)
        s.flush()
    return p


def modifier_profil(p, data):
    if "nom_affiche" in data:
        nom = str(data["nom_affiche"] or "").strip()[:80]
        if not nom:
            raise FilErreur("Votre nom ne peut pas être vide.")
        p.nom_affiche = nom
    if "identification" in data:
        if data["identification"] not in IDENTIFICATIONS:
            raise FilErreur("Choix d'identification inconnu.")
        p.identification = data["identification"]
    if "langue" in data:
        p.langue = str(data["langue"] or "")[:5]
    if "dans_liste" in data:
        p.dans_liste = bool(data["dans_liste"])
    if "lien_hotes" in data:
        p.lien_hotes = str(data["lien_hotes"] or "").strip()[:80]
    if "ville" in data:
        p.ville = str(data["ville"] or "").strip()[:80]
    if "accueilli" in data:
        p.accueilli = bool(data["accueilli"])


def vue_profil(p):
    return {"nom_affiche": p.nom_affiche, "identification": p.identification, "langue": p.langue,
            "dans_liste": bool(p.dans_liste), "lien_hotes": p.lien_hotes or "", "ville": p.ville or "",
            "accueilli": bool(p.accueilli)}


def qui_vient(s, ev, inv):
    """« Qui vient » : ceux qui l'ont accepté (dans_liste) et ne se sont pas
    désistés. Ni contact, ni réponse détaillée, ni table (la table ne se
    dévoile qu'au jour J, pass_vivant.py) ; seulement « à votre table »."""
    # La liste peut être cachée par les hôtes (mode surprise, surprise.py) :
    # chacun ne voit alors que lui-même.
    if getattr(ev, "qui_vient_visible", True) is False:
        p = s.scalar(select(ProfilFil).where(ProfilFil.evenement_id == ev.id, ProfilFil.invite_id == inv.id))
        return [{"id": p.id, "nom": p.nom_affiche, "lien_hotes": p.lien_hotes or "", "ville": p.ville or "",
                 "ma_table": False, "moi": True}] if p and p.dans_liste else []
    # « À votre table » dirait la table avant le jour J : seulement après.
    import pass_vivant
    devoilee = pass_vivant.place_devoilee(ev.date_ceremonie, ev.fuseau)
    profils = s.scalars(select(ProfilFil).where(ProfilFil.evenement_id == ev.id, ProfilFil.dans_liste.is_(True))).all()
    invs = {i.id: i for i in s.scalars(select(Invite).where(Invite.id.in_([p.invite_id for p in profils]))).all()} if profils else {}
    sortie = []
    for p in profils:
        i = invs.get(p.invite_id)
        if not i or i.rsvp_reponse == "absent":
            continue
        sortie.append({"id": p.id, "nom": p.nom_affiche, "lien_hotes": p.lien_hotes or "", "ville": p.ville or "",
                       "ma_table": bool(devoilee and inv.table_id and i.table_id == inv.table_id), "moi": i.id == inv.id})
    return sorted(sortie, key=lambda x: x["nom"].lower())


def _devoilee(ev):
    import pass_vivant
    return pass_vivant.place_devoilee(ev.date_ceremonie, ev.fuseau)


def profil_public(s, ev, inv, profil_id):
    p = s.get(ProfilFil, profil_id)
    if not p or p.evenement_id != ev.id or (not p.dans_liste and p.invite_id != inv.id):
        return None
    if getattr(ev, "qui_vient_visible", True) is False and p.invite_id != inv.id:
        return None
    i = s.get(Invite, p.invite_id)
    pubs = s.scalars(select(Publication).where(Publication.evenement_id == ev.id, Publication.invite_id == p.invite_id,
                                               Publication.etat == "publiee").order_by(Publication.cree_le.desc())).all()
    photos = [m.id for pub in pubs for m in s.scalars(select(Media).where(Media.publication_id == pub.id)).all()]
    return {"id": p.id, "nom": p.nom_affiche, "lien_hotes": p.lien_hotes or "", "ville": p.ville or "",
            "ma_table": bool(_devoilee(ev) and inv.table_id and i and i.table_id == inv.table_id), "publications": len(pubs), "photos": photos}


def quitter(s, ev, inv, stockage):
    """« Quitter le fil et effacer mes publications » : ses publications et
    leurs photos (fichiers compris), ses commentaires et « j'aime », ses
    messages de salon, son profil. Ce que les AUTRES ont publié reste."""
    from models import MessageSalon
    pubs = s.scalars(select(Publication).where(Publication.evenement_id == ev.id, Publication.invite_id == inv.id)).all()
    for pub in pubs:
        for m in s.scalars(select(Media).where(Media.publication_id == pub.id)).all():
            try:
                stockage.delete_prefix(f"{ev.id}/fil/{m.nom_fichier}")
            except Exception:
                pass
            s.delete(m)
        s.query(ReactionFil).filter(ReactionFil.publication_id == pub.id).delete(synchronize_session=False)
        s.query(SignalementFil).filter(SignalementFil.publication_id == pub.id).delete(synchronize_session=False)
        s.delete(pub)
    s.query(ReactionFil).filter(ReactionFil.invite_id == inv.id).delete(synchronize_session=False)
    from models import ReactionSalon, SignalementSalon
    s.query(ReactionSalon).filter(ReactionSalon.invite_id == inv.id).delete(synchronize_session=False)
    s.query(SignalementSalon).filter(SignalementSalon.invite_id == inv.id).delete(synchronize_session=False)
    siens = select(MessageSalon.id).where(MessageSalon.evenement_id == ev.id, MessageSalon.invite_id == inv.id)
    s.query(ReactionSalon).filter(ReactionSalon.message_id.in_(siens)).delete(synchronize_session=False)
    s.query(SignalementSalon).filter(SignalementSalon.message_id.in_(siens)).delete(synchronize_session=False)
    s.query(MessageSalon).filter(MessageSalon.evenement_id == ev.id, MessageSalon.invite_id == inv.id).delete(synchronize_session=False)
    s.query(ProfilFil).filter(ProfilFil.invite_id == inv.id).delete(synchronize_session=False)
    return len(pubs)


def _noms(s, ev):
    return {p.invite_id: p.nom_affiche for p in s.scalars(select(ProfilFil).where(ProfilFil.evenement_id == ev.id)).all()}


def vue(s, ev, pub, moi_id=None, noms=None, hotes_nom=""):
    """Une publication telle qu'on la montre (invité ou hôtes)."""
    noms = noms if noms is not None else _noms(s, ev)
    reacs = s.scalars(select(ReactionFil).where(ReactionFil.publication_id == pub.id, ReactionFil.retire.is_(False))).all()
    medias = s.scalars(select(Media).where(Media.publication_id == pub.id).order_by(Media.cree_le)).all()
    return {
        "id": pub.id, "type": pub.type, "texte": pub.texte, "etat": pub.etat, "epinglee": bool(pub.epinglee),
        "auteur": hotes_nom if pub.par_hotes else noms.get(pub.invite_id, ""),
        "par_hotes": bool(pub.par_hotes), "de_moi": bool(moi_id and pub.invite_id == moi_id),
        "cree_le": _iso(pub.cree_le),
        "photos": [{"id": m.id, "largeur": m.largeur or 0, "hauteur": m.hauteur or 0} for m in medias],
        # Six réactions (ADR-013) ; « aime » reste le TOTAL des réactions et
        # « aime_par_moi » dit si l'on a réagi, pour les écrans d'avant.
        "aime": sum(1 for r in reacs if r.type == "aime"),
        "aime_par_moi": any(r.type == "aime" and r.invite_id == moi_id for r in reacs) if moi_id else False,
        "reactions": compter_reactions(r.reaction or "coeur" for r in reacs if r.type == "aime"),
        "ma_reaction": next(((r.reaction or "coeur") for r in reacs if r.type == "aime" and moi_id and r.invite_id == moi_id), None),
        "commentaires": sum(1 for r in reacs if r.type == "commentaire"),
    }


def lister(s, ev, inv, avant=None, limite=20):
    """Le fil d'un invité : les publications publiées, plus les SIENNES en
    attente (il voit ce qu'il a envoyé). Épinglées d'abord."""
    q = select(Publication).where(Publication.evenement_id == ev.id,
                                  (Publication.etat == "publiee") | ((Publication.etat == "attente") & (Publication.invite_id == inv.id)))
    if avant:
        q = q.where(Publication.cree_le < avant)
    pubs = s.scalars(q.order_by(Publication.epinglee.desc(), Publication.cree_le.desc()).limit(limite)).all()
    noms = _noms(s, ev)
    hotes = _nom_hotes(ev)
    return [vue(s, ev, p, inv.id, noms, hotes) for p in pubs]


def _nom_hotes(ev):
    if ev.nom_marie and ev.nom_mariee:
        return f"{ev.nom_marie} & {ev.nom_mariee}"
    return ev.titre or ""


def publier(s, ev, inv, texte, fichiers, stockage, ouvrir_image):
    """Crée une publication (et ses photos). `fichiers` : flux d'images ;
    `ouvrir_image(flux)` → image PIL sûre (images_sures)."""
    texte = str(texte or "").strip()[:MAX_TEXTE]
    fichiers = [f for f in (fichiers or []) if f]
    if not texte and not fichiers:
        raise FilErreur("Écrivez un mot ou ajoutez une photo.")
    if len(fichiers) > MAX_PHOTOS:
        raise FilErreur(f"Au plus {MAX_PHOTOS} photos à la fois.")
    if fichiers and ev.galerie_active is False:
        raise FilErreur("Les photos sont fermées pour cette fête.", 403)
    p = profil(s, ev, inv)
    if p.suspendu:
        raise FilErreur("L'équipe Convivio a suspendu vos publications dans ce fil.", 403)
    direct = (ev.fil_validation is False) or bool(p.confiance)
    pub = Publication(evenement_id=ev.id, invite_id=inv.id, type="photos" if fichiers else "message",
                      texte=texte, etat="publiee" if direct else "attente",
                      decide_le=_maintenant() if direct else None)
    s.add(pub)
    s.flush()
    for f in fichiers:
        try:
            img = ouvrir_image(f).convert("RGB")
        except Exception:
            raise FilErreur("Une des images n'a pas pu être lue. Formats acceptés : JPG ou PNG.")
        img.thumbnail((1600, 1600))
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=85)
        nom = f"{uuid.uuid4().hex}.jpg"
        stockage.save(f"{ev.id}/fil/{nom}", buf.getvalue(), "image/jpeg")
        s.add(Media(evenement_id=ev.id, nom_fichier=nom, auteur_nom=p.nom_affiche, statut="fil",
                    largeur=img.width, hauteur=img.height, publication_id=pub.id))
    return pub


def annoncer(s, ev, texte):
    """Une annonce des hôtes : publiée et épinglée d'emblée (« Le dîner est
    servi à 20 h »). Une seule épinglée à la fois : la nouvelle remplace."""
    texte = str(texte or "").strip()[:MAX_TEXTE]
    if not texte:
        raise FilErreur("L'annonce est vide.")
    for ancienne in s.scalars(select(Publication).where(Publication.evenement_id == ev.id, Publication.epinglee.is_(True))).all():
        ancienne.epinglee = False
    pub = Publication(evenement_id=ev.id, par_hotes=True, type="annonce", texte=texte, etat="publiee",
                      epinglee=True, decide_le=_maintenant())
    s.add(pub)
    s.flush()
    return pub


def mur(s, ev, n_photos=7):
    """Le mur de la salle (maquette Mur-salle) : les dernières photos
    PUBLIÉES (jamais une en attente ni retirée) et le dernier mot publié."""
    pubs = s.scalars(select(Publication).where(Publication.evenement_id == ev.id, Publication.etat == "publiee")
                     .order_by(Publication.cree_le.desc()).limit(200)).all()
    photos, dernier = [], None
    for pub in pubs:
        if pub.texte and pub.type != "annonce" and dernier is None:
            dernier = {"texte": pub.texte[:280], "auteur": vue(s, ev, pub)["auteur"]}
        for m in s.scalars(select(Media).where(Media.publication_id == pub.id).order_by(Media.cree_le)).all():
            if len(photos) < n_photos:
                photos.append({"id": m.id, "largeur": m.largeur or 0, "hauteur": m.hauteur or 0})
    total = s.scalar(select(func.count()).select_from(Media).join(Publication, Publication.id == Media.publication_id)
                     .where(Publication.evenement_id == ev.id, Publication.etat == "publiee")) or 0
    return {"photos": photos, "dernier_mot": dernier, "nb_photos": total}


def visible_pour(pub, inv):
    return pub.etat == "publiee" or (pub.etat == "attente" and inv is not None and pub.invite_id == inv.id)


def publication(s, ev, pid):
    pub = s.get(Publication, pid)
    return pub if pub and pub.evenement_id == ev.id else None


# Les six réactions (ADR-013, décidé avec Christian le 2026-11-24) : sans
# « + » — six choix suffisent à une fête, et on évite des réactions déplacées.
# L'ordre est celui de la barre.
REACTIONS = ("pouce", "coeur", "rire", "wow", "triste", "priere")


def compter_reactions(codes):
    n = {}
    for c in codes:
        n[c] = n.get(c, 0) + 1
    return {c: n[c] for c in REACTIONS if c in n}


def basculer_aime(s, pub, inv):
    """Le cœur sous la publication : une réaction existe → elle part ; sinon ❤️."""
    r = s.scalar(select(ReactionFil).where(ReactionFil.publication_id == pub.id, ReactionFil.invite_id == inv.id,
                                           ReactionFil.type == "aime"))
    if r:
        s.delete(r)
        return False
    s.add(ReactionFil(publication_id=pub.id, invite_id=inv.id, type="aime", reaction="coeur"))
    return True


def reagir(s, pub, inv, reaction):
    """UNE réaction par personne (ADR-013) : la même → elle part ; une autre
    → elle remplace ; None → elle part."""
    if reaction is not None and reaction not in REACTIONS:
        raise FilErreur("Réaction inconnue.")
    r = s.scalar(select(ReactionFil).where(ReactionFil.publication_id == pub.id, ReactionFil.invite_id == inv.id,
                                           ReactionFil.type == "aime"))
    if r and (reaction is None or (r.reaction or "coeur") == reaction):
        s.delete(r)
        return None
    if reaction is None:
        return None
    if r is None:
        r = ReactionFil(publication_id=pub.id, invite_id=inv.id, type="aime")
        s.add(r)
    r.reaction = reaction
    return reaction


def commenter(s, pub, inv, texte, par_hotes=False):
    if not par_hotes:
        p = s.scalar(select(ProfilFil).where(ProfilFil.invite_id == inv.id))
        if p and p.suspendu:
            raise FilErreur("L'équipe Convivio a suspendu vos publications dans ce fil.", 403)
    texte = str(texte or "").strip()[:MAX_COMMENTAIRE]
    if not texte:
        raise FilErreur("Le commentaire est vide.")
    r = ReactionFil(publication_id=pub.id, invite_id=None if par_hotes else inv.id, par_hotes=par_hotes,
                    type="commentaire", texte=texte)
    s.add(r)
    return r


def commentaires(s, ev, pub):
    noms = _noms(s, ev)
    hotes = _nom_hotes(ev)
    return [{"id": r.id, "auteur": hotes if r.par_hotes else noms.get(r.invite_id, ""), "texte": r.texte,
             "cree_le": _iso(r.cree_le), "invite_id": r.invite_id}
            for r in s.scalars(select(ReactionFil).where(ReactionFil.publication_id == pub.id, ReactionFil.type == "commentaire",
                                                         ReactionFil.retire.is_(False)).order_by(ReactionFil.cree_le)).all()]


def signaler(s, pub, inv, motif):
    if motif not in MOTIFS:
        raise FilErreur("Motif inconnu.")
    if pub.invite_id == inv.id:
        raise FilErreur("Vous ne pouvez pas signaler votre propre publication.")
    deja = s.scalar(select(SignalementFil).where(SignalementFil.publication_id == pub.id, SignalementFil.invite_id == inv.id))
    if not deja:
        s.add(SignalementFil(publication_id=pub.id, invite_id=inv.id, motif=motif))
    # True si c'est un NOUVEAU signalement : l'organisateur en est prévenu
    # (ADR-011) ; un invité qui insiste ne le fait pas vibrer deux fois.
    return not deja


def moderation(s, ev):
    """Ce que les hôtes ont à décider : les publications en attente et
    celles qui sont signalées (sans dire qui les a signalées)."""
    noms = _noms(s, ev)
    hotes = _nom_hotes(ev)
    attente = s.scalars(select(Publication).where(Publication.evenement_id == ev.id, Publication.etat == "attente")
                        .order_by(Publication.cree_le)).all()
    lignes = s.execute(select(SignalementFil.publication_id, func.count(), func.min(SignalementFil.motif))
                       .join(Publication, Publication.id == SignalementFil.publication_id)
                       .where(Publication.evenement_id == ev.id, Publication.etat == "publiee", SignalementFil.decision == "")
                       .group_by(SignalementFil.publication_id)).all()
    signalees = []
    for pid, n, motif in lignes:
        pub = s.get(Publication, pid)
        signalees.append({**vue(s, ev, pub, None, noms, hotes), "signalements": n, "motif": motif,
                          "aide_demandee": bool(pub.aide_demandee_le and not pub.aide_decidee_le)})
    return {"attente": [vue(s, ev, p, None, noms, hotes) for p in attente], "signalees": signalees,
            "fil_validation": ev.fil_validation is not False}


def decider(s, ev, pub, decision, confiance=False):
    """publier | retirer | garder (un signalement écarté)."""
    if decision not in ("publier", "retirer", "garder"):
        raise FilErreur("Décision inconnue.")
    maintenant = _maintenant()
    if decision == "publier":
        pub.etat = "publiee"
        if confiance and pub.invite_id:
            inv = s.get(Invite, pub.invite_id)
            if inv:
                profil(s, ev, inv).confiance = True
    elif decision == "retirer":
        pub.etat = "retiree"
    pub.decide_le = maintenant
    for sig in s.scalars(select(SignalementFil).where(SignalementFil.publication_id == pub.id, SignalementFil.decision == "")).all():
        sig.decision = "retire" if decision == "retirer" else "garde"
        sig.decide_le = maintenant


def media_visible(s, ev, media_id, inv=None, hotes=False):
    """Une photo du fil, si celui qui la demande a le droit de la voir."""
    m = s.get(Media, media_id)
    if not m or m.evenement_id != ev.id or not m.publication_id or m.statut != "fil":
        return None
    pub = s.get(Publication, m.publication_id)
    if not pub:
        return None
    if hotes or visible_pour(pub, inv):
        return m
    return None


def purger(s, evenement_id):
    """Avec les invités (purge à 6 mois) : leurs publications, réactions,
    signalements et profils. Effacés à la main : un delete en masse ne
    déclenche pas les cascades sous SQLite. Les fichiers des photos du fil
    (<fête>/fil/) partent au même moment : la purge des invités efface tous
    les fichiers de la fête sauf la galerie (purge_rgpd._purger_stockage_invites)."""
    ids = select(Publication.id).where(Publication.evenement_id == evenement_id)
    s.query(ReactionFil).filter(ReactionFil.publication_id.in_(ids)).delete(synchronize_session=False)
    s.query(SignalementFil).filter(SignalementFil.publication_id.in_(ids)).delete(synchronize_session=False)
    s.query(Media).filter(Media.publication_id.in_(ids)).update({Media.publication_id: None}, synchronize_session=False)
    s.query(Publication).filter(Publication.evenement_id == evenement_id).delete(synchronize_session=False)
    s.query(ProfilFil).filter(ProfilFil.evenement_id == evenement_id).delete(synchronize_session=False)
