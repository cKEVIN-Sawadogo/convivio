"""
QUI PRÉVENIR, DE QUOI, ET LES BOUTONS DE LA NOTIFICATION (ADR-011, 2026-11-24).

Le besoin (Christian) : pendant la fête, l'organisateur n'est pas sur son
portail. Une photo déposée par un invité attend pourtant qu'il la valide.
Il doit être prévenu sur son téléphone, à chaque fois, et pouvoir décider
depuis la notification ; il est prévenu aussi de chaque réponse (oui, non),
de chaque contribution et de chaque publication signalée par un invité.

Décision : une notification PAR événement, sans regroupement (choix de
Christian, 2026-11-24). Chacune porte une étiquette (`tag`) unique : le
téléphone les garde toutes au lieu de remplacer la précédente.

Destinataires : le créateur de la fête et ses co-organisateurs qui ont
accepté — tous leurs appareils abonnés.

Les boutons « Accepter / Retirer » : le service worker du téléphone n'a pas
la session de l'organisateur. La notification porte donc un JETON D'ACTION
signé, propre à un compte, une fête et ces photos-là, valable 72 heures. Il
ne voyage que chiffré, vers les seuls appareils abonnés de ce compte
(push_web.chiffrer). À l'usage, le serveur revérifie que ce compte a TOUJOURS
accès à la fête (un co-organisateur retiré ne décide plus rien).

Rien ici ne bloque ni ne fait échouer la requête qui prévient : l'envoi part
dans un fil à part, et toute erreur est journalisée puis oubliée.
"""
import logging
import threading

from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from sqlalchemy import select

import config

log = logging.getLogger(__name__)

_SEL_ACTION = "convivio-push-action"
DUREE_ACTION = 72 * 3600
MAX_APPAREILS = 10


def actif():
    return bool(config.VAPID_CLE_PRIVEE)


def cle_publique():
    import push_web
    return push_web.cle_publique_b64(push_web.cle_privee(config.VAPID_CLE_PRIVEE)) if actif() else None


# --- Abonnements -----------------------------------------------------------

def abonner(s, compte, endpoint, p256dh, auth):
    """Garde (ou reprend) l'abonnement de cet appareil pour ce compte.
    Lève ValueError si l'abonnement n'est pas utilisable."""
    import push_web
    from models import AbonnementPush
    endpoint = str(endpoint or "").strip()
    if len(endpoint) > 2000 or not push_web.adresse_valide(endpoint):
        raise ValueError("Ce navigateur n'utilise pas un service de notification reconnu.")
    # Les clés doivent pouvoir chiffrer : sinon chaque envoi échouerait.
    push_web.chiffrer(b"essai", p256dh, auth)
    a = s.scalar(select(AbonnementPush).where(AbonnementPush.endpoint == endpoint))
    if a is None:
        a = AbonnementPush(endpoint=endpoint)
        s.add(a)
    # Le même appareil, un autre compte connecté : l'appareil suit le compte.
    a.compte_id, a.p256dh, a.auth = compte.id, str(p256dh), str(auth)
    s.flush()
    anciens = s.scalars(select(AbonnementPush).where(AbonnementPush.compte_id == compte.id)
                        .order_by(AbonnementPush.cree_le.desc())).all()[MAX_APPAREILS:]
    for x in anciens:
        s.delete(x)
    return a


def desabonner(s, compte, endpoint):
    from models import AbonnementPush
    a = s.scalar(select(AbonnementPush).where(AbonnementPush.endpoint == str(endpoint or ""),
                                              AbonnementPush.compte_id == compte.id))
    if a:
        s.delete(a)
    return a is not None


# --- Le jeton des boutons ---------------------------------------------------

def _serieur():
    return URLSafeTimedSerializer(config.SECRET_KEY, salt=_SEL_ACTION)


def jeton_action(ev_id, compte_id, cible, ids):
    """cible : « photo » (souvenirs) ou « pub » (publication du fil)."""
    return _serieur().dumps({"e": ev_id, "c": compte_id, "k": cible, "i": list(ids)})


def lire_jeton_action(jeton):
    try:
        d = _serieur().loads(str(jeton or ""), max_age=DUREE_ACTION)
    except (BadSignature, SignatureExpired):
        return None
    if not isinstance(d, dict) or d.get("k") not in ("photo", "pub") or not isinstance(d.get("i"), list):
        return None
    return d


