"""
Document de carte — modèle, conversion et validation (ADR-004, étape 1).

Ce que ce module est
--------------------
La frontière entre un JSON venu d'un navigateur et notre moteur de rendu.
Rien ne se rend qui ne soit passé par `valider()`.

Pourquoi la validation vient AVANT l'éditeur
---------------------------------------------
Le bloc d'accès porte le QR signé : c'est ce qui ouvre la porte, registre A.
Un éditeur écrit d'abord et validé ensuite produit toujours la même histoire —
l'interface empêche « en principe » de casser le QR, et un jour une régression
d'interface, un raccourci clavier ou un simple `curl` le casse pour de bon.
La garantie doit vivre du côté serveur, à l'endroit par lequel tout passe.
C'est la leçon déjà apprise avec `storage.cle_sure` : on protège à la
frontière, pas au cas par cas.

Le choix de conception qui porte le reste
------------------------------------------
Le bloc d'accès n'est PAS un objet du document. Le document ne dit que : sur
quelle face, où, à quelle taille. Sa composition interne est du code.
Un bloc d'accès mal composé n'est donc pas seulement refusé — il est
**inexprimable**. Une contrainte qu'on ne peut pas écrire est plus solide
qu'une contrainte qu'on vérifie.

Unités : millimètres pour la géométrie, points pour le corps de texte.
Les pixels n'existent qu'au rendu (`mm_en_px`). Voir docs/FORMAT_DOCUMENT_CARTE.md.
"""

import json
import math
import os
import re

# --- Constantes de format ---------------------------------------------------

VERSION = 1

MM_PAR_POUCE = 25.4
MM_PAR_POINT = 25.4 / 72.0  # 1 pt = 0,352 777... mm

# Registre A — le plancher du QR.
# ⚠ VALEUR PROVISOIRE. 20 mm est l'ordre de grandeur admis pour un QR imprimé
# lu au téléphone à bout de bras. Elle DOIT être confirmée par un vrai test de
# scan en pénombre, avec le scanner du produit, avant la première carte
# imprimée. Un QR trop petit ne se voit pas à l'écran : il se découvre à la
# porte, un samedi soir, avec la file qui attend.
#
# ⚠ ET CE N'EST PAS LA TAILLE IMPRIMÉE — mesuré le 2026-10-28 (`planche_qr`).
# Ce plancher porte sur la taille DÉCLARÉE. `carte_tampon.dessiner_qr` rabat
# ensuite le dessin sur un nombre entier de pixels par module, et à 260 ppp
# un module ne vaut qu'un nombre entier de pixels. Avec l'ANCIENNE charge (le
# nom de l'invité y voyageait), un QR déclaré à 20 mm sortait entre 15,5 et
# 17,9 mm, modules de 0,29 mm. Avec la charge courte (2026-10-28), le même QR
# a des modules de 0,49 mm pour un code automatique, 0,39 mm au pire (code
# importé de 40 caractères). Ce garde-fou porte toujours sur la taille
# DÉCLARÉE : la grandeur qui décide de la lecture est le MODULE, et c'est elle
# que le test de pénombre doit trancher (`python -m planche_qr`, RUNBOOK_STUDIO).
QR_MM_MIN = 20.0

# Marge de silence autour du QR (norme QR : 4 modules). En proportion du côté,
# avec un plancher absolu.
SILENCE_RATIO = 0.10
SILENCE_MM_MIN = 2.0

# Bornes de format (mm). Une carte de visite ~ 55 mm ; une affiche A3 ~ 420 mm.
FORMAT_MM_MIN = 40.0
FORMAT_MM_MAX = 500.0
FOND_PERDU_MM_MAX = 10.0

# Bornes anti-abus. Un document non borné est un déni de service à la
# génération : il se rend 300 fois, une fois par invité.
MAX_OCTETS = 256 * 1024
MAX_OBJETS_PAR_FACE = 120
MAX_TEXTE = 2000
CORPS_PT_MIN = 4.0
CORPS_PT_MAX = 400.0
EPAISSEUR_MM_MIN = 0.25  # en deçà, un imprimeur ne rend pas le filet proprement

FACES = ("recto", "verso")

# Listes blanches. Un nom libre est une porte ouverte : chemin de police
# arbitraire côté serveur, ou SVG exécutable pour un ornement.
#
# Les polices viennent de `polices/registre.json`, lu AUSSI par le service de
# rendu Node. Deux listes tenues à la main auraient dérivé, et une police
# autorisée ici mais absente là-bas fait retomber fabric sur une autre fonte
# — en silence. Le rendu cesserait alors de correspondre à ce que
# l'organisateur a validé, ce que tout l'ADR-004 cherche à empêcher.
CHEMIN_REGISTRE = os.environ.get(
    "CHEMIN_REGISTRE_POLICES",
    os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                 "polices", "registre.json"))


def charger_registre(chemin=None):
    """Le registre des polices. Lève si le fichier est absent ou illisible :
    sans lui, la liste blanche serait vide et toute carte serait refusée."""
    with open(chemin or CHEMIN_REGISTRE, encoding="utf-8") as f:
        return json.load(f)


def _polices_du_registre():
    try:
        return set(charger_registre()["polices"])
    except (OSError, ValueError, KeyError) as e:
        raise RuntimeError(
            f"registre des polices illisible ({CHEMIN_REGISTRE}) : {e}. "
            "Voir polices/README.md.") from e


POLICES = _polices_du_registre()

# Même discipline que les polices : le registre est la source unique, lu aussi
# par le service de rendu. Un identifiant admis ici mais absent là-bas ferait
# disparaître un ornement d'une carte validée — sans erreur, sans trace.
def _ornements_du_registre():
    try:
        import ornements
        return set(ornements.IDENTIFIANTS)
    except Exception as e:
        raise RuntimeError(
            f"registre des ornements illisible : {e}. "
            "Voir ornements/README.md.") from e


ORNEMENTS = _ornements_du_registre()

# Les marqueurs que le document peut poser. Ceux de la date sont DÉCOUPÉS en
# rangs : sans `jour`, `mois` et `annee` séparés, la « date en croix » — le
# quantième au centre, grand, entre deux filets — est inconstructible. Voir
# docs/DATES_ET_LIEUX.md §3.
MARQUEURS = {
    # l'invité
    "prenom", "nom", "code", "table", "accompagnants", "cote",
    # la date, en un bloc et en rangs
    "date", "jour_semaine", "jour", "mois", "annee", "heure",
    # le lieu : le NOM et la VILLE, jamais l'adresse — elle vit sur la page
    # que le QR ouvre, et une adresse imprimée est la seule information qui a
    # une chance de devenir fausse (docs/DATES_ET_LIEUX.md §2).
    "lieu", "ville", "lieu_reception", "ville_reception", "heure_reception",
}

AJUSTEMENTS = {"retrecir", "retour", "couper"}
CADRAGES = {"couvrir", "contenir"}
ALIGNS = {"gauche", "centre", "droite"}
FORMES = {"rect", "ligne", "cercle"}
ANCRAGES = {"centre", "haut_gauche"}

_HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
_MARQUEUR = re.compile(r"\{\{\s*([a-z_]+)\s*\}\}")


class DocumentInvalide(ValueError):
    """Le document est refusé. Le message est destiné à un humain."""


# --- Conversions ------------------------------------------------------------

def mm_en_px(mm, ppp):
    """L'unique conversion du produit. Elle doit exister à l'identique côté
    navigateur — c'est là que se gagne ou se perd l'identité des deux rendus."""
    return mm / MM_PAR_POUCE * ppp


