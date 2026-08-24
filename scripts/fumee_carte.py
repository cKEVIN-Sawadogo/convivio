"""
Test de fumée du studio : une vraie carte, de bout en bout (ADR-004).

    # terminal 1 — le service de rendu
    cd rendu
    npm install
    node serveur.mjs

    # terminal 2 — la chaîne complète
    cd backend
    .\\.venv\\Scripts\\python.exe ..\\scripts\\fumee_carte.py

Produit `sortie_fumee/` avec une carte par cas. Ce que ça exerce, et que ni
`pytest` ni les harnais ne peuvent exercer :

    carte_document.valider   (millimètres, invariants du bloc d'accès)
        -> carte_rendu       (champs dynamiques, arabe, images en base64)
            -> service Node  (fabric, polices réelles, ajustement du texte)
                -> carte_tampon (QR signé, contraste mesuré, code)

C'est le premier moment où les quatre pièces se parlent. Tant qu'il n'est pas
vert, elles sont quatre modules qui passent leurs tests chacun dans son coin.

Aucune base de données, aucun compte : le stockage est simulé en mémoire.
"""

import io
import os
import sys

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RACINE, "backend"))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

os.environ.setdefault("ENV", "development")
os.environ.setdefault("DATABASE_URL", "sqlite:///./fumee.db")

from PIL import Image               # noqa: E402

import carte_document as cd          # noqa: E402
import carte_rendu                   # noqa: E402
import controle_rendu                # noqa: E402
import modeles                       # noqa: E402
import storage                       # noqa: E402

EVENEMENT = {
    "date_ceremonie": "2026-09-12",
    "heure_ceremonie": "16:00",
    # L'adresse complete est ici — mais SEULS le nom et la ville monteront sur
    # la carte. Le reste vit sur la page que le QR ouvre
    # (docs/DATES_ET_LIEUX.md §2).
    "lieu_ceremonie": "Salle Le Baobab, 32 av. Kwame Nkrumah, Ouagadougou",
    "heure_reception": "19:30",
    "lieu_reception": "Jardin des Manguiers, Ouagadougou",
}

# Le meme mariage, tout au meme endroit. C'est le cas le plus FREQUENT au
# Burkina et le seul que le studio ne savait pas composer : une mise en page a
# deux colonnes s'y affichait a moitie, libelle « RECEPTION » suspendu au
# dessus de rien et filet de gouttiere separant une colonne d'un vide.
EVENEMENT_UN_LIEU = {
    "date_ceremonie": "2026-09-12",
    "heure_ceremonie": "16:00",
    "lieu_ceremonie": "Salle Le Baobab, 32 av. Kwame Nkrumah, Ouagadougou",
}

# Les cas ou une COUPE est le comportement voulu, et non un defaut.
#
# `nom_insecable` porte « OuedraogoZoungranaCompaoreKabore » : 32 signes sans
# espace ni trait d'union, dans un role dont la police ne descend pas sous
# 30 pt. Aucune taille permise ne le fait tenir. Couper est la reponse
# concue — mieux vaut une carte tronquee qu'aucune carte.
#
# On le DECLARE au lieu de l'ignorer, et l'absence de coupe est un echec elle
# aussi : sans ca, le jour ou ce cas cesserait d'etre pathologique, il
# continuerait de passer en ne testant plus rien.
COUPE_ATTENDUE = {"nom_insecable"}

EV = "evt_fumee"
CLE = "cle-hmac-de-fumee-surtout-pas-en-production"
SORTIE = os.path.join(RACINE, "sortie_fumee")

# Les images de reference : la non-regression visuelle que l'ADR-004 §13 donne
# comme obligatoire. Elles VONT dans git — environ 800 Ko pour le catalogue
# entier. C'est le prix d'un filet qui aurait signale le deplacement du
# cartouche le jour meme au lieu d'attendre qu'on regarde une carte.
REFERENCES = os.path.join(RACINE, "references_rendu")

