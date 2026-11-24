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
    for i in d["i"][:20]:
        if d["k"] == "photo":
            m = s.get(Media, str(i))
            # Seulement ce qui attend ENCORE : une décision prise entre-temps
            # depuis l'espace (ou par un autre organisateur) n'est pas défaite.
            if m and m.evenement_id == ev.id and m.statut == "attente":
                _souv.decider(s, ev, m.id, decision)
                faites += 1
        else:
            p = s.get(Publication, str(i))
            if p and p.evenement_id == ev.id and p.etat == "attente":
                _fil.decider(s, ev, p, "publier" if decision == "accepter" else "retirer")
                faites += 1
    s.commit()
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
    return [{"id": a.id, "compte_id": a.compte_id, "endpoint": a.endpoint, "p256dh": a.p256dh, "auth": a.auth}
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

def _lancer(fonction, *args):
    """Dans un fil à part : un invité qui dépose une photo n'attend pas que
    Google ou Apple répondent. (Les tests remplacent ceci par un appel direct.)"""
    threading.Thread(target=fonction, args=args, daemon=True).start()


def _envoyer_un(abonnement, message):
    import push_web
    return push_web.envoyer(abonnement, message, push_web.cle_privee(config.VAPID_CLE_PRIVEE), config.VAPID_SUJET)


def _expedier(envois):
    morts = []
    for a, message in envois:
        try:
            code = _envoyer_un(a, message)
            if code in (404, 410):
                morts.append(a["id"])
            elif code >= 400:
                log.warning("Push refusé par le service (%s) pour l'abonnement %s", code, a["id"])
        except Exception:
            log.exception("Push non délivré (abonnement %s)", a["id"])
    if morts:
        _oublier(morts)


def _oublier(ids):
    """Un appareil désabonné (404/410 du service de push) est oublié."""
    from db import SessionLocal
    from models import AbonnementPush
    s = SessionLocal()
    try:
        for x in s.scalars(select(AbonnementPush).where(AbonnementPush.id.in_(ids))).all():
            s.delete(x)
        s.commit()
    except Exception:
        s.rollback()
        log.exception("Abonnements morts non oubliés")
    finally:
        SessionLocal.remove()
