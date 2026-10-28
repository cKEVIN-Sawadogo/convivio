"""
Le bloc d'accès — posé par Pillow, jamais par l'éditeur (ADR-004 §3).

Où ce module se situe
---------------------
    document validé (carte_document.py)
        → service Node : la zone d'annonce, en PNG
            → ICI : le QR signé et le code, tamponnés par-dessus
                → l'invitation d'une personne

La frontière est physique, pas conventionnelle. Le QR ne traverse jamais la
dépendance fabric/node : la clé HMAC, la liste des invités et la génération du
code restent côté Python, dans un moteur déterministe. Si le service de rendu
était un jour compromis, il ne pourrait ni forger un QR, ni savoir qui est
invité.

Les trois garanties que ce module tient
----------------------------------------
1. **La taille.** `carte_document` refuse déjà un QR sous le plancher ; ici on
   ne peut de toute façon pas dessiner plus petit que ce qui a été validé.
2. **Le contraste.** On ne fait pas confiance à la couleur de fond DÉCLARÉE :
   une photo ou une forme peut se trouver dessous. On mesure les pixels
   réellement rendus sous le bloc, et on pose un cartouche clair si nécessaire.
   Automatiquement — un organisateur n'a pas à comprendre la notion de zone de
   silence pour que sa porte fonctionne.
3. **La netteté.** Les modules du QR sont dessinés à une échelle ENTIÈRE, sans
   rééchantillonnage. Un QR redimensionné à une taille arbitraire a des modules
   de largeurs inégales — invisible à l'œil, coûteux à la lecture dans la
   pénombre d'une salle.

Déterminisme : mêmes entrées, mêmes octets. C'est ce qui rend les tests de
non-régression visuelle possibles.
"""

import io

from PIL import Image, ImageDraw, ImageFont, ImageStat

import carte_document as cd
import qr_signing

# Proportion du bloc réservée au code écrit sous le QR. Le code est le repli
# quand le QR ne se lit pas (SCAN-01) : il n'est pas décoratif, il fait partie
# du registre A.
PART_CODE = 0.18

# En deçà de cette luminance moyenne, ou au-delà de cet écart-type, le fond est
# jugé trop sombre ou trop chargé pour porter un QR directement.
LUMINANCE_MIN = 0.62
ECART_MAX = 0.16

# La marge du cartouche a DÉMÉNAGÉ dans `carte_document` le 2026-08-08.
#
# Elle vivait ici, dans le module qui la peint — ce qui semblait naturel et ne
# l'était pas : le validateur ne la connaissait donc pas, et garantissait la
# place du bloc sans le cartouche pendant que ce fichier en peignait 1,5 mm de
# plus. Un chiffre qui décide d'une géométrie appartient au module qui valide
# la géométrie.
#
# On la ré-exporte pour que rien ne casse chez un appelant, mais il n'y a
# qu'une seule définition. Deux constantes de même nom finissent toujours par
# diverger d'un centième, et ce centième-là s'imprime.
CARTOUCHE_MARGE = cd.CARTOUCHE_MARGE


class TamponImpossible(RuntimeError):
    """Le bloc d'accès ne peut pas être posé. Jamais silencieux."""


# --- Mesure du fond réellement rendu ---------------------------------------

def analyser_fond(image, boite):
    """(luminance moyenne, écart-type) des pixels sous le bloc, sur 0..1.

    On lit l'image RENDUE, pas le document. C'est toute la différence : une
    photo pleine page, un aplat sombre ou un ornement chargé n'apparaissent
    nulle part dans `doc["fond"]["couleur"]`.
    """
    x1, y1, x2, y2 = (int(v) for v in boite)
    x1, y1 = max(0, x1), max(0, y1)
    x2, y2 = min(image.width, x2), min(image.height, y2)
    if x2 <= x1 or y2 <= y1:
        raise TamponImpossible("Le bloc d'accès tombe hors de la carte")

    zone = image.crop((x1, y1, x2, y2)).convert("L")

    # ⚠ NE PAS réduire l'image avant de mesurer.
    #
    # La première version faisait `zone.thumbnail((64, 64))` « pour aller plus
    # vite ». Un damier noir et blanc en ressortait avec un écart-type de
    # 0,009 : la réduction MOYENNE les pixels, donc elle efface précisément la
    # texture que l'écart-type doit détecter. Le critère de « fond chargé »
    # était décoratif, et le test qui l'exerçait passait grâce à la luminance
    # moyenne — pour la mauvaise raison.
    #
    # Le coût évité était d'ailleurs imaginaire : la zone mesurée est le bloc
    # d'accès, quelques centaines de pixels de côté, et `ImageStat` travaille
    # en C.
    #
    # `ImageStat` plutôt que `getdata()` : API dédiée, non dépréciée
    # (`Image.getdata()` disparaît dans Pillow 14, le 15 octobre 2027).
    stat = ImageStat.Stat(zone)
    return stat.mean[0] / 255.0, stat.stddev[0] / 255.0


