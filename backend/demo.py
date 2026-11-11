"""
L'invitation de démonstration (ADR-006, lot 4·c).

Pourquoi elle existe
--------------------
Un visiteur qui hésite n'achète pas une liste de fonctions : il achète ce que
vivront ses invités. La vitrine lui fait donc RECEVOIR une invitation —
celle d'Awa & Kofi — et la vivre : répondre, choisir son menu, voir sa table,
recevoir sa carte d'entrée, ouvrir la cagnotte.

Ce qu'elle garantit (registre A : rien d'improvisé)
---------------------------------------------------
1. **Aucune écriture.** Ce module ne touche ni la base ni le stockage. Il n'y a
   pas d'événement « démo » en base : un tel événement serait une cible (des
   inconnus y répondraient, y verseraient de l'argent, en liraient les
   réponses). Le contenu vit ici, en mémoire ; les réponses du visiteur
   restent dans son navigateur (frontend/src/vitrine/sourceDemo.js).
2. **Le QR n'ouvre aucune porte.** Il est signé avec CLE_DEMO, qu'aucun
   événement réel ne possède : le scanner d'une vraie fête le refuse, comme
   n'importe quelle carte d'une autre fête.
3. **C'est le vrai produit.** La page est la vraie page invité
   (pages/EventPublic.jsx, alimentée autrement) ; la carte sort du vrai moteur
   (`invitations.generer_images`) ; le décompte de la cagnotte passe par le
   vrai `frais.decompte`. Quand le produit change, la démo change avec lui.
4. **Coût borné.** La carte est rendue une fois par (langue, date) puis gardée
   en mémoire : trois langues, une date par jour. Un robot qui la demande en
   boucle ne fait travailler Pillow que trois fois par jour.
"""

import datetime
import functools

# Une clé qu'aucun événement n'a : `cle_hmac` est tirée au hasard à la
# création (models.Evenement), jamais choisie. Le scanner vérifie la signature
# avec la clé de SA fête ; celle-ci ne correspond à aucune.
CLE_DEMO = "demo-convivio-ne-vaut-aucune-porte"

# Le code d'invité affiché sous le QR : il dit ce qu'il est.
CODE_DEMO = "DEMO"

LANGUES = ("fr", "en", "es")

# Or profond : texte blanc 4,59:1 sur les boutons de la page invité (AA), et
# 4,28:1 sur le fond nuit de la carte (AA grands caractères). Le champagne de
# la vitrine (#e9c77b) tombe à 1,6:1 sous un texte blanc — illisible.
COULEUR_PRIMAIRE = "#9a6d1c"
COULEUR_SECONDAIRE = "#0d0a12"

