"""
Structures × habillages → modèles.

Huit compositions habillées de quelques façons donnent une trentaine de cartes
perçues, et une correction faite sur une composition les corrige toutes. Voir
`docs/STRUCTURES_ET_HABILLAGES.md` pour le raisonnement.

CE QUE CE MODULE NE FAIT PAS
----------------------------
Il ne rend rien, et il n'introduit aucune notion dans le format de document.
Il produit un document ORDINAIRE, que `carte_document.valider` accepte ou
refuse sans savoir d'où il vient. La recombinaison s'arrête à cette porte.

C'est ce qui rend le mécanisme réversible : le jour où l'on voudrait dessiner
huit modèles à la main, il suffirait de cesser d'appeler ce module.
"""

import json
import os
import re

import carte_document as cd

RACINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "modeles")

# Un rôle s'écrit « $encre », « $titre ». Le dollar n'a aucune chance
# d'apparaître dans une couleur (#RRGGBB) ni dans un identifiant de police.
_ROLE = re.compile(r"^\$([a-z_]+)$")

# Les rôles nommés par leur FONCTION dans la lecture, jamais par leur
# apparence : un rôle « or » serait faux au premier habillage anthracite.
#
# `filet` et non `accent` : la couleur des filets et des ornements. « accent »
# est déjà le nom d'un rôle de POLICE dans polices/registre.json, et deux rôles
# homonymes de natures différentes finiraient par se confondre dans une tête
# avant de se confondre dans un fichier.
ROLES_COULEUR = {"fond", "encre", "encre_douce", "filet"}

# Les quatre premiers viennent de `appariements` dans polices/registre.json,
# où ils sont raisonnés type par type et mesurés. On ne les redéfinit pas ici :
# un habillage les HÉRITE (`appariement`), il ne les recopie pas. Deux sources
# pour la même décision typographique dériveraient, et la dérive se verrait à
# l'impression, pas à la lecture du code.
ROLES_POLICE_HERITES = {"noms", "titre", "texte", "accent"}

# Celui-ci n'a pas d'équivalent au registre, et il lui en fallait un.
#
# Le nom d'un lieu est un NOM PROPRE composé à taille de lecture — « Salle Le
# Baobab » doit se lire comme une promesse (docs/DATES_ET_LIEUX.md §4). Aucun
# des quatre autres ne convient : `titre` est souvent une police de titrage qui
# ne descend pas à 16 pt (Cormorant demande 23,8), `texte` est la linéale qu'on
# réserve aux renseignements pratiques, `accent` est une italique — et une
# italique sur un nom propre le fait passer pour une citation.
ROLES_POLICE = ROLES_POLICE_HERITES | {"nom_propre"}

ROLES_ORNEMENT = {"cadre", "angle", "separateur"}
ROLES = ROLES_COULEUR | ROLES_POLICE | ROLES_ORNEMENT


class ModeleInvalide(Exception):
    """La combinaison ne peut pas être livrée. Elle n'est pas offerte."""


# --- Chargement --------------------------------------------------------------

_cache = {}


def _charger(nom):
    if nom not in _cache:
        with open(os.path.join(RACINE, nom), encoding="utf-8") as f:
            _cache[nom] = json.load(f)
    return _cache[nom]


def structures():
    return _charger("structures.json")["structures"]


def habillages():
    return _charger("habillages.json")["habillages"]


