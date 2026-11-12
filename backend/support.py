"""Le support (refonte, phase 10·c ; maquette Admin-support).

Retrouver un compte ou une fête, voir ce qu'il faut pour aider, et deux
gestes sûrs :
- renvoyer un lien de connexion (le même courriel que /api/auth/lien,
  liens_connexion.envoyer) — jamais à un compte suspendu ou banni ;
- déconnecter tous les appareils (jeton_version + 1 : chaque jeton déjà
  émis est refusé, security.generer_jeton).
Les deux sont journalisés, le compte concerné d'un côté, l'admin comme
acteur de l'autre.

Ce que le support ne fait PAS : rembourser. Aucun remboursement n'existe dans
le code (payments.py crée et vérifie des paiements, chez deux fournisseurs) ;
un remboursement déplace de l'argent réel — registre A. L'écran montre les
paiements et leur référence chez le fournisseur ; le remboursement se fait
dans le tableau de bord du fournisseur tant que Christian n'a pas décidé
d'un geste dans Convivio (ADR-007, 10·c).
"""
from datetime import timezone

from sqlalchemy import func, or_, select

from models import Artisan, Compte, EntreeJournal, Evenement, Invite, Paiement

LIMITE = 20


def _iso(m):
    if not m:
        return None
    return (m if m.tzinfo else m.replace(tzinfo=timezone.utc)).isoformat()


def _titre(ev):
    if ev.nom_marie and ev.nom_mariee:
        return f"{ev.nom_marie} & {ev.nom_mariee}"
    return ev.titre or ""


def _ligne_compte(c, fetes):
    # `nom` porte souvent déjà le nom complet (« Awa Koné ») : y recoller le
    # prénom donnait « Awa Awa Koné » (vu dans Chrome le 2026-11-12).
    nom = c.nom if c.nom and (not c.prenom or c.prenom.lower() in c.nom.lower()) else " ".join(x for x in (c.prenom, c.nom) if x)
    return {"id": c.id, "email": c.email, "nom": (nom or "").strip(),
            "statut": c.statut or "actif", "role": c.role or "client", "cree_le": _iso(c.cree_le),
            "fetes": fetes}


def chercher(s, q):
    """Par courriel, nom, prénom du compte ; par nom ou identifiant de fête ;
    par code d'invitation (le code seul, ou le lien entier `<fête>-<code>`
    qu'un invité recopie). Au moins 2 caractères : sinon tout le monde
    sortirait."""
    q = (q or "").strip().lower()
    if len(q) < 2:
        return []
    motif = f"%{q}%"
    comptes = {c.id: c for c in s.scalars(select(Compte).where(or_(
        func.lower(Compte.email).like(motif), func.lower(Compte.nom).like(motif),
        func.lower(Compte.prenom).like(motif))).limit(LIMITE)).all()}
    for ev in s.scalars(select(Evenement).where(or_(
            Evenement.id == q, func.lower(Evenement.titre).like(motif),
            func.lower(Evenement.nom_marie).like(motif), func.lower(Evenement.nom_mariee).like(motif))).limit(LIMITE)).all():
        if ev.compte_id not in comptes:
            c = s.get(Compte, ev.compte_id)
            if c:
                comptes[c.id] = c
    code = q.rsplit("-", 1)[-1] if "-" in q else q
    req = select(Invite.evenement_id).where(func.lower(Invite.code) == code)
    if "-" in q:
        req = req.where(Invite.evenement_id == q.rsplit("-", 1)[0])
    for ev_id in s.scalars(req.limit(LIMITE)).all():
        ev = s.get(Evenement, ev_id)
        if ev and ev.compte_id not in comptes:
            c = s.get(Compte, ev.compte_id)
            if c:
                comptes[c.id] = c
    sortie = []
    for c in list(comptes.values())[:LIMITE]:
        fetes = [{"id": e.id, "titre": _titre(e), "date": e.date_ceremonie}
                 for e in s.scalars(select(Evenement).where(Evenement.compte_id == c.id)).all()]
        sortie.append(_ligne_compte(c, fetes))
    return sortie


def fiche(s, compte_id, journal_limite=30):
    import journal
    c = s.get(Compte, compte_id or "")
    if not c:
        return None
    evs = s.scalars(select(Evenement).where(Evenement.compte_id == c.id)).all()
    fetes = []
    for e in evs:
        n = s.scalar(select(func.count()).select_from(Invite).where(Invite.evenement_id == e.id)) or 0
        oui = s.scalar(select(func.count()).select_from(Invite).where(
            Invite.evenement_id == e.id, Invite.rsvp_reponse == "present")) or 0
        fetes.append({"id": e.id, "titre": _titre(e), "date": e.date_ceremonie, "ville": e.ville,
                      "invites": n, "confirmes": oui})
    titres = {e.id: _titre(e) for e in evs}
    paiements = [dict(p.to_dict(), cree_le=_iso(p.cree_le), fete=titres.get(p.evenement_id, ""))
                 for p in s.scalars(select(Paiement).where(Paiement.evenement_id.in_(list(titres) or [""]))
                                    .order_by(Paiement.cree_le.desc())).all()]
    lignes = s.scalars(select(EntreeJournal).where(EntreeJournal.compte_id == c.id)
                       .order_by(EntreeJournal.quand.desc()).limit(journal_limite)).all()
    derniere = s.scalar(select(func.max(EntreeJournal.quand)).where(
        EntreeJournal.compte_id == c.id, EntreeJournal.action == "connexion"))
    d = _ligne_compte(c, fetes)
    d.update({
        "langue": c.langue or "fr", "statut_motif": c.statut_motif or "",
        "abonnement_actif": bool(c.abonnement_actif), "derniere_connexion": _iso(derniere),
        "paiements": paiements,
        # Un compte d'artisan n'a souvent aucune fête : le support doit voir sa fiche.
        "artisan": next(({"nom": a.nom, "etat": a.etat, "slug": a.slug} for a in
                         s.scalars(select(Artisan).where(Artisan.compte_id == c.id)).all()), None),
        "journal": [{"quand": _iso(l.quand), "action": l.action, "libelle": journal.ACTIONS.get(l.action, l.action),
                     "appareil": l.appareil, "par_equipe": bool(l.acteur_id and l.acteur_id != c.id)} for l in lignes],
    })
    return d


class SupportRefuse(ValueError):
    pass


def renvoyer_lien(s, compte):
    import liens_connexion
    if (compte.statut or "actif") != "actif":
        raise SupportRefuse("Ce compte est suspendu ou banni : aucun lien de connexion.")
    return liens_connexion.envoyer(s, compte)


def deconnecter(s, compte):
    compte.jeton_version = (compte.jeton_version or 0) + 1