def cartouche_necessaire(image, boite):
    moyenne, ecart = analyser_fond(image, boite)
    return moyenne < LUMINANCE_MIN or ecart > ECART_MAX


def teinte_pale(fond_hex):
    """La teinte de la carte, portée très haut en clarté.

    Ce que ça résout : sur une carte sombre, un cartouche blanc pur est le
    point le plus lumineux de l'image. L'œil y va avant d'aller aux prénoms, et
    le cartouche a l'air de ce qu'il est — une correction appliquée après coup.
    En gardant la teinte de la carte, il redevient un élément de la carte.

    Deux garde-fous, parce qu'on est en registre A et qu'un QR qui ne se lit
    pas est une porte qui ne s'ouvre pas :

    — **La clarté est imposée, pas négociée.** On ne « pâlit » pas la couleur
      d'un facteur : on lui FIXE une clarté de 0,95. Une carte bleu nuit et une
      carte bordeaux donnent deux teintes différentes, mais toutes deux aussi
      claires. Un facteur multiplicatif, lui, aurait laissé une carte très
      sombre presque aussi sombre.

    — **La saturation est plafonnée.** Une pâleur saturée tire vers le pastel
      et colore les modules du QR par contraste simultané. À 0,18, la teinte se
      devine sans se voir.

    Le résultat est vérifié, pas supposé : `test_carte_tampon` mesure la
    luminance obtenue sur une palette de fonds, y compris des cas extrêmes.
    """
    import colorsys

    fond_hex = (fond_hex or "#000000").strip()
    r = int(fond_hex[1:3], 16) / 255
    v = int(fond_hex[3:5], 16) / 255
    b = int(fond_hex[5:7], 16) / 255
    teinte, _, saturation = colorsys.rgb_to_hls(r, v, b)
    r, v, b = colorsys.hls_to_rgb(teinte, 0.95, min(saturation, 0.18))
    return (int(round(r * 255)), int(round(v * 255)), int(round(b * 255)))


def couleur_fond(image, boite):
    """Couleur moyenne des pixels sous le bloc, en RGB.

    À n'employer QUE si `cartouche_necessaire` est faux — et c'est une
    conséquence heureuse de la mesure : si le cartouche n'est pas nécessaire,
    c'est que le fond est clair ET peu dispersé (écart-type sous le seuil).
    Donc uniforme. Donc sa moyenne le représente vraiment.

    Sur un fond chargé, cette moyenne ne voudrait rien dire — mais sur un fond
    chargé, on pose un cartouche, et la question ne se pose pas.
    """
    x1, y1, x2, y2 = (int(v) for v in boite)
    x1, y1 = max(0, x1), max(0, y1)
    x2, y2 = min(image.width, x2), min(image.height, y2)
    stat = ImageStat.Stat(image.crop((x1, y1, x2, y2)).convert("RGB"))
    return tuple(int(round(c)) for c in stat.mean)


# --- Le QR, à échelle entière ----------------------------------------------

def _matrice_qr(charge_utile):
    """Matrice booléenne du QR, zone de silence comprise."""
    try:
        import qrcode
        from qrcode.constants import ERROR_CORRECT_M
    except ImportError as e:  # pragma: no cover - qrcode est dans requirements.lock
        raise TamponImpossible(
            "la bibliothèque qrcode est absente : aucun QR ne peut être posé") from e

    qr = qrcode.QRCode(error_correction=ERROR_CORRECT_M, border=4)
    qr.add_data(charge_utile)
    qr.make(fit=True)
    return qr.get_matrix()


