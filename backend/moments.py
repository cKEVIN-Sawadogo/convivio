"""Les moments de la journée et « qui est convié à quoi » (refonte, phase 3 ;
maquettes Creation-1 et Creation-3).

Une fête a une suite ordonnée de moments (cérémonie civile, religieuse,
vin d'honneur, dîner…). Chaque moment est ouvert à des GROUPES d'invités
(`Invite.cote`) ; un moment sans groupe coché est ouvert à tous. Un invité
voit les moments ouverts à son groupe.

Compatibilité : la carte, la page invité et le scan lisent encore
`heure/lieu_ceremonie` et `heure/lieu_reception`. Le premier moment est
recopié dans « cérémonie », le dernier (s'il y en a au moins deux) dans
« réception ». Tant que ces écrans n'ont pas été refaits (phases 4 et 6), ils
montrent donc le bon début et la bonne fin de journée.
"""
import re

from sqlalchemy import delete, select

from models import Moment, MomentGroupe

MAX_MOMENTS = 12
_HEURE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class MomentInvalide(ValueError):
    pass


def lister(s, evenement_id):
    ms = s.scalars(select(Moment).where(Moment.evenement_id == evenement_id).order_by(Moment.ordre)).all()
    groupes = {}
    if ms:
        for mg in s.scalars(select(MomentGroupe).where(MomentGroupe.moment_id.in_([m.id for m in ms]))).all():
            groupes.setdefault(mg.moment_id, []).append(mg.groupe)
    return [dict(m.to_dict(), groupes=sorted(groupes.get(m.id, []))) for m in ms]


def normaliser(brut):
    """Valide la liste envoyée par la création. Lève MomentInvalide (message lisible)."""
    if not isinstance(brut, list):
        raise MomentInvalide("La liste des moments est illisible.")
    if len(brut) > MAX_MOMENTS:
        raise MomentInvalide(f"Au plus {MAX_MOMENTS} moments dans une journée.")
    sortie = []
    for i, m in enumerate(brut):
        if not isinstance(m, dict):
            raise MomentInvalide("Un moment est illisible.")
        nom = str(m.get("nom") or "").strip()[:80]
        if not nom:
            raise MomentInvalide(f"Le moment n° {i + 1} n'a pas de nom.")
        heure = str(m.get("heure") or "").strip()
        if heure and not _HEURE.match(heure):
            raise MomentInvalide(f"L'heure de « {nom} » n'est pas lisible (HH:MM).")
        date = str(m.get("date") or "").strip()
        if date and not _DATE.match(date):
            raise MomentInvalide(f"La date de « {nom} » n'est pas lisible.")
        groupes = m.get("groupes") or []
        if not isinstance(groupes, list):
            raise MomentInvalide(f"Les groupes de « {nom} » sont illisibles.")
        sortie.append({
            "id": str(m.get("id") or "")[:32], "nom": nom, "heure": heure, "date": date,
            "lieu": str(m.get("lieu") or "").strip()[:255],
            "groupes": sorted({str(g).strip()[:20] for g in groupes if str(g).strip()}),
        })
    return sortie


def remplacer(s, evenement, liste):
    """Remplace TOUTE la liste (l'ordre envoyé est l'ordre gardé). Les moments
    existants gardent leur identifiant, pour que les réponses par moment
    (phase 4) restent attachées."""
    existants = {m.id: m for m in s.scalars(select(Moment).where(Moment.evenement_id == evenement.id)).all()}
    gardes = []
    for ordre, m in enumerate(liste):
        ligne = existants.pop(m["id"], None) if m["id"] else None
        if ligne is None:
            ligne = Moment(evenement_id=evenement.id)
            s.add(ligne)
        ligne.nom, ligne.heure, ligne.date, ligne.lieu, ligne.ordre = m["nom"], m["heure"], m["date"], m["lieu"], ordre
        gardes.append((ligne, m["groupes"]))
    for reste in existants.values():
        s.delete(reste)
    s.flush()
    ids = [l.id for l, _ in gardes]
    if ids:
        s.execute(delete(MomentGroupe).where(MomentGroupe.moment_id.in_(ids)))
    for ligne, groupes in gardes:
        for g in groupes:
            s.add(MomentGroupe(moment_id=ligne.id, groupe=g))
    recopier(evenement, [l for l, _ in gardes])
    s.commit()
    return lister(s, evenement.id)


def recopier(evenement, lignes):
    """Le premier moment -> « cérémonie », le dernier -> « réception »."""
    if not lignes:
        return
    premier = lignes[0]
    evenement.heure_ceremonie, evenement.lieu_ceremonie = premier.heure or "", premier.lieu or ""
    if premier.date:
        evenement.date_ceremonie = premier.date
    if len(lignes) > 1:
        dernier = lignes[-1]
        evenement.heure_reception, evenement.lieu_reception = dernier.heure or "", dernier.lieu or ""


def moments_de(moments_listes, groupe):
    """Les moments que voit un invité de ce groupe (un moment sans groupe est ouvert à tous)."""
    return [m for m in moments_listes if not m["groupes"] or (groupe or "") in m["groupes"]]


# Les moments proposés par genre de fête (Creation-1, cases cochées d'office).
PAR_DEFAUT = {
    "mariage": ["civile", "religieuse", "vin", "diner"],
    "anniversaire": ["soiree"],
    "bapteme": ["ceremonie", "repas"],
    "gala": ["accueil", "soiree"],
}