def roles_resolus(habillage_id):
    """Les rôles d'un habillage, appariement typographique hérité compris.

    Un habillage déclare `appariement: "mariage"` et reçoit les quatre rôles de
    police que `polices/registre.json` raisonne pour ce type. Il peut en
    redéfinir un — un habillage sombre voudra une graisse plus tenue — mais il
    part du travail déjà fait et mesuré.

    Hériter d'un appariement de type ne RÉSERVE pas l'habillage à ce type :
    « Nuit et or » hérite de l'appariement gala et convient au concert. Voir
    STRUCTURES_ET_HABILLAGES §7.
    """
    hab = habillages().get(habillage_id)
    if hab is None:
        raise ModeleInvalide(f"Habillage inconnu : {habillage_id}")

    roles = {}
    nom_app = hab.get("appariement")
    if nom_app:
        registre = cd.charger_registre()
        app = (registre.get("appariements") or {}).get(nom_app)
        if app is None:
            raise ModeleInvalide(
                f"{habillage_id} : appariement « {nom_app} » absent du registre "
                "des polices")
        for role in ROLES_POLICE_HERITES:
            # `noms` n'existe pas partout : une conférence ou un concert n'a
            # pas de calligraphie, et c'est voulu. On retombe alors sur le
            # titre — jamais en silence : le registre le dit par son absence.
            valeur = app.get(role) or (app.get("titre") if role == "noms" else None)
            if valeur:
                roles[role] = valeur

    roles.update(hab.get("roles") or {})

    manquants = sorted(r for r in ROLES_POLICE | ROLES_COULEUR if r not in roles)
    if manquants:
        raise ModeleInvalide(
            f"{habillage_id} : rôles manquants — {', '.join(manquants)}")
    return roles


# Les documents déjà composés, sérialisés (2026-08-11).
#
# `composer` n'est pas bon marché : il résout les rôles, puis `cd.valider` et
# `cd.avertissements` MESURENT du texte, police par police. `catalogue()` en
# appelle 25, `rejets()` 25, `tient_au_format()` un de plus par format — et la
# matrice de tests, plusieurs centaines.
#
# On garde la forme SÉRIALISÉE et on en rend une copie neuve à chaque appel.
# Rendre l'objet du cache économiserait la copie et coûterait bien plus cher :
# `depuis_modele` passe son document à `adapter_format` puis à la base, et une
# mutation en place empoisonnerait tous les appels suivants du processus — la
# panne la plus pénible à trouver qui soit.
_composes = {}


def vider_cache():
    """Tout oublier : les fichiers ET les compositions qui en découlent."""
    _cache.clear()
    _composes.clear()


def vider_compositions():
    """Oublier les compositions SANS relire les fichiers.

    À appeler dès qu'on modifie en mémoire le résultat de `structures()` ou
    `habillages()` — ce que seul un test fait, pour éprouver un refus sans
    écrire un habillage bancal sur le disque.

    `vider_cache()` ne convient pas dans ce cas : il relirait les fichiers et
    effacerait justement la modification qu'on voulait éprouver. La distinction
    existe parce que la mémorisation crée un contrat — qui touche à la donnée
    doit le dire — et qu'un contrat sans outil pour l'honorer se contourne.
    """
    _composes.clear()


# --- Résolution --------------------------------------------------------------

def _resoudre_valeur(valeur, habillage, ou):
    """Remplace « $role » par sa valeur. Laisse tout le reste intact.

    Une structure PEUT porter une valeur littérale — un blanc de papier qui ne
    doit jamais changer, par exemple. Ne pas l'interdire évite d'inventer un
    rôle pour chaque exception.
    """
    if not isinstance(valeur, str):
        return valeur
    m = _ROLE.match(valeur)
    if not m:
        return valeur
    role = m.group(1)
    if role not in ROLES:
        raise ModeleInvalide(f"{ou} : rôle inconnu « ${role} »")
    if role not in habillage["roles"]:
        # Un rôle d'ornement non donné vaut « pas d'ornement » : la structure
        # perd son cadre et devient sa variante dépouillée. Un rôle de couleur
        # ou de police non donné est une faute — il n'existe pas de « pas de
        # police ».
        if role in ROLES_ORNEMENT:
            return ""
        raise ModeleInvalide(
            f"{ou} : l'habillage « {habillage['id']} » ne donne pas « ${role} »")
    return habillage["roles"][role]


