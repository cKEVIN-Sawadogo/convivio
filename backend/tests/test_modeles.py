"""
La matrice, en entier — jamais un échantillon.

« Trente modèles perçus pour huit structures maintenues » (ADR-004 §9) n'est
sûr que si CHAQUE structure × CHAQUE habillage × CHAQUE langue est mesurée. Le
nombre de combinaisons est le produit de trois petits nombres : il n'y a aucune
raison d'échantillonner, et un échantillon laisserait passer exactement la
combinaison que personne n'a regardée.

Le catalogue n'est pas déclaré, il est CALCULÉ : ce qu'un organisateur voit est
l'ensemble des combinaisons qui ont passé la mesure. Ces tests sont donc la
définition du catalogue, pas sa vérification après coup.

Voir docs/STRUCTURES_ET_HABILLAGES.md.
"""

import pytest

import carte_document as cd
import carte_rendu as cr
import modeles as md
import types_evenement as te

LANGUES = ("fr", "en", "es", "pt", "ar", "zh")

INVITE = {"prenom": "Awa", "nom": "Ouédraogo", "code": "K7M2QX",
          "table": "4", "accompagnants_max": 1}

# Le pire cas, pas le cas moyen. Un nom qu'aucun retour à la ligne ne coupe,
# et qui a réellement sorti du cadre avant le 2026-08-08.
INVITE_PIRE = {"prenom": "Marie-Christine",
               "nom": "OuedraogoZoungranaCompaoreKabore",
               "code": "Z9Y8", "table": "", "accompagnants_max": 3}

DEUX_LIEUX = {
    "date_ceremonie": "2026-09-12", "heure_ceremonie": "16:00",
    "lieu_ceremonie": "Salle Le Baobab, 32 av. Kwame Nkrumah, Ouagadougou",
    "heure_reception": "19:30",
    "lieu_reception": "Jardin des Manguiers, Ouagadougou",
}
UN_LIEU = {"date_ceremonie": "2026-09-12", "heure_ceremonie": "16:00",
           "lieu_ceremonie": "Salle Le Baobab, Ouagadougou"}
SANS_RIEN = {}

COMBINAISONS = [(s, h) for s in md.structures() for h in md.habillages()]


def ids(c):
    return f"{c[0]}x{c[1]}"


# --- La matrice --------------------------------------------------------------

@pytest.mark.parametrize("combinaison", COMBINAISONS, ids=ids)
def test_chaque_combinaison_compose_ou_dit_pourquoi(combinaison):
    """Une combinaison refusée est acceptable ; une combinaison refusée sans
    raison lisible ne l'est pas. Sans message, un catalogue calculé devient une
    boîte noire : on verrait le nombre baisser sans savoir de quoi."""
    structure, habillage = combinaison
    try:
        doc = md.composer(structure, habillage)
    except md.ModeleInvalide as e:
        assert len(str(e)) > 40, f"refus muet pour {structure} × {habillage}"
        return
    assert doc["v"] == cd.VERSION


@pytest.mark.parametrize("combinaison", COMBINAISONS, ids=ids)
@pytest.mark.parametrize("langue", LANGUES)
def test_chaque_combinaison_tient_dans_chaque_langue(combinaison, langue):
    """L'arabe et le chinois n'ont pas les mêmes polices, et `police_pour` les
    substitue. La substitution peut faire tomber un texte sous un plancher que
    l'habillage latin respectait — c'est le genre de chose qu'un échantillon
    en français ne verrait jamais."""
    structure, habillage = combinaison
    try:
        doc = md.composer(structure, habillage)
    except md.ModeleInvalide:
        pytest.skip("combinaison hors catalogue")
    for face in doc["faces"]:
        perso = cr.personnaliser(doc, face, INVITE, langue, DEUX_LIEUX)
        assert perso["faces"][face]["objets"] is not None


@pytest.mark.parametrize("combinaison", COMBINAISONS, ids=ids)
def test_le_bloc_d_acces_reste_praticable(combinaison):
    """Registre A. Un habillage n'a pas le droit de casser la porte.

    Un fond sombre n'est PAS un refus : `contraste_suffisant` le signale et
    `carte_tampon` pose un cartouche clair sous le QR. Ce qu'on vérifie ici,
    c'est que le signal est juste — sans quoi la correction automatique ne se
    déclencherait pas, et le QR sortirait sombre sur sombre.
    """
    structure, habillage = combinaison
    try:
        doc = md.composer(structure, habillage)
    except md.ModeleInvalide:
        pytest.skip("combinaison hors catalogue")

    assert doc["acces"]["taille"] >= cd.QR_MM_MIN

    # LA LISTE ÉCRITE À LA MAIN QUI A DISPARU — 2026-08-11.
    #
    # Ce contrôle comparait le fond à une liste de teintes : `("#10141A",)`,
    # c'est-à-dire au seul habillage sombre du socle. Il ne testait donc rien
    # pour les quatre autres, et il aurait cessé de protéger au premier
    # habillage sombre ajouté — silencieusement, puisqu'un `if` sur une liste
    # qui ne correspond à rien passe toujours.
    #
    # Le second fond sombre est arrivé le jour où « Ardoise » est entrée. On ne
    # l'a pas ajouté à la liste : on mesure la luminance, comme le fait déjà le
    # code de production.
    # Le juge indépendant : sur quel fond le NOIR se lit-il mieux que le blanc ?
    # `contraste_ratio` est une autre fonction que celle qu'on vérifie, fondée
    # sur un autre calcul (un rapport WCAG, pas une luminance simple) — le test
    # ne redit donc pas le code de production avec d'autres mots.
    fond = doc["fond"]["couleur"]
    clair = cd.contraste_suffisant(fond)
    noir_lisible = (cd.contraste_ratio("#000000", fond)
                    > cd.contraste_ratio("#FFFFFF", fond))
    assert clair == noir_lisible, (
        f"{habillage} : sur le fond {fond}, "
        f"{'le noir' if noir_lisible else 'le blanc'} se lit mieux, et le "
        f"verdict dit « {'clair' if clair else 'sombre'} ». Un fond sombre pris "
        f"pour clair, c'est un QR sans cartouche : la carte sort inutilisable "
        f"et rien ne le signale.")


