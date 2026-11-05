"""
Le studio de cartes, côté service : ce que l'API appelle (ADR-004, étape 4).

Ce que ce module est
--------------------
La jonction. Huit modules du studio existaient et se parlaient dans un script
de fumée ; aucun n'était joignable depuis le produit. Ce fichier est le seul
endroit où le studio rencontre un compte, un événement et une transaction.

    modeles       ─┐
    carte_document ├─→  ICI  ←─  app.py (routes)
    carte_rendu   ─┤
    carte_tampon  ─┘

Ce qu'il n'est PAS
------------------
Il ne génère pas les cartes d'un événement entier. Trois cents rendus Node ne
tiennent pas dans une requête HTTP, et l'ADR-004 §12 le dit : la génération de
masse attend ADR-001 (file d'attente et worker). Ici, on rend UNE carte —
l'aperçu que l'organisateur regarde pendant qu'il compose. C'est une limite
assumée, pas un oubli ; `apercu` la fait respecter en ne bouclant sur rien.

Les trois règles qui expliquent le reste du fichier
----------------------------------------------------
1. **Rien n'est enregistré qui ne soit passé par `carte_document.valider`.**
   Le document arrive d'un navigateur : c'est une entrée utilisateur, au même
   titre qu'un formulaire. Le bloc d'accès porte le QR qui ouvre la porte.
2. **Un avertissement n'est pas un refus.** `valider` protège la porte et
   refuse. `avertissements` parle de beauté d'impression et laisse décider —
   c'est la carte de l'organisateur (registre B).
3. **Le catalogue est calculé, donc il se mémorise.** `modeles.catalogue()`
   compose chaque combinaison et mesure des polices ; le rappeler à chaque
   frappe de l'éditeur serait payer un calcul pour une réponse qui ne change
   qu'au déploiement.
"""

import base64
import io
import json
import os
from datetime import datetime, timezone

import carte_document as cd
import carte_rendu
import config
import modeles
import ornements
import storage

# La police du code écrit sous le QR — le repli de la porte quand un écran est
# fissuré. `carte_tampon` refuse de rendre plutôt que de retomber en silence
# sur une fonte par défaut : un code illisible n'est pas un code.
RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
POLICE_CODE = os.path.join(RACINE, "polices", "Inter-Regular.ttf")

# Résolution de l'aperçu. 150 ppp suffit à juger une composition à l'écran ;
# l'impression demandera 300 et passera par le worker, pas par une requête.
PPP_APERCU = 150

# Résolution des invitations RÉELLES — celles qu'un invité reçoit.
#
# 260 et non 150, et le nombre n'est pas choisi : c'est celui du moteur
# historique. Il rend 1080 × 1530 px pour un A6, soit 261 ppp. Livrer le studio
# à 150 aurait dégradé le produit d'un tiers sans que personne ne le décide —
# la pire façon de remplacer un moteur par un autre.
#
# Et pas 300 non plus : 300 ppp sur un A5 fait 1748 × 2480 px, environ 2 Mo par
# face. Trois cents invités, deux faces, et le stockage d'un seul événement
# passe le gigaoctet. L'impression est un autre chemin, et il n'existe pas
# encore.
PPP_GENERATION = int(getattr(config, "STUDIO_PPP_GENERATION", 260))

# Combien d'invités par requête, sur le chemin studio.
#
# Le moteur historique en traite quarante sans peine : une carte Pillow coûte
# quelques dizaines de millisecondes. Une carte de studio coûte DEUX rendus
# Node plus un tampon Pillow — un ordre de grandeur au-dessus. Le front boucle
# déjà (`offset`, `limite`), donc la seule chose à faire est de lui donner un
# lot à sa mesure, et non de recopier un plafond calibré pour un autre moteur.
#
# C'est aussi ce qui rend la bascule tenable sans ADR-001 : ce ne sont jamais
# trois cents rendus dans une requête, c'est six.
LOT_MAX = int(getattr(config, "STUDIO_LOT_MAX", 6))

FORMATS_USUELS = [
    {"id": "a6", "nom": "A6", "largeur": 105.0, "hauteur": 148.0},
    {"id": "a6_paysage", "nom": "A6 paysage", "largeur": 148.0, "hauteur": 105.0},
    {"id": "carre_140", "nom": "Carré 140", "largeur": 140.0, "hauteur": 140.0},
    {"id": "din_long", "nom": "DIN long", "largeur": 99.0, "hauteur": 210.0},
    {"id": "a5", "nom": "A5", "largeur": 148.0, "hauteur": 210.0},
]