def _plancher_effectif(objet):
    """Le corps minimal réel : le plus contraignant des deux minimums.

    LA CONFUSION QUE CECI DÉNOUE — 2026-08-08
    ------------------------------------------
    `corps_min` mélangeait deux choses qui n'ont rien à voir :

        le minimum de COMPOSITION — jusqu'où le DESSIN accepte de descendre
                                    avant de perdre son équilibre ;
        le plancher d'IMPRESSION  — jusqu'où la POLICE reste imprimable, une
                                    valeur mesurée, propre à chaque fonte.

    Les structures écrivaient `corps_min: 30` pour les prénoms. Trente, c'est
    le plancher de Great Vibes. Mais `$noms` reçoit Playfair Display chez le
    gala (plancher 23,8) et Inter Bold à la conférence (3,8) : on imposait à
    ces habillages une contrainte qui appartenait à une police qu'ils
    n'emploient pas.

    Conséquence mesurée : « Ouédraogo-Kaboré » demande 94,9 mm en Playfair à
    30 pt. Bloqué à 30, il débordait. Autorisé à descendre jusqu'à SON plancher,
    il tient.

    Et comme `corps_min` est un plancher et non une cible, l'abaisser ne
    rapetisse rien : le rétrécissement s'arrête dès que le texte tient.

    La structure déclare donc son minimum de composition, et la police impose
    le sien. On garde le plus haut des deux — sans jamais dépasser le corps
    nominal, qui n'aurait aucun sens.
    """
    entree = (cd.charger_registre().get("polices") or {}).get(objet["police"]) or {}
    plancher = entree.get("corps_min_pt") or 0
    voulu = objet.get("corps_min", objet["corps"])
    return min(objet["corps"], max(voulu, plancher))


def composer(structure_id, habillage_id, langue="fr"):
    """Le document d'un modèle. Lève `ModeleInvalide` si la combinaison ne tient pas.

    On refuse plutôt que d'ajuster : remonter un corps pour loger une police de
    titrage casserait la composition ailleurs — les blancs, la place laissée au
    QR — et sans le dire. Voir STRUCTURES_ET_HABILLAGES §4.

    Mémorisé (voir `_composes`). Le résultat ne dépend que de fichiers
    versionnés : il ne peut changer qu'au déploiement, ou par `vider_cache()`.
    """
    memo = _composes.get((structure_id, habillage_id))
    if memo is not None:
        if isinstance(memo, ModeleInvalide):
            raise memo
        return json.loads(memo)

    try:
        doc = _composer(structure_id, habillage_id, langue)
    except ModeleInvalide as e:
        # Les refus aussi se mémorisent : `catalogue()` et `rejets()` passent
        # leur temps à les provoquer, et un refus coûte le même prix qu'une
        # réussite — il vient APRÈS la mesure, pas avant.
        _composes[(structure_id, habillage_id)] = e
        raise
    _composes[(structure_id, habillage_id)] = json.dumps(doc, ensure_ascii=False)
    return doc