carte_rendu.URL_RENDU = os.environ.get("URL_RENDU", "http://127.0.0.1:5001")


class StockageMemoire(storage.Storage):
    """Le stockage réel exige un disque ou R2. Ici, un dictionnaire suffit :
    ce test porte sur la chaîne de rendu, pas sur la persistance."""

    def __init__(self, fichiers):
        self.fichiers = fichiers

    def read(self, cle):
        return self.fichiers.get(cle)

    def save(self, cle, data, content_type="image/png"):
        self.fichiers[cle] = data

    def exists(self, cle):
        return cle in self.fichiers

    def delete_prefix(self, prefixe):
        pass

    def lister_prefix(self, prefixe):
        return [c for c in self.fichiers if c.startswith(prefixe)]


def photo_factice():
    """Un dégradé sombre : le fond le plus hostile au QR, donc celui qui doit
    déclencher le cartouche."""
    from PIL import Image
    img = Image.new("RGB", (1200, 800))
    px = img.load()
    for y in range(800):
        for x in range(0, 1200, 4):
            v = int(20 + 60 * (x / 1200))
            for dx in range(4):
                px[x + dx, y] = (v, int(v * 0.8), int(v * 0.6))
    tampon = io.BytesIO()
    img.save(tampon, format="JPEG", quality=80)
    return tampon.getvalue()


def document(langue="fr", avec_photo=True):
    objets = []
    if avec_photo:
        objets.append({"t": "image", "x": 0, "y": 0, "largeur": 105,
                       "hauteur": 55, "cle": f"{EV}/photo.jpg",
                       "cadrage": "couvrir"})
    objets += [
        {"t": "forme", "forme": "rect", "x": 6, "y": 6, "largeur": 93,
         "hauteur": 136, "trait": "#C9A96E", "epaisseur": 0.4},
        {"t": "texte", "x": 12, "y": 62, "largeur": 81, "hauteur": 22,
         "contenu": "{{prenom}} {{nom}}", "police": "cormorant_bold",
         "corps": 26, "couleur": "#23190F", "align": "centre",
         "ajustement": "retrecir", "corps_min": 12},
        {"t": "texte", "x": 12, "y": 86, "largeur": 81, "hauteur": 10,
         "contenu": "Table : {{table}}", "police": "jost", "corps": 11,
         "couleur": "#6B5B45", "align": "centre", "ajustement": "couper"},
    ]
    return cd.valider({
        "v": 1,
        "format": {"largeur": 105, "hauteur": 148, "fond_perdu": 3, "marge": 6},
        "fond": {"couleur": "#FAF3E9"},
        "faces": {"recto": {"objets": objets}},
        "acces": {"face": "recto", "x": 52.5, "y": 118, "taille": 24,
                  "ancrage": "centre"},
    }, EV)