def pt_en_mm(pt):
    return pt * MM_PAR_POINT


def pt_en_px(pt, ppp):
    return mm_en_px(pt_en_mm(pt), ppp)


# --- Petits contrôles -------------------------------------------------------

def _nombre(v, champ, mini=None, maxi=None):
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise DocumentInvalide(f"{champ} : nombre attendu")
    x = float(v)
    # NaN et l'infini traversent les comparaisons sans les déclencher : on les
    # refuse explicitement, sinon ils se propagent jusque dans le rendu.
    if not math.isfinite(x):
        raise DocumentInvalide(f"{champ} : valeur non finie")
    if mini is not None and x < mini:
        raise DocumentInvalide(f"{champ} : minimum {mini}")
    if maxi is not None and x > maxi:
        raise DocumentInvalide(f"{champ} : maximum {maxi}")
    return x


def _couleur(v, champ, autorise_vide=False):
    if v is None and autorise_vide:
        return None
    if not isinstance(v, str) or not _HEX.match(v):
        raise DocumentInvalide(f"{champ} : couleur attendue au format #RRGGBB")
    return v.upper()


def _choix(v, champ, valeurs):
    if v not in valeurs:
        raise DocumentInvalide(f"{champ} : valeur inconnue ({v!r})")
    return v


def _luminance(hexa):
    r = int(hexa[1:3], 16)
    g = int(hexa[3:5], 16)
    b = int(hexa[5:7], 16)
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255.0


def _rect(o):
    """Boîte (x1, y1, x2, y2) d'un objet, rotation ignorée.

    Ignorer la rotation ÉLARGIT le rectangle considéré pour un objet tourné —
    donc la zone interdite du QR est vérifiée de façon conservatrice. Refuser
    un peu trop est acceptable ici ; laisser passer ne l'est pas.
    """
    return (o["x"], o["y"], o["x"] + o["largeur"], o["y"] + o["hauteur"])


def _chevauche(a, b):
    return not (a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1])


def _contient(exterieur, interieur):
    return (exterieur[0] <= interieur[0] and exterieur[1] <= interieur[1]
            and exterieur[2] >= interieur[2] and exterieur[3] >= interieur[3])


def couvre(o, zone):
    """L'objet `o` recouvre-t-il réellement `zone` ?

    Pourquoi ce n'est pas un simple test de boîtes
    -----------------------------------------------
    L'ornement le plus banal d'une invitation est un CADRE : un rectangle sans
    remplissage, qui fait le tour de la carte. Sa boîte englobante couvre toute
    la carte, QR compris — alors qu'il n'y a rien au milieu. Un test de boîtes
    interdirait donc le cas le plus normal du métier, et une règle qui interdit
    le cas normal finit par être désactivée. C'est ce qui la rend dangereuse.

    On regarde donc ce qui pose vraiment de l'encre : pour une forme sans
    remplissage, seul le liseré compte. Partout ailleurs, on reste
    conservateur — refuser un peu trop est acceptable, laisser passer ne l'est
    pas.
    """
    boite = _rect(o)
    if not _chevauche(boite, zone):
        return False

    if o["t"] == "image" and o.get("opacite", 1) == 0:
        return False

    if o["t"] == "ornement":
        # Même raisonnement que pour le cadre non rempli, mais l'encre d'un
        # ornement ne se déduit pas de deux ou trois attributs : elle est
        # MESURÉE une fois (`scripts/mesurer_ornements.py`) et stockée en
        # proportions du cadre. Un cadre laisse 95 % de son intérieur libre ;
        # un losange plein n'en laisse rien, et il doit alors être refusé.
        #
        # Sans ceci, la règle interdirait le cadre décoratif — l'ornement le
        # plus courant de toute la papeterie de mariage. Troisième fois que ce
        # piège se présente : une contrainte conservatrice qui bannit le cas
        # normal finit par être désactivée, et c'est là qu'elle devient
        # dangereuse.
        import ornements
        libre = (ornements.charger_registre()["ornements"]
                 .get(o["id"], {}).get("zone_libre"))
        if libre and libre["largeur"] > 0 and libre["hauteur"] > 0:
            # Le miroir déplace la zone libre. Un ornement d'angle laisse son
            # coin bas-droit libre ; reflété, c'est le bas-GAUCHE. Sans cette
            # bascule, le validateur autoriserait un QR sur l'encre d'un
            # ornement retourné et le refuserait sur son vide — l'inverse
            # exact de ce qu'il doit faire. Trouvé le 2026-08-07 en plaçant
            # les quatre coins d'une vraie carte.
            fx = 1.0 - (libre["x"] + libre["largeur"]) if o.get("miroir_x") else libre["x"]
            fy = 1.0 - (libre["y"] + libre["hauteur"]) if o.get("miroir_y") else libre["y"]
            lx = boite[0] + fx * o["largeur"]
            ly = boite[1] + fy * o["hauteur"]
            interieur = (lx, ly,
                         lx + libre["largeur"] * o["largeur"],
                         ly + libre["hauteur"] * o["hauteur"])
            return not _contient(interieur, zone)
        return True

    if o["t"] == "forme" and o.get("remplissage") is None:
        # Anneau : entre la boîte et son intérieur, retiré de l'épaisseur du
        # trait. Si la zone tient entièrement dans le vide central, l'objet ne
        # la couvre pas.
        e = o.get("epaisseur", EPAISSEUR_MM_MIN)
        interieur = (boite[0] + e, boite[1] + e, boite[2] - e, boite[3] - e)
        if interieur[0] < interieur[2] and interieur[1] < interieur[3]:
            return not _contient(interieur, zone)

    return True


# --- Validation des objets --------------------------------------------------

def _valider_geometrie(o, i, face):
    ou = f"{face}[{i}]"
    for champ in ("x", "y"):
        o[champ] = _nombre(o.get(champ), f"{ou}.{champ}",
                           -FORMAT_MM_MAX, FORMAT_MM_MAX)
    for champ in ("largeur", "hauteur"):
        o[champ] = _nombre(o.get(champ), f"{ou}.{champ}", 0, FORMAT_MM_MAX)
    o["rotation"] = _nombre(o.get("rotation", 0), f"{ou}.rotation", -360, 360)
    # Le miroir, et pourquoi il ne se remplace pas par une rotation.
    #
    # Un ornement d'angle est dessiné pour UN coin. Pour le poser dans les
    # quatre, il faut le refléter — une rotation de 90° le ferait pointer de
    # travers, et comme la rotation s'applique autour du coin haut-gauche
    # (voir FORMAT §4), elle le déplacerait aussi. Sans miroir, un jeu de
    # coins assortis exigerait quatre fichiers au lieu d'un.
    for axe in ("miroir_x", "miroir_y"):
        valeur = o.get(axe, False)
        if not isinstance(valeur, bool):
            raise DocumentInvalide(f"{ou}.{axe} : booléen attendu")
        o[axe] = valeur
    o["depend_de"] = _valider_depend_de(o.get("depend_de"), ou)
    return ou