def dessiner_qr(charge_utile, cote_px, fonce=(0, 0, 0), clair=(255, 255, 255)):
    """Rend le QR au plus grand multiple ENTIER de sa grille qui tienne dans
    `cote_px`, puis le centre dans un carré de cette taille.

    Pourquoi pas un simple `resize`
    -------------------------------
    Redimensionner une matrice de 33 modules vers 240 pixels donne des modules
    de 7 puis 8 pixels en alternance. L'œil ne le voit pas ; un décodeur, lui,
    perd de la marge — et il n'en a déjà plus beaucoup dans une salle mal
    éclairée, sur un écran de téléphone incliné. On préfère un QR légèrement
    plus petit et parfaitement régulier.
    """
    matrice = _matrice_qr(charge_utile)
    modules = len(matrice)
    if modules == 0:
        raise TamponImpossible("QR vide")

    echelle = max(1, int(cote_px) // modules)
    reel = echelle * modules

    img = Image.new("RGB", (reel, reel), clair)
    dessin = ImageDraw.Draw(img)
    for j, ligne in enumerate(matrice):
        for i, actif in enumerate(ligne):
            if actif:
                dessin.rectangle(
                    [i * echelle, j * echelle,
                     (i + 1) * echelle - 1, (j + 1) * echelle - 1],
                    fill=fonce)

    if reel == int(cote_px):
        return img
    fond = Image.new("RGB", (int(cote_px), int(cote_px)), clair)
    decalage = (int(cote_px) - reel) // 2
    fond.paste(img, (decalage, decalage))
    return fond


# --- Le tampon --------------------------------------------------------------

def _police(chemin, taille):
    if not chemin:
        return ImageFont.load_default()
    try:
        return ImageFont.truetype(chemin, taille)
    except (IOError, OSError) as e:
        # On ne retombe pas en silence sur une police par défaut : le code
        # écrit est le repli de la porte, il doit être lisible.
        raise TamponImpossible(f"police introuvable pour le code : {chemin}") from e


def _texte_espace(dessin, texte, centre_x, y, police, couleur, interlettre):
    """Écrit un texte centré, lettre à lettre, avec un espacement ajouté.

    Pillow ne sait pas espacer les lettres : il faut les poser une à une. On
    mesure d'abord la largeur totale pour centrer, puis on avance.

    L'interlettre n'est pas une coquetterie sur un texte court en capitales :
    serrées, des capitales se lisent comme un bloc ; espacées, elles se lisent
    caractère par caractère — ce qu'on veut précisément d'un code qu'un agent
    doit recopier sous pression.
    """
    largeurs = [dessin.textlength(c, font=police) for c in texte]
    total = sum(largeurs) + interlettre * max(0, len(texte) - 1)
    x = centre_x - total / 2
    for caractere, largeur in zip(texte, largeurs):
        dessin.text((x, y), caractere, fill=couleur, font=police)
        x += largeur + interlettre


def rect_qr_px(doc, ppp):
    """Où le carré du QR est posé, en pixels : (x, y, côté).

    Extrait de `tamponner` le 2026-08-08 pour que le CONTRÔLE mesure au même
    endroit que le dessin. Même raison que le déménagement de
    `CARTOUCHE_MARGE` : une géométrie recalculée ailleurs finit par différer,
    et la différence ne se voit pas — elle se scanne, un samedi soir, à la
    porte.

    Le côté rendu n'est pas `taille` : `dessiner_qr` rabat sur le plus grand
    multiple ENTIER de la grille qui tienne, puis centre. Un décodeur perd
    de la marge sur des modules irréguliers, et il n'en a déjà plus beaucoup
    dans une salle mal éclairée.
    """
    x1, y1, x2, y2 = boite_acces_px(doc, ppp)
    taille_qr = cd.mm_en_px(doc["acces"]["taille"], ppp)
    hauteur_code = taille_qr * PART_CODE
    centre_x = (x1 + x2) / 2
    qr_y = (y1 + y2) / 2 - (taille_qr + hauteur_code) / 2
    return (int(centre_x - int(taille_qr) / 2), int(qr_y), int(taille_qr))


def boite_acces_px(doc, ppp):
    """Rectangle du bloc en pixels : silence ET cartouche compris.

    C'est l'empreinte réelle — celle que `carte_document.rect_acces` valide, et
    donc celle dans laquelle on a le droit de peindre.
    """
    return tuple(cd.mm_en_px(v, ppp) for v in cd.rect_acces(doc["acces"]))


def tamponner(png_annonce, doc, invite, cle_hmac, ppp, chemin_police=None):
    """Pose le bloc d'accès sur la zone d'annonce rendue. Renvoie des octets PNG.

    `invite` : dict avec au moins `code`, `nom`, `prenom`, `accompagnants_max`.
    """
    image = Image.open(io.BytesIO(png_annonce)).convert("RGB")

    boite = boite_acces_px(doc, ppp)
    x1, y1, x2, y2 = boite
    cote = min(x2 - x1, y2 - y1)
    if cote <= 0:
        raise TamponImpossible("Bloc d'accès de taille nulle")

    # Le cartouche est décidé par la MESURE, pas par la déclaration.
    #
    # Et quand il n'est pas nécessaire, le QR se dessine sur la couleur RÉELLE
    # de la carte plutôt que sur du blanc pur. Corrigé le 2026-08-07 en
    # regardant une carte finie : sur un fond crème, le carré blanc du QR
    # avait l'air d'un autocollant collé après coup — le seul élément de la
    # carte qui ne semblait pas dessiné avec elle.
    #
    # Ce n'est pas une concession sur la lisibilité : le crème mesuré a une
    # luminance de 0,96, très au-dessus de ce qu'un décodeur demande. Et si le
    # fond était trop sombre ou trop chargé, on serait dans l'autre branche.
    if cartouche_necessaire(image, boite):
        # Le cartouche n'est PLUS blanc pur. Corrigé le 2026-08-08 en regardant
        # « nuit et or » : le raisonnement du paragraphe ci-dessus s'arrêtait à
        # une branche trop tôt.
        #
        # Sur une carte nuit, un rectangle #FFFFFF est le point le plus clair
        # de toute l'image — l'œil y va avant d'aller aux prénoms. Ce n'est pas
        # un cartouche, c'est un trou dans la carte. Et il a exactement l'air
        # de ce qu'il est : une correction automatique appliquée après coup.
        #
        # On pose donc une TEINTE PÂLE DE LA CARTE ELLE-MÊME : même teinte, très
        # claire. Le cartouche appartient alors à la composition au lieu de s'y
        # poser.
        #
        # Dérivée plutôt que déclarée, et c'est le point. L'organisateur va
        # repeindre sa carte dans le studio ; une couleur de cartouche écrite
        # dans l'habillage serait fausse dès la première retouche. Une couleur
        # calculée depuis le fond suit toujours.
        clair = teinte_pale(doc["fond"]["couleur"])
        # `boite` réserve DÉJÀ la place du cartouche depuis le 2026-08-08
        # (`carte_document.rect_acces`). On peint donc dans ce qui a été
        # validé, au lieu de déborder de 1,5 mm que personne ne vérifiait.
        ImageDraw.Draw(image).rounded_rectangle(
            [x1, y1, x2, y2],
            radius=max(2, int(cote * 0.04)), fill=clair)
        fond_qr = clair
    else:
        fond_qr = couleur_fond(image, boite)

    # Répartition interne : le QR, puis le code sous lui.
    taille_qr = cd.mm_en_px(doc["acces"]["taille"], ppp)
    hauteur_code = taille_qr * PART_CODE
    centre_x = (x1 + x2) / 2
    # La position vient de `rect_qr_px`, pas d'un calcul refait ici : le
    # contrôle du rendu lit au même endroit (voir la docstring là-bas).
    qr_x, qr_y, _ = rect_qr_px(doc, ppp)

    # La charge COURTE (« CV1.<code>.<signature> ») : le nom n'y est plus, le
    # scanner ne l'a jamais lu. Moitié moins de modules, donc des modules deux
    # fois plus gros à taille égale — voir `qr_signing.charge_invite`.
    charge = qr_signing.charge_invite(invite["code"], cle_hmac)

    qr = dessiner_qr(charge, taille_qr, clair=fond_qr)
    image.paste(qr, (qr_x, qr_y))

    # Le code écrit : le repli quand le QR ne se lit pas (SCAN-01).
    #
    # Il est ESPACÉ et en capitales. Un code serré en bas de casse a l'air
    # d'un numéro de série oublié sur la carte ; les mêmes caractères espacés
    # se lisent comme une référence, et prennent leur place dans la
    # composition au lieu de la subir.
    #
    # Aucun libellé ne l'accompagne : le bloc d'accès reste muet, donc valable
    # dans les six langues sans traduction. Un mot ici obligerait à traduire
    # le registre A, et une traduction manquante à la porte n'est pas une
    # coquille — c'est un invité qui ne comprend pas ce qu'on lui demande.
    corps = max(8, int(hauteur_code * 0.62))
    police = _police(chemin_police, corps)
    dessin = ImageDraw.Draw(image)
    _texte_espace(dessin, str(invite["code"]).upper(), centre_x,
                  qr_y + qr.height + hauteur_code * 0.30,
                  police, (70, 60, 48), corps * 0.28)

    sortie = io.BytesIO()
    # `optimize` sans `compress_level` variable : deux rendus identiques doivent
    # produire les mêmes octets, sinon les tests de non-régression visuelle
    # comparent du bruit.
    image.save(sortie, format="PNG", optimize=True)
    return sortie.getvalue()