class Refus(ValueError):
    """L'entrée ne convient pas. Le message est destiné à l'organisateur."""


class Conflit(Exception):
    """Le document a changé depuis que l'éditeur l'a chargé.

    Ce n'est pas une erreur technique : c'est du travail qu'on refuse de
    perdre. Deux onglets ouverts sur le même studio, et sans cette exception
    le second enregistrement écrase le premier — sans bruit, sans trace, et
    l'organisateur ne s'en aperçoit qu'en cherchant une modification qu'il
    croyait avoir faite.
    """


# --- Lecture et écriture du document ----------------------------------------

def lire(evenement):
    """Le document de cet événement, ou None. Ne lève jamais.

    Un document illisible en base (corruption, migration bâclée) est traité
    comme absent plutôt que comme une panne : l'organisateur retrouve un
    studio vide, pas une page d'erreur dont il ne peut rien faire.
    """
    if not evenement.carte_doc:
        return None
    try:
        return json.loads(evenement.carte_doc)
    except (ValueError, TypeError):
        return None


def etat(evenement, pour_impression=True):
    """Ce que l'éditeur affiche à l'ouverture : le document ET ses défauts."""
    doc = lire(evenement)
    if doc is None:
        return None
    return {
        "document": doc,
        "maj_le": _iso(evenement.carte_maj_le),
        "avertissements": cd.avertissements(doc, pour_impression=pour_impression),
        # LA ZONE INTERDITE, CALCULÉE ICI ET NON DANS LE NAVIGATEUR.
        #
        # L'éditeur doit la dessiner : on ne demande pas à quelqu'un d'éviter
        # un obstacle qu'on lui cache. Mais la reproduire en JavaScript
        # reviendrait à tenir deux fois la même règle de registre A — et
        # `rect_acces` n'est pas une formule évidente : elle empile le code
        # sous le QR, la zone de silence, puis le cartouche, et l'empreinte
        # réelle vaut un tiers de plus que la taille déclarée. Une copie
        # dériverait, et elle dériverait en dessinant l'obstacle PLUS PETIT
        # qu'il n'est : l'organisateur poserait son bloc dans un espace que
        # l'écran dit libre et que le serveur refuse.
        #
        # Le serveur reste seul juge au moment d'enregistrer. Ceci n'est que
        # la même vérité, dessinée.
        "zone_interdite": _zone_interdite(doc),
        # Les emplacements de photo encore vides (§5.5). L'éditeur les dit
        # AVANT qu'on clique sur « générer » : apprendre qu'il manque une
        # photo au moment de lancer trois cents rendus, c'est l'apprendre une
        # étape trop tard.
        "emplacements_vides": cd.emplacements_vides(doc),
        # D'où la carte est partie. Informatif : l'éditeur peut écrire
        # « Modèle : La croix — Or sur ivoire » en tête. Une carte composée à
        # la main n'a pas d'origine, et `None` le dit mieux qu'une chaîne vide.
        "origine": origine(evenement),
        # CE QUE LE STUDIO PLEIN ÉCRAN DESSINE (ADR-005).
        #
        # Le navigateur rend la carte du spécimen, comme l'aperçu serveur.
        # Les VALEURS viennent d'ici, calculées par la fonction qu'emploie la
        # génération : les dates sont CONSTRUITES par langue (carte_dates),
        # et une seconde implémentation en JavaScript dériverait sur
        # l'espagnol ou le chinois avant de dériver sur le français. Seule la
        # SUBSTITUTION est refaite côté navigateur, tenue identique par des
        # vecteurs communs (vecteurs_personnaliser.py).
        "personnalisation": personnalisation(evenement),
    }


def _evenement_pour_rendu(evenement):
    ev = evenement.to_dict()
    ev["id"] = evenement.id
    return ev


def personnalisation(evenement):
    """`{langue, rtl, valeurs}` — le spécimen, dans la langue de l'événement."""
    langue = evenement.langue or "fr"
    return {
        "langue": langue,
        "rtl": carte_rendu.est_rtl(langue),
        "valeurs": carte_rendu.valeurs_invite(
            SPECIMEN, langue, _evenement_pour_rendu(evenement)),
    }


def _zone_interdite(doc):
    """Le rectangle du bloc d'accès, en millimètres, tel que le validateur le
    voit. `{face, x, y, largeur, hauteur}` — la face compte : le bloc ne vit
    que sur l'une des deux, et l'autre est entièrement libre."""
    x1, y1, x2, y2 = cd.rect_acces(doc["acces"])
    return {"face": doc["acces"]["face"],
            "x": round(x1, 3), "y": round(y1, 3),
            "largeur": round(x2 - x1, 3), "hauteur": round(y2 - y1, 3)}