_CONTENU = {
    "fr": {
        "sous_titre": "se disent oui",
        "lieu_ceremonie": "Chapelle du Domaine des Lanternes, Mont-Tremblant (Québec)",
        "lieu_reception": "Grande salle du Domaine des Lanternes, Mont-Tremblant (Québec)",
        "message": ("Votre présence est notre plus beau cadeau.\n"
                    "Tenue de soirée — les teintes champagne sont les bienvenues."),
        "invite": {"prenom": "Camille", "nom": "Martin"},
        "table": "Table Jasmin",
        "questions": [
            {"id": "menu", "label": "Votre menu", "type": "choix",
             "options": ["Poisson", "Volaille", "Végétarien"]},
            {"id": "allergies", "label": "Allergies ou régime particulier", "type": "texte"},
        ],
        "cagnotte": {
            "titre": "Notre voyage de noces",
            "message": "Si vous souhaitez nous gâter, nous rêvons de Zanzibar.",
            "devise": "CAD",
            "contributions": [
                ("Tante Mariam", 150, "Pour un coucher de soleil sur l'océan."),
                ("Julien & Sarah", 100, "Profitez de chaque instant !"),
                ("Les cousins d'Accra", 250, ""),
            ],
        },
    },
    "en": {
        "sous_titre": "are getting married",
        "lieu_ceremonie": "Lantern Estate Chapel, Mont-Tremblant (Quebec)",
        "lieu_reception": "Lantern Estate Great Hall, Mont-Tremblant (Quebec)",
        "message": ("Your presence is the most beautiful gift.\n"
                    "Evening attire — champagne tones are welcome."),
        "invite": {"prenom": "Jordan", "nom": "Taylor"},
        "table": "Jasmine table",
        "questions": [
            {"id": "menu", "label": "Your meal", "type": "choix",
             "options": ["Fish", "Chicken", "Vegetarian"]},
            {"id": "allergies", "label": "Allergies or dietary needs", "type": "texte"},
        ],
        "cagnotte": {
            "titre": "Our honeymoon",
            "message": "If you would like to spoil us, we dream of Zanzibar.",
            "devise": "USD",
            "contributions": [
                ("Aunt Mariam", 150, "For a sunset over the ocean."),
                ("Julian & Sarah", 100, "Enjoy every moment!"),
                ("The Accra cousins", 250, ""),
            ],
        },
    },
    "es": {
        "sous_titre": "se dan el sí",
        "lieu_ceremonie": "Capilla del Dominio de las Linternas, Mont-Tremblant (Quebec)",
        "lieu_reception": "Gran salón del Dominio de las Linternas, Mont-Tremblant (Quebec)",
        "message": ("Tu presencia es nuestro mejor regalo.\n"
                    "Traje de noche — los tonos champán son bienvenidos."),
        "invite": {"prenom": "Lucía", "nom": "García"},
        "table": "Mesa Jazmín",
        "questions": [
            {"id": "menu", "label": "Tu menú", "type": "choix",
             "options": ["Pescado", "Ave", "Vegetariano"]},
            {"id": "allergies", "label": "Alergias o dieta especial", "type": "texte"},
        ],
        "cagnotte": {
            "titre": "Nuestra luna de miel",
            "message": "Si quieres consentirnos, soñamos con Zanzíbar.",
            "devise": "EUR",
            "contributions": [
                ("Tía Mariam", 150, "Para un atardecer frente al océano."),
                ("Julián y Sara", 100, "¡Disfrutad cada momento!"),
                ("Los primos de Accra", 250, ""),
            ],
        },
    },
}

HEURE_CEREMONIE = "15:30"
HEURE_RECEPTION = "18:30"
OBJECTIF_CAGNOTTE = 5000
# Contributions visibles (500) + celles des invités qui n'ont pas laissé de
# nom : le total doit être plausible, pas égal à la somme affichée.
TOTAL_CAGNOTTE = 2340
NB_CONTRIBUTIONS = 14


def langue(brute):
    """La langue de la démo : fr, en ou es ; l'anglais pour toute autre.

    Même règle que la vitrine (textesPour) : une langue sans contenu relu
    reçoit l'anglais, pas un mélange.
    """
    return brute if brute in LANGUES else "en"


def date_fete(aujourdhui=None):
    """Un samedi environ cinq mois plus tard, en ISO.

    Une date fixe vieillirait : dans un an la démo afficherait « cet événement
    est passé », et le compte à rebours — un des moments forts de la page —
    disparaîtrait. Elle ne bouge qu'une fois par jour, ce qui borne le cache.
    """
    j = (aujourdhui or datetime.date.today()) + datetime.timedelta(days=150)
    j += datetime.timedelta(days=(5 - j.weekday()) % 7)  # samedi = 5
    return j.isoformat()


def evenement_public(lg, date_iso):
    """La forme EXACTE de GET /api/public/evenement/<id> : la page invité ne
    doit pas savoir qu'elle affiche une démo."""
    import types_evenement
    c = _CONTENU[lg]
    return {
        "id": "demo",
        "type": "mariage",
        "titre": "Awa & Kofi",
        "sous_titre": c["sous_titre"],
        "date": date_iso,
        "heure": HEURE_CEREMONIE,
        "heure_reception": HEURE_RECEPTION,
        "lieu_ceremonie": c["lieu_ceremonie"],
        "lieu_reception": c["lieu_reception"],
        "mot_hotes": types_evenement.phrase_publique("mariage"),
        "message": c["message"],
        "couleur_primaire": COULEUR_PRIMAIRE,
        "couleur_secondaire": COULEUR_SECONDAIRE,
        "theme_id": "classique",
        "motif": types_evenement.motif("mariage"),
        "galerie_active": False,
        "nb_photos": 0,
        "cagnotte_active": True,
    }