def _composer(structure_id, habillage_id, langue="fr"):
    structs, habs = structures(), habillages()
    if structure_id not in structs:
        raise ModeleInvalide(f"Structure inconnue : {structure_id}")
    if habillage_id not in habs:
        raise ModeleInvalide(f"Habillage inconnu : {habillage_id}")

    structure = structs[structure_id]
    habillage = {"id": habillage_id, "roles": roles_resolus(habillage_id)}

    doc = json.loads(json.dumps(structure["document"]))  # copie profonde
    doc["fond"] = {"couleur": _resoudre_valeur(doc.get("fond", {}).get("couleur"),
                                               habillage, "fond.couleur")}

    for face, contenu in doc.get("faces", {}).items():
        gardes = []
        for i, o in enumerate(contenu.get("objets", [])):
            ou = f"{structure_id}/{face}[{i}]"
            for champ in ("couleur", "remplissage", "trait", "police", "id"):
                if champ in o:
                    o[champ] = _resoudre_valeur(o[champ], habillage, f"{ou}.{champ}")
            if o["t"] == "texte":
                o["corps_min"] = _plancher_effectif(o)
            # Un habillage peut VIDER un rôle d'ornement : la structure perd
            # son cadre et devient sa variante dépouillée. L'objet s'en va, il
            # ne reste pas un trou — même règle que `depend_de`.
            if o["t"] == "ornement" and not o.get("id"):
                continue
            gardes.append(o)
        contenu["objets"] = gardes

    acces = doc.get("acces", {})
    for champ in ("fond", "encre"):
        if champ in acces:
            acces[champ] = _resoudre_valeur(acces[champ], habillage, f"acces.{champ}")

    # `evenement_id` est vide : une structure ne référence aucune image, elle
    # ne peut donc pas fuiter hors de son événement. Un test le vérifie.
    try:
        doc = cd.valider(doc, "")
    except cd.DocumentInvalide as e:
        raise ModeleInvalide(
            f"{structure_id} × {habillage_id} : {e}") from e

    # LE point de ce module. `avertissements` avertit un organisateur sur SA
    # carte — il a le droit de garder un choix imparfait. Un modèle qu'on
    # LIVRE n'est encore la carte de personne : le même avertissement y devient
    # un refus (STRUCTURES_ET_HABILLAGES §4.1).
    maux = cd.avertissements(doc)
    if maux:
        raise ModeleInvalide(
            f"{structure_id} × {habillage_id} : " + " ".join(m["message"] for m in maux))

    return doc


# --- Le catalogue est calculé, pas déclaré ----------------------------------

def capacites(structure_id=None):
    """Combien de signes chaque champ peut porter, avant que la carte ne coupe.

    LA RAISON D'ÊTRE DE CETTE FONCTION
    -----------------------------------
    La base accepte 120 signes pour un nom d'invité et 255 pour un lieu. Une
    carte en tient 26 et 37. Entre les deux, personne ne prévient : l'écart se
    découvre sur trois cents cartes déjà rendues, quand le nom de la salle a
    perdu sa fin.

    Toute la journée du 2026-08-08 s'est passée à trouver des textes coupés,
    puis à agrandir des boîtes. C'est le bon réflexe et il a une limite : une
    carte A6 n'est pas extensible. Passé un point, ce n'est plus à la
    composition de s'adapter, c'est à la SAISIE de savoir.

    On renvoie donc le nombre — celui que le formulaire peut afficher, et que
    l'organisateur peut confronter au nom réel de sa salle. Un jeu d'essai ne
    se confronte à rien ; un nombre, si.

    Le résultat est le PIRE CAS de tout le catalogue : la structure la plus
    étroite, l'habillage à la police la plus large, la langue dont le repli
    élargit encore. Parce que l'organisateur saisit ses invités AVANT de
    choisir son modèle, et qu'un chiffre qui ne vaudrait que pour un modèle ne
    l'aiderait pas.

    `structure_id` restreint à une seule structure, pour l'éditeur — qui, lui,
    sait laquelle est choisie.
    """
    import carte_rendu as cr

    registre = cd.charger_registre()
    sortie = {}
    structs = [structure_id] if structure_id else list(structures())

    for sid in structs:
        for hid in habillages():
            try:
                doc = composer(sid, hid)
            except ModeleInvalide:
                continue
            for contenu in doc["faces"].values():
                for o in contenu["objets"]:
                    if o["t"] != "texte":
                        continue
                    for ligne in o["contenu"].split("\n"):
                        marqueurs = _MARQUEURS_LIGNE.findall(ligne)
                        if len(marqueurs) != 1:
                            # Deux marqueurs sur une ligne se partagent la
                            # place, et on ne saurait pas dire comment. On ne
                            # publie que ce qu'on sait.
                            continue
                        fixe = len(_MARQUEURS_LIGNE.sub("", ligne))
                        faux = dict(o, contenu=ligne)
                        for langue in ("fr", "ar", "zh"):
                            police = cr.police_pour(o["police"], langue, registre)
                            _, _, signes = cd.capacite_texte(faux, police)
                            if signes is None:
                                continue
                            place = max(0, signes - fixe)
                            cle = marqueurs[0]
                            if cle not in sortie or place < sortie[cle]:
                                sortie[cle] = place
    return dict(sorted(sortie.items()))