def _valider_sur_la_carte(o, ou, fmt):
    """Un objet doit toucher la carte.

    Déborder est légitime : c'est le fond perdu, un aplat de couleur qui court
    sous la coupe, un ornement dont on ne veut qu'une moitié. Le format le
    prévoit. Mais un objet ENTIÈREMENT hors carte n'est jamais une intention —
    c'est un chiffre saisi de travers, un modèle adapté d'un format à un autre
    par un calcul faux, un glisser-déposer qui a fini dans le vide.

    Sans ce contrôle, le document valide, le rendu réussit, l'image sort — et
    il manque un élément que personne ne cherche, parce qu'un élément absent
    ne se remarque pas comme un élément déplacé. La carte part chez trois
    cents invités sans le nom des mariés.

    On tolère la largeur du fond perdu : un objet posé pile dans la zone de
    coupe touche la carte au sens de l'imprimeur.
    """
    debord = fmt["fond_perdu"]
    if (o["x"] + o["largeur"] < -debord or o["x"] > fmt["largeur"] + debord
            or o["y"] + o["hauteur"] < -debord
            or o["y"] > fmt["hauteur"] + debord):
        raise DocumentInvalide(
            f"{ou} : élément entièrement hors de la carte "
            f"({o['x']:.1f}, {o['y']:.1f}, {o['largeur']:.1f}×{o['hauteur']:.1f} mm "
            f"sur {fmt['largeur']:.0f}×{fmt['hauteur']:.0f} mm)")


def _valider_depend_de(brut, ou):
    """Les marqueurs dont l'objet dépend : tous vides, l'objet disparaît.

    Pourquoi ce champ existe, alors que `resoudre_texte` fait déjà disparaître
    une LIGNE dont tous les marqueurs sont vides.

    Prenons la mise en page à deux colonnes — « CÉRÉMONIE » à gauche,
    « RÉCEPTION » à droite. Le libellé « RÉCEPTION » est du texte fixe : il ne
    porte aucun marqueur, donc la règle de la ligne ne l'atteint pas. Sur un
    mariage sans réception distincte, les lignes de lieu et d'heure
    disparaissent bien — et il reste un mot seul, en capitales espacées, sous
    lequel il n'y a rien. Le filet vertical qui sépare les deux colonnes reste
    lui aussi, à séparer une colonne d'un vide.

    Un objet peut donc déclarer ce dont il dépend même s'il ne l'affiche pas.
    C'est ce qui permet à une composition à deux colonnes de se replier en une
    colonne au lieu de s'afficher à moitié.

    On n'a pas voulu en faire une déduction automatique (« un libellé
    disparaît avec l'objet d'en dessous ») : « en dessous » n'existe pas dans
    un document en coordonnées libres, et une règle géométrique devinée se
    tromperait un jour sur une carte qu'on ne verrait pas passer.
    """
    if brut is None:
        return []
    if not isinstance(brut, list):
        raise DocumentInvalide(f"{ou}.depend_de : liste attendue")
    if len(brut) > 8:
        raise DocumentInvalide(f"{ou}.depend_de : au plus 8 marqueurs")
    sortie = []
    for m in brut:
        if not isinstance(m, str) or m not in MARQUEURS:
            raise DocumentInvalide(f"{ou}.depend_de : marqueur inconnu {m!r}")
        if m not in sortie:
            sortie.append(m)
    return sortie


def _valider_texte(o, ou):
    contenu = o.get("contenu")
    if not isinstance(contenu, str):
        raise DocumentInvalide(f"{ou}.contenu : texte attendu")
    if len(contenu) > MAX_TEXTE:
        raise DocumentInvalide(f"{ou}.contenu : texte trop long")
    for m in _MARQUEUR.findall(contenu):
        if m not in MARQUEURS:
            raise DocumentInvalide(f"{ou}.contenu : champ inconnu « {m} »")
    o["contenu"] = contenu
    o["police"] = _choix(o.get("police"), f"{ou}.police", POLICES)
    o["corps"] = _nombre(o.get("corps"), f"{ou}.corps", CORPS_PT_MIN, CORPS_PT_MAX)
    o["interligne"] = _nombre(o.get("interligne", 1.2), f"{ou}.interligne", 0.5, 4)
    o["interlettre"] = _nombre(o.get("interlettre", 0), f"{ou}.interlettre", -2, 20)
    o["align"] = _choix(o.get("align", "centre"), f"{ou}.align", ALIGNS)
    o["couleur"] = _couleur(o.get("couleur"), f"{ou}.couleur")
    # Pas de valeur par défaut : aucune n'est raisonnable pour tout le monde,
    # et l'organisateur doit avoir choisi ce qui arrive quand « Marie-Christine
    # Ouédraogo-Kaboré » ne tient pas là où « Awa » tenait.
    o["ajustement"] = _choix(o.get("ajustement"), f"{ou}.ajustement", AJUSTEMENTS)
    if o["ajustement"] == "retrecir":
        o["corps_min"] = _nombre(o.get("corps_min", CORPS_PT_MIN),
                                 f"{ou}.corps_min", CORPS_PT_MIN, o["corps"])


def _valider_image(o, ou, prefixe_autorise):
    """Valide un objet image — ou un EMPLACEMENT VIDE, qui est le cas neuf.

    `cle: ""` = « une photo viendra ici, mais pas encore »
    ------------------------------------------------------
    Ajouté le 2026-09-09 (STRUCTURES_ET_HABILLAGES §5.5, étape 1). Sans lui,
    une structure ne pouvait contenir AUCUN objet image : un modèle est partagé
    entre tous les événements, il ne peut donc référencer aucune clé, et une
    clé était obligatoire. La neuvième structure — celle à photo, la plus
    demandée : « je veux une carte avec notre photo » — était inécrivable.

    UN EMPLACEMENT VIDE N'EST NI VALIDE-ET-BON, NI INVALIDE. Il est
    INCOMPLET, et c'est un troisième état :

      · registre A  → refusé ici même (le QR recouvert) ;
      · registre B  → signalé par `avertissements` (les déliés trop fins) ;
      · incomplet   → accepté ici, MONTRÉ dans l'aperçu, et il BLOQUE la
                      génération (`emplacements_vides`, plus bas).

    Refuser à l'enregistrement serait absurde : on ne peut pas exiger la photo
    avant que la carte existe. Laisser passer à la génération le serait
    davantage — trois cents cartes chez les invités avec un trou à la place de
    la photo du couple ne sont pas un résultat dégradé mais un résultat faux,
    et une fois parties, ça ne se rattrape pas.
    """
    cle = o.get("cle")
    if not isinstance(cle, str):
        raise DocumentInvalide(f"{ou}.cle : clé de stockage attendue")
    o["cle"] = cle
    if not cle:
        # Emplacement vide : il n'y a rien à cadrer, mais les bornes de
        # cadrage sont tout de même posées à leurs valeurs par défaut. Le
        # jour où la photo arrive, l'objet est déjà complet — et surtout,
        # `_epurer` ne trouve pas de champ à demi validé qui traînerait.
        _valider_cadrage(o, ou)
        return
    if "://" in cle:
        # Une image distante dans un rendu SERVEUR, c'est une requête sortante
        # depuis notre infrastructure, déclenchée par un utilisateur : SSRF et
        # exfiltration. Jamais.
        raise DocumentInvalide(f"{ou}.cle : les URL distantes sont refusées")
    if not cle.startswith(prefixe_autorise):
        # Sans ce contrôle, un organisateur lit la photo d'un autre mariage en
        # devinant un identifiant, et la révèle à 300 invités.
        raise DocumentInvalide(f"{ou}.cle : image hors de cet événement")
    _valider_cadrage(o, ou)