def document_mariage():
    """Une vraie carte de mariage, avec toutes les briques du studio.

    C'est l'avant-goût d'un modèle du socle : cadre ornemental, prénoms en
    calligraphie, angles reflétés, séparateur, informations en linéale.

    Les corps respectent les planchers mesurés (`polices/registre.json`) :
    Great Vibes ne descend pas sous 30 pt, Jost tient à partir de 8,5.
    """
    # Le cadre, puis les angles POSÉS DEDANS.
    #
    # La limite intérieure d'un cadre est dans son dessin, pas dans sa boîte :
    # on la demande à `interieur_ornement`, qui la calcule depuis la zone libre
    # mesurée. Une première version plaçait les angles à des coordonnées
    # devinées, et leurs arcs croisaient le filet — le genre de détail qui
    # distingue une carte composée d'une carte assemblée.
    CADRE = dict(x=5, y=5, largeur=95, hauteur=138)
    dedans = cd.interieur_ornement("cadre_double", **CADRE)
    AIR, COTE = 5.0, 22.0

    def angle(miroir_x, miroir_y):
        return {
            "t": "ornement", "id": "angle_feuillage", "couleur": "#C9A96E",
            "largeur": COTE, "hauteur": COTE,
            "x": (dedans["x"] + dedans["largeur"] - AIR - COTE) if miroir_x
                 else (dedans["x"] + AIR),
            "y": (dedans["y"] + dedans["hauteur"] - AIR - COTE) if miroir_y
                 else (dedans["y"] + AIR),
            "miroir_x": miroir_x, "miroir_y": miroir_y,
        }

    objets = [
        {"t": "ornement", "id": "cadre_double", "couleur": "#C9A96E", **CADRE},
        angle(False, False), angle(True, False),
        angle(False, True), angle(True, True),

        # Un losange au centre du haut. Le vide qu'on voyait la n'etait pas
        # accidentel : les angles occupent les COTES, rien n'occupait le
        # milieu. Une carte se compose aussi par ce qu'on pose dans le vide.
        {"t": "ornement", "id": "losange_fin", "x": 47.5, "y": 18,
         "largeur": 10, "hauteur": 10, "couleur": "#C9A96E"},

        # LE VERBE MANQUAIT, et ca depuis le premier rendu de cette carte.
        #
        # « NOUS AVONS LA JOIE DE VOUS INVITER » compose a 9 pt avec 2,2 pt
        # d'interlettrage demande 93 mm : la boite en fait 77. Le texte se
        # repliait donc sur deux lignes, la boite n'en tenait qu'une (7 mm pour
        # 7,89 necessaires), et la seconde etait coupee. La carte affichait
        # « NOUS AVONS LA JOIE DE VOUS... » — une phrase qui a l'air complete,
        # ce qui est exactement pourquoi personne ne l'a vue.
        #
        # Trouve le 2026-08-08 par le rapport d'ajustement du service, des sa
        # premiere execution.
        #
        # La coupe est desormais CHOISIE et non subie : un repli automatique
        # tombe ou il tombe, et sur des capitales espacees ca se voit.
        {"t": "texte", "x": 14, "y": 41, "largeur": 77, "hauteur": 9,
         "contenu": "NOUS AVONS LA JOIE\nDE VOUS INVITER", "police": "jost",
         "corps": 9, "interlettre": 2.2, "couleur": "#8A7A5E",
         "align": "centre", "ajustement": "couper"},
        {"t": "texte", "x": 10, "y": 51, "largeur": 85, "hauteur": 28,
         "contenu": "{{prenom}}\n{{nom}}", "police": "great_vibes",
         "corps": 34, "interligne": 1.0, "couleur": "#23190F",
         "align": "centre", "ajustement": "retrecir", "corps_min": 30},
        # Le separateur passe de 45 a 56 mm : sous une calligraphie qui prend
        # presque toute la largeur, 45 mm avaient l'air timides.
        {"t": "ornement", "id": "separateur_feuilles", "x": 24.5, "y": 81,
         "largeur": 56, "hauteur": 10, "couleur": "#C9A96E"},
        {"t": "texte", "x": 14, "y": 94, "largeur": 77, "hauteur": 7,
         "contenu": "SAMEDI 12 SEPTEMBRE 2026", "police": "jost",
         "corps": 10, "interlettre": 1.4, "couleur": "#6B5B45",
         "align": "centre", "ajustement": "couper"},
        # Meme registre que la date : capitales espacees. Deux lignes de meme
        # nature en deux registres differents, c'est ce qui fait qu'une carte
        # a l'air assemblee plutot que composee.
        {"t": "texte", "x": 14, "y": 102, "largeur": 77, "hauteur": 5,
         # 9 pt et non 8 : l'avertisseur a signale que Jost passe sous
        # son plancher d'impression (8,5 pt mesures). Un demi-point
        # qu'aucun oeil ne rattrape.
         "contenu": "TABLE {{table}}", "police": "jost", "corps": 9,
         "interlettre": 1.8, "couleur": "#A0917A",
         "align": "centre", "ajustement": "couper"},
    ]
    return cd.valider({
        "v": 1,
        "format": {"largeur": 105, "hauteur": 148, "fond_perdu": 3, "marge": 6},
        "fond": {"couleur": "#FAF3E9"},
        "faces": {"recto": {"objets": objets}},
        # Le QR doit tenir DANS l'interieur du cadre, dont le filet passe a
        # 137,8 mm : une premiere version le posait a 127 avec 24 mm de cote,
        # et il debordait a 141,4. Un cadre reduit aussi la zone utile du
        # bloc d'acces — a retenir pour les modeles du socle.
        "acces": {"face": "recto", "x": 52.5, "y": 122, "taille": 22,
                  "ancrage": "centre"},
    }, EV)