# --- Ce qu'un habillage n'a PAS le droit de faire ---------------------------

@pytest.mark.parametrize("structure", list(md.structures()))
def test_un_habillage_ne_deplace_rien_et_ne_change_aucun_corps(structure):
    """LE test qui tient toute la promesse.

    « Une correction faite sur une composition les corrige toutes » n'est vraie
    que si les habillages ne touchent pas à la composition. Si l'un d'eux
    décalait un bloc de deux millimètres pour « mieux rendre », il deviendrait
    une structure déguisée — et la correction suivante ne l'atteindrait plus.

    On compare donc la géométrie de tous les habillages entre eux, marqueur par
    marqueur. Le marqueur sert de clé : les indices bougent, puisqu'un habillage
    sans cadre a un objet de moins.

    POURQUOI `corps_min` A QUITTÉ CETTE COMPARAISON — 2026-08-11
    ------------------------------------------------------------
    Ce test comparait aussi `corps_min`, et il est resté rouge sur les cinq
    structures depuis le 2026-08-08. Il avait raison contre lui-même : il
    gardait la règle d'avant `_plancher_effectif`.

    `corps_min` ne se DÉCLARE plus, il se DÉRIVE. Il vaut le plus haut de deux
    minimums qui n'ont rien à voir — celui que le dessin accepte, et celui que
    la POLICE impose à l'impression. La police change avec l'habillage : sur
    `$noms`, Playfair Display tient à 23,8 pt et Great Vibes exige 29,8. Le
    plancher effectif VAUT donc être différent d'un habillage à l'autre, et
    l'imposer identique était précisément le défaut du 2026-08-08 —
    « Ouédraogo-Kaboré » bloqué à 30 pt en Playfair alors qu'il tenait à 20.

    Ce que l'habillage n'a toujours pas le droit de toucher, et qui reste
    comparé : la position, la taille de boîte, l'alignement, et le **corps
    nominal**. C'est là qu'était la promesse ; `corps_min` n'est qu'un plancher
    de repli, et un plancher qu'on abaisse ne rapetisse rien.

    Sa justesse se prouve ailleurs, et mieux : dans `test_carte_contenance`, où
    l'on regarde si un nom long TIENT réellement. Un plancher se juge au
    résultat, pas à sa valeur.
    """
    def geometrie(doc):
        out = {}
        for face, contenu in doc["faces"].items():
            for o in contenu["objets"]:
                if o["t"] != "texte":
                    continue
                cle = (face, o["contenu"])
                out[cle] = (o["x"], o["y"], o["largeur"], o["hauteur"],
                            o["corps"], o["align"])
        return out

    reference = None
    for habillage in md.habillages():
        try:
            doc = md.composer(structure, habillage)
        except md.ModeleInvalide:
            continue
        g = geometrie(doc)
        if reference is None:
            reference, nom_ref = g, habillage
            continue
        assert g == reference, (
            f"« {habillage} » ne compose pas comme « {nom_ref} » sur la "
            f"structure « {structure} » : un habillage ne déplace rien et ne "
            f"change aucun corps (STRUCTURES_ET_HABILLAGES §6)")


@pytest.mark.parametrize("structure", list(md.structures()))
def test_le_plancher_derive_reste_un_plancher(structure):
    """Le contrôle qui remplace la comparaison de `corps_min` entre habillages.

    Deux bornes, et elles suffisent à dire que `corps_min` est bien un plancher
    de repli et non une cible déguisée :

      - il ne dépasse **jamais** le corps nominal — sinon le texte ne pourrait
        pas rétrécir du tout, et `ajustement: retrecir` deviendrait un mensonge ;
      - il ne descend **jamais** sous le plancher d'impression de la police
        réellement employée — sauf si le corps nominal est déjà dessous, auquel
        cas c'est `avertissements()` qui parle, et `composer` qui refuse.

    La seconde borne est celle qui compte : c'est elle qui empêche le
    rétrécissement d'emmener un délié sous les 0,18 mm que l'imprimeur ne rend
    plus. On la vérifie par HABILLAGE, parce que c'est l'habillage qui décide de
    la police — et donc du plancher.
    """
    registre = cd.charger_registre()
    for habillage in md.habillages():
        try:
            doc = md.composer(structure, habillage)
        except md.ModeleInvalide:
            continue
        for face, contenu in doc["faces"].items():
            for i, o in enumerate(contenu["objets"]):
                if o["t"] != "texte" or "corps_min" not in o:
                    continue
                ou = f"{structure} × {habillage} · {face}[{i}]"
                assert o["corps_min"] <= o["corps"], (
                    f"{ou} : plancher {o['corps_min']:g} pt au-dessus du corps "
                    f"{o['corps']:g} pt — le texte ne peut plus rétrécir")
                plancher = (registre["polices"].get(o["police"]) or {}).get("corps_min_pt")
                if plancher:
                    assert o["corps_min"] >= min(o["corps"], plancher), (
                        f"{ou} : « {o['police']} » peut descendre à "
                        f"{o['corps_min']:g} pt alors que ses déliés "
                        f"disparaissent sous {plancher:g} pt")