def origine(evenement):
    """Le modèle dont cette carte est partie, ou None.

    Séparément, jamais concaténé : un « croix.or_ivoire » dirait que la
    combinaison plaît sans dire si c'est la croix ou l'or, et les deux ne
    coûtent pas la même chose à entretenir (STRUCTURES_ET_HABILLAGES §8).
    """
    if not evenement.carte_structure:
        return None
    return {"structure": evenement.carte_structure,
            "habillage": evenement.carte_habillage,
            "id": f"{evenement.carte_structure}.{evenement.carte_habillage}"}


def enregistrer(session, evenement, brut, maj_le_attendu=None, origine=None):
    """Valide puis enregistre. Renvoie le même bloc que `etat`.

    `origine` : `(structure, habillage)` quand l'enregistrement PART d'un
    modèle. Absente, l'origine en place n'est pas touchée — et c'est délibéré.
    Un organisateur qui déplace un bloc n'a pas changé de modèle de départ ;
    la question posée est « d'où sont-ils partis ? », pas « à quoi leur carte
    ressemble-t-elle encore ? ». Effacer l'origine à la première retouche
    reviendrait à ne mesurer que les cartes que personne n'a ouvertes.

    `maj_le_attendu` : l'horodatage que l'éditeur croit avoir en main. Fourni
    et périmé → `Conflit`. Absent → on écrase, et c'est le choix de l'appelant
    (un script, un test, un client qui sait ce qu'il fait).

    On enregistre le document NORMALISÉ, jamais celui reçu. `valider` recopie
    champ par champ : ce qui entre en base ne contient donc que des clés
    connues. Un client qui glisserait un champ supplémentaire ne le retrouve
    pas — il n'y a pas de recoin où quelque chose puisse se cacher jusqu'au
    rendu.
    """
    if maj_le_attendu is not None and _iso(evenement.carte_maj_le) != maj_le_attendu:
        raise Conflit(
            "Cette carte a été modifiée ailleurs depuis que vous l'avez ouverte. "
            "Rechargez pour voir la version en cours — sinon vous effaceriez "
            "un travail qui n'est pas le vôtre.")

    try:
        doc = cd.valider(brut, evenement.id)
    except cd.DocumentInvalide as e:
        raise Refus(str(e)) from e

    serialise = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
    # Le plafond se vérifie sur ce qu'on ÉCRIT, pas sur ce qu'on a reçu. Un
    # document reçu sous la limite peut la dépasser une fois normalisé (les
    # valeurs par défaut sont ajoutées ici).
    if len(serialise.encode("utf-8")) > cd.MAX_OCTETS:
        raise Refus("Cette carte est trop lourde une fois normalisée "
                    f"(maximum {cd.MAX_OCTETS // 1024} Ko).")

    evenement.carte_doc = serialise
    evenement.carte_maj_le = datetime.now(timezone.utc)
    if origine is not None:
        evenement.carte_structure, evenement.carte_habillage = origine
    session.commit()
    return etat(evenement)


def supprimer(session, evenement):
    """Efface la carte. Renvoie True si quelque chose a été effacé.

    Geste destructeur : la route exige une confirmation explicite. Ici on ne
    fait qu'exécuter — la question se pose une fois, à la frontière.
    """
    if not evenement.carte_doc:
        return False
    evenement.carte_doc = ""
    evenement.carte_maj_le = None
    # L'origine part avec la carte. Elle dit d'où une carte EST partie ; sans
    # carte, elle ne dit plus rien et fausserait le compte — on aurait des
    # modèles « choisis » par des événements qui n'ont pas de carte.
    evenement.carte_structure = ""
    evenement.carte_habillage = ""
    session.commit()
    return True


# --- Partir d'un modèle ------------------------------------------------------

