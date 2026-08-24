"""
La date et le lieu, découpés en rangs composables (docs/DATES_ET_LIEUX.md).

Pourquoi découper
-----------------
Le moteur actuel ne sait imprimer `date_ceremonie` qu'en un bloc. Composer une
**date en croix** — le quantième au centre, grand, le jour et l'heure séparés
par deux filets, le mois et l'année de part et d'autre — exige d'atteindre
chaque rang séparément. C'est la forme classique de la papeterie de mariage et
la plus belle quand elle est bien faite ; elle était simplement impossible.

Une date a trois rangs de lecture, et les composer à plat, c'est perdre
l'information :

    contexte   le jour de la semaine     situe
    ANCRE      le quantième              c'est ce qu'on retient
    contexte   le mois, l'année          situe

Le quantième est le seul chiffre qu'un invité répétera à quelqu'un d'autre.

Ce que ce module n'est pas
--------------------------
Ce n'est pas un traducteur. Une date ne se traduit pas mot à mot : elle se
**construit** par langue. L'espagnol insère « de » deux fois, le chinois va du
grand au petit et place le jour de la semaine à la fin. Traduire les mots sans
traduire la structure donne « sábado 12 septiembre 2026 », qui sonne faux à
une oreille hispanophone — et personne dans l'équipe ne l'entendrait.
"""

import datetime

# --- Noms, par langue --------------------------------------------------------

JOURS = {
    "fr": ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"],
    "en": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    "es": ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"],
    "pt": ["segunda-feira", "terça-feira", "quarta-feira", "quinta-feira",
           "sexta-feira", "sábado", "domingo"],
    "ar": ["الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"],
    "zh": ["星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"],
}

MOIS = {
    "fr": ["janvier", "février", "mars", "avril", "mai", "juin", "juillet",
           "août", "septembre", "octobre", "novembre", "décembre"],
    "en": ["January", "February", "March", "April", "May", "June", "July",
           "August", "September", "October", "November", "December"],
    "es": ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
           "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
    "pt": ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho",
           "agosto", "setembro", "outubro", "novembro", "dezembro"],
    # ⚠ Les noms de mois arabes varient par région : سبتمبر au Machrek et en
    # Égypte, شتنبر au Maroc. On emploie les formes les plus largement
    # comprises. C'est un CHOIX, pas une vérité — à revoir si les pilotes
    # viennent d'une région précise.
    "ar": ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو",
           "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
    "zh": ["1月", "2月", "3月", "4月", "5月", "6月",
           "7月", "8月", "9月", "10月", "11月", "12月"],
}

DEFAUT = "fr"


def _langue(langue):
    return langue if langue in JOURS else DEFAUT


def _quantieme(jour, langue):
    """Le quantième, avec son ordinal là où la langue l'exige — et nulle part
    ailleurs.

    En français et en portugais, l'ordinal ne s'emploie QUE pour le premier du
    mois : « 1er septembre », mais « 2 septembre ». Écrire « 1 septembre » est
    le genre de détail qu'un francophone remarque immédiatement, et qui fait
    passer une carte de « composée » à « générée ».

    Corrigé le 2026-08-07 : une première version appliquait aussi l'ordinal à
    l'anglais — « Saturday, 12th September 2026 ». C'est de l'anglais
    britannique courant, pas de la papeterie : une invitation formelle écrit
    « 12 September 2026 », ou « the twelfth of September » pour le grand
    style. J'avais généralisé une règle qui n'en est une que dans deux
    langues.
    """
    if langue == "fr":
        return "1er" if jour == 1 else str(jour)
    if langue == "pt":
        return "1º" if jour == 1 else str(jour)
    return str(jour)


def analyser(date_iso):
    """« 2026-09-12 » → objet date, ou None si absente ou illisible.

    On ne lève pas : une date manquante ou fautive ne doit pas empêcher une
    carte de sortir. Elle produit des champs vides, et les lignes qui les
    portent disparaissent (voir `carte_rendu.resoudre_texte`).
    """
    try:
        a, m, j = (int(x) for x in (date_iso or "").split("-"))
        return datetime.date(a, m, j)
    except (ValueError, TypeError, AttributeError):
        return None