@pytest.mark.parametrize("habillage", list(md.habillages()))
def test_chaque_encre_est_lisible_sur_son_propre_fond(habillage):
    """Personne ne vérifiait ça — et c'est ce qu'un invité regarde.

    Ajouté le 2026-08-08. Le contraste d'une palette était choisi à l'œil, sur
    un écran de développement, en plein jour. Trois habillages sur cinq avaient
    une encre secondaire entre 3,0 et 3,9:1 : c'est elle qui porte la ville et
    l'heure — exactement ce qu'un invité PLISSE LES YEUX pour lire, sur un
    téléphone, après la recompression de WhatsApp, souvent dehors.

    Les planchers ne recopient pas WCAG AA, et c'est délibéré : le gris tendre
    des informations secondaires est un registre typographique légitime, pas un
    défaut d'accessibilité. Ils sont fixés par la lecture réelle du produit —
    voir `carte_document.CONTRASTE_MIN`.
    """
    roles = md.roles_resolus(habillage)
    fond = roles["fond"]
    for role, plancher in cd.CONTRASTE_MIN.items():
        ratio = cd.contraste_ratio(roles[role], fond)
        assert ratio >= plancher, (
            f"{habillage} : « {role} » {roles[role]} sur {fond} donne "
            f"{ratio:.2f}:1, sous le plancher de {plancher}")


def test_le_rapport_de_contraste_ne_confond_pas_avec_la_luminance_simple():
    """Deux besoins, deux fonctions, et la seconde n'est pas la première.

    `_luminance` (moyenne pondérée simple) suffit pour trancher « clair ou
    sombre » — le cartouche du QR. Elle ignore la linéarisation sRGB, ce qui
    fausse un rapport de contraste sur les tons moyens. Employer l'une pour
    l'autre donnerait des verdicts justes aux extrêmes et faux au milieu, donc
    faux là où ça compte.
    """
    assert cd.contraste_ratio("#FFFFFF", "#000000") == pytest.approx(21, abs=0.1)
    assert cd.contraste_ratio("#777777", "#777777") == pytest.approx(1, abs=0.01)
    # Le cas qui les sépare : un gris moyen sur blanc.
    assert cd.contraste_ratio("#777777", "#FFFFFF") == pytest.approx(4.48, abs=0.05)


def test_un_role_a_le_plus_haut_des_planchers_de_ses_polices():
    """La règle apprise en se faisant refuser deux fois de suite.

    Un rôle de police n'a pas un plancher : il a le PLUS HAUT des planchers de
    toutes les polices qui peuvent y atterrir. `$titre` reçoit Playfair Display
    chez le gala et l'anniversaire — mesurée à 23,8 pt — donc `$titre` ne
    descend pas sous 23,8, quelle que soit la police que l'habillage du jour y
    met.

    Composer en dessous n'est pas interdit : c'est n'être compatible qu'avec
    une partie du catalogue. Parfois voulu, jamais par surprise.
    """
    planchers = md.planchers_des_roles()
    assert planchers["$titre".lstrip("$")] >= 20, (
        "si $titre descend sous 20 pt, c'est qu'une police de titrage a quitté "
        "un appariement : relire les structures qui l'évitaient pour ça")
    assert planchers["texte"] <= 9, (
        "$texte porte les dates, heures et libellés : au-dessus de 9 pt, plus "
        "aucune structure ne peut composer une ligne de renseignement")


@pytest.mark.parametrize("structure", list(md.structures()))
def test_aucune_structure_ne_compose_sous_le_plancher_de_son_role(structure):
    """Le test qui aurait évité les deux refus.

    Il ne remplace pas `composer` — qui refuse pour de bon — mais il DÉSIGNE le
    coupable : le rôle, son plancher, et l'habillage qui l'impose. Un refus qui
    dit seulement « Playfair Display à 20 pt » laisse chercher où et pourquoi.

    CE QU'IL REGARDE, ET CE QU'IL A CESSÉ DE REGARDER — 2026-08-11
    ---------------------------------------------------------------
    Il comparait `min(corps, corps_min)` au plancher du rôle, et il est resté
    rouge sur les cinq structures depuis le 2026-08-08. Il confondait les deux
    minimums que `_plancher_effectif` a justement séparés ce jour-là :

        `corps`      la taille de COMPOSITION. Choisie par le dessin. Si elle
                     tombe sous le plancher du rôle, la structure n'est
                     compatible qu'avec une partie du catalogue — et c'est
                     exactement le refus qu'on a essuyé deux fois ;
        `corps_min`  le plancher de REPLI. Une intention (« le dessin accepte
                     de descendre à 22 »), que la police relève ensuite à son
                     propre plancher, habillage par habillage.

    Écrire `corps_min: 22` sur `$noms` n'est donc pas une faute : c'est dire
    « descends si la police le permet ». Chez « Nuit et or », Playfair le
    permet jusqu'à 23,8 ; chez « Or sur ivoire », Great Vibes ne le permet pas
    et le plancher remonte à 29,8 tout seul. Le test tenait la déclaration pour
    le résultat.

    Il ne regarde donc plus que le **corps nominal** — la seule des deux valeurs
    que le dessin fixe pour de bon. La justesse du plancher dérivé est vérifiée
    par `test_le_plancher_derive_reste_un_plancher`, après résolution.
    """
    planchers = md.planchers_des_roles()
    fautes = []
    for face, contenu in md.structures()[structure]["document"]["faces"].items():
        for i, o in enumerate(contenu["objets"]):
            if o["t"] != "texte" or not o["police"].startswith("$"):
                continue
            role = o["police"][1:]
            plancher = planchers.get(role, 0)
            if o["corps"] < plancher:
                fautes.append(
                    f"{face}[{i}] « {o['contenu'][:24]} » : ${role} composé à "
                    f"{o['corps']:g} pt, plancher {plancher:g} — la moitié du "
                    f"catalogue refusera cette structure")
            # Une intention de repli au-dessus du corps nominal n'est pas une
            # intention : c'est un texte qui ne peut plus rétrécir. Le contrôle
            # est ici parce qu'il porte sur ce que la STRUCTURE écrit, avant
            # qu'une police ne vienne relever quoi que ce soit.
            if o.get("corps_min", o["corps"]) > o["corps"]:
                fautes.append(
                    f"{face}[{i}] « {o['contenu'][:24]} » : corps_min "
                    f"{o['corps_min']:g} pt au-dessus du corps {o['corps']:g} pt")
    assert not fautes, (
        f"« {structure} » compose sous le plancher d'un rôle :\n  "
        + "\n  ".join(fautes))