def depuis_modele(session, evenement, modele_id, format_mm=None):
    """Compose un modèle du catalogue et l'enregistre comme carte de l'événement.

    `modele_id` s'écrit « structure.habillage » — l'identifiant que
    `modeles.catalogue()` publie, pour que le client renvoie ce qu'il a reçu
    plutôt que de recomposer une chaîne de son côté.

    Le format est appliqué APRÈS composition, par `adapter_format`, qui
    revalide. Une combinaison qui ne survit pas au format est refusée ici, en
    toutes lettres, plutôt que silencieusement déformée : `tient_au_format`
    explique pourquoi une carte paysage ne devient pas une carte portrait en
    changeant deux nombres.
    """
    if not isinstance(modele_id, str) or modele_id.count(".") != 1:
        raise Refus("Identifiant de modèle attendu, sous la forme « structure.habillage ».")
    structure_id, habillage_id = modele_id.split(".")

    try:
        doc = modeles.composer(structure_id, habillage_id,
                               langue=evenement.langue or "fr")
    except modeles.ModeleInvalide as e:
        raise Refus(str(e)) from e

    if format_mm:
        largeur, hauteur = format_mm
        try:
            doc = cd.adapter_format(doc, largeur, hauteur, evenement.id)
        except cd.DocumentInvalide as e:
            raise Refus(
                f"Le modèle « {modele_id} » ne tient pas en "
                f"{largeur:g} × {hauteur:g} mm : {e}") from e

    # Pas de garde de concurrence : partir d'un modèle est un geste EXPLICITE
    # de remplacement. La route prévient avant, comme pour la suppression.
    #
    # C'est ICI, et seulement ici, que l'origine s'écrit : c'est le seul moment
    # où un organisateur CHOISIT un modèle. Tout le reste est de l'édition.
    return enregistrer(session, evenement, doc,
                       origine=(structure_id, habillage_id))


def changer_format(session, evenement, largeur_mm, hauteur_mm):
    """Transpose la carte existante vers un autre format, ou refuse."""
    doc = lire(evenement)
    if doc is None:
        raise Refus("Aucune carte à transposer.")
    try:
        doc = cd.adapter_format(doc, largeur_mm, hauteur_mm, evenement.id)
    except cd.DocumentInvalide as e:
        raise Refus(str(e)) from e
    return enregistrer(session, evenement, doc)


# --- Le catalogue, mémorisé --------------------------------------------------

_CATALOGUE = {}
# Le cache est borné. Le format vient du client : sans borne, une boucle de
# formats légèrement différents ferait grossir un dictionnaire de processus
# jusqu'à la fin des temps. 64 entrées couvrent largement les formats réels.
_CATALOGUE_MAX = 64


def catalogue(type_evenement=None, format_mm=None):
    """Les modèles disponibles, pour ce type et ce format.

    Mémorisé par processus. Le catalogue ne dépend que de fichiers versionnés
    (structures, habillages, registre des polices) : il ne peut changer qu'au
    déploiement, qui redémarre les processus. `modeles.vider_cache()` reste la
    porte de sortie pour les tests.
    """
    cle = (type_evenement or "", _arrondi(format_mm))
    if cle not in _CATALOGUE:
        if len(_CATALOGUE) >= _CATALOGUE_MAX:
            _CATALOGUE.clear()
        _CATALOGUE[cle] = modeles.catalogue(type_evenement, format_mm)
    return _CATALOGUE[cle]


def vider_cache():
    _CATALOGUE.clear()
    modeles.vider_cache()


def _arrondi(format_mm):
    """Le dixième de millimètre. En deçà, deux formats sont le même format —
    et faire deux entrées de cache pour 105,00 et 105,001 mm serait offrir une
    clé de cache à qui voudrait la remplir."""
    if not format_mm:
        return None
    return (round(float(format_mm[0]), 1), round(float(format_mm[1]), 1))


# --- Ce que l'éditeur a besoin de savoir -------------------------------------

def ornements_pour_le_moteur():
    """`{id: {svg, mise_a_l_echelle}}` — lu une fois par processus.

    Les fichiers sont versionnés avec le code : ils ne changent qu'au
    déploiement, qui redémarre le processus.
    """
    global _ORNEMENTS_MOTEUR
    if _ORNEMENTS_MOTEUR is None:
        dossier = os.path.dirname(ornements.CHEMIN_REGISTRE)
        reg = ornements.charger_registre()
        _ORNEMENTS_MOTEUR = {}
        for ident, e in reg["ornements"].items():
            with open(os.path.join(dossier, e["fichier"]), encoding="utf-8") as f:
                _ORNEMENTS_MOTEUR[ident] = {
                    "svg": f.read(),
                    "mise_a_l_echelle": e.get("mise_a_l_echelle"),
                    # Où l'ornement ne pose PAS d'encre, en proportions : le
                    # navigateur en a besoin pour juger, comme
                    # `carte_document.couvre`, si un cadre recouvre le QR.
                    "zone_libre": e.get("zone_libre"),
                }
    return _ORNEMENTS_MOTEUR


