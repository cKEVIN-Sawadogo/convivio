"""La réponse de l'invité, version refonte (phase 4 ; maquettes Invite-reponse
et Invite-absent).

Ce que l'invité dit, et les règles qui le gardent :
- ses MOMENTS : seulement parmi ceux où son groupe est convié
  (moments.moments_de) ; s'il vient, au moins un ;
- ses ACCOMPAGNANTS : leurs prénoms, jamais plus que l'allocation ;
- les MENUS : un par personne, parmi les choix de la question « menu » de
  la fête (questions_rsvp) ;
- ses ALLERGIES : des renseignements de santé, enregistrés SEULEMENT avec
  son accord explicite (REFONTE.md §6). Sans accord, rien n'est gardé. Elles
  partent avec la purge des données de la fête (purge_rgpd) ;
- s'il ne vient pas : « recevoir le lien du direct », « recevoir les photos ».
"""
import json
from datetime import datetime, timezone

from sqlalchemy import delete, select

import moments as moments_mod
from models import ReponseMoment


class ReponseInvalide(ValueError):
    pass


def question_menu(questions):
    """La question « menu » de la fête : celle d'identifiant `menu`, sinon la
    première question à choix dont le libellé parle de menu."""
    for q in questions:
        if q.get("id") == "menu" and q.get("type") == "choix":
            return q
    for q in questions:
        if q.get("type") == "choix" and "menu" in str(q.get("label", "")).lower():
            return q
    return None


def infos(s, ev, inv):
    """Ce que la page invité ajoute à /api/rsvp : ses moments, ce qu'il a choisi, ses personnes."""
    tous = moments_mod.lister(s, ev.id)
    siens = moments_mod.moments_de(tous, inv.cote)
    choisis = [r.moment_id for r in s.scalars(select(ReponseMoment).where(ReponseMoment.invite_id == inv.id)).all()]
    questions = json.loads(ev.questions_rsvp or "[]")
    menu = question_menu(questions)
    extra = json.loads(inv.rsvp_extra or "{}")
    return {
        "moments": [{k: m[k] for k in ("id", "nom", "date", "heure", "lieu")} for m in siens],
        "moments_choisis": choisis or [m["id"] for m in siens],
        "accompagnants": json.loads(inv.accompagnants or "[]"),
        "menus": extra.get("_menus") or [],
        "menu_choix": (menu or {}).get("options") or [],
        "menu_id": (menu or {}).get("id") or "",
        "allergies": inv.allergies or "",
        "allergies_accord": bool(inv.allergies_accord_le),
        "absent_direct": bool(inv.absent_direct),
        "absent_photos": bool(inv.absent_photos),
        "message": inv.rsvp_message or "",
    }


def enregistrer(s, ev, inv, data, maintenant=None):
    """Applique la partie « refonte » d'une réponse. Lève ReponseInvalide.
    (La réponse elle-même — présent/absent, nombre, message — reste écrite par
    la route, comme avant.)"""
    maintenant = maintenant or datetime.now(timezone.utc)
    reponse = data.get("reponse")
    siens = {m["id"] for m in moments_mod.moments_de(moments_mod.lister(s, ev.id), inv.cote)}

    if "moments" in data:
        demandes = [m for m in (data.get("moments") or []) if isinstance(m, str)]
        inconnus = [m for m in demandes if m not in siens]
        if inconnus:
            raise ReponseInvalide("Un des moments choisis n'est pas sur votre invitation.")
        if reponse == "present" and siens and not demandes:
            raise ReponseInvalide("Choisissez au moins un moment.")
        s.execute(delete(ReponseMoment).where(ReponseMoment.invite_id == inv.id))
        # Tous les moments choisis = pas de ligne (la règle « tous » suit les
        # moments ajoutés plus tard par les hôtes).
        if reponse == "present" and set(demandes) != siens:
            for m in demandes:
                s.add(ReponseMoment(invite_id=inv.id, moment_id=m))

    alloc = inv.accompagnants_max or len(json.loads(inv.accompagnants or "[]"))
    if "accompagnants" in data:
        noms = [str(n).strip()[:120] for n in (data.get("accompagnants") or []) if str(n).strip()]
        inv.accompagnants = json.dumps(noms[:alloc], ensure_ascii=False)

    if "menus" in data:
        menu = question_menu(json.loads(ev.questions_rsvp or "[]"))
        choix = set((menu or {}).get("options") or [])
        menus = [m if m in choix else "" for m in (data.get("menus") or [])][: 1 + alloc]
        extra = json.loads(inv.rsvp_extra or "{}")
        extra["_menus"] = menus
        inv.rsvp_extra = json.dumps(extra, ensure_ascii=False)

    if "allergies" in data:
        texte = str(data.get("allergies") or "").strip()[:300]
        if texte and not data.get("allergies_accord"):
            raise ReponseInvalide("Pour enregistrer une allergie, il faut votre accord.")
        inv.allergies = texte
        inv.allergies_accord_le = maintenant if texte else None

    if reponse == "absent":
        inv.absent_direct = bool(data.get("absent_direct"))
        inv.absent_photos = bool(data.get("absent_photos"))
        inv.allergies, inv.allergies_accord_le = "", None