@pytest.mark.parametrize("structure", list(md.structures()))
def test_deux_textes_d_une_structure_ne_se_recouvrent_jamais(structure):
    """Le défaut du 2026-08-08 sur « bandeau », trouvé par l'œil de Christian.

    « Salle Le Baobab » occupait 92–101 mm et « Ouagadougou » 100–105 : quatre
    millimètres de recouvrement, une faute de frappe dans une coordonnée. Sur
    le rendu, la ville était collée sous le nom du lieu, sans respiration.

    RIEN NE POUVAIT LE VOIR, et c'est normal : deux textes qui se chevauchent
    sont parfaitement légitimes dans un document — un prénom sur une photo, une
    date sur un aplat. Le validateur n'a aucune raison de les refuser.

    Mais dans une structure qu'on LIVRE, c'est toujours un défaut. Même
    distinction qu'au §4.2 : ce qu'on tolère sur la carte de quelqu'un, on le
    refuse dans ce qu'on lui propose.

    Le contrôle porte sur les BOÎTES, pas sur l'encre : deux boîtes qui se
    croisent finissent par se toucher dès qu'un nom est plus long que prévu,
    même si le rendu du jour laisse un blanc.
    """
    def rect(o):
        return (o["x"], o["y"], o["x"] + o["largeur"], o["y"] + o["hauteur"])

    fautes = []
    for face, contenu in md.structures()[structure]["document"]["faces"].items():
        textes = [o for o in contenu["objets"] if o["t"] == "texte"]
        for i, a in enumerate(textes):
            for b in textes[i + 1:]:
                ra, rb = rect(a), rect(b)
                if (ra[2] <= rb[0] or rb[2] <= ra[0]
                        or ra[3] <= rb[1] or rb[3] <= ra[1]):
                    continue
                fautes.append(
                    f"{face} : « {a['contenu'][:22]} » [{ra[1]:g}–{ra[3]:g}] et "
                    f"« {b['contenu'][:22]} » [{rb[1]:g}–{rb[3]:g}]")
    assert not fautes, (
        f"« {structure} » superpose deux textes :\n  " + "\n  ".join(fautes))


@pytest.mark.parametrize("structure", list(md.structures()))
def test_une_boite_est_assez_haute_pour_ses_lignes_declarees(structure):
    """Le défaut le plus coûteux trouvé jusqu'ici : un patronyme disparu.

    Un bloc de deux lignes à 32 pt avec un interligne de 0,95 n'occupe PAS
    32 × 0,95 × 2 = 21,5 mm. fabric multiplie la hauteur de chaque ligne par
    1,13 — la place des jambages et des accents. Le vrai besoin est 24,9 mm.

    Trois millimètres et demi d'écart, et deux structures composaient dessous :
    `paysage` à 23 mm et `deux_colonnes` à 24. Les deux coupaient la deuxième
    ligne, c'est-à-dire le NOM DE FAMILLE de l'invité. « Awa Ouédraogo »
    sortait « Awa… ».

    Rien ne l'a vu. Le document était valide, la géométrie cohérente, les
    planchers tenus, l'image produite, les 25 combinaisons au vert. Il a fallu
    que Christian regarde trois cartes.

    Ce test ne couvre que les retours à la ligne DÉCLARÉS — pour le texte qui
    se replie tout seul, le nombre de lignes dépend des métriques de la police
    et ne se calcule pas ici. C'est le rapport d'ajustement du service qui
    couvre ce cas-là, et le test de fumée qui échoue dessus. Les deux ensemble
    ferment le trou ; ni l'un ni l'autre seul.
    """
    fautes = []
    for face, contenu in md.structures()[structure]["document"]["faces"].items():
        for o in contenu["objets"]:
            if o["t"] != "texte":
                continue
            lignes = o["contenu"].count("\n") + 1
            besoin = cd.hauteur_texte_mm(o["corps"], o.get("interligne", 1.2),
                                         lignes)
            if besoin > o["hauteur"]:
                fautes.append(
                    f"{face} « {o['contenu'][:24]} » : {lignes} lignes à "
                    f"{o['corps']:g} pt demandent {besoin:.2f} mm, la boîte en "
                    f"fait {o['hauteur']:g}")
    assert not fautes, (
        f"« {structure} » couperait du texte :\n  " + "\n  ".join(fautes))