_ORNEMENTS_MOTEUR = None


def chemin_police(fichier):
    """Le chemin d'un fichier de police DÉCLARÉ au registre, ou None.

    Liste blanche, pas nettoyage de chemin : on ne sert que les noms exacts du
    registre. `../../etc/passwd`, un nom inconnu ou une police retirée du
    registre donnent None — il n'y a rien à « assainir » quand on ne compare
    qu'à une liste fermée.
    """
    declares = {e.get("fichier") for e in cd.charger_registre()["polices"].values()}
    if fichier not in declares:
        return None
    chemin = os.path.join(os.path.dirname(cd.CHEMIN_REGISTRE), fichier)
    return chemin if os.path.isfile(chemin) else None


def palette():
    """Tout ce que l'éditeur charge une fois, au démarrage.

    Une seule route plutôt que cinq : ces cinq listes ne bougent qu'ensemble
    (elles viennent des mêmes fichiers versionnés), et un éditeur qui les
    récupère par cinq requêtes finit un jour avec quatre à jour et une en
    retard — donc avec un aperçu qui ne correspond plus au serveur.

    Les planchers sont publiés parce que l'éditeur doit EMPÊCHER, pas
    seulement signaler : proposer un corps de 12 pt sur un rôle qui ne descend
    pas sous 23,8 conduit tout droit à un refus incompréhensible à
    l'enregistrement.
    """
    registre = cd.charger_registre()
    polices = []
    for jeton, entree in sorted(registre["polices"].items()):
        polices.append({
            "jeton": jeton,
            "famille": entree.get("famille", jeton),
            "graisse": entree.get("graisse", "normal"),
            "style": entree.get("style", "normal"),
            "scripts": entree.get("scripts") or [],
            "corps_min_pt": entree.get("corps_min_pt"),
            "palier": entree.get("palier", "libre"),
            # ADR-005 : le navigateur charge CE fichier par `FontFace`, le
            # même que le service de rendu enregistre. Mêmes octets des deux
            # côtés, ou les mesures de texte divergent (ADR-004 §2.2).
            "fichier": entree.get("fichier"),
            "url": f"/api/studio/polices/{entree.get('fichier')}",
        })
    return {
        "version": cd.VERSION,
        "polices": polices,
        "appariements": registre.get("appariements") or {},
        "replis": registre.get("replis") or {},
        "ornements": sorted(ornements.IDENTIFIANTS),
        # Les SVG eux-mêmes, et leur consigne d'échelle : ce que
        # `peuplerScene` reçoit côté serveur, le navigateur le reçoit ici.
        # Dans la palette plutôt que par une route à part, pour la raison
        # écrite plus haut — des listes chargées séparément se désaccordent.
        "ornements_moteur": ornements_pour_le_moteur(),
        "marqueurs": sorted(cd.MARQUEURS),
        "planchers_roles": modeles.planchers_des_roles(),
        "formats": FORMATS_USUELS,
        "limites": {
            "octets": cd.MAX_OCTETS,
            "objets_par_face": cd.MAX_OBJETS_PAR_FACE,
            "texte": cd.MAX_TEXTE,
            "corps_pt_min": cd.CORPS_PT_MIN,
            "corps_pt_max": cd.CORPS_PT_MAX,
            "format_mm_min": cd.FORMAT_MM_MIN,
            "format_mm_max": cd.FORMAT_MM_MAX,
            "qr_mm_min": cd.QR_MM_MIN,
            "epaisseur_mm_min": cd.EPAISSEUR_MM_MIN,
        },
    }


# --- L'aperçu ----------------------------------------------------------------

# L'invité par défaut de l'aperçu. Ce n'est pas « Jean Dupont », et le choix
# est délibéré : un spécimen court fait croire que tout tient. Les noms
# composés sont la norme dans le public visé, et c'est sur eux que la
# composition casse. L'organisateur doit voir le cas difficile en premier, pas
# le découvrir sur trois cents cartes déjà imprimées.
SPECIMEN = {
    "prenom": "Marie-Christine",
    "nom": "Ouédraogo-Kaboré",
    "code": "SPECIMEN",
    "table": "12",
    "cote": "",
    "accompagnants_max": 2,
}