def _valider_cadrage(o, ou):
    """Les bornes de cadrage, posées qu'il y ait une photo ou non."""
    o["cadrage"] = _choix(o.get("cadrage", "couvrir"), f"{ou}.cadrage", CADRAGES)
    o["zoom"] = _nombre(o.get("zoom", 1), f"{ou}.zoom", 0.1, 10)
    o["decalage_x"] = _nombre(o.get("decalage_x", 50), f"{ou}.decalage_x", 0, 100)
    o["decalage_y"] = _nombre(o.get("decalage_y", 50), f"{ou}.decalage_y", 0, 100)
    o["opacite"] = _nombre(o.get("opacite", 1), f"{ou}.opacite", 0, 1)


def _valider_forme(o, ou):
    o["forme"] = _choix(o.get("forme"), f"{ou}.forme", FORMES)
    o["trait"] = _couleur(o.get("trait"), f"{ou}.trait", autorise_vide=True)
    o["remplissage"] = _couleur(o.get("remplissage"), f"{ou}.remplissage",
                                autorise_vide=True)
    if o["trait"] is None and o["remplissage"] is None:
        raise DocumentInvalide(f"{ou} : une forme sans trait ni remplissage est invisible")
    if o["trait"] is not None:
        o["epaisseur"] = _nombre(o.get("epaisseur", EPAISSEUR_MM_MIN),
                                 f"{ou}.epaisseur", EPAISSEUR_MM_MIN, 20)
    o["rayon"] = _nombre(o.get("rayon", 0), f"{ou}.rayon", 0, FORMAT_MM_MAX)


def _valider_ornement(o, ou):
    o["id"] = _choix(o.get("id"), f"{ou}.id", ORNEMENTS)
    o["couleur"] = _couleur(o.get("couleur"), f"{ou}.couleur")


_VALIDEURS = {
    "texte": lambda o, ou, _p: _valider_texte(o, ou),
    "image": _valider_image,
    "forme": lambda o, ou, _p: _valider_forme(o, ou),
    "ornement": lambda o, ou, _p: _valider_ornement(o, ou),
}


# --- L'épuration : ce qui n'est pas connu ne passe pas -----------------------
#
# LA FUITE QUE CECI FERME, trouvée le 2026-08-11 en branchant l'API.
#
# `valider` reconstruit le document au niveau du dessus — le dictionnaire
# renvoyé ne contient que `v`, `format`, `fond`, `faces`, `acces`. Un champ
# ajouté à la racine disparaissait donc bien.
#
# Les OBJETS, eux, étaient recopiés par `dict(o)` puis complétés sur place. Un
# champ inconnu à l'intérieur d'un objet — ou du bloc d'accès — traversait la
# validation intact, entrait en base, et repartait vers le service de rendu.
#
# Ce n'est exploitable aujourd'hui par rien : le convertisseur Node ne lit que
# les champs qu'il connaît. C'est précisément ce qui rend le défaut sournois.
# Il attend qu'un champ prenne un sens — une option ajoutée à fabric, un nom
# qui se met à compter — pour devenir un canal que personne n'a ouvert. Et il
# gonfle en silence un document dont la taille est plafonnée.
#
# La discipline du fichier est « on protège à la frontière ». Une frontière
# qui laisse passer ce qu'elle ne comprend pas n'en est pas une.

CHAMPS_COMMUNS = {"t", "x", "y", "largeur", "hauteur", "rotation",
                  "miroir_x", "miroir_y", "depend_de"}

CHAMPS_PAR_TYPE = {
    "texte": {"contenu", "police", "corps", "corps_min", "interligne",
              "interlettre", "align", "couleur", "ajustement"},
    "image": {"cle", "cadrage", "zoom", "decalage_x", "decalage_y", "opacite"},
    "forme": {"forme", "trait", "remplissage", "epaisseur", "rayon"},
    "ornement": {"id", "couleur"},
}

CHAMPS_ACCES = {"face", "ancrage", "x", "y", "taille"}


def _epurer(o, t):
    """Ne garde d'un objet que les champs que la validation a écrits.

    Deux d'entre eux n'existent que sous condition, et le validateur ne les
    écrit pas quand la condition n'est pas remplie :

      - `corps_min` n'a de sens qu'avec `ajustement: retrecir` ;
      - `epaisseur` n'a de sens qu'avec un `trait`.

    Les laisser passer garderait une valeur que personne n'a bornée — un
    `corps_min: -400` sur un texte qui coupe, par exemple, inerte aujourd'hui
    et lu demain.
    """
    admis = CHAMPS_COMMUNS | CHAMPS_PAR_TYPE[t]
    propre = {c: v for c, v in o.items() if c in admis}
    if t == "texte" and propre.get("ajustement") != "retrecir":
        propre.pop("corps_min", None)
    if t == "forme" and propre.get("trait") is None:
        propre.pop("epaisseur", None)
    return propre


# --- Bloc d'accès -----------------------------------------------------------

def marge_silence(taille_mm):
    return max(SILENCE_MM_MIN, taille_mm * SILENCE_RATIO)


# Marge intérieure du cartouche clair, en proportion du côté du bloc.
#
# ELLE VIT ICI, ET NON DANS `carte_tampon`, DEPUIS LE 2026-08-08
# ---------------------------------------------------------------
# Elle était définie dans le tampon, qui la peint. Le validateur ne la
# connaissait donc pas : il garantissait la place du bloc SANS le cartouche,
# et le tampon peignait 1,5 mm de plus tout autour.
#
# Ces 1,5 mm n'étaient vus par rien. Ni la marge de sécurité — un cartouche
# pouvait dépasser dans la zone du massicot. Ni la zone interdite — il pouvait
# recouvrir le bas d'une ligne de texte. Ni le contrôle « hors carte ». La
# chaîne était vérifiée jusqu'à un centimètre carré près de ce qui s'imprime.
#
# Constaté sur « nuit et or » : le cartouche s'arrêtait à 139,11 mm quand
# l'intérieur du cadre commence à 139,28 — dix-sept centièmes de millimètre —
# et il mordait de onze centièmes sur la ligne de la ville. Rien ne l'avait
# signalé, parce que le seul module qui savait ces 1,5 mm ne validait rien.
CARTOUCHE_MARGE = 0.06


def rect_acces(acces):
    """Ce que le bloc d'accès OCCUPE RÉELLEMENT sur la carte, en millimètres.

    Marge de silence du QR **et** cartouche compris. C'est-à-dire tout ce qui
    peut être peint — pas seulement ce qui est déclaré.

    Le piège que ça referme : `acces.taille` vaut 21 mm et l'auteur d'une
    structure raisonne avec 21. L'empreinte réelle est de 28. La différence est
    faite de trois couches successives (le code écrit sous le QR, la zone de
    silence, le cartouche) dont aucune n'est visible dans le document.
    """
    t = acces["taille"]
    s = marge_silence(t)
    if acces["ancrage"] == "centre":
        x1, y1 = acces["x"] - t / 2, acces["y"] - t / 2
    else:
        x1, y1 = acces["x"], acces["y"]
    x1, y1, x2, y2 = x1 - s, y1 - s, x1 + t + s, y1 + t + s
    # Le cartouche n'est pas toujours posé — il dépend d'une MESURE faite sur
    # l'image rendue, qui n'existe pas encore ici. On réserve donc sa place
    # dans tous les cas : refuser un peu trop est acceptable, laisser passer un
    # QR rogné ne l'est pas.
    c = min(x2 - x1, y2 - y1) * CARTOUCHE_MARGE
    return (x1 - c, y1 - c, x2 + c, y2 + c)