@pytest.mark.parametrize("structure", list(md.structures()))
def test_un_texte_fixe_tient_dans_sa_boite_mesure_avec_sa_police(structure):
    """Le troisième défaut de la même famille, et le dernier qu'on écrivait.

    Trois fois de suite, une boîte a été écrite trop petite et le texte a été
    coupé : `paysage` (23 mm pour 24,9), `deux_colonnes` (24 pour 24,9), et
    surtout la carte ornée, où « NOUS AVONS LA JOIE DE VOUS **INVITER** »
    demandait 84 mm dans une boîte de 77. Le verbe manquait sur la carte, et
    « NOUS AVONS LA JOIE DE VOUS… » a l'air d'une phrase complète — c'est
    exactement pourquoi personne ne l'a vu.

    La cause commune : **on écrivait la hauteur d'une boîte à l'estime.** Les
    deux premiers cas venaient d'un calcul faux ; le troisième d'un repli
    qu'aucun calcul ne prévoyait, parce qu'il dépend de la largeur des glyphes.

    Les polices sont sur le disque. On les MESURE.

    Portée de ce test, et sa limite : il ne couvre que le texte SANS marqueur.
    Ce que vaut `{{lieu}}` dépend de l'événement, et aucune mesure statique ne
    le dira. Pour celui-là, c'est le rapport d'ajustement du service qui parle,
    et le test de fumée qui échoue dessus. Les deux ensemble couvrent tout ;
    ni l'un ni l'autre seul.
    """
    fautes = []
    for face, contenu in md.composer(structure, "or_ivoire")["faces"].items():
        for o in contenu["objets"]:
            if o["t"] != "texte" or "{{" in o["contenu"]:
                continue
            lignes = cd.lignes_necessaires(
                o["contenu"], o["largeur"], o["police"], o["corps"],
                o.get("interlettre", 0))
            if lignes is None:
                pytest.skip("polices absentes : la mesure est impossible")
            besoin = cd.hauteur_texte_mm(o["corps"], o.get("interligne", 1.2),
                                         lignes)
            if besoin > o["hauteur"]:
                fautes.append(
                    f"{face} « {o['contenu'][:30]} » : {lignes} lignes une fois "
                    f"replié, soit {besoin:.2f} mm, pour une boîte de "
                    f"{o['hauteur']:g}")
    assert not fautes, (
        f"« {structure} » couperait du texte fixe :\n  " + "\n  ".join(fautes))


def test_la_mesure_attrape_bien_le_defaut_qui_l_a_motivee():
    """Sans ceci, le test ci-dessus pourrait passer parce qu'il ne mesure rien.

    On rejoue le cas exact de la carte ornée : le libellé d'origine dans sa
    boîte d'origine doit être déclaré trop grand, et la version corrigée — deux
    lignes choisies dans une boîte de 9 mm — doit tenir.
    """
    lignes = cd.lignes_necessaires(
        "NOUS AVONS LA JOIE DE VOUS INVITER", 77, "jost", 9, 2.2)
    if lignes is None:
        pytest.skip("polices absentes : la mesure est impossible")
    assert lignes == 2, "le libellé se repliait bien sur deux lignes"
    assert cd.hauteur_texte_mm(9, 1.2, lignes) > 7, (
        "la boîte de 7 mm doit être déclarée trop courte")

    lignes = cd.lignes_necessaires(
        "NOUS AVONS LA JOIE\nDE VOUS INVITER", 77, "jost", 9, 2.2)
    assert lignes == 2 and cd.hauteur_texte_mm(9, 1.2, lignes) <= 9


# Le PIRE CAS, pas le cas moyen. Ces valeurs existent : la cathédrale est celle
# de Ouagadougou, et « Marie-Christine Ouédraogo-Kaboré » est un nom ordinaire.
PIRE_INVITE = {"prenom": "Marie-Christine", "nom": "Ouédraogo-Kaboré",
               "code": "K7M2QX", "table": "12", "accompagnants_max": 2}
PIRE_EVENEMENT = {
    "date_ceremonie": "2026-09-12", "heure_ceremonie": "16:30",
    "lieu_ceremonie": "Cathédrale de l'Immaculée Conception, Ouagadougou",
    "heure_reception": "19:30",
    "lieu_reception": "Complexe Hôtelier Les Palmiers, Bobo-Dioulasso",
}