# `document_date_en_croix` a ete SUPPRIMEE le 2026-08-08.
#
# C'etait la version ecrite a la main de ce qui est aujourd'hui la
# structure « croix » (modeles/structures.json). Un doublon dessine a cote
# du systeme qui doit le remplacer : quand `rect_acces` a commence a
# compter le cartouche, la structure a ete recalee et cette copie est
# restee sur l'ancienne geometrie — elle a echoue, seule.
#
# C'est exactement ce que le mecanisme structure x habillage doit empecher
# (« une correction faite sur une composition les corrige toutes »). Un
# jumeau ecrit a la main annule la promesse, en silence, jusqu'au jour ou
# il diverge. Les cas de langue qu'elle couvrait passent desormais par le
# modele compose, ci-dessous dans CAS_SPECIAUX.


# `document_deux_lieux` a ete SUPPRIMEE le 2026-08-08, comme
# `document_date_en_croix` avant elle et pour la meme raison.
#
# C'etait la version ecrite a la main de la structure « deux_colonnes ». Le
# meme jour, sa jumelle avait divergé en silence puis echoue seule quand la
# geometrie du bloc d'acces a change. Garder une copie a cote du systeme qui
# doit la remplacer annule la promesse du mecanisme — « une correction faite
# sur une composition les corrige toutes » — jusqu'au jour ou elle diverge.
#
# Les trois cas qu'elle servait passent desormais par le modele compose. Ils
# ne restent que pour ce qu'ils eprouvent VRAIMENT : le repli sur un seul
# lieu, et le nom insecable.


def document_planche_ornements():
    """Les neuf ornements sur une même carte, pour les voir RENDUS.

    Un ornement jugé sur son fichier n'est pas jugé : il faut le voir passé
    par fabric, mis à l'échelle et recoloré.
    """
    import json as _json
    registre = _json.load(open(
        os.path.join(RACINE, "ornements", "registre.json"), encoding="utf-8"))
    objets, x, y = [], 8, 8
    for ident in registre["ornements"]:
        objets.append({"t": "ornement", "id": ident, "x": x, "y": y,
                       "largeur": 26, "hauteur": 26, "couleur": "#8A6A28"})
        objets.append({"t": "texte", "x": x - 2, "y": y + 27, "largeur": 30,
                       "hauteur": 5, "contenu": ident[:18], "police": "inter",
                       "corps": 6, "couleur": "#6B5B45", "align": "centre",
                       "ajustement": "couper"})
        x += 32
        if x > 80:
            x, y = 8, y + 34
    return cd.valider({
        "v": 1,
        "format": {"largeur": 105, "hauteur": 148, "fond_perdu": 3, "marge": 6},
        "fond": {"couleur": "#FFFFFF"},
        "faces": {"recto": {"objets": objets}},
        # Le validateur a refuse y=130 : le bloc descendait sous la marge
        # basse. Un QR rogne au massicot est une invitation qui n'ouvre pas
        # la porte, et ca ne se voit qu'a l'entree.
        "acces": {"face": "recto", "x": 84, "y": 126, "taille": 22,
                  "ancrage": "centre"},
    }, EV)