def _valider_acces(acces, fmt, faces_presentes):
    if not isinstance(acces, dict):
        raise DocumentInvalide("acces : bloc d'accès manquant")
    face = _choix(acces.get("face", "recto"), "acces.face", FACES)
    if face not in faces_presentes:
        raise DocumentInvalide(f"acces.face : la face « {face} » n'existe pas")
    acces["face"] = face
    acces["ancrage"] = _choix(acces.get("ancrage", "centre"), "acces.ancrage", ANCRAGES)
    acces["x"] = _nombre(acces.get("x"), "acces.x", -FORMAT_MM_MAX, FORMAT_MM_MAX)
    acces["y"] = _nombre(acces.get("y"), "acces.y", -FORMAT_MM_MAX, FORMAT_MM_MAX)

    # Invariant 1 — taille plancher.
    taille = _nombre(acces.get("taille"), "acces.taille", 0, FORMAT_MM_MAX)
    if taille < QR_MM_MIN:
        raise DocumentInvalide(
            f"Le QR mesure {taille:g} mm : en dessous de {QR_MM_MIN:g} mm, "
            "il ne se lit pas de façon fiable à l'entrée.")
    acces["taille"] = taille

    # Le bloc doit tenir dans la marge de sécurité : un QR rogné par le
    # massicot est une invitation qui n'ouvre pas la porte.
    x1, y1, x2, y2 = rect_acces(acces)
    m = fmt["marge"]
    if x1 < m or y1 < m or x2 > fmt["largeur"] - m or y2 > fmt["hauteur"] - m:
        raise DocumentInvalide(
            "Le QR sort de la marge de sécurité : il risque d'être rogné à la coupe.")
    # Le bloc d'accès n'est pas un objet du document : sa composition interne
    # est du code (voir l'en-tête du fichier). Il n'a donc AUCUN champ ouvert,
    # et ce qui n'est pas dans `CHAMPS_ACCES` n'a rien à faire ici.
    return {c: v for c, v in acces.items() if c in CHAMPS_ACCES}


def _valider_zone_interdite(acces, objets):
    """Invariant 2 — rien ne recouvre le bloc d'accès."""
    zone = rect_acces(acces)
    for i, o in enumerate(objets):
        if couvre(o, zone):
            raise DocumentInvalide(
                f"Un élément ({o['t']}, position {i + 1}) recouvre le QR. "
                "La zone du QR doit rester libre.")


# Le multiplicateur de hauteur de ligne de fabric (`Text._fontSizeMult`).
#
# CE NOMBRE MANQUAIT, ET SON ABSENCE A COÛTÉ UN PATRONYME
# --------------------------------------------------------
# On croit qu'un bloc de deux lignes à 32 pt avec un interligne de 0,95
# occupe 32 × 0,95 × 2 = 60,8 pt, soit 21,5 mm. C'est faux. fabric multiplie
# la hauteur de chaque ligne par 1,13 — la place des jambages et des accents,
# qu'aucun calcul naïf ne prévoit. Le vrai besoin est de 24,9 mm.
#
# Trois millimètres et demi d'écart. Assez pour que la structure paysage, dont
# la boîte faisait 23 mm, coupe la deuxième ligne — c'est-à-dire le nom de
# famille de l'invité. « Awa Ouédraogo » sortait « Awa… », sur les trois
# habillages, tous les contrôles au vert (2026-08-08).
#
# Le nombre est vérifié côté Node par `rendu/test-ajustement.mjs` : s'il change
# dans une version de fabric, le test le dit avant que les cartes ne coupent.
FABRIC_MULT_LIGNE = 1.13


def hauteur_texte_mm(corps_pt, interligne, lignes):
    """La hauteur qu'un bloc de texte occupe RÉELLEMENT, en millimètres.

    La dernière ligne ne porte pas l'interligne — c'est ce que fait
    `Text.calcTextHeight` : elle additionne `getHeightOfLine` pour toutes les
    lignes sauf la dernière, à laquelle elle applique la hauteur nue.
    """
    if lignes < 1:
        return 0.0
    pt = corps_pt * FABRIC_MULT_LIGNE * ((lignes - 1) * interligne + 1)
    return pt * MM_PAR_POINT


def _fichier_police(jeton):
    entree = (charger_registre().get("polices") or {}).get(jeton)
    if not entree:
        return None
    chemin = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                          "..", "polices", entree["fichier"])
    return chemin if os.path.exists(chemin) else None


_POLICES_CHARGEES = {}


def _police_chargee(jeton, corps_pt):
    """Charge la fonte une fois par (jeton, corps).

    `lignes_necessaires` mesure mot à mot pour simuler le repli : sans cache,
    éprouver les 2 016 dates que le produit peut écrire rechargeait le fichier
    plusieurs dizaines de milliers de fois. La vérification devenait trop
    lente pour tourner, donc elle n'aurait pas tourné.
    """
    cle = (jeton, int(round(corps_pt * 4)))
    if cle not in _POLICES_CHARGEES:
        chemin = _fichier_police(jeton)
        try:
            from PIL import ImageFont
            _POLICES_CHARGEES[cle] = (ImageFont.truetype(chemin, cle[1])
                                      if chemin else None)
        except Exception:
            _POLICES_CHARGEES[cle] = None
    return _POLICES_CHARGEES[cle]


def largeur_texte_mm(texte, jeton, corps_pt, interlettre_pt=0.0):
    """Largeur d'une ligne, MESURÉE avec la vraie police. `None` si impossible.

    Pourquoi c'est une estimation, et pourquoi elle vaut quand même
    ---------------------------------------------------------------
    Pillow mesure via FreeType ; le rendu final passe par Pango/HarfBuzz, qui
    applique en plus le crénage et le façonnage. Les deux lisent les mêmes
    tables d'avance et concordent à quelques pour cent sur du latin — pas au
    centième.

    On ne s'en sert donc pas pour décider d'un millimètre, mais pour attraper
    les écarts francs. Et ce sont les seuls qui arrivent : « NOUS AVONS LA JOIE
    DE VOUS INVITER » demandait 84 mm dans une boîte de 77. Neuf pour cent, et
    le mot « INVITER » a disparu de la carte pendant des jours.
    """
    police = _police_chargee(jeton, corps_pt)
    if police is None:
        return None
    # Mesuré à quatre fois le corps puis ramené : à 8 pt, l'arrondi entier de
    # FreeType sur chaque avance fausserait le total de plusieurs pour cent.
    largeur_pt = police.getlength(texte) / 4
    return (largeur_pt + interlettre_pt * len(texte)) * MM_PAR_POINT