def agir(s, jeton, decision):
    """Le bouton de la notification. Renvoie (code, message)."""
    import coorganisation
    import fil as _fil
    import souvenirs as _souv
    from models import Compte, Evenement, Media, Publication
    d = lire_jeton_action(jeton)
    if d is None:
        return 403, "Ce bouton a expiré : ouvrez votre espace pour décider."
    if decision not in ("accepter", "retirer"):
        return 400, "Décision inconnue."
    ev, compte = s.get(Evenement, d["e"]), s.get(Compte, d["c"])
    if coorganisation.role(s, ev, compte) is None:
        return 403, "Vous n'avez plus accès à cette fête."
    faites = 0
    parues = []     # ce qui PARAÎT grâce au bouton : les autres invités en sont prévenus (ADR-012)
    for i in d["i"][:20]:
        if d["k"] == "photo":
            m = s.get(Media, str(i))
            # Seulement ce qui attend ENCORE : une décision prise entre-temps
            # depuis l'espace (ou par un autre organisateur) n'est pas défaite.
            if m and m.evenement_id == ev.id and m.statut == "attente":
                _souv.decider(s, ev, m.id, decision)
                faites += 1
                if decision == "accepter":
                    parues.append(("photo", m))
        else:
            p = s.get(Publication, str(i))
            if p and p.evenement_id == ev.id and p.etat == "attente":
                _fil.decider(s, ev, p, "publier" if decision == "accepter" else "retirer")
                faites += 1
                if decision == "accepter":
                    parues.append(("pub", p))
    s.commit()
    photos = [m for k, m in parues if k == "photo"]
    if photos:
        souvenirs_parus(s, ev, photos[0].invite_id, len(photos), photos[0].id)
    for k, p in parues:
        if k == "pub":
            publication_parue(s, ev, p)
    return 200, ("fait" if faites else "deja")


# --- Prévenir ---------------------------------------------------------------

def _nom_fete(ev):
    if ev.nom_marie and ev.nom_mariee:
        return f"{ev.nom_marie} & {ev.nom_mariee}"
    return (ev.titre or "").strip() or "Convivio"


def _destinataires(s, ev):
    from models import CoOrganisateur
    ids = [ev.compte_id] + list(s.scalars(select(CoOrganisateur.compte_id).where(
        CoOrganisateur.evenement_id == ev.id, CoOrganisateur.accepte_le.is_not(None),
        CoOrganisateur.compte_id.is_not(None))).all())
    return list(dict.fromkeys(i for i in ids if i))


def _abonnements(s, compte_ids):
    from models import AbonnementPush
    if not compte_ids:
        return []
    return [{"table": "orga", "id": a.id, "compte_id": a.compte_id, "endpoint": a.endpoint, "p256dh": a.p256dh, "auth": a.auth}
            for a in s.scalars(select(AbonnementPush).where(AbonnementPush.compte_id.in_(compte_ids))).all()]


def _court(texte, n=90):
    texte = " ".join(str(texte or "").split())
    return texte if len(texte) <= n else texte[: n - 1] + "…"


def _message(ev, type_, v):
    """(titre, corps, section de l'espace, cible des boutons ou None)."""
    import notif_i18n
    T = notif_i18n.push(ev.langue)
    fete = _court(_nom_fete(ev), 40)
    nom = _court(v.get("nom") or T["anonyme"], 40)
    n = int(v.get("n") or 0)
    if type_ == "photo_attente":
        titre = T["photos_titre" if n > 1 else "photo_titre"].format(n=n, fete=fete)
        return titre, T["photo_corps"].format(nom=nom), "souvenirs", "photo"
    if type_ == "publication_attente":
        corps = f"{nom} : « {_court(v.get('extrait'), 80)} »" if v.get("extrait") else T["pub_photos"].format(nom=nom, n=n)
        return T["pub_titre"].format(fete=fete), corps, "fil", "pub"
    if type_ == "rsvp_oui":
        return (T["oui_titre"].format(nom=nom, fete=fete),
                T["oui_corps"].format(n=n) if n else T["oui_seul"], "invites", None)
    if type_ == "rsvp_non":
        return T["non_titre"].format(nom=nom, fete=fete), T["non_corps"], "invites", None
    if type_ == "contribution":
        return (T["contrib_titre"].format(fete=fete),
                T["contrib_corps"].format(don=nom, montant=v.get("montant", ""), devise=v.get("devise", "")),
                "", None)
    if type_ == "publication_signalee":
        return T["signale_titre"].format(fete=fete), T["signale_corps"], "fil", None
    if type_ == "message_signale":
        return T["msg_signale_titre"].format(fete=fete), T["signale_corps"], "fil", None
    raise ValueError(type_)