CAS = [
    ("court",      {"code": "A1", "prenom": "Awa", "nom": "Ba",
                    "table": "3", "accompagnants_max": 0}, "fr", True),
    ("long",       {"code": "B2", "prenom": "Marie-Christine",
                    "nom": "Ouédraogo-Kaboré", "table": "12",
                    "accompagnants_max": 2}, "fr", True),
    ("sans_table", {"code": "C3", "prenom": "Boubacar", "nom": "Sawadogo",
                    "table": "", "accompagnants_max": 1}, "fr", True),
    ("sans_photo", {"code": "D4", "prenom": "Fatou", "nom": "Diallo",
                    "table": "7", "accompagnants_max": 0}, "fr", False),
    ("arabe",      {"code": "E5", "prenom": "عائشة", "nom": "بنت علي",
                    "table": "2", "accompagnants_max": 0}, "ar", True),
]

# Cas a document specifique : ce ne sont pas des variantes de l'invite mais
# des cartes entierement differentes.
CAS_SPECIAUX = [
    ("mariage_orne", document_mariage,
     {"code": "F6", "prenom": "Awa", "nom": "Ouédraogo",
      "table": "4", "accompagnants_max": 1}, "fr"),
    ("mariage_orne_long", document_mariage,
     {"code": "G7", "prenom": "Marie-Christine", "nom": "Ouédraogo-Kaboré",
      "table": "12", "accompagnants_max": 2}, "fr"),
    # La date en croix passe maintenant par le MODELE COMPOSE, plus par une
    # copie ecrite a la main. Ces deux cas ne restent que pour la LANGUE : le
    # francais ecrit « samedi 12 septembre », l'anglais « Saturday, 12
    # September » — sans ordinal, ce qui est de la papeterie et non de
    # l'anglais courant (docs/DATES_ET_LIEUX.md, corrige le 2026-08-07).
    ("date_en_croix", lambda: modeles.composer("croix", "or_ivoire"),
     {"code": "J9", "prenom": "Awa", "nom": "Ouédraogo",
      "table": "4", "accompagnants_max": 0}, "fr"),
    ("date_en_croix_en", lambda: modeles.composer("croix", "or_ivoire"),
     {"code": "K0", "prenom": "Awa", "nom": "Ouédraogo",
      "table": "4", "accompagnants_max": 0}, "en"),
    ("planche_ornements", document_planche_ornements,
     {"code": "H8", "prenom": "Test", "nom": "Ornements",
      "table": "", "accompagnants_max": 0}, "fr"),

    # --- Les cas ajoutes le 2026-08-08 -------------------------------------
    ("deux_lieux", lambda: modeles.composer("deux_colonnes", "or_ivoire"),
     {"code": "L1", "prenom": "Awa", "nom": "Ouédraogo",
      "table": "4", "accompagnants_max": 1}, "fr"),
    # LE MEME document, avec un evenement sans reception. Les deux images se
    # regardent cote a cote : la seconde doit etre une carte a une colonne,
    # pas une carte a deux colonnes dont une est vide.
    ("deux_lieux_replie", lambda: modeles.composer("deux_colonnes", "or_ivoire"),
     {"code": "L2", "prenom": "Awa", "nom": "Ouédraogo",
      "table": "4", "accompagnants_max": 1}, "fr", EVENEMENT_UN_LIEU),
    # Un nom qu'aucune Textbox ne sait couper : ni espace, ni trait d'union.
    # Avant le 2026-08-08 il sortait de sa boite par la droite, en passant
    # sous l'ornement d'angle.
    ("nom_insecable", lambda: modeles.composer("deux_colonnes", "or_ivoire"),
     {"code": "L3", "prenom": "Awa",
      "nom": "OuedraogoZoungranaCompaoreKabore",
      "table": "4", "accompagnants_max": 0}, "fr"),
]