_MARQUEURS_LIGNE = re.compile(r"\{\{\s*([a-z_]+)\s*\}\}")


def plancher_du_role(role):
    """Le plus petit corps auquel un rôle de police tient CHEZ TOUS les habillages.

    Pourquoi cette fonction existe
    ------------------------------
    Deux fois de suite, en composant une structure, je me suis fait refuser
    pour la même raison : un corps de 20 pt sur `$titre`, où l'appariement du
    gala met Playfair Display — dont le plancher mesuré est à 23,8 pt.

    Un refus qui se répète n'est plus un accident, c'est une règle que le
    système savait et ne disait pas. Un rôle n'a pas un plancher : il a le
    PLUS HAUT des planchers de toutes les polices qui peuvent y atterrir. Le
    composer en dessous, c'est n'être compatible qu'avec une partie du
    catalogue — parfois volontairement, jamais par surprise.

    Concrètement, aujourd'hui : `$titre` ne descend pas sous 23,8 pt, ce qui en
    fait un rôle de TITRAGE au sens propre. Une date, une heure, un libellé se
    composent en `$texte`, qui tient à 8,5.
    """
    if role not in ROLES_POLICE:
        raise ModeleInvalide(f"Rôle de police inconnu : {role}")
    registre = cd.charger_registre()
    plancher = 0.0
    for hid in habillages():
        jeton = roles_resolus(hid).get(role)
        entree = registre["polices"].get(jeton) or {}
        plancher = max(plancher, entree.get("corps_min_pt") or 0.0)
    return plancher


def planchers_des_roles():
    """Tous les planchers, pour qui écrit une structure."""
    return {r: plancher_du_role(r) for r in sorted(ROLES_POLICE)}


# Un carré n'est pas un format « presque paysage ». 2 % sur 140 mm valent
# 2,8 mm : au-delà, l'écart entre les deux côtés se voit et la carte a un sens
# de lecture. En deçà, elle n'en a pas — et c'est précisément ce qui fait d'un
# carré un problème de composition différent, pas un rectangle arrondi.
TOLERANCE_CARRE = 0.02


def orientation(largeur_mm, hauteur_mm):
    """« portrait », « paysage » ou « carre ». Sert à NOMMER, pas à décider.

    Ce que la décision emploie, c'est `proportion_compatible`, qui est
    strictement plus sévère. Cette fonction reste parce qu'un catalogue se
    présente à un humain, et qu'« aucune structure carrée à ce format » se lit
    mieux que « rapport 1,000 incompatible avec 1,410 ».
    """
    rapport = float(largeur_mm) / float(hauteur_mm)
    if abs(rapport - 1.0) <= TOLERANCE_CARRE:
        return "carre"
    return "paysage" if rapport > 1.0 else "portrait"


# 6 % d'écart de proportion. `adapter_format` met à l'échelle uniformément puis
# RECENTRE : l'écart se partage donc entre les deux bords, et 6 % laissent au
# plus 3 % de blanc de chaque côté — 3 mm sur un A6. C'est l'ordre de grandeur
# d'une marge, donc invisible. Au-delà, la bande vide se voit et n'a jamais été
# voulue par personne.
TOLERANCE_PROPORTION = 0.06


