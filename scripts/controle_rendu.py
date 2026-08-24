"""
Ce qui se mesure SUR L'IMAGE FINALE, une fois toute la chaîne passée.

POURQUOI CE MODULE EXISTE
-------------------------
Le 2026-08-08, trois défauts ont été trouvés — et un seul l'a été par un test.
Les deux autres l'ont été parce que Christian a regardé une carte :

  — le cartouche du QR traversait le filet du cadre et mordait sur la ligne de
    la ville. Invisible pour tous les tests : ils partageaient avec le code la
    même mesure incomplète du bloc d'accès ;
  — un nom sans espace sortait de sa boîte. Invisible aussi : la vérification
    d'ajustement ne regardait que la hauteur.

Le test de fumée, lui, écrivait « OK » — parce qu'il ne vérifiait qu'une seule
chose : qu'un PNG soit sorti. Produire n'est pas réussir.

Ce module ajoute deux familles de contrôles :

  1. **Des invariants mesurés** sur l'image. Ils ne remplacent pas l'œil : ils
     attrapent ce qui se chiffre, pour que l'œil serve à ce qui ne se chiffre
     pas.

  2. **Une comparaison à des images de référence** — la non-régression visuelle
     que l'ADR-004 §13 donne comme obligatoire, et qui est le seul filet qui
     aurait signalé le déplacement du cartouche le jour même.

CE QUE ÇA NE FAIT PAS
---------------------
Ça ne dit pas si une carte est belle. Aucune mesure ne le dira. La liste « à
regarder » du test de fumée reste, et elle reste courte exprès.
"""

import os

from PIL import Image, ImageChops, ImageStat

# Écart moyen toléré entre une image et sa référence, sur 255.
#
# Zéro serait le bon chiffre si le rendu était strictement déterministe — il
# l'est dans l'image Docker, qui est l'environnement de référence
# (RUNBOOK_STUDIO §1). On laisse malgré tout une marge minuscule : une version
# de Cairo qui change d'un antialiasing ne doit pas noyer le signal sous des
# échecs qui ne disent rien. Au-delà, quelque chose a VRAIMENT bougé.
ECART_TOLERE = 1.2

# Un pixel qui diffère de plus de ça n'est pas de l'antialiasing.
ECART_PIXEL_FRANC = 40
# Et il en faut si peu pour qu'un déplacement se voie.
PART_PIXELS_FRANCS_TOLEREE = 0.0015


class ControleEchoue(Exception):
    pass


# --- Invariants mesurés ------------------------------------------------------

def contraste_du_qr(image, doc, ppp):
    """Le QR est-il réellement lisible SUR L'IMAGE, pas dans l'intention ?

    On échantillonne la zone du bloc d'accès et on regarde deux choses : que la
    plage soit large (des modules sombres ET clairs — sinon le QR est noyé), et
    que le clair soit vraiment clair.

    C'est le registre A mesuré à sa dernière étape. Tout le reste de la chaîne
    peut être juste et le QR sortir illisible : il suffit que le cartouche ne
    se soit pas déclenché, ou qu'il ait pris la mauvaise couleur.
    """
    import carte_document as cd

    x1, y1, x2, y2 = (int(cd.mm_en_px(v, ppp)) for v in cd.rect_acces(doc["acces"]))
    x1, y1 = max(0, x1), max(0, y1)
    x2, y2 = min(image.width, x2), min(image.height, y2)
    zone = image.crop((x1, y1, x2, y2)).convert("L")
    bas, haut = zone.getextrema()
    return bas, haut


def verifier_qr_lisible(image, doc, ppp, nom):
    bas, haut = contraste_du_qr(image, doc, ppp)
    if haut < 200:
        raise ControleEchoue(
            f"{nom} : le point le plus clair de la zone du QR est à {haut}/255. "
            "Un décodeur a besoin de blanc franc — le cartouche ne s'est pas "
            "posé, ou il est trop sombre.")
    if bas > 90:
        raise ControleEchoue(
            f"{nom} : le point le plus sombre de la zone du QR est à {bas}/255. "
            "Les modules ne tranchent pas sur leur fond.")