def apercu(evenement, invite=None, face=None, ppp=PPP_APERCU, rapport=None,
           brut=None, avertissements=None):
    """Rend UNE carte. Renvoie `{face: octets PNG}`.

    `rapport` : liste optionnelle qui reçoit ce que l'ajustement du texte a dû
    faire — rétrécir, replier, ou COUPER. Le troisième perd de l'information
    et c'est le seul qui compte vraiment : « Awa Ouédraogo » sorti « Awa… »
    ne se voit pas dans un code de retour 200. L'appelant qui la passe la
    remonte à l'organisateur ; l'aperçu qui ne dit rien est un aperçu qui ment.

    `brut` : un document QUI N'EST PAS ENREGISTRÉ, tel que l'éditeur l'a en
    main. Sans lui, l'aperçu ne sait rendre que ce qui est déjà en base — et
    un éditeur devrait écrire avant de montrer, c'est-à-dire écrire à chaque
    déplacement de bloc. On rendrait la carte modifiable et l'annulation
    impossible.

    IL PASSE PAR LA MÊME PORTE QUE L'ENREGISTREMENT. `valider` n'est pas une
    politesse qu'on abrège parce que « ce n'est qu'un aperçu » : c'est ici que
    le registre A refuse un QR recouvert. Un aperçu qui accepterait ce que
    l'enregistrement refuse apprendrait à l'organisateur un geste qui ne
    marchera pas, et il ne le découvrirait qu'au moment d'enregistrer, son
    travail déjà fait. Le rendu ne voit donc jamais le document reçu, mais le
    document NORMALISÉ — le même que celui qui serait allé en base.

    `avertissements` : liste optionnelle qui reçoit le registre B (ce qui
    n'empêche pas d'enregistrer mais abîmera l'impression). L'appelant les
    remonte ; l'éditeur les affiche pendant qu'on compose, pas après.
    """
    if brut is not None:
        try:
            # L'identifiant de l'événement n'est pas décoratif : c'est lui qui
            # borne les clés d'image à CE stockage. L'oublier ici aurait rendu
            # l'aperçu plus permissif que l'enregistrement — sur le point
            # précis (une image d'un autre événement, ou d'ailleurs) où la
            # permissivité se paie le plus cher.
            doc = cd.valider(brut, evenement.id)
        except cd.DocumentInvalide as e:
            raise Refus(str(e)) from e
        if avertissements is not None:
            avertissements.extend(cd.avertissements(doc))
    else:
        doc = lire(evenement)
    if doc is None:
        raise Refus("Aucune carte composée pour cet événement.")

    if face is not None:
        if face not in doc["faces"]:
            raise Refus(f"Cette carte n'a pas de face « {face} ».")
        doc = dict(doc, faces={face: doc["faces"][face]})
        # Le bloc d'accès vit sur UNE face. Demander l'autre seule laisserait
        # `rendre_invitation` chercher une face absente.
        if doc["acces"]["face"] != face:
            doc = dict(doc, acces=dict(doc["acces"], face=face))

    # Le même dictionnaire que `personnalisation` : le spécimen du serveur et
    # celui du navigateur partent des mêmes données d'événement.
    ev = _evenement_pour_rendu(evenement)
    return carte_rendu.rendre_invitation(
        doc,
        invite or SPECIMEN,
        evenement.cle_hmac,
        evenement.id,
        langue=evenement.langue or "fr",
        ppp=_ppp_borne(ppp),
        chemin_police=POLICE_CODE if os.path.exists(POLICE_CODE) else None,
        evenement=ev,
        rapport=rapport,
    )


# --- La génération réelle ----------------------------------------------------

PLANCHE_GOUTTIERE = 20
PLANCHE_FOND = (180, 175, 168)


def generer_pour(evenement, invite, rapport=None):
    """Les fichiers d'UN invité, prêts à ranger : `{recto, verso?, apercu}`.

    Même contrat de sortie que `invitations.generer_images`, et c'est
    délibéré : les routes qui servent les images, la purge RGPD qui supprime
    par préfixe, le retrait d'un invité, l'envoi WhatsApp — tout cela lit
    `{evenement}/{code}/{recto|verso|apercu}.png`. Changer ces noms ferait
    passer des fichiers hors de portée de la purge, sans que rien ne le
    signale (voir `carte_rendu.cle_stockage`).

    Un moteur qui se substitue à un autre doit tenir les promesses de l'autre
    avant de tenir les siennes.

    ⚠ LA CARTE INCOMPLÈTE S'ARRÊTE ICI, ET PAS PLUS LOIN.
    Un emplacement de photo vide s'enregistre et se montre (§5.5) — mais il
    n'est pas rendu trois cents fois. À l'aperçu, la hachure dit « il manque
    une photo » ; sur un carton posté, elle ne dit plus rien à personne, elle
    est juste une carte ratée. Et contrairement à un défaut d'écran, ça ne se
    rattrape pas : les invitations sont parties.

    C'est le refus plutôt que le résultat faux — la même décision que le bouton
    grisé du livre photo (EXCELLENCE.md §4) : on n'encaisse pas ce qu'on ne
    peut pas honorer.
    """
    manques = cd.emplacements_vides(lire(evenement) or {"faces": {}})
    if manques:
        raise Refus(
            f"Cette carte attend encore {len(manques)} photo(s). "
            "Ouvrez le studio, déposez-les dans les emplacements en pointillés, "
            "puis relancez la génération.")
    faces = apercu(evenement, invite=invite, ppp=PPP_GENERATION, rapport=rapport)
    sorties = dict(faces)
    sorties["apercu"] = _planche(faces)
    return sorties