def tous_les_cas():
    """Les trois familles de cas, ramenées a UNE forme.

    Elles etaient parcourues par trois boucles presque identiques. Presque :
    l'une oubliait de mesurer, une autre passait toujours l'evenement nominal.
    Trois copies d'une meme boucle divergent — c'est la lecon de
    `document_date_en_croix`, appliquee au script qui l'a revelee.

    Chaque cas donne (nom, fabrique_de_document, invite, langue, evenement).
    """
    for nom, invite, langue, avec_photo in CAS:
        yield (nom,
               lambda l=langue, p=avec_photo: document(langue=l, avec_photo=p),
               invite, langue, EVENEMENT)

    # Le catalogue en ENTIER, pas un echantillon. Les tests mesurent la matiere
    # (planchers, contenance, geometrie identique d'un habillage a l'autre) ;
    # ils ne disent pas si une carte est belle. Ca se regarde — et sur toutes
    # les combinaisons, parce qu'un habillage qu'on ne regarde pas est un
    # habillage qu'on livre sans l'avoir vu.
    for entree in modeles.catalogue():
        yield ("cat_" + entree["id"].replace(".", "_"),
               lambda e=entree: modeles.composer(e["structure"], e["habillage"]),
               {"code": "M1", "prenom": "Awa", "nom": "Ouédraogo",
                "table": "4", "accompagnants_max": 1},
               "fr", EVENEMENT)

    for cas in CAS_SPECIAUX:
        # Le cinquieme element est facultatif : c'est l'evenement, quand le cas
        # veut en eprouver un autre que le nominal.
        nom, fabrique, invite, langue = cas[:4]
        yield (nom, fabrique, invite, langue,
               cas[4] if len(cas) > 4 else EVENEMENT)