def prevenir(s, ev, type_, ids=(), **v):
    """Prévient tous les organisateurs de `ev` (best effort, jamais d'erreur)."""
    try:
        if not actif() or ev is None:
            return 0
        import notif_i18n
        T = notif_i18n.push(ev.langue)
        titre, corps, section, cible = _message(ev, type_, v)
        url = f"/f/{ev.id}" + (f"/{section}" if section else "")
        tag = f"{type_}-{ids[0] if ids else ''}-{v.get('cle', '')}"
        envois = []
        for a in _abonnements(s, _destinataires(s, ev)):
            message = {"titre": titre, "corps": corps, "url": url, "tag": tag}
            # Les boutons seulement pour ce qui ATTEND une décision.
            if cible and ids:
                message["jeton"] = jeton_action(ev.id, a["compte_id"], cible, ids)
                message["actions"] = [{"action": "accepter", "titre": T["publier" if cible == "pub" else "accepter"]},
                                      {"action": "retirer", "titre": T["retirer"]}]
            envois.append((a, message))
        if envois:
            _lancer(_expedier, envois)
        return len(envois)
    except Exception:
        log.exception("Notification non préparée (%s, fête %s)", type_, getattr(ev, "id", "?"))
        return 0


def essai(s, compte):
    """« Envoyer un essai » : sur tous les appareils de ce compte."""
    import notif_i18n
    if not actif():
        return 0
    T = notif_i18n.push(getattr(compte, "langue", None))
    envois = [(a, {"titre": T["essai_titre"], "corps": T["essai_corps"], "url": "/mes-fetes", "tag": "essai"})
              for a in _abonnements(s, [compte.id])]
    if envois:
        _lancer(_expedier, envois)
    return len(envois)


# --- L'envoi, hors de la requête -------------------------------------------

_POOL = None


def _pool():
    """Huit envois à la fois (ADR-012) : une annonce part vers 150 invités ;
    l'un après l'autre, le dernier l'aurait reçue une minute plus tard."""
    global _POOL
    if _POOL is None:
        from concurrent.futures import ThreadPoolExecutor
        _POOL = ThreadPoolExecutor(max_workers=8, thread_name_prefix="push")
    return _POOL


def _lancer(fonction, *args):
    """Dans un fil à part : un invité qui dépose une photo n'attend pas que
    Google ou Apple répondent. (Les tests remplacent ceci par un appel direct.)"""
    threading.Thread(target=fonction, args=args, daemon=True).start()


def _envoyer_un(abonnement, message):
    import push_web
    return push_web.envoyer(abonnement, message, push_web.cle_privee(config.VAPID_CLE_PRIVEE), config.VAPID_SUJET)


def _un(envoi):
    a, message = envoi
    try:
        code = _envoyer_un(a, message)
        if code in (404, 410):
            return (a.get("table", "orga"), a["id"])
        if code >= 400:
            log.warning("Push refusé par le service (%s) pour l'abonnement %s", code, a["id"])
    except Exception:
        log.exception("Push non délivré (abonnement %s)", a["id"])
    return None


def _expedier(envois):
    if len(envois) > 1:
        morts = [m for m in _pool().map(_un, envois) if m]
    else:
        morts = [m for m in map(_un, envois) if m]
    if morts:
        _oublier(morts)


def _oublier(morts):
    """Un appareil désabonné (404/410 du service de push) est oublié.
    `morts` : [(table, id)] — « orga » ou « invite »."""
    from db import SessionLocal
    from models import AbonnementPush, AbonnementPushInvite
    s = SessionLocal()
    try:
        for table, modele in (("orga", AbonnementPush), ("invite", AbonnementPushInvite)):
            ids = [i for t, i in morts if t == table]
            if ids:
                for x in s.scalars(select(modele).where(modele.id.in_(ids))).all():
                    s.delete(x)
        s.commit()
    except Exception:
        s.rollback()
        log.exception("Abonnements morts non oubliés")
    finally:
        SessionLocal.remove()



# =============================================================================
# LES INVITÉS (ADR-012, 2026-11-24)
#
# Demande de Christian : « des notifications aussi pour les invités, lors de
# l'ajout d'une annonce ou d'une mise à jour ou de l'ajout d'une photo par un
# autre invité ». Décidé avec lui :
#   - trois sortes : les ANNONCES des hôtes ; les CHANGEMENTS d'heure, de lieu
#     ou de date (la règle du bandeau « mis à jour », mises_a_jour.py) ; les
#     PUBLICATIONS des autres invités, au moment où elles PARAISSENT (après
#     validation si la fête valide) ;
#   - une notification par publication, comme pour l'organisateur ;
#   - l'invité active lui-même (jamais de demande spontanée), tout est coché,
#     et il décoche ce qu'il veut.
#
# Pas de compte : l'invité est connu par son lien signé. Ses abonnements
# partent avec lui quand il quitte le fil (`oublier_invite`).
# =============================================================================

