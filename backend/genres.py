"""Les genres de fête de la refonte (page Autres fêtes ; ADR-007 phase 3).

Le registre des types (`types_evenement.py`) porte des appariements de polices
mesurés et des tests de rendu ; on ne l'élargit pas pour chaque occasion. Un
GENRE (fiançailles, dot, hommage…) repose donc sur un type de base existant,
et apporte ce qui doit changer : sa phrase d'invitation par défaut. Sans
elle, une annonce de funérailles dirait « Vous êtes conviés à
l'anniversaire de… ».

La phrase n'est posée que si l'organisateur n'en a pas écrit une ; il peut
toujours la changer à l'étape « La carte ».
"""

# genre -> (type de base, deux noms ?, phrase par langue)
GENRES = {
    "fiancailles": ("mariage", True, {"fr": "Vous êtes conviés aux fiançailles de", "en": "You are invited to the engagement of"}),
    "dot": ("mariage", True, {"fr": "Les deux familles vous convient à la dot et au mariage coutumier de", "en": "Both families invite you to the customary wedding of"}),
    "diplome": ("anniversaire", False, {"fr": "Venez fêter la remise de diplôme de", "en": "Come and celebrate the graduation of"}),
    "prenatal": ("bapteme", False, {"fr": "Vous êtes conviés à la fête prénatale de", "en": "You are invited to the baby shower of"}),
    "retraite": ("anniversaire", False, {"fr": "Venez fêter le départ à la retraite de", "en": "Come and celebrate the retirement of"}),
    "reunion": ("anniversaire", False, {"fr": "Toute la famille se retrouve pour", "en": "The whole family gathers for"}),
    "association": ("gala", False, {"fr": "Vous êtes conviés à", "en": "You are invited to"}),
    "hommage": ("conference", False, {"fr": "En mémoire de", "en": "In memory of"}),
    "autre": ("anniversaire", False, {"fr": "Vous êtes conviés à", "en": "You are invited to"}),
}


def resoudre(type_demande, genre_demande):
    """(type de base, genre) pour une création : un genre connu impose sa base ;
    sinon le type demandé (s'il est au registre) et pas de genre."""
    import types_evenement
    if genre_demande in GENRES:
        return GENRES[genre_demande][0], genre_demande
    if type_demande in GENRES:            # ?fete=fiancailles arrive aussi comme « type »
        return GENRES[type_demande][0], type_demande
    if type_demande in types_evenement.TYPES:
        return type_demande, ""
    return types_evenement.DEFAUT, ""


def phrase(genre, langue):
    """La phrase d'invitation par défaut du genre, dans la langue de la fête ;
    l'anglais pour une langue sans traduction, rien pour un genre inconnu."""
    g = GENRES.get(genre)
    if not g:
        return ""
    return g[2].get(langue) or g[2]["en"]


def deux_noms(type_base, genre):
    """Mariage, fiançailles, dot : deux prénoms à l'honneur. Sinon un intitulé."""
    if genre in GENRES:
        return GENRES[genre][1]
    return type_base == "mariage"
