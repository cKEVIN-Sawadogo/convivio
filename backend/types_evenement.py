"""
Registre des types d'événements.

Le cœur du système (invités, QR signé, génération, pointage, paiement) est
identique pour tous les types. Seuls changent : les libellés de saisie,
la phrase d'invitation par défaut, et le mode d'identité (un titre simple
ou deux noms comme pour un mariage).

Ajouter un type = ajouter une entrée ici. Aucun autre code à toucher.
"""

TYPES = {
    "mariage": {
        "nom": "Mariage",
        "double_nom": True,                 # deux champs (marié / mariée)
        "libelle_a": "Prénom du marié",
        "libelle_b": "Prénom de la mariée",
        "intro": "Vous etes convie au mariage de",
        "mot_invite": "invité",
        # Identité visuelle par défaut (modifiable par l'organisateur)
        "design": {"theme": "classique", "primaire": "#C9A24B", "secondaire": "#23190F", "motif": "♥"},  # ♥
    },
    "anniversaire": {
        "nom": "Anniversaire",
        "double_nom": False,
        "libelle_titre": "Intitulé (ex. Les 50 ans de Paul)",
        "intro": "Vous etes convie a l'anniversaire de",
        "mot_invite": "invité",
        "design": {"theme": "bandeau", "primaire": "#E0567A", "secondaire": "#2B1B2E", "motif": "★"},  # ★
    },
    "bapteme": {
        "nom": "Baptême",
        "double_nom": False,
        "libelle_titre": "Prénom de l'enfant",
        "intro": "Vous etes convie au bapteme de",
        "mot_invite": "invité",
        "design": {"theme": "clair", "primaire": "#6FA8DC", "secondaire": "#FAF3E9", "motif": "✿"},  # ✿
    },
    "gala": {
        "nom": "Gala / soirée d'entreprise",
        "double_nom": False,
        "libelle_titre": "Nom de l'événement",
        "intro": "Vous etes convie a",
        "mot_invite": "participant",
        "design": {"theme": "classique", "primaire": "#C8A24B", "secondaire": "#10141A", "motif": "◆"},  # ◆
    },
    "conference": {
        "nom": "Conférence / séminaire",
        "double_nom": False,
        "libelle_titre": "Titre de la conférence",
        "intro": "Invitation a",
        "mot_invite": "participant",
        "design": {"theme": "minimal", "primaire": "#2563EB", "secondaire": "#0F172A", "motif": ""},
    },
    "concert": {
        "nom": "Concert / événement payant",
        "double_nom": False,
        "libelle_titre": "Nom de l'événement",
        "intro": "Vous etes convie a",
        "mot_invite": "détenteur du billet",
        "design": {"theme": "bandeau", "primaire": "#F2C037", "secondaire": "#161616", "motif": "♪"},  # ♪
    },
}

DEFAUT = "mariage"


def config(type_id):
    return TYPES.get(type_id or DEFAUT, TYPES[DEFAUT])


def liste():
    return [{"id": k, **v} for k, v in TYPES.items()]


def titre_evenement(event: dict) -> str:
    """Titre principal affiché sur l'invitation, selon le type."""
    t = (event.get("titre") or "").strip()
    if t:
        return t
    # Rétro-compatibilité mariage : deux noms combinés.
    nm = (event.get("nom_marie") or "").strip()
    nf = (event.get("nom_mariee") or "").strip()
    couple = f"{nm} & {nf}".strip(" &")
    return couple or "Notre événement"


def intro_par_defaut(type_id) -> str:
    return config(type_id).get("intro", "Vous etes convie a")


def design(type_id) -> dict:
    return config(type_id).get("design", {"theme": "classique", "primaire": "#C9A24B",
                                          "secondaire": "#23190F", "motif": ""})


def motif(type_id) -> str:
    return design(type_id).get("motif", "")