def heure(brut, langue="fr"):
    """« 16:30 » → « 16 h 30 » en français, « 16:30 » ailleurs.

    Le français met une espace de part et d'autre du « h » et supprime les
    minutes rondes : « 16 h », pas « 16h00 ». C'est la règle typographique
    française, et elle ne se devine pas depuis l'anglais.
    """
    brut = (brut or "").strip()
    if not brut or ":" not in brut:
        return brut
    hh, _, mm = brut.partition(":")
    try:
        hh = str(int(hh))
    except ValueError:
        return brut
    if _langue(langue) == "fr":
        return f"{hh} h {mm}" if mm not in ("", "00") else f"{hh} h"
    if _langue(langue) == "zh":
        return f"{hh}点{mm}分" if mm not in ("", "00") else f"{hh}点"
    return f"{hh}:{mm}" if mm else f"{hh}:00"


def phrase(date_iso, langue="fr"):
    """La date en une ligne, construite selon la langue — jamais traduite.

    C'est ici que se joue la différence entre un produit qui parle six langues
    et un produit traduit en six langues.
    """
    d = analyser(date_iso)
    if not d:
        return ""
    lg = _langue(langue)
    jour = JOURS[lg][d.weekday()]
    mois = MOIS[lg][d.month - 1]
    q = _quantieme(d.day, lg)

    if lg == "fr":
        return f"{jour} {q} {mois} {d.year}"
    if lg == "en":
        return f"{jour}, {q} {mois} {d.year}"
    if lg == "es":
        # Deux « de » : traduire les mots sans la structure sonnerait faux.
        return f"{jour} {q} de {mois} de {d.year}"
    if lg == "pt":
        return f"{jour}, {q} de {mois} de {d.year}"
    if lg == "ar":
        return f"{jour} {q} {mois} {d.year}"
    # Chinois : du grand au petit, et le jour de la semaine À LA FIN. Ce n'est
    # pas une variante de présentation, c'est l'ordre de la langue.
    return f"{d.year}年{d.month}月{d.day}日 {jour}"


# --- Le lieu -----------------------------------------------------------------

def nom_et_ville(adresse):
    """Sépare « Salle Le Baobab, 32 av. Kwame Nkrumah, Ouagadougou » en
    (« Salle Le Baobab », « Ouagadougou »).

    Le nom d'un lieu n'est pas une information, c'est une PROMESSE : « Salle Le
    Baobab », « Chapelle Saint-Antoine », « Domaine des Cèdres » annoncent
    chacun une soirée différente avant même la date. Le numéro de rue, lui,
    n'annonce rien — et il vit sur la page, que le QR ouvre
    (docs/DATES_ET_LIEUX.md §2).

    `invitations._lieu_court` faisait déjà ce découpage, sous la contrainte :
    les adresses ne tenaient pas sur la carte. On le rend explicite, et on
    rend les deux rangs séparément pour qu'un modèle puisse les composer
    différemment — le nom en serif, la ville en capitales espacées.
    """
    bouts = [b.strip() for b in (adresse or "").split(",") if b.strip()]
    if not bouts:
        return "", ""
    if len(bouts) == 1:
        return bouts[0], ""
    return bouts[0], bouts[-1]


# --- Ce que le document peut employer ----------------------------------------

def champs(evenement, langue="fr"):
    """Tous les rangs, prêts à être posés par un modèle.

    Chaque champ existe pour une raison de composition, pas par confort :
    sans `jour`, `mois` et `annee` séparés, la date en croix est
    inconstructible.
    """
    d = analyser(evenement.get("date_ceremonie"))
    lg = _langue(langue)
    lieu, ville = nom_et_ville(evenement.get("lieu_ceremonie"))
    lieu_r, ville_r = nom_et_ville(evenement.get("lieu_reception"))
    return {
        "date": phrase(evenement.get("date_ceremonie"), lg),
        "jour_semaine": JOURS[lg][d.weekday()] if d else "",
        "jour": _quantieme(d.day, lg) if d else "",
        "mois": MOIS[lg][d.month - 1] if d else "",
        "annee": str(d.year) if d else "",
        "heure": heure(evenement.get("heure_ceremonie"), lg),
        "lieu": lieu,
        "ville": ville,
        "heure_reception": heure(evenement.get("heure_reception"), lg),
        "lieu_reception": lieu_r,
        "ville_reception": ville_r,
    }
