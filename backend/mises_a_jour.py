"""
Le bandeau « mis à jour » de la page invité (ADR-010, D5). Registre B, mais
une information pratique fausse fait manquer une cérémonie : elle se dit.

La règle (D5) : AUCUN bloc d'infos pratiques sous la carte ; un bandeau
n'apparaît que si une information a changé APRÈS l'envoi.

Comment on le sait :
  · au PREMIER envoi d'une invitation (suivi_invites.noter_envoi), on fige un
    instantané de ce que l'invité a reçu : date, heures, lieux, et chaque
    moment (heure, lieu, date) — `evenements.infos_envoyees` ;
  · à chaque modification (PATCH de la fête, remplacement des moments), si
    l'état diffère de l'état d'avant la modification, on note l'heure :
    `evenements.infos_changees_le` ;
  · la page d'un invité montre ce qui diffère de l'instantané, SI son
    invitation est partie avant ce changement (ou n'a jamais été notée
    partie : on ne sait pas, on prévient). Un invité invité après le
    changement a reçu la bonne information : pas de bandeau.

Limite dite : l'instantané est celui du PREMIER envoi, pour toute la fête.
Un invité ajouté après un changement, puis prévenu, voit juste ; mais deux
changements successifs sont comparés au premier envoi, pas à ce que chacun a
reçu entre les deux.
"""
import json
from datetime import datetime, timezone

CHAMPS = ("date_ceremonie", "heure_ceremonie", "lieu_ceremonie", "heure_reception", "lieu_reception")


def instantane(ev, moments):
    """Ce que l'invité lit d'utile pour venir. `moments` : moments.lister(...)."""
    return {
        **{c: (getattr(ev, c, "") or "") for c in CHAMPS},
        "moments": {m["id"]: {"nom": m.get("nom") or "", "date": m.get("date") or "",
                              "heure": m.get("heure") or "", "lieu": m.get("lieu") or ""}
                    for m in moments},
    }


def _lire(ev):
    try:
        return json.loads(getattr(ev, "infos_envoyees", "") or "") or None
    except (TypeError, ValueError):
        return None


def noter_premier_envoi(ev, moments):
    """Fige ce que les invités reçoivent, une seule fois."""
    if not _lire(ev):
        ev.infos_envoyees = json.dumps(instantane(ev, moments), ensure_ascii=False)


def noter_modification(ev, avant, apres, maintenant=None):
    """Après une modification : si l'état a changé et que l'invitation est
    déjà partie, on date le changement. Renvoie True dans ce cas : les invités
    abonnés en sont prévenus sur leur téléphone (ADR-012)."""
    if _lire(ev) and avant != apres:
        ev.infos_changees_le = maintenant or datetime.now(timezone.utc)
        return True
    return False


def _utc(d):
    return d.replace(tzinfo=timezone.utc) if d is not None and d.tzinfo is None else d


def changements(ev, moments, inv):
    """[{champ, moment?, apres}] : ce qui diffère de ce que CET invité a reçu."""
    fige = _lire(ev)
    change_le = _utc(getattr(ev, "infos_changees_le", None))
    if not fige or change_le is None:
        return []
    envoyee = _utc(getattr(inv, "envoyee_le", None))
    if envoyee is not None and envoyee >= change_le:
        return []
    actuel = instantane(ev, moments)
    sortie = []
    # Une fête à moments : ce sont EUX qui portent heures et lieux (l'heure du
    # premier moment est recopiée sur la fête — la compter aussi doublerait la
    # ligne du bandeau, vu en test le 2026-11-19). Seule la date reste au
    # niveau de la fête.
    champs = ("date_ceremonie",) if actuel["moments"] else CHAMPS
    for c in champs:
        if (fige.get(c) or "") != actuel[c] and actuel[c]:
            sortie.append({"champ": c, "apres": actuel[c]})
    for mid, m in actuel["moments"].items():
        ancien = (fige.get("moments") or {}).get(mid)
        if not ancien:
            continue   # un moment ajouté n'est pas un changement de ce qui a été reçu
        for k in ("date", "heure", "lieu"):
            if (ancien.get(k) or "") != m[k] and m[k]:
                sortie.append({"champ": k, "moment": m["nom"], "apres": m[k]})
    return sortie