def verifier_textes_fixes(doc, nom):
    """Les textes SANS marqueur tiennent-ils dans leur boîte ? Mesuré, avant rendu.

    Le test pytest couvre les structures. Celui-ci couvre les documents écrits
    à la main — la carte ornée, la planche d'ornements — qui n'en sont pas et
    qui ont pourtant caché le défaut le plus longtemps : « NOUS AVONS LA JOIE
    DE VOUS INVITER » y a perdu son verbe pendant des jours.

    Avant le rendu, pas après : le service dirait la même chose, mais il faut
    alors avoir lu son rapport, et un message qui arrive après une image qu'on
    est déjà en train de regarder arrive trop tard.
    """
    import carte_document as cd

    fautes = []
    for face, contenu in doc["faces"].items():
        for o in contenu["objets"]:
            if o["t"] != "texte" or "{{" in o["contenu"]:
                continue
            lignes = cd.lignes_necessaires(
                o["contenu"], o["largeur"], o["police"], o["corps"],
                o.get("interlettre", 0))
            if lignes is None:
                return
            besoin = cd.hauteur_texte_mm(o["corps"], o.get("interligne", 1.2),
                                         lignes)
            if besoin > o["hauteur"]:
                fautes.append(
                    f"{face} « {o['contenu'][:30]} » : {lignes} lignes = "
                    f"{besoin:.2f} mm pour une boite de {o['hauteur']:g}")
    if fautes:
        raise ControleEchoue(f"{nom} : " + " | ".join(fautes))