@pytest.mark.parametrize("structure", list(md.structures()))
@pytest.mark.parametrize("langue", LANGUES)
def test_aucun_texte_n_est_coupe_au_pire_cas(structure, langue):
    """Le dernier trou mesurable, et il était grand ouvert.

    Le 2026-08-08, cette vérification a été écrite et a immédiatement trouvé
    que **les cinq structures coupaient un nom de lieu long** — dans les six
    langues pour l'une, en arabe et en chinois pour les autres.

    Deux causes, et la seconde ne se devine pas :

      1. Une boîte de 9 mm ne tient qu'UNE ligne. « Cathédrale de l'Immaculée
         Conception » en demande deux. Les structures avaient été composées
         autour de « Salle Le Baobab » — c'est-à-dire autour de la démo.
      2. Sur une carte arabe ou chinoise, un nom latin est composé dans la
         police de REPLI (`police_pour`), et Noto est plus large qu'EB
         Garamond. Le même nom passe de une ligne à deux **à cause de la langue
         de la carte**, pas de son contenu.

    La règle qui en sort : **le nom d'un lieu se compose sur deux lignes**, et
    trois dans une colonne étroite. Une composition qui ne lui donne qu'une
    ligne est une composition pensée pour la démonstration.

    On mesure au corps MINIMAL : `retrecir` a le droit de descendre jusque-là,
    et ce n'est qu'en dessous que la coupe survient.
    """
    doc = md.composer(structure, "or_ivoire")
    fautes = []
    for face in doc["faces"]:
        perso = cr.personnaliser(doc, face, PIRE_INVITE, langue, PIRE_EVENEMENT)
        for o in perso["faces"][face]["objets"]:
            if o["t"] != "texte" or o["ajustement"] == "retour":
                continue
            mini = o.get("corps_min", o["corps"])
            lignes = cd.lignes_necessaires(o["contenu"], o["largeur"],
                                           o["police"], mini,
                                           o.get("interlettre", 0))
            if lignes is None:
                pytest.skip("polices absentes : la mesure est impossible")
            besoin = cd.hauteur_texte_mm(mini, o.get("interligne", 1.2), lignes)
            if besoin > o["hauteur"] + 0.01:
                fautes.append(
                    f"{face} « {o['contenu'][:30]} » : {lignes} lignes à "
                    f"{mini:g} pt = {besoin:.2f} mm pour {o['hauteur']:g}")
    assert not fautes, (
        f"« {structure} » en {langue} couperait :\n  " + "\n  ".join(fautes))


@pytest.mark.parametrize("structure", list(md.structures()))
def test_une_structure_n_assemble_jamais_une_date_a_la_main(structure):
    """Le défaut le plus insidieux du 2026-08-08 : une date FAUSSE, pas coupée.

    Quatre structures écrivaient
    `{{jour_semaine}} {{jour}} {{mois}} {{annee}}`, collant quatre rangs avec
    des espaces. En français, le résultat est juste par hasard. Ailleurs :

        en  « Monday 16 February 2026 »        au lieu de « Monday, 16 … »
        es  « lunes 16 febrero 2026 »          au lieu de « lunes 16 DE febrero DE 2026 »
        pt  « segunda-feira 16 fevereiro 2026 » au lieu de « segunda-feira, 16 de … de … »
        zh  « 星期一 16 2月 2026 »               au lieu de « 2026年2月16日 星期一 »

    Le chinois n'était pas seulement mal ponctué : il était à l'envers. Cette
    langue va du grand au petit et met le jour de la semaine à la FIN.

    `carte_dates` existe précisément pour ça — la date se CONSTRUIT par langue,
    elle ne se traduit pas — et les structures la contournaient. C'est le pire
    genre de défaut : rien ne dépasse, rien n'est coupé, la carte est belle, et
    elle est fausse pour quatre lecteurs sur six. Un francophone qui relit ne
    voit rien.

    Les rangs séparés restent légitimes quand la COMPOSITION les exige — la
    croix a besoin du quantième seul, en grand. Ce qu'on interdit, c'est de les
    recoller pour reformer une phrase que `{{date}}` donne déjà juste.
    """
    fautes = []
    for face, contenu in md.structures()[structure]["document"]["faces"].items():
        for o in contenu["objets"]:
            if o["t"] != "texte":
                continue
            for ligne in o["contenu"].split("\n"):
                rangs = [m for m in ("jour_semaine", "mois", "annee")
                         if "{{" + m + "}}" in ligne]
                if len(rangs) >= 2:
                    fautes.append(f"{face} « {ligne[:44]} »")
    assert not fautes, (
        f"« {structure} » recolle des rangs de date au lieu d'employer "
        f"{{{{date}}}} :\n  " + "\n  ".join(fautes))


def test_chaque_langue_recoit_une_date_construite_et_non_traduite():
    """Le garde-fou du test précédent : il ne vaut que si `{{date}}` est juste."""
    import carte_dates as cdt

    attendu = {
        "fr": "lundi 16 février 2026",
        "en": "Monday, 16 February 2026",
        "es": "lunes 16 de febrero de 2026",
        "pt": "segunda-feira, 16 de fevereiro de 2026",
        "zh": "2026年2月16日 星期一",
    }
    for langue, phrase in attendu.items():
        assert cdt.champs({"date_ceremonie": "2026-02-16"}, langue)["date"] == phrase


def test_un_role_d_ornement_vide_fait_disparaitre_l_objet():
    """Et ne laisse pas un trou. « Ciel clair » n'a pas de cadre — c'est voulu,
    le dépouillement fait partie du sujet."""
    doc = md.composer("croix", "ciel_clair")
    ornements = [o["id"] for o in doc["faces"]["recto"]["objets"]
                 if o["t"] == "ornement"]
    assert ornements and all(ornements), "un ornement sans identifiant a survécu"
    assert not any(o.startswith("cadre") for o in ornements)


def test_aucune_structure_ne_reference_d_image():
    """Une structure est livrée à tous les événements. Si elle référençait une
    image, elle la référencerait sous un préfixe d'événement qui n'est pas le
    sien — `valider` le refuserait, mais mieux vaut le dire ici, où la raison
    est lisible."""
    for sid, structure in md.structures().items():
        for face, contenu in structure["document"]["faces"].items():
            for o in contenu["objets"]:
                assert o["t"] != "image", f"{sid}/{face} référence une image"


# --- Le catalogue ------------------------------------------------------------

def test_le_catalogue_ne_contient_que_ce_qui_a_passe_la_mesure():
    entrees = md.catalogue("mariage")
    assert entrees, "catalogue vide"
    for e in entrees:
        assert md.composer(e["structure"], e["habillage"])