def lignes_necessaires(texte, largeur_mm, jeton, corps_pt, interlettre_pt=0.0):
    """Combien de lignes ce texte occupera vraiment. `None` si non mesurable.

    On simule le repli de fabric : coupure sur les espaces d'abord.

    LE MOT INSÉCABLE, ET LA CINQUIÈME FOIS QU'UN INSTRUMENT S'EST TROMPÉ
    --------------------------------------------------------------------
    La première version s'arrêtait là : un mot plus large que la boîte restait
    sur sa ligne, « parce que c'est ce que fait Textbox ». C'est vrai et c'est
    incomplet. Textbox élargit alors la BOÎTE — et `ajusterTexte` refuse cet
    élargissement, resserre l'approche, puis découpe le mot par caractère.
    Le mot occupe donc plusieurs lignes, pas une.

    Constaté le 2026-08-08 sur « Saint-Jean-sur-Richelieu » : 53,6 mm dans une
    colonne de 38, et la fonction répondait « une ligne ». Elle décrivait le
    comportement de fabric au lieu de décrire celui du produit.

    Un instrument qui modélise la moitié du système ne mesure rien — il rassure.
    """
    total = 0
    for source in texte.split("\n"):
        courante = ""
        lignes = 0
        for mot in source.split(" "):
            seul = largeur_texte_mm(mot, jeton, corps_pt, interlettre_pt)
            if seul is None:
                return None
            if seul > largeur_mm:
                # Insécable et trop large : il sera coupé par caractère et
                # occupera autant de lignes qu'il faut. On ne compte pas le
                # gain du resserrage d'approche (6 % au plus) — une estimation
                # doit pencher du côté pessimiste.
                if courante:
                    lignes += 1
                lignes += math.ceil(seul / largeur_mm) - 1
                courante = ""
                continue
            essai = f"{courante} {mot}".strip()
            large = largeur_texte_mm(essai, jeton, corps_pt, interlettre_pt)
            if courante and large > largeur_mm:
                lignes += 1
                courante = mot
            else:
                courante = essai
        total += lignes + 1
    return total


# Un échantillon représentatif de ce qu'on écrit sur ces cartes : noms propres
# ouest-africains et français, majuscules et bas de casse mêlés dans la
# proportion d'un nom composé. Il sert à mesurer une avance MOYENNE.
#
# Pas « Lorem ipsum » ni l'alphabet : les deux mentent. L'alphabet contient
# autant de W que de i, ce qu'aucun texte réel ne fait, et le latin de cuisine
# n'a ni accents ni traits d'union.
ECHANTILLON = ("Cathédrale Notre-Dame Ouédraogo Sawadogo Compaoré "
               "Salle Le Baobab Complexe Hôtelier Les Palmiers "
               "Bobo-Dioulasso Marie-Christine Zoungrana")


def capacite_texte(objet, police=None):
    """Jusqu'où ce bloc tient : (lignes disponibles, millimètres, ≈ signes).

    POURQUOI CETTE FONCTION PLUTÔT QU'UN JEU D'ESSAI
    -------------------------------------------------
    Le 2026-08-08, les cinq structures coupaient un nom de lieu long. La
    correction a consisté à les éprouver sur un « pire cas »… que j'avais
    choisi moi-même. C'est exactement le défaut qu'on venait de corriger, d'un
    cran plus haut : on avait remplacé les valeurs de la démonstration par
    d'autres valeurs inventées, et rien ne dit que les secondes sont pires que
    ce que la vie apportera.

    La question juste n'est pas « est-ce que cette valeur tient ? » mais
    « **jusqu'où ça tient ?** ». La réponse est un nombre, et un nombre se
    confronte au réel : un organisateur sait si le nom de sa salle fait plus de
    quarante signes. Un jeu d'essai, lui, ne se confronte à rien.

    Conséquence produit directe : le formulaire de saisie peut le dire À LA
    SAISIE, ce qui vaut infiniment mieux que de le découvrir après trois cents
    rendus.

    Les millimètres sont exacts. Le compte de signes est une estimation fondée
    sur l'avance moyenne de `ECHANTILLON` — il sert à parler, pas à décider.
    """
    corps = objet.get("corps_min", objet["corps"])
    interligne = objet.get("interligne", 1.2)
    police = police or objet["police"]

    # Combien de lignes la boîte peut porter, au corps le plus petit permis.
    lignes = 0
    while hauteur_texte_mm(corps, interligne, lignes + 1) <= objet["hauteur"]:
        lignes += 1
        if lignes > 40:
            break
    if objet.get("ajustement") == "retour":
        lignes = max(lignes, 1)

    # Un bloc qui déclare ses retours à la ligne — « {{prenom}}\n{{nom}} » —
    # n'a PAS deux lignes pour un seul texte : il a une ligne pour chacun. Les
    # additionner donnerait une capacité deux fois trop grande, et c'est
    # exactement le champ où l'erreur coûterait le plus cher.
    declarees = objet["contenu"].count("\n") + 1
    lignes = max(1, lignes // declarees)

    mm = lignes * objet["largeur"]
    largeur_echantillon = largeur_texte_mm(
        ECHANTILLON, police, corps, objet.get("interlettre", 0))
    if not largeur_echantillon:
        return lignes, mm, None
    avance = largeur_echantillon / len(ECHANTILLON)
    # Le repli sur les espaces perd de la place en fin de ligne : un mot qui ne
    # tient pas passe entier à la suivante. Un dixième est le creux observé sur
    # des noms propres, qui sont longs et peu nombreux par ligne.
    return lignes, mm, int(mm / avance * 0.9)


def _luminance_relative(hexa):
    """Luminance relative au sens WCAG — pas la moyenne pondérée simple.

    `_luminance` suffit pour trancher « clair ou sombre » (le cartouche du QR).
    Elle ne suffit PAS pour un rapport de contraste : elle ignore la
    linéarisation sRGB, et sur des tons moyens elle se trompe d'un facteur qui
    change le verdict. Deux besoins différents, deux fonctions.
    """
    def canal(i):
        v = int(hexa[i:i + 2], 16) / 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5)


def contraste_ratio(a_hex, b_hex):
    """Rapport de contraste entre deux couleurs, de 1 (identiques) à 21."""
    la, lb = _luminance_relative(a_hex), _luminance_relative(b_hex)
    if la < lb:
        la, lb = lb, la
    return (la + 0.05) / (lb + 0.05)


# Les planchers de contraste d'une carte, par RÔLE de lecture.
#
# Ils ne recopient pas WCAG AA, et c'est délibéré : WCAG est calibré pour une
# interface consultée par quelqu'un qui doit y agir. Une invitation n'est pas
# une interface, et le gris tendre des informations secondaires est un registre
# typographique légitime, pas un défaut d'accessibilité.
#
# Mais neuf invités sur dix lisent la carte SUR UN TÉLÉPHONE, après la
# recompression de WhatsApp, souvent dehors. C'est cette lecture-là qui fixe les
# chiffres, pas le papier tenu en main.
#
#   `encre`       — les prénoms, le quantième. Ils portent la carte : 7.
#   `encre_douce` — la ville, l'heure. C'est ce qu'un invité PLISSE LES YEUX
#                   pour lire, et ce dont il a besoin : 4,5.
#   `filet`       — les traits et les ornements. De la décoration, pas de
#                   l'information : elle doit être PERCEPTIBLE, pas lisible.
#                   2,0 écarte un filet invisible sans interdire l'or sur
#                   ivoire, qui vit à 2,9 et qui est le code même de la
#                   papeterie de mariage.
CONTRASTE_MIN = {"encre": 7.0, "encre_douce": 4.5, "filet": 2.0}


def contraste_suffisant(fond_hex):
    """Invariant 3 — le QR reste sombre sur clair.

    On ne refuse pas un fond sombre : on signale qu'un cartouche clair doit
    être posé sous le bloc. La correction est automatique au rendu, parce
    qu'un organisateur n'a pas à comprendre la notion de zone de silence pour
    que sa porte fonctionne.
    """
    return _luminance(fond_hex) >= 0.5


# --- Entrée publique --------------------------------------------------------