def main():
    ecrire_references = "--references" in sys.argv

    os.makedirs(SORTIE, exist_ok=True)
    storage._instance = StockageMemoire({f"{EV}/photo.jpg": photo_factice()})

    police_code = os.path.join(RACINE, "polices", "Inter-Regular.ttf")
    if not os.path.exists(police_code):
        print("Polices absentes : lancer scripts/telecharger_polices.py")
        return 1

    echecs = 0
    nouvelles = 0
    rendus = {}

    for nom, fabrique, invite, langue, evenement in tous_les_cas():
        ajustements = []
        try:
            doc = fabrique()
            # Avant meme d'appeler le service : les textes fixes tiennent-ils ?
            # Le rendu le dirait aussi, mais apres l'image — et un message qui
            # arrive apres une image qu'on regarde deja arrive trop tard.
            controle_rendu.verifier_textes_fixes(doc, nom)
            faces = carte_rendu.rendre_invitation(
                doc, invite, CLE, EV, langue=langue, ppp=150,
                chemin_police=police_code, evenement=evenement,
                rapport=ajustements)
        except Exception as e:
            echecs += 1
            print(f"  ECHEC  {nom} : {type(e).__name__}: {e}")
            continue

        # UNE COUPE EST UN ECHEC ICI, et seulement ici.
        #
        # En production, couper est le repli voulu : mieux vaut une carte qui
        # sort avec un nom tronque qu'aucune carte. Mais les invites de ce test
        # portent des noms NORMAUX. Si « Awa Ouedraogo » ne tient pas, ce n'est
        # pas le nom qui est trop long, c'est la boite qui est trop petite.
        #
        # Constate le 2026-08-08 sur la structure paysage : « Awa... ». Le
        # patronyme disparu sur trois habillages, tous les controles au vert,
        # et il a fallu que Christian regarde trois images pour le voir.
        # UNE REFERENCE NE SE BENIT PAS DEPUIS UN CAS EN ECHEC.
        #
        # Au premier passage du 2026-08-08, trois cas ont echoue sur une coupe
        # de texte — et leurs images de reference ont ete ecrites quand meme,
        # a la ligne suivante. Le defaut se gravait donc dans le filet cense
        # le detecter : au passage suivant, la carte tronquee serait devenue
        # la norme et l'ecart aurait disparu.
        #
        # Un controle qui enregistre ce qu'il vient de refuser ne controle
        # plus rien.
        en_faute = False

        coupes = [a for a in ajustements if a.get("coupe")]
        if nom in COUPE_ATTENDUE:
            for a in coupes:
                print(f"  ATTENDU {nom} : « {a.get('avant', '')[:32]} » coupe en "
                      f"« {a.get('apres', '')[:32]} » a {a.get('corps_apres')} px "
                      "— aucune taille permise ne le fait tenir.")
            if not coupes:
                echecs += 1
                en_faute = True
                print(f"  ECHEC  {nom} : une coupe etait ATTENDUE et n'a pas eu "
                      "lieu. Ce cas ne teste plus le repli — le retirer de "
                      "COUPE_ATTENDUE ou lui redonner un contenu pathologique.")
        else:
            for a in coupes:
                echecs += 1
                en_faute = True
                print(f"  ECHEC  {nom} : texte COUPE sur le {a.get('face')} — "
                      f"« {a.get('avant', '')[:40]} » est devenu "
                      f"« {a.get('apres', '')[:40]} ». La boite est trop petite.")
        for a in ajustements:
            if a.get("graphemes") and not a.get("coupe"):
                print(f"  NOTE   {nom} : « {a.get('avant', '')[:30]} » a du etre "
                      "coupe par caractere — aucun espace ou couper.")

        for face, octets in faces.items():
            fichier = f"{nom}_{face}.png"
            with open(os.path.join(SORTIE, fichier), "wb") as f:
                f.write(octets)

            image = Image.open(io.BytesIO(octets)).convert("RGB")
            if face == doc["acces"]["face"]:
                rendus[nom] = image
            notes = []
            try:
                # Registre A, mesure a la DERNIERE etape. Tout le reste de la
                # chaine peut etre juste et le QR sortir illisible : il suffit
                # que le cartouche ne se soit pas pose.
                if face == doc["acces"]["face"]:
                    controle_rendu.verifier_qr_lisible(image, doc, 150, nom)
                    # Et surtout : le QR est-il CELUI de cet invité, entier,
                    # au bon endroit ? C'est la ligne « scanner avec le
                    # telephone » de la liste ci-dessous, enfin automatisee.
                    controle_rendu.verifier_qr_intact(
                        image, doc, 150, invite, CLE, nom)
                if en_faute:
                    notes.append("cas en echec — reference NON ecrite")
                else:
                    etat = controle_rendu.comparer_a_la_reference(
                        octets, os.path.join(REFERENCES, fichier),
                        ecrire=ecrire_references)
                    if etat:
                        nouvelles += 1
                        notes.append(etat)
            except controle_rendu.ControleEchoue as e:
                echecs += 1
                print(f"  ECHEC  {fichier} : {e}")
                continue
            suffixe = ("  <- " + " | ".join(notes)) if notes else ""
            print(f"  OK     {fichier}  ({len(octets) // 1024} Ko){suffixe}")

    # Deux habillages qui rendent la MEME image, c'est un habillage qui ne
    # s'est pas applique. Ca ne se voit pas : la carte est jolie, simplement ce
    # n'est pas celle qu'on a demandee.
    try:
        controle_rendu.verifier_faces_differentes(
            {k: v for k, v in rendus.items() if k.startswith("cat_")},
            "catalogue")
    except controle_rendu.ControleEchoue as e:
        echecs += 1
        print(f"  ECHEC  {e}")

    print()
    if echecs:
        print(f"{echecs} cas en échec.")
        print("Le service de rendu tourne-t-il ? (cd rendu && node serveur.mjs)")
        return 1

    print(f"Cartes écrites dans {SORTIE}")
    if nouvelles:
        print()
        print(f"⚠ {nouvelles} image(s) de référence viennent d'être créées.")
        print("  Une référence naît toujours d'une image que PERSONNE n'a")
        print("  regardée. Tant qu'elle ne l'est pas, elle ne protège pas :")
        print("  elle grave le défaut du jour. Regarde-les avant de committer.")
    print()
    print("À REGARDER, dans cet ordre — ce sont les seules choses que ce test")
    print("ne peut pas vérifier lui-même :")
    print("  1. « long » : le nom entier tient-il, rétréci, sans déborder ?")
    print("  2. « sans_table » : la ligne « Table : » a-t-elle DISPARU,")
    print("     plutôt que d'afficher un libellé suivi de rien ?")
    print("  3. tous : le QR est-il sur un cartouche clair là où la photo")
    print("     est sombre, et absent là où le fond est déjà clair ?")
    print("  4. « arabe » : les lettres sont-elles JOINTES et lues de droite")
    print("     à gauche ? Des lettres détachées = le reshaper n'a pas tourné.")
    print("  5. « planche_ornements » : les NEUF ornements sont-ils là,")
    print("     recolorés en or, aucun manquant ni déformé ?")
    print("  6. « mariage_orne » : les quatre angles se répondent-ils en")
    print("     miroir, ou pointent-ils tous dans le même sens ?")
    print("  7. « mariage_orne_long » : la calligraphie tient-elle sur deux")
    print("     lignes sans toucher le cadre ni le séparateur ?")
    print("  8. « deux_lieux » : les deux colonnes sont-elles d'aplomb, la")
    print("     gouttière assez large pour qu'on ne les lise pas d'un trait ?")
    print("  9. « deux_lieux_replie » À CÔTÉ du précédent : c'est le MÊME")
    print("     document. Le libellé « RÉCEPTION » et le filet de gouttière")
    print("     ont-ils disparu, ou reste-t-il une carte à moitié composée ?")
    print(" 10. « nom_insecable » : « OuedraogoZoungranaCompaoreKabore » —")
    print("     reste-t-il DANS le cadre ? Il n'a ni espace ni trait d'union :")
    print("     rien ne le coupe sinon le repli ajouté le 2026-08-08.")
    print(" 11. « deux_lieux_verso » : le verso existe-t-il, et les deux")
    print("     séparateurs se répondent-ils en miroir ?")
    print(" 12. « date_en_croix » et « date_en_croix_en » côte à côte : le")
    print("     français écrit « samedi 12 septembre », l'anglais « Saturday,")
    print("     12 September » — SANS ordinal. « 12th » est de l'anglais")
    print("     courant, pas de la papeterie.")
    print()
    print("LE CATALOGUE — les fichiers « cat_* ».")
    print(" 13. LA question, et elle se pose en NIVEAUX DE GRIS : ouvre-les")
    print("     tous, ignore les couleurs, ne regarde que les masses. Quatre")
    print("     compositions doivent rester reconnaissables. Si deux se")
    print("     confondent une fois décolorées, l'une des deux est une")
    print("     variante déguisée et n'a rien à faire au socle.")
    print(" 13bis. « cat_laterale_* » : l'axe est-il vraiment rompu ? Le QR")
    print("     doit être calé sur la colonne de texte, PAS centré sur la")
    print("     carte — un élément centré au milieu d'une page ferrée à gauche")
    print("     détruit l'effet.")
    print(" 14. « cat_croix_nuit_or » : le cartouche clair est-il apparu sous")
    print("     le QR ? C'est le seul habillage sombre du socle, et il n'est là")
    print("     que pour ça — sans lui, la correction automatique dormirait")
    print("     jusqu'au jour où quelqu'un s'en servirait.")
    print(" 15. « cat_croix_ciel_clair » : sans cadre, la composition tient-elle")
    print("     encore, ou flotte-t-elle faute de bord ?")
    print(" 16. « cat_croix_encre_moderne » : Bebas sur le quantième — le")
    print("     chiffre a-t-il encore l'air d'une date, ou d'un numéro ?")
    print(" 17. tous les cat_* : les blancs gradués 1 · 1,6 · 2,6 se lisent-ils")
    print("     comme une composition, ou comme une liste ?")
    print()
    print()
    print(" 18. scanner UN QR avec le téléphone. Un seul suffit désormais :")
    print("     depuis le 2026-08-08, chaque carte est relue module par")
    print("     module et comparée à la matrice attendue — position, échelle,")
    print("     recouvrement, polarité. Ce qu'un téléphone ajoute encore,")
    print("     c'est la preuve que la page s'ouvre au bout du lien.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