def verifier_qr_intact(image, doc, ppp, invite, cle_hmac, nom):
    """Relit les modules du QR SUR L'IMAGE et les compare à ce qu'ils devraient
    être.

    C'est la dernière vérification de registre A, et la seule qui manquait. La
    liste « à regarder » du test de fumée finissait depuis le début par
    « scanner le QR avec le téléphone — c'est la seule vérification qui compte
    vraiment ». Elle comptait, et rien ne la faisait.

    Ce qui est prouvé ici, et qu'aucun contrôle précédent ne prouvait :

      — le QR est **au bon endroit** (la géométrie a beaucoup bougé le
        2026-08-08 : `rect_acces` compte désormais le cartouche, et la
        structure paysage pose le QR ailleurs qu'au centre bas) ;
      — il est **à la bonne échelle**, module par module ;
      — **rien ne le recouvre** — ni un ornement, ni un cartouche mal placé ;
      — sa **polarité** est bonne : modules sombres sur fond clair. Un QR
        inversé se dessine parfaitement et ne se lit pas.

    Ce n'est pas un décodage — décoder demanderait une dépendance native de
    plus, dans une chaîne qui en compte déjà assez. C'est mieux pour ce qu'on
    cherche : on compare à la matrice EXACTE que le module a voulu poser, donc
    un module de travers se voit, là où un décodeur le corrigerait en silence
    grâce à la redondance et laisserait passer une carte fragile.

    La charge utile est reconstruite depuis l'invité et la clé — les mêmes
    entrées que le tampon. Si elle changeait, la comparaison échouerait, ce qui
    est le comportement voulu : le QR d'un invité doit être CELUI de cet
    invité.
    """
    import carte_tampon as ct
    import qr_signing

    charge = qr_signing.encoder_qr({
        "c": invite["code"],
        "n": invite.get("nom", ""),
        "p": invite.get("prenom", ""),
        "acc": int(invite.get("accompagnants_max") or 0),
    }, cle_hmac)
    matrice = ct._matrice_qr(charge)
    modules = len(matrice)

    x, y, cote = ct.rect_qr_px(doc, ppp)
    echelle = max(1, cote // modules)
    reel = echelle * modules
    # `dessiner_qr` recentre le carré rendu dans la boîte demandée.
    decalage = (cote - reel) // 2
    x += decalage
    y += decalage

    gris = image.convert("L")
    fautes = 0
    sombres = []
    clairs = []
    for j in range(modules):
        for i in range(modules):
            # Le CENTRE du module : ses bords sont adoucis par le rendu, son
            # centre ne l'est pas.
            px = gris.getpixel((x + i * echelle + echelle // 2,
                                y + j * echelle + echelle // 2))
            (sombres if matrice[j][i] else clairs).append(px)
            if (px < 128) != bool(matrice[j][i]):
                fautes += 1

    if fautes:
        raise ControleEchoue(
            f"{nom} : {fautes} module(s) du QR sur {modules * modules} ne "
            "correspondent pas à la matrice attendue — le QR est déplacé, "
            "recouvert, ou inversé.")

    # La séparation doit être franche, pas seulement correcte : un décodeur
    # travaille dans la pénombre, sur un écran incliné, après WhatsApp.
    if sombres and clairs:
        marge = min(clairs) - max(sombres)
        if marge < 60:
            raise ControleEchoue(
                f"{nom} : seulement {marge} niveaux entre les modules sombres "
                f"(max {max(sombres)}) et clairs (min {min(clairs)}). "
                "Ça se décode en plein jour et pas dans une salle.")


def verifier_faces_differentes(images, nom):
    """Deux habillages qui rendent la MÊME image, c'est un habillage qui ne
    s'est pas appliqué — un rôle non résolu, une couleur retombée sur un
    défaut. Ça ne se voit pas : la carte est jolie, simplement ce n'est pas
    celle qu'on a demandée."""
    vus = {}
    for cle, img in images.items():
        signature = ImageStat.Stat(img.convert("RGB")).mean
        signature = tuple(round(c, 1) for c in signature)
        if signature in vus:
            raise ControleEchoue(
                f"{nom} : « {cle} » et « {vus[signature]} » rendent la même "
                "image. Un habillage ne s'est pas appliqué.")
        vus[signature] = cle


# --- Non-régression visuelle -------------------------------------------------

def comparer_a_la_reference(octets, chemin_reference, ecrire=False):
    """Renvoie un message d'état, ou lève `ControleEchoue`.

    Trois cas, et le deuxième est le plus important :

      — **pas de référence** : on l'écrit et on le DIT. Une référence naît
        toujours d'une image que personne n'a regardée ; la bénir en silence
        graverait le défaut du jour.
      — **écart au-delà du seuil** : on refuse, et on dit comment re-bénir. Un
        contrôle qu'on ne sait pas mettre à jour finit désactivé.
      — **identique** : rien.
    """
    import io

    dossier = os.path.dirname(chemin_reference)
    os.makedirs(dossier, exist_ok=True)

    if ecrire or not os.path.exists(chemin_reference):
        with open(chemin_reference, "wb") as f:
            f.write(octets)
        return "NOUVELLE REFERENCE — a regarder une fois, personne ne l'a vue"

    actuelle = Image.open(io.BytesIO(octets)).convert("RGB")
    reference = Image.open(chemin_reference).convert("RGB")

    if actuelle.size != reference.size:
        raise ControleEchoue(
            f"taille {actuelle.size} contre {reference.size} en reference")

    diff = ImageChops.difference(actuelle, reference).convert("L")
    ecart = ImageStat.Stat(diff).mean[0]
    francs = sum(n for v, n in enumerate(diff.histogram())
                 if v > ECART_PIXEL_FRANC)
    part = francs / (diff.width * diff.height)

    if ecart > ECART_TOLERE or part > PART_PIXELS_FRANCS_TOLEREE:
        raise ControleEchoue(
            f"ecart moyen {ecart:.2f}/255 et {part:.3%} de pixels francs "
            f"(seuils {ECART_TOLERE} et {PART_PIXELS_FRANCS_TOLEREE:.2%}). "
            "Si le changement est VOULU, relancer avec --references pour "
            "re-benir, apres avoir regarde l'image.")
    return None