def _planche(faces):
    """Recto et verso côte à côte, sur un fond neutre.

    C'est la vignette que le tableau de bord affiche depuis toujours. On la
    reconstruit ici plutôt que d'appeler celle du moteur historique : la
    sienne est calée sur SES dimensions fixes (1080 × 1530), et une carte de
    studio peut être carrée, en billet ou en A5.
    """
    from PIL import Image

    images = [Image.open(io.BytesIO(faces[f])) for f in ("recto", "verso")
              if f in faces]
    if not images:
        raise Refus("Aucune face rendue.")
    g = PLANCHE_GOUTTIERE
    largeur = sum(i.width for i in images) + g * (len(images) + 1)
    hauteur = max(i.height for i in images) + g * 2
    planche = Image.new("RGB", (largeur, hauteur), PLANCHE_FOND)
    x = g
    for image in images:
        planche.paste(image, (x, g))
        x += image.width + g
    tampon = io.BytesIO()
    planche.save(tampon, format="PNG")
    return tampon.getvalue()


def coupes(rapport):
    """Les ajustements qui ont PERDU de l'information, et eux seuls.

    Rétrécir et replier ne coûtent rien : le texte est toujours là. Couper
    perd un morceau de nom — « Awa Ouédraogo » sorti « Awa… » — et c'est le
    seul qui parte chez un invité sans que rien ne le signale. En génération
    de masse, il ne s'agit plus d'un aperçu qu'on regarde : trois cents cartes
    sont écrites d'un coup, et personne ne les ouvre une par une.
    """
    return [a for a in (rapport or []) if a.get("action") == "couper"]


def _ppp_borne(ppp):
    """L'aperçu ne sert pas à fabriquer un fichier d'impression.

    Sans borne haute, `?ppp=1200` sur un A5 demande une image de 5000 × 7000
    pixels au service de rendu — une requête bon marché à écrire, coûteuse à
    servir, et répétable. La borne n'est pas une limitation de confort : c'est
    ce qui empêche l'aperçu de devenir un levier.
    """
    try:
        ppp = int(ppp)
    except (TypeError, ValueError):
        return PPP_APERCU
    return max(72, min(300, ppp))


def entete_rapport(rapport):
    """Le rapport d'ajustements, encodé pour un en-tête HTTP.

    Même forme que `X-Ajustements` entre le service de rendu et le backend :
    une seule convention sur toute la chaîne, du Node au navigateur.
    """
    if not rapport:
        return None
    brut = json.dumps(rapport, ensure_ascii=False, separators=(",", ":"))
    return base64.b64encode(brut.encode("utf-8")).decode("ascii")


# --- Le dépôt d'une image dans un emplacement (lot 2.1, 2026-10-28) --------

# Le côté long, en pixels. Le plus grand emplacement plausible couvre un A5 à
# fond perdu (154 × 216 mm) ; à la résolution de génération (260 ppp) cela
# fait 2 211 px. 2 600 laisse de la marge pour un zoom, sans stocker les
# 4 000 px d'un téléphone — qui seraient lus et inlinés à CHAQUE rendu, une
# fois par invité, et feraient sauter `carte_rendu.MAX_IMAGES_OCTETS`.
DEPOT_COTE_MAX = int(getattr(config, "STUDIO_DEPOT_COTE_MAX", 2600))
DEPOT_QUALITE = 88
# Un plafond par événement : sans lui, une boucle de dépôts remplit le
# stockage d'un seul compte. Quarante, c'est dix cartes refaites quatre fois.
DEPOT_MAX_PAR_EVENEMENT = int(getattr(config, "STUDIO_DEPOT_MAX", 40))