def proportion_compatible(largeur_1, hauteur_1, largeur_2, hauteur_2):
    """Ces deux formats portent-ils la même composition ?

    POURQUOI LA PROPORTION, ET NON L'ORIENTATION — 2026-08-11
    ----------------------------------------------------------
    Le contrôle du 2026-08-08 comparait `largeur >= hauteur`. Il attrapait le
    paysage devenu portrait, et laissait passer tout le reste — parce que
    « portrait » va du 105 × 148 (rapport 0,71) au billet 90 × 200 (0,45).

    Deux structures entrées le 2026-08-11 l'ont montré coup sur coup :

      - le CARRÉ (1,00) était rangé du côté du paysage, donc offert en
        148 × 105 : un carré de 105 mm flottant avec 21 mm de blanc de chaque
        côté ;
      - le BILLET (0,45) était rangé du côté du portrait, donc offert en
        A6 : un billet de 66 mm de large au milieu d'une carte de 105, avec
        19 mm de blanc de part et d'autre.

    Les deux passaient la validation. Les deux étaient « une erreur avec des
    marges » — le nom que §5.3 donne déjà à ce défaut. L'orientation n'en
    était qu'un cas particulier grossier ; la proportion est la vraie règle.
    """
    r1 = float(largeur_1) / float(hauteur_1)
    r2 = float(largeur_2) / float(hauteur_2)
    return abs(r1 / r2 - 1.0) <= TOLERANCE_PROPORTION


def tient_au_format(structure_id, habillage_id, largeur_mm, hauteur_mm):
    """Cette combinaison survit-elle à ce format ?

    Découvert le 2026-08-08 en éprouvant la structure de référence : à
    90 × 130 mm, « Or sur ivoire » est refusé alors que les quatre autres
    habillages passent. La raison est physique et non esthétique — le plancher
    du QR (QR_MM_MIN) ne rétrécit pas avec la carte, alors que le cadre, lui,
    rétrécit. `cadre_coins` a l'intérieur le plus étroit du registre : à un
    certain point, l'ornement vient recouvrir le QR.

    Autrement dit : **le catalogue dépend du format.** Un organisateur qui
    choisit un modèle puis change de format doit l'apprendre avant, pas après.
    Un catalogue qui l'ignorerait offrirait des modèles qu'il faudrait ensuite
    lui retirer, ce qui est la pire façon de dire non.
    """
    try:
        doc = composer(structure_id, habillage_id)
    except ModeleInvalide:
        return False

    # UNE STRUCTURE NE CHANGE PAS DE PROPORTION. Écrit le 2026-08-08 sur
    # l'orientation, généralisé le 2026-08-11 quand le carré et le billet ont
    # montré coup sur coup que l'orientation n'en était qu'un cas particulier
    # grossier — voir `proportion_compatible`.
    #
    # `adapter_format` met à l'échelle et recentre. Demandez-lui de passer une
    # composition paysage en portrait : elle réussit — elle produit une petite
    # carte paysage flottant au milieu d'une carte portrait, avec d'énormes
    # blancs en haut et en bas. Le document est valide, tous les invariants
    # tiennent, et personne n'a jamais voulu ça.
    #
    # Deux combinaisons « paysage » passaient ainsi pour disponibles en A6
    # portrait. Le catalogue les aurait proposées.
    #
    # Ce n'est pas une adaptation, c'est une erreur avec des marges. Une
    # composition est pensée pour un sens de lecture ; changer ce sens n'est
    # pas un redimensionnement, c'est un autre dessin.
    fmt = doc["format"]
    if not proportion_compatible(fmt["largeur"], fmt["hauteur"],
                                 largeur_mm, hauteur_mm):
        return False

    try:
        adapte = cd.adapter_format(doc, largeur_mm, hauteur_mm, "")
    except (cd.FormatIncompatible, cd.DocumentInvalide):
        return False

    # LE MÊME REFUS QU'À LA COMPOSITION, AU FORMAT DEMANDÉ — 2026-08-11.
    #
    # `adapter_format` valide, elle n'avertit pas : elle vérifie que le
    # document tient, pas qu'il s'imprime bien. Or `composer` refuse déjà un
    # modèle qui produit le moindre avertissement (§4.2) — un modèle qu'on
    # LIVRE n'est la carte de personne, et l'indulgence du registre B ne lui
    # est pas due.
    #
    # Cette indulgence rentrait ici par la porte de derrière. Mesuré le jour
    # où le socle est passé à huit : à 85 × 120 mm — le format frontière que
    # §5.1 cite justement — DOUZE combinaisons étaient offertes alors que
    # Great Vibes y descend à 24,1 pt et Jost à 6,9. Le catalogue promettait
    # des cartes dont les déliés disparaissent au tirage.
    #
    # Rétrécir une carte rétrécit ses corps. Le plancher d'impression, lui, ne
    # rétrécit pas : c'est une propriété du papier.
    return not cd.avertissements(adapte)