def cagnotte_publique(lg):
    """La forme de GET /api/cagnotte/<id> (vue invité)."""
    c = _CONTENU[lg]["cagnotte"]
    return {
        "active": True,
        "titre": c["titre"],
        "message": c["message"],
        "devise": c["devise"],
        "objectif": OBJECTIF_CAGNOTTE,
        "total": TOTAL_CAGNOTTE,
        "nb_contributions": NB_CONTRIBUTIONS,
        # Comme la vraie vue invité (refonte, phase 4) : qui a offert et son
        # mot, jamais combien ; et le moyen de paiement qui découle de la devise.
        "contributions": [
            {"id": f"demo-{i}", "donateur": d, "message": msg}
            for i, (d, _m, msg) in enumerate(c["contributions"])
        ],
        "moyen": "carte",
    }


def paquet(brute, aujourdhui=None):
    """Tout ce que la page de démonstration affiche, en une réponse."""
    lg = langue(brute)
    c = _CONTENU[lg]
    return {
        "langue": lg,
        "evenement": evenement_public(lg, date_fete(aujourdhui)),
        "invite": {**c["invite"], "code": CODE_DEMO, "accompagnants_max": 1,
                   "rsvp_reponse": "", "rsvp_nb": 0, "rsvp_extra": {}, "table": None},
        "questions": c["questions"],
        # La table n'est révélée qu'après « Je serai là », comme en vrai.
        "table": c["table"],
        "cagnotte": cagnotte_publique(lg),
    }


def devise(brute):
    return _CONTENU[langue(brute)]["cagnotte"]["devise"]


@functools.lru_cache(maxsize=8)
def _carte(lg, date_iso):
    import carte_dates
    import invitations
    c = _CONTENU[lg]
    ev = {
        "type": "mariage", "titre": "Awa & Kofi", "langue": lg,
        "sous_titre": c["sous_titre"],
        # Le moteur historique imprime `date_ceremonie` tel quel ; une vraie
        # fête y porte l'ISO saisi (défaut consigné, ADR-006 journal 4·c).
        # La démo lui donne la phrase construite par langue.
        "date_ceremonie": carte_dates.phrase(date_iso, lg),
        "heure_ceremonie": HEURE_CEREMONIE,
        "heure_reception": HEURE_RECEPTION,
        "lieu_ceremonie": c["lieu_ceremonie"],
        "lieu_reception": c["lieu_reception"],
        # Le même or profond que la page : le moteur historique pose
        # l'accent sur le recto nuit ET sur le verso ivoire ; le champagne
        # y tombait à 1,5:1 (essayé le 2026-11-09, illisible).
        "couleur_primaire": COULEUR_PRIMAIRE,
        "couleur_secondaire": COULEUR_SECONDAIRE,
        "message_verso": c["message"].split("\n")[0],
        "theme_id": "classique",
    }
    invite = {**c["invite"], "code": CODE_DEMO, "accompagnants_max": 1}
    return invitations.generer_images(ev, invite, CLE_DEMO, paye=True)["apercu"]


def carte_png(brute, aujourdhui=None):
    """La carte d'entrée de Camille (recto et verso), en PNG."""
    lg = langue(brute)
    return _carte(lg, date_fete(aujourdhui))


def qr_png():
    """Le QR de la carte d'entrée de démonstration. Il ne porte AUCUNE charge
    signée : il mène à la page de démonstration, rien d'autre — une capture
    d'écran de la démo ne doit jamais ouvrir une porte."""
    import io
    import qrcode
    import config
    img = qrcode.make(f"{config.PUBLIC_BASE_URL}/demo", box_size=12, border=3)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()