def _aplatir(img):
    """Une image à transparence, posée sur du BLANC, pas sur du noir.

    `convert("RGB")` jette simplement le canal alpha : les pixels
    transparents d'un PNG gardent leur couleur cachée, presque toujours le
    noir. Un portrait détouré deviendrait une silhouette sur fond noir.
    """
    from PIL import Image
    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        rgba = img.convert("RGBA")
        fond = Image.new("RGB", rgba.size, (255, 255, 255))
        fond.paste(rgba, mask=rgba.split()[-1])
        return fond
    return img.convert("RGB")


def deposer_image(evenement, flux):
    """Réencode une image téléversée et la range. Renvoie `{cle, largeur_px, hauteur_px}`.

    La clé dérive du CONTENU réencodé (`{ev}/carte/<empreinte>.jpg`) :
    déposer deux fois la même photo donne la même clé et un seul fichier.
    C'est l'idempotence demandée par EXCELLENCE.md §2 — un double clic, une
    connexion qui reprend, n'empilent rien.

    Le document n'est PAS modifié ici. L'éditeur tient une copie de travail
    et la garde de concurrence (`maj_le`) ; écrire le document depuis cette
    route la contournerait. On renvoie une clé, l'éditeur la pose, et
    l'enregistrement passe par `valider` comme tout le reste — qui vérifie
    au passage que la clé appartient bien à CET événement.

    Rangée sous `{ev}/carte/` : la purge RGPD efface tout `{ev}/` hors
    galerie, ces images partent donc avec l'événement.
    """
    import hashlib
    import images_sures
    try:
        img = images_sures.ouvrir(flux)
        img = _aplatir(img)
        img.thumbnail((DEPOT_COTE_MAX, DEPOT_COTE_MAX))
    except Exception as e:
        raise Refus("Cette image n'a pas pu être lue. Formats acceptés : "
                    "JPG, PNG ou WEBP.") from e
    tampon = io.BytesIO()
    img.save(tampon, format="JPEG", quality=DEPOT_QUALITE)
    octets = tampon.getvalue()
    cle = f"{evenement.id}/carte/{hashlib.sha256(octets).hexdigest()[:32]}.jpg"

    st = storage.get_storage()
    deja = st.lister_prefix(f"{evenement.id}/carte/")
    if cle not in deja:
        if len(deja) >= DEPOT_MAX_PAR_EVENEMENT:
            raise Refus(
                f"Cet événement a déjà {len(deja)} images de carte, le maximum. "
                "Elles sont effacées avec l'événement ; d'ici là, réutilisez "
                "celles déjà déposées.")
        st.save(cle, octets, "image/jpeg")
    return {"cle": cle, "largeur_px": img.width, "hauteur_px": img.height}


def entete_avertissements(avertissements):
    """Le registre B, encodé pour un en-tête HTTP.

    MÊME CONVENTION QUE `X-Ajustements`, ET CE N'EST PAS DE LA COQUETTERIE.
    Un en-tête HTTP est du latin-1 sans retour à la ligne : y poser
    directement « Le filet passe à 1,8 mm du bord — l'imprimeur rognera »
    casse sur le premier accent, et un message qui contiendrait un `\\r\\n`
    (il vient d'un document que l'organisateur a écrit) découperait la réponse
    en deux. Du JSON encodé en base64 ferme les deux portes d'un coup, et
    l'éditeur décode déjà cette forme pour les ajustements.
    """
    if not avertissements:
        return None
    brut = json.dumps(avertissements, ensure_ascii=False, separators=(",", ":"))
    return base64.b64encode(brut.encode("utf-8")).decode("ascii")


def _iso(quand):
    return quand.isoformat() if quand else None


# --- Interrupteur ------------------------------------------------------------

def actif():
    """Toujours vrai. `STUDIO_ACTIF` n'existe plus — 2026-08-24.

    Le drapeau avait un sens tant que le studio DOUBLAIT un chemin qui
    marchait : on pouvait l'éteindre et les organisateurs retombaient sur la
    configuration historique. Ce n'est plus le cas — le studio est le seul
    chemin vers une carte, et l'éteindre priverait tout le monde de toute
    configuration.

    Un interrupteur qui ne peut plus être actionné sans casser le produit n'est
    pas un interrupteur, c'est un piège qui attend une nuit d'incident. On le
    retire plutôt que de le laisser en place avec un commentaire disant de ne
    pas y toucher.

    La fonction demeure : une trentaine d'appels la citent, et surtout elle
    reste l'endroit où écrire une condition si le studio devait un jour
    dépendre d'autre chose — un plan payant, un quota, un incident sur le
    service de rendu.
    """
    return True