def interieur_ornement(identifiant, x, y, largeur, hauteur,
                       miroir_x=False, miroir_y=False):
    """Le rectangle libre à l'intérieur d'un ornement, en millimètres.

    À quoi ça sert
    --------------
    Poser un angle fleuri à l'intérieur d'un cadre demande de savoir où le
    cadre s'arrête. Cette limite est dans le dessin du SVG, pas dans la boîte
    déclarée : un auteur de modèle ne peut pas la deviner, et un nombre écrit
    à la main dériverait au premier trait déplacé.

    On la calcule donc depuis la zone libre MESURÉE
    (`scripts/mesurer_ornements.py`), en refaisant la mise à l'échelle
    uniforme et centrée que le moteur applique au rendu.

    Sans ça, on tâtonne — et un angle qui croise le filet d'un cadre est
    exactement le genre de détail qui distingue une carte composée d'une carte
    assemblée.
    """
    import ornements
    entree = ornements.charger_registre()["ornements"][identifiant]
    libre = entree.get("zone_libre")
    if not libre or libre["largeur"] <= 0 or libre["hauteur"] <= 0:
        raise DocumentInvalide(
            f"« {identifiant} » n'a pas d'intérieur libre : il encre son centre")

    vl, vh = (float(v) for v in entree["viewBox"].split()[2:4])
    if entree.get("mise_a_l_echelle") == "remplir":
        # Un cadre épouse sa boîte : pas de bande vide, pas de recentrage.
        kx, ky, ox, oy = largeur / vl, hauteur / vh, x, y
    else:
        kx = ky = min(largeur / vl, hauteur / vh)
        ox = x + (largeur - vl * kx) / 2
        oy = y + (hauteur - vh * ky) / 2

    fx = 1.0 - (libre["x"] + libre["largeur"]) if miroir_x else libre["x"]
    fy = 1.0 - (libre["y"] + libre["hauteur"]) if miroir_y else libre["y"]
    return {
        "x": ox + fx * vl * kx,
        "y": oy + fy * vh * ky,
        "largeur": libre["largeur"] * vl * kx,
        "hauteur": libre["hauteur"] * vh * ky,
    }


def emplacements_vides(doc):
    """Les emplacements de photo qui attendent encore leur image.

    LE TROISIÈME ÉTAT DU VOCABULAIRE. `valider` tient le registre A (refusé),
    `avertissements` tient le registre B (signalé, mais ça s'enregistre et ça
    s'imprime). Ici : l'INCOMPLET — ça s'enregistre, ça se montre à l'aperçu,
    et ça bloque la génération.

    Pourquoi une fonction et pas un drapeau sur le document : la réponse doit
    se RECALCULER à chaque lecture. Un booléen posé au moment de la sauvegarde
    resterait vrai après le téléversement de la photo, ou faux après sa
    suppression — et ce genre de champ dérive toujours du côté permissif.

    Renvoie une liste de `{face, objet, largeur, hauteur}` — assez pour que
    l'éditeur pointe l'emplacement à l'écran plutôt que de dire « il manque
    une photo quelque part ».
    """
    trous = []
    for face, contenu in doc["faces"].items():
        for i, o in enumerate(contenu["objets"]):
            if o["t"] == "image" and not o.get("cle"):
                trous.append({"face": face, "objet": i,
                              "largeur": o["largeur"], "hauteur": o["hauteur"]})
    return trous


def _textes_sur_photos(doc):
    """Un texte qui chevauche une photo — registre B (2026-10-28).

    STRUCTURES_ET_HABILLAGES §5.5 l'interdit aux AUTEURS de structures : les
    couleurs d'une photo sont inconnues à l'écriture, donc aucun contraste ne
    peut être garanti. Depuis que l'éditeur permet d'ajouter une photo, c'est
    l'organisateur qui compose — et il peut poser son nom sur le visage de la
    mariée. On ne le lui interdit pas (c'est sa carte) ; on le lui dit.

    Deux situations, deux messages, et c'est l'ORDRE D'EMPILEMENT qui tranche :
      · texte AU-DESSUS de la photo → lisible ou pas selon l'image ;
      · texte EN DESSOUS → il est caché, purement et simplement.

    Indépendant de l'impression : un nom illisible l'est aussi dans WhatsApp.
    Les boîtes sont comparées sans tenir compte d'une éventuelle rotation —
    un léger excès de prudence, jamais un oubli.
    """
    sorties = []
    for face, contenu in doc["faces"].items():
        objets = contenu["objets"]
        photos = [(j, o) for j, o in enumerate(objets) if o["t"] == "image"]
        if not photos:
            continue
        for i, o in enumerate(objets):
            if o["t"] != "texte":
                continue
            ax1, ay1, ax2, ay2 = o["x"], o["y"], o["x"] + o["largeur"], o["y"] + o["hauteur"]
            for j, p in photos:
                bx1, by1, bx2, by2 = p["x"], p["y"], p["x"] + p["largeur"], p["y"] + p["hauteur"]
                if not (ax1 < bx2 and bx1 < ax2 and ay1 < by2 and by1 < ay2):
                    continue
                cache = i < j
                sorties.append({
                    "face": face, "objet": i, "photo": j,
                    "type": "texte_cache_par_photo" if cache else "texte_sur_photo",
                    "message": (
                        "Un texte est caché sous une photo : il ne sera pas visible."
                        if cache else
                        "Un texte est posé sur une photo : selon l'image, il peut "
                        "devenir illisible. Vérifiez-le sur l'aperçu, ou déplacez-le."),
                })
                break
    return sorties


def avertissements(doc, pour_impression=True):
    """Ce qui abîme la carte sans l'empêcher de fonctionner.

    Pourquoi ce n'est pas un refus
    -------------------------------
    `valider` protège le **registre A** : ce qui casse la porte est refusé,
    point. Ici on est en registre B — une typographie trop fine ne bloque
    personne à l'entrée, elle fait une carte moins belle à l'impression. Le
    refuser serait le même excès que la première version de la zone interdite,
    qui bannissait le cadre décoratif : une règle qui interdit le cas normal
    finit désactivée.

    On avertit donc, et l'éditeur montre. La décision reste à l'organisateur —
    c'est sa carte.

    `pour_impression` : sur un écran, un délié fin ne pose aucun problème. Le
    plancher vient du papier, pas du pixel.
    """
    sorties = _textes_sur_photos(doc)
    if not pour_impression:
        return sorties
    registre = charger_registre()
    for face, contenu in doc["faces"].items():
        for i, o in enumerate(contenu["objets"]):
            if o["t"] != "texte":
                continue
            entree = registre["polices"].get(o["police"]) or {}
            plancher = entree.get("corps_min_pt")
            if not plancher:
                continue
            # `retrecir` peut descendre jusqu'à corps_min : c'est CETTE taille
            # qu'il faut regarder, pas le corps nominal. Une carte composée à
            # 30 pt qui rétrécit à 12 pt pour un nom long s'imprime mal pour
            # cet invité-là, et pour lui seul.
            corps_reel = min(o["corps"], o.get("corps_min", o["corps"]))
            if corps_reel < plancher:
                sorties.append({
                    "face": face, "objet": i, "police": o["police"],
                    "corps": corps_reel, "plancher": plancher,
                    "message": (
                        f"« {entree.get('famille', o['police'])} » à {corps_reel:g} pt : "
                        f"ses déliés passent sous le plancher d'impression. "
                        f"Elle est faite pour {plancher:g} pt et plus."),
                })
    return sorties


class FormatIncompatible(DocumentInvalide):
    """Le changement de format ne tient pas. On refuse, on n'approxime pas."""