PREFERENCES = ("annonces", "changements", "publications")
MAX_APPAREILS_INVITE = 5


def _vue_invite(a):
    return {p: bool(getattr(a, p)) for p in PREFERENCES}


def abonner_invite(s, ev, inv, endpoint, p256dh, auth, langue="", preferences=None):
    """Garde l'abonnement de cet appareil pour cet invité. ValueError si
    l'abonnement n'est pas utilisable (même garde que l'organisateur)."""
    import push_web
    from models import AbonnementPushInvite
    endpoint = str(endpoint or "").strip()
    if len(endpoint) > 2000 or not push_web.adresse_valide(endpoint):
        raise ValueError("Ce navigateur n'utilise pas un service de notification reconnu.")
    push_web.chiffrer(b"essai", p256dh, auth)
    a = s.scalar(select(AbonnementPushInvite).where(AbonnementPushInvite.invite_id == inv.id,
                                                    AbonnementPushInvite.endpoint == endpoint))
    if a is None:
        a = AbonnementPushInvite(evenement_id=ev.id, invite_id=inv.id, endpoint=endpoint,
                                 annonces=True, changements=True, publications=True)
        s.add(a)
    a.p256dh, a.auth, a.langue = str(p256dh), str(auth), str(langue or "")[:5]
    for p in PREFERENCES:
        if preferences and p in preferences:
            setattr(a, p, bool(preferences[p]))
    s.flush()
    anciens = s.scalars(select(AbonnementPushInvite).where(AbonnementPushInvite.invite_id == inv.id)
                        .order_by(AbonnementPushInvite.cree_le.desc())).all()[MAX_APPAREILS_INVITE:]
    for x in anciens:
        s.delete(x)
    return _vue_invite(a)


def lire_invite(s, inv, endpoint):
    from models import AbonnementPushInvite
    a = s.scalar(select(AbonnementPushInvite).where(AbonnementPushInvite.invite_id == inv.id,
                                                    AbonnementPushInvite.endpoint == str(endpoint or "")))
    return _vue_invite(a) if a else None


def desabonner_invite(s, inv, endpoint):
    from models import AbonnementPushInvite
    a = s.scalar(select(AbonnementPushInvite).where(AbonnementPushInvite.invite_id == inv.id,
                                                    AbonnementPushInvite.endpoint == str(endpoint or "")))
    if a:
        s.delete(a)
    return a is not None


def oublier_invite(s, inv):
    """« Quitter le fil » : ses appareils ne reçoivent plus rien."""
    from models import AbonnementPushInvite
    for a in s.scalars(select(AbonnementPushInvite).where(AbonnementPushInvite.invite_id == inv.id)).all():
        s.delete(a)


def _lien_invite(ev, inv, section=""):
    import liens_invite
    jeton = f"{ev.id}-{liens_invite.code_signe(inv.code, ev.cle_hmac)}"
    return f"/i/{jeton}" + (f"/{section}" if section else "")


def _message_invite(ev, type_, T, v, inv, moments):
    """(titre, corps, section) — ou None si rien ne concerne CET invité."""
    fete = _court(_nom_fete(ev), 40)
    if type_ == "annonce":
        return T["annonce_titre"].format(fete=fete), _court(v.get("texte"), 120), "fil"
    if type_ in ("publication", "souvenirs"):
        nom = _court(v.get("nom") or T["anonyme"], 40)
        n = int(v.get("n") or 0)
        if type_ == "souvenirs":
            return T["souv_titre"].format(nom=nom, fete=fete), T["souv_corps"].format(n=n), "souvenirs"
        corps = f"« {_court(v.get('extrait'), 90)} »" if v.get("extrait") else T["pub_invite_photos"].format(n=n)
        return T["pub_invite_titre"].format(nom=nom, fete=fete), corps, "fil"
    if type_ == "changement":
        import mises_a_jour
        liste = mises_a_jour.changements(ev, moments, inv)
        if not liste:
            return None     # ce qu'il a reçu est toujours juste
        c = liste[0]
        cle = {"heure_ceremonie": "chg_heure", "heure": "chg_heure", "lieu_ceremonie": "chg_lieu", "lieu": "chg_lieu",
               "date_ceremonie": "chg_date", "date": "chg_date"}.get(c["champ"], "chg_autre")
        corps = T[cle].format(apres=_court(c["apres"], 60))
        if c.get("moment"):
            corps = f"{_court(c['moment'], 30)} · {corps}"
        if len(liste) > 1:
            corps += " " + T["chg_plus"].format(n=len(liste) - 1)
        return T["chg_titre"].format(fete=fete), corps, ""
    raise ValueError(type_)