def test_le_catalogue_depend_du_format():
    """Découvert le 2026-08-08 en éprouvant la structure de référence.

    En dessous d'un certain format, « Or sur ivoire » tombe alors que les
    autres habillages passent. La raison est physique : le plancher du QR ne
    rétrécit pas avec la carte, le cadre si — et `cadre_coins` a l'intérieur le
    plus étroit du registre. À un moment, l'ornement vient recouvrir le QR.

    Ce test existe pour que le catalogue ne promette jamais un modèle qu'il
    faudra ensuite retirer : offrir puis reprendre est la pire façon de dire
    non.

    Le test n'inscrit AUCUN format frontière en dur. La frontière bouge dès
    qu'on retouche une composition — elle est passée de 90 × 130 à 85 × 120 le
    jour où le bloc d'accès a été remonté de 3,5 mm, ce qui est une bonne
    nouvelle et n'aurait pas dû faire échouer un test. On vérifie donc les deux
    règles, pas le nombre du jour :

      1. **monotonie** — un format plus petit n'offre jamais davantage ;
      2. **le mécanisme mord** — il existe un format où le catalogue se réduit,
         sans quoi `tient_au_format` serait du code mort qui rassure.
    """
    echelle = [(148, 210), (105, 148), (90, 130), (85, 120), (80, 115),
               (74, 105)]
    offres = [{e["id"] for e in md.catalogue(format_mm=f)} for f in echelle]

    for (grand_f, grand), (petit_f, petit) in zip(zip(echelle, offres),
                                                  zip(echelle[1:], offres[1:])):
        assert petit <= grand, (
            f"{petit_f} offre plus que {grand_f} : un format plus petit ne "
            "peut pas ouvrir des possibilités")

    complet = {e["id"] for e in md.catalogue()}
    assert any(o < complet for o in offres), (
        "aucun format de l'échelle ne retire quoi que ce soit : soit le "
        "plancher du QR a disparu, soit ce test ne teste plus rien")


@pytest.mark.parametrize("combinaison", COMBINAISONS, ids=ids)
def test_ce_que_le_catalogue_offre_a_un_format_y_tient_vraiment(combinaison):
    """Le catalogue n'a pas le droit d'être optimiste."""
    structure, habillage = combinaison
    for largeur, hauteur in ((148, 210), (105, 148), (90, 130)):
        offert = any(e["structure"] == structure and e["habillage"] == habillage
                     for e in md.catalogue(format_mm=(largeur, hauteur)))
        if not offert:
            continue
        doc = md.composer(structure, habillage)
        adapte = cd.adapter_format(doc, largeur, hauteur, "")
        assert adapte["acces"]["taille"] >= cd.QR_MM_MIN


def test_une_structure_ne_change_jamais_de_proportion():
    """Trouvé le 2026-08-08 en faisant entrer la première structure paysage.

    `adapter_format` met à l'échelle et recentre. Demandez-lui de passer une
    composition paysage en portrait : **elle réussit.** Elle produit une petite
    carte paysage flottant au milieu d'une carte portrait, avec d'énormes
    blancs en haut et en bas. Le document est valide, tous les invariants
    tiennent, et personne n'a jamais voulu ça.

    Deux combinaisons passaient ainsi pour disponibles en A6 portrait. Le
    catalogue les aurait proposées — et un organisateur qui les aurait choisies
    aurait reçu une carte avec un trou.

    Une composition est pensée pour un sens de lecture. Changer ce sens n'est
    pas un redimensionnement, c'est un autre dessin.

    C'EST LA PROPORTION, PAS L'ORIENTATION — 2026-08-11
    ----------------------------------------------------
    Ce test comparait `largeur >= hauteur`. Deux structures entrées le même
    jour ont montré coup sur coup que ce contrôle était trop grossier :

      - le CARRÉ (rapport 1,00) était rangé du côté du paysage, donc offert en
        148 × 105 — un carré de 105 mm avec 21 mm de blanc de chaque côté ;
      - le BILLET (0,45) était rangé du côté du portrait, donc offert en A6 —
        un billet de 66 mm au milieu d'une carte de 105.

    « Portrait » va du A6 (0,71) au billet (0,45) : l'orientation n'était qu'un
    cas particulier de la vraie règle.
    """
    for sid, structure in md.structures().items():
        f = structure["document"]["format"]
        l, h = f["largeur"], f["hauteur"]
        sien = {e["structure"] for e in md.catalogue(format_mm=(l, h))}
        assert sid in sien, f"« {sid} » n'est pas offerte à son propre format"

        if md.orientation(l, h) == "carre":
            continue
        retourne = {e["structure"] for e in md.catalogue(format_mm=(h, l))}
        assert sid not in retourne, (
            f"« {sid} » est offerte en {h:g} × {l:g} mm — sa composition "
            f"retournée")

    familles = {md.orientation(s["document"]["format"]["largeur"],
                               s["document"]["format"]["hauteur"])
                for s in md.structures().values()}
    assert familles >= {"portrait", "paysage", "carre"}, (
        "le socle doit contenir les trois familles, sinon ce test ne teste rien")


@pytest.mark.parametrize("format_mm", [(105, 148), (85, 120), (148, 210),
                                       (140, 140), (90, 200), (148, 105)])