def catalogue(type_evenement=None, format_mm=None):
    """Les combinaisons qui ont passé la mesure, et elles seules.

    « Trente modèles » n'est pas une promesse : c'est un nombre que cette
    fonction recompte. Si une police change de plancher et fait tomber huit
    combinaisons, on le voit le jour même — pas le jour où un organisateur
    imprime.

    `type_evenement` ORDONNE, il n'interdit pas. Un organisateur de baptême qui
    veut l'habillage du gala l'obtient : le type sert à montrer d'abord ce qui
    convient. Enfermer un mariage traditionnel et un mariage moderne dans une
    même case serait le retour de la carte unique qui a lancé ce chantier.
    """
    sortie = []
    for sid, structure in structures().items():
        for hid, habillage in habillages().items():
            try:
                composer(sid, hid)
            except ModeleInvalide:
                continue
            # Le format retire des combinaisons : voir `tient_au_format`.
            if format_mm and not tient_au_format(sid, hid, *format_mm):
                continue
            convient = type_evenement in (habillage.get("types") or [])
            sortie.append({
                "id": f"{sid}.{hid}",
                "structure": sid,
                "habillage": hid,
                "nom": f"{structure['nom']} — {habillage['nom']}",
                "convient": convient,
                "palier": max(structure.get("palier_rang", 0),
                              habillage.get("palier_rang", 0)),
            })
    # Ce qui convient au type d'abord, puis le socle avant le payant.
    sortie.sort(key=lambda m: (not m["convient"], m["palier"], m["id"]))
    return sortie


def vitrine():
    """La galerie publique des modèles (page Modèles de la refonte, ADR-007).

    Le catalogue réel, et seulement ce qu'un visiteur a besoin de voir pour
    choisir : les noms, les univers pour lesquels l'habillage est pensé et ses
    couleurs (fond, encre, filet). Rien d'interne (paliers, compositions).
    Les cartes de la galerie sont dessinées par le navigateur avec ces
    couleurs et les prénoms du visiteur ; l'aperçu exact vient à la création.
    """
    structs, habs = structures(), habillages()
    sortie = []
    for m in catalogue():
        h = habs[m["habillage"]]
        roles = h.get("roles", {})
        sortie.append({
            "id": m["id"],
            "structure": m["structure"], "structure_nom": structs[m["structure"]]["nom"],
            "habillage": m["habillage"], "habillage_nom": h["nom"],
            "types": list(h.get("types") or []),
            "fond": roles.get("fond"), "encre": roles.get("encre"), "filet": roles.get("filet"),
            "police": roles.get("nom_propre") or "",
            "cadre": bool(roles.get("cadre")),
        })
    return sortie


def rejets():
    """Les combinaisons refusées, AVEC leur raison.

    Sans cette fonction, un catalogue calculé serait une boîte noire : on
    verrait le nombre baisser sans savoir pourquoi. Elle sert au test de la
    matrice et à quiconque ajoute un habillage.
    """
    sortie = []
    for sid in structures():
        for hid in habillages():
            try:
                composer(sid, hid)
            except ModeleInvalide as e:
                sortie.append({"structure": sid, "habillage": hid, "raison": str(e)})
    return sortie