def prevenir_invites(s, ev, type_, sauf_invite_id=None, **v):
    """Prévient les invités abonnés de `ev` (best effort, jamais d'erreur).
    type_ : annonce | publication | souvenirs | changement."""
    try:
        if not actif() or ev is None:
            return 0
        import notif_i18n
        from models import AbonnementPushInvite, Invite
        pref = {"annonce": "annonces", "changement": "changements", "publication": "publications",
                "souvenirs": "publications"}[type_]
        lignes = s.execute(select(AbonnementPushInvite, Invite).join(Invite, Invite.id == AbonnementPushInvite.invite_id)
                           .where(AbonnementPushInvite.evenement_id == ev.id,
                                  getattr(AbonnementPushInvite, pref).is_(True))).all()
        moments = None
        if type_ == "changement":
            import moments as _moments
            moments = _moments.lister(s, ev.id)
        envois = []
        for a, inv in lignes:
            if sauf_invite_id and inv.id == sauf_invite_id:
                continue    # on ne prévient pas l'auteur de sa propre publication
            if type_ == "changement" and inv.statut == "decline":
                continue    # il ne vient pas : un changement d'heure ne le concerne plus
            T = notif_i18n.push(a.langue or inv.langue or ev.langue)
            m = _message_invite(ev, type_, T, v, inv, moments)
            if m is None:
                continue
            titre, corps, section = m
            envois.append(({"table": "invite", "id": a.id, "endpoint": a.endpoint, "p256dh": a.p256dh, "auth": a.auth},
                           {"titre": titre, "corps": corps, "url": _lien_invite(ev, inv, section),
                            "tag": f"invite-{type_}-{v.get('cle', '')}"}))
        if envois:
            _lancer(_expedier, envois)
        return len(envois)
    except Exception:
        log.exception("Notification d'invités non préparée (%s, fête %s)", type_, getattr(ev, "id", "?"))
        return 0


def essai_invite(s, ev, inv):
    """« Envoyer un essai » depuis la page de l'invité : ses appareils."""
    import notif_i18n
    from models import AbonnementPushInvite
    if not actif():
        return 0
    envois = []
    for a in s.scalars(select(AbonnementPushInvite).where(AbonnementPushInvite.invite_id == inv.id)).all():
        T = notif_i18n.push(a.langue or inv.langue or ev.langue)
        envois.append(({"table": "invite", "id": a.id, "endpoint": a.endpoint, "p256dh": a.p256dh, "auth": a.auth},
                       {"titre": T["essai_titre"], "corps": T["essai_invite_corps"].format(fete=_court(_nom_fete(ev), 40)),
                        "url": _lien_invite(ev, inv), "tag": "essai"}))
    if envois:
        _lancer(_expedier, envois)
    return len(envois)


def _nom_invite(s, ev, invite_id):
    import fil as _fil
    from models import Invite
    inv = s.get(Invite, invite_id) if invite_id else None
    if inv is None:
        return ""
    p = _fil.profil(s, ev, inv, creer=False)
    return (p.nom_affiche if p else f"{inv.prenom} {inv.nom}".strip()) or ""


def publication_parue(s, ev, pub):
    """Une publication d'invité vient de PARAÎTRE dans le fil (directe, ou
    validée par les hôtes) : les autres invités abonnés sont prévenus."""
    from models import Media
    if pub is None or pub.par_hotes or pub.etat != "publiee":
        return 0
    n = len(s.scalars(select(Media.id).where(Media.publication_id == pub.id)).all())
    return prevenir_invites(s, ev, "publication", sauf_invite_id=pub.invite_id, nom=_nom_invite(s, ev, pub.invite_id),
                            extrait=pub.texte, n=n, cle=pub.id)


def souvenirs_parus(s, ev, invite_id, n, cle):
    """Des photos d'invité viennent de paraître dans les souvenirs."""
    if not n:
        return 0
    return prevenir_invites(s, ev, "souvenirs", sauf_invite_id=invite_id, nom=_nom_invite(s, ev, invite_id), n=n, cle=cle)