def adapter_format(doc, largeur_mm, hauteur_mm, evenement_id):
    """Transpose un document validé vers un autre format. Puis REVALIDE.

    Pourquoi ce n'est pas une multiplication
    -----------------------------------------
    A6 fait 105 × 148 (rapport 0,71), un billet 50 × 140 (rapport 0,36). Une
    mise à l'échelle non uniforme déformerait les cercles et écraserait les
    lettres — un corps de texte ne s'étire pas dans un seul axe. On prend donc
    le facteur uniforme le plus contraignant, et on recentre.

    Ce qui ne se met PAS à l'échelle
    ---------------------------------
    Le bloc d'accès. Son plancher est absolu, en millimètres, parce qu'il vient
    d'une contrainte physique : un QR trop petit ne se lit pas, quelle que soit
    la taille de la carte. Sur un billet de 50 mm, le QR et sa zone de silence
    occupent près de la moitié de la largeur — c'est un fait, pas un choix.

    La règle
    --------
    Transformer, puis **revalider**. Si le résultat ne tient pas, on lève
    plutôt que de livrer une carte tordue : un QR rogné par le massicot est
    une invitation qui n'ouvre pas la porte, et ça ne se voit qu'à l'entrée.
    """
    ancien = doc["format"]
    largeur_mm = _nombre(largeur_mm, "largeur", FORMAT_MM_MIN, FORMAT_MM_MAX)
    hauteur_mm = _nombre(hauteur_mm, "hauteur", FORMAT_MM_MIN, FORMAT_MM_MAX)

    k = min(largeur_mm / ancien["largeur"], hauteur_mm / ancien["hauteur"])
    # Recentrage : le contenu mis à l'échelle occupe k×ancien, on le pose au
    # milieu du nouveau format plutôt que de le coller en haut à gauche.
    decalage_x = (largeur_mm - ancien["largeur"] * k) / 2
    decalage_y = (hauteur_mm - ancien["hauteur"] * k) / 2

    def transposer(o):
        n = dict(o)
        n["x"] = o["x"] * k + decalage_x
        n["y"] = o["y"] * k + decalage_y
        n["largeur"] = o["largeur"] * k
        n["hauteur"] = o["hauteur"] * k
        if o["t"] == "texte":
            n["corps"] = o["corps"] * k
            if "corps_min" in o:
                n["corps_min"] = o["corps_min"] * k
        if o["t"] == "forme" and o.get("trait") is not None:
            # Bornée : un filet ne descend pas sous ce qu'un imprimeur rend.
            n["epaisseur"] = max(EPAISSEUR_MM_MIN, o.get("epaisseur", EPAISSEUR_MM_MIN) * k)
            n["rayon"] = o.get("rayon", 0) * k
        return n

    acces = dict(doc["acces"])
    acces["x"] = doc["acces"]["x"] * k + decalage_x
    acces["y"] = doc["acces"]["y"] * k + decalage_y
    # Le plancher l'emporte sur l'échelle. Toujours.
    acces["taille"] = max(QR_MM_MIN, doc["acces"]["taille"] * k)

    nouveau = {
        "v": VERSION,
        "format": {
            "largeur": largeur_mm,
            "hauteur": hauteur_mm,
            "fond_perdu": ancien["fond_perdu"],
            # La marge de sécurité vient du massicot, pas du dessin : elle ne
            # se met pas à l'échelle non plus.
            "marge": ancien["marge"],
        },
        "fond": dict(doc["fond"]),
        "faces": {f: {"objets": [transposer(o) for o in c["objets"]]}
                  for f, c in doc["faces"].items()},
        "acces": acces,
    }

    try:
        return valider(nouveau, evenement_id)
    except DocumentInvalide as e:
        raise FormatIncompatible(
            f"Cette carte ne tient pas en {largeur_mm:g} × {hauteur_mm:g} mm : {e} "
            "Le QR garde une taille minimale quelle que soit la carte, "
            "et il lui faut de la place.") from e


def valider(brut, evenement_id):
    """Valide et normalise un document. Lève `DocumentInvalide`, ou renvoie le
    document propre — le seul objet que le moteur de rendu accepte.

    `evenement_id` borne les images au périmètre de l'événement.
    """
    if isinstance(brut, (str, bytes)):
        if len(brut) > MAX_OCTETS:
            raise DocumentInvalide("Document trop volumineux")
        try:
            brut = json.loads(brut)
        except (ValueError, TypeError):
            raise DocumentInvalide("Document illisible")
    if not isinstance(brut, dict):
        raise DocumentInvalide("Document illisible")

    if brut.get("v") != VERSION:
        raise DocumentInvalide(
            f"Version de document inconnue ({brut.get('v')!r}) ; attendu {VERSION}")

    fmt_brut = brut.get("format")
    if not isinstance(fmt_brut, dict):
        raise DocumentInvalide("format : bloc manquant")
    fmt = {
        "largeur": _nombre(fmt_brut.get("largeur"), "format.largeur",
                           FORMAT_MM_MIN, FORMAT_MM_MAX),
        "hauteur": _nombre(fmt_brut.get("hauteur"), "format.hauteur",
                           FORMAT_MM_MIN, FORMAT_MM_MAX),
        "fond_perdu": _nombre(fmt_brut.get("fond_perdu", 3), "format.fond_perdu",
                              0, FOND_PERDU_MM_MAX),
        "marge": _nombre(fmt_brut.get("marge", 5), "format.marge", 0, FORMAT_MM_MAX),
    }
    if fmt["marge"] * 2 >= min(fmt["largeur"], fmt["hauteur"]):
        raise DocumentInvalide("format.marge : marge plus grande que la carte")

    fond = brut.get("fond") or {}
    fond = {"couleur": _couleur(fond.get("couleur", "#FFFFFF"), "fond.couleur")}

    faces_brut = brut.get("faces")
    if not isinstance(faces_brut, dict) or "recto" not in faces_brut:
        raise DocumentInvalide("faces : le recto est obligatoire")

    prefixe = f"{evenement_id}/"
    faces = {}
    for face in FACES:
        if face not in faces_brut:
            continue
        contenu = faces_brut[face]
        if not isinstance(contenu, dict):
            raise DocumentInvalide(f"faces.{face} : bloc illisible")
        objets_brut = contenu.get("objets") or []
        if not isinstance(objets_brut, list):
            raise DocumentInvalide(f"faces.{face}.objets : liste attendue")
        if len(objets_brut) > MAX_OBJETS_PAR_FACE:
            raise DocumentInvalide(
                f"faces.{face} : trop d'éléments ({len(objets_brut)}), "
                f"maximum {MAX_OBJETS_PAR_FACE}")
        objets = []
        for i, o in enumerate(objets_brut):
            if not isinstance(o, dict):
                raise DocumentInvalide(f"faces.{face}[{i}] : élément illisible")
            o = dict(o)
            t = _choix(o.get("t"), f"faces.{face}[{i}].t", set(_VALIDEURS))
            ou = _valider_geometrie(o, i, f"faces.{face}")
            _VALIDEURS[t](o, ou, prefixe)
            _valider_sur_la_carte(o, ou, fmt)
            objets.append(_epurer(o, t))
        faces[face] = {"objets": objets}

    acces = _valider_acces(dict(brut.get("acces") or {}), fmt, set(faces))
    _valider_zone_interdite(acces, faces[acces["face"]]["objets"])

    return {"v": VERSION, "format": fmt, "fond": fond, "faces": faces, "acces": acces}