def test_un_modele_offert_a_un_format_s_y_imprime_aussi(format_mm):
    """L'indulgence du registre B rentrait par la porte de derrière.

    `composer` refuse un modèle qui produit le moindre avertissement : un
    modèle qu'on LIVRE n'est encore la carte de personne, et l'indulgence due
    à un organisateur sur SA carte ne lui est pas due (§4.2).

    Mais `adapter_format` ne fait que VALIDER : elle vérifie que le document
    tient, pas qu'il s'imprime bien. Le catalogue à un format adapté héritait
    donc d'une règle plus molle que le catalogue au format d'origine.

    Mesuré le jour où le socle est passé à huit : à 85 × 120 mm — le format
    frontière que §5.1 cite — DOUZE combinaisons étaient offertes alors que
    Great Vibes y descend à 24,1 pt et Jost à 6,9. Rétrécir une carte rétrécit
    ses corps ; le plancher d'impression, lui, est une propriété du papier et
    ne rétrécit pas.
    """
    fautes = []
    for entree in md.catalogue(format_mm=format_mm):
        doc = md.composer(entree["structure"], entree["habillage"])
        adapte = cd.adapter_format(doc, format_mm[0], format_mm[1], "")
        for mal in cd.avertissements(adapte):
            fautes.append(f"{entree['id']} — {mal['message']}")
    assert not fautes, (
        f"modèles offerts en {format_mm[0]:g} × {format_mm[1]:g} mm qui ne "
        f"s'y impriment pas :\n  " + "\n  ".join(fautes))


def test_la_proportion_decide_et_l_orientation_ne_fait_que_nommer():
    """Les deux tolérances, éprouvées aux bornes.

    Sans la tolérance sur le carré, 140 × 140,1 serait « portrait » et
    140 × 139,9 « paysage » — deux cartes qu'aucun œil ne distingue, rangées
    dans deux mondes. Sans celle sur la proportion, aucune structure ne
    survivrait au moindre format voisin, et `adapter_format` n'aurait plus
    d'usage.
    """
    assert md.orientation(140, 140) == "carre"
    assert md.orientation(140, 141) == "carre"      # 0,7 % — le même carré
    assert md.orientation(140, 148) == "portrait"   # 5,4 % — un rectangle
    assert md.orientation(105, 148) == "portrait"
    assert md.orientation(148, 105) == "paysage"

    # Même proportion, autre taille : c'est le cas que le §3 autorise.
    assert md.proportion_compatible(105, 148, 85, 120)
    assert md.proportion_compatible(105, 148, 148, 210)   # A6 -> A5
    # Deux « portraits » que trente centimètres de rapport séparent.
    assert not md.proportion_compatible(105, 148, 90, 200)
    # L'orientation ne suffisait pas : ces deux-là passaient avant.
    assert not md.proportion_compatible(140, 140, 148, 105)
    assert not md.proportion_compatible(90, 200, 105, 148)


def test_le_catalogue_et_les_rejets_couvrent_toute_la_matrice():
    """Aucune combinaison ne doit être ni offerte ni expliquée. C'est la
    propriété qui rend le nombre « trente » vérifiable au lieu d'annoncé."""
    total = len(md.structures()) * len(md.habillages())
    assert len(md.catalogue()) + len(md.rejets()) == total


def test_le_type_ordonne_mais_n_interdit_pas():
    """Un organisateur de baptême qui veut l'habillage du gala l'obtient. Le
    type sert à montrer d'abord ce qui convient, jamais à retirer.

    C'est la différence entre un produit qui aide à choisir et un produit qui
    choisit à la place — et enfermer un mariage traditionnel et un mariage
    moderne dans une même case serait le retour de la carte unique qui a lancé
    ce chantier.
    """
    complet = {e["id"] for e in md.catalogue()}
    for type_id in te.TYPES:
        vu = md.catalogue(type_id)
        assert {e["id"] for e in vu} == complet, type_id
        # Ce qui convient remonte en tête.
        convenables = [i for i, e in enumerate(vu) if e["convient"]]
        autres = [i for i, e in enumerate(vu) if not e["convient"]]
        if convenables and autres:
            assert max(convenables) < min(autres), type_id


def test_chaque_habillage_convient_a_au_moins_un_type_connu():
    """Un habillage qui ne conviendrait à aucun type ne serait jamais montré en
    premier à personne — il existerait sans être vu."""
    for hid, hab in md.habillages().items():
        types = hab.get("types") or []
        assert types, f"{hid} ne déclare aucun type"
        for t in types:
            assert t in te.TYPES, f"{hid} déclare un type inconnu : {t}"


# --- Les cas de contenu qui ont coûté cher ----------------------------------

@pytest.mark.parametrize("combinaison", COMBINAISONS, ids=ids)
@pytest.mark.parametrize("evenement,attendu_lieu", [
    (DEUX_LIEUX, True), (UN_LIEU, True), (SANS_RIEN, False),
])
def test_la_carte_sort_meme_sans_date_ni_lieu(combinaison, evenement,
                                              attendu_lieu):
    """Un événement dont la date n'est pas encore saisie ne doit pas empêcher
    une carte de sortir : les lignes vides disparaissent, et le séparateur qui
    dépend du lieu s'en va avec lui."""
    structure, habillage = combinaison
    try:
        doc = md.composer(structure, habillage)
    except md.ModeleInvalide:
        pytest.skip("combinaison hors catalogue")

    perso = cr.personnaliser(doc, "recto", INVITE_PIRE, "fr", evenement)
    objets = perso["faces"]["recto"]["objets"]
    assert objets, "il ne reste rien de la carte"
    # Aucun texte vide ne garde sa place : une boîte vide décentre la
    # composition sans se voir elle-même.
    assert all(o["contenu"].strip() for o in objets if o["t"] == "texte")

    separateurs = [o for o in objets
                   if o["t"] == "ornement" and o.get("depend_de")]
    if not attendu_lieu:
        assert not separateurs, "le séparateur du lieu a survécu au lieu absent"
