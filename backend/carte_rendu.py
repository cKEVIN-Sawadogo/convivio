"""
L'orchestration : d'un document et d'un invité à une invitation (ADR-004).

La chaîne, et pourquoi elle est coupée en trois
-----------------------------------------------
    1. `carte_document.valider`  — le document est une entrée utilisateur
    2. ICI                        — les champs dynamiques, les images, l'arabe
    3. service Node               — la zone d'annonce, en PNG
    4. `carte_tampon.tamponner`   — le QR signé et le code, par-dessus

Ce module est le seul qui voit à la fois l'invité et le service de rendu. Il
est donc le seul endroit où la discipline peut être tenue :

  - **le service ne va rien chercher.** Les images sont lues ici, dans le
    stockage, et transmises en base64. Un service de rendu sans réseau sortant
    est un service dont le confinement est réel (ADR-004 §2.1) ;
  - **le service ne connaît aucun invité.** Les champs dynamiques sont résolus
    ici. Node reçoit du texte, jamais une liste ;
  - **le service ne voit jamais la clé HMAC.** Le QR est posé après, par
    Pillow.

Ce qui n'est PAS encore fait, et qu'il ne faut pas croire fait
--------------------------------------------------------------
  - les ornements (le convertisseur lève une erreur explicite) ;
  - la mise en cache : chaque invité provoque un rendu complet. À 300 invités,
    c'est le déclencheur d'ADR-001 (RQ + worker), pas une optimisation.
"""

import base64
import binascii
import copy
import json
import re

import requests

import carte_dates
import carte_document as cd
import carte_tampon
import config
import storage

# Le service de rendu. En production il est joignable uniquement depuis le
# backend, sur le réseau interne de docker-compose.
URL_RENDU = getattr(config, "URL_RENDU", "http://rendu:5001")
DELAI_RENDU_S = int(getattr(config, "DELAI_RENDU_S", 30))

# Au-delà, on refuse d'envoyer : un document dont les images pèsent plusieurs
# mégaoctets sera rendu une fois PAR INVITÉ.
MAX_IMAGES_OCTETS = 6 * 1024 * 1024

_MARQUEUR = re.compile(r"\{\{\s*([a-z_]+)\s*\}\}")

_TYPES_MIME = {"jpg": "image/jpeg", "jpeg": "image/jpeg",
               "png": "image/png", "webp": "image/webp"}


class RenduImpossible(RuntimeError):
    """Le rendu a échoué. Le message est destiné aux journaux, pas à l'invité."""


# --- Champs dynamiques ------------------------------------------------------

def valeurs_invite(invite, langue="fr", evenement=None):
    """Ce que les marqueurs du document valent pour CET invité, dans CETTE langue.

    Une valeur absente devient une chaîne vide — et la ligne qui la porte
    disparaîtra (voir `resoudre_texte`), plutôt que d'imprimer « Table : ».

    Les champs de date et de lieu viennent de `carte_dates`, qui les CONSTRUIT
    par langue plutôt que de les traduire : l'espagnol insère « de » deux fois,
    le chinois va du grand au petit et place le jour de la semaine à la fin.
    """
    nb = int(invite.get("accompagnants_max") or 0)
    valeurs = {
        "prenom": (invite.get("prenom") or "").strip(),
        "nom": (invite.get("nom") or "").strip(),
        "code": (invite.get("code") or "").strip(),
        "table": (invite.get("table") or "").strip(),
        "cote": (invite.get("cote") or "").strip(),
        "accompagnants": str(nb) if nb else "",
    }
    if evenement:
        valeurs.update(carte_dates.champs(evenement, langue))
    return valeurs


def resoudre_texte(contenu, valeurs):
    """Substitue les marqueurs, ligne par ligne.

    Une ligne dont TOUS les marqueurs sont vides disparaît entièrement. Sans
    cette règle, une carte afficherait « Table : » à un invité sans table —
    un trou que personne ne remarque en développement, où tout est rempli.
    """
    sorties = []
    for ligne in contenu.split("\n"):
        marqueurs = _MARQUEUR.findall(ligne)
        if marqueurs and not any(valeurs.get(m) for m in marqueurs):
            continue
        sorties.append(_MARQUEUR.sub(
            lambda m: valeurs.get(m.group(1), ""), ligne))
    return "\n".join(sorties)


# --- Langue : police et direction -------------------------------------------

def police_pour(jeton, langue, registre):
    """La police à employer réellement, pour cette langue.

    Le défaut que ceci répare (2026-08-06)
    --------------------------------------
    Le registre déclare des `replis` pour l'arabe et le chinois depuis le
    début — et **rien ne les appliquait**. Une carte en arabe partait donc en
    Cormorant, qui n'a aucun glyphe arabe. Elle n'était lisible que parce que
    fontconfig avait trouvé, tout seul, une police arabe dans le conteneur.
    C'était de la chance, pas de la conception : sur une machine sans police
    arabe, la même carte serait sortie en carrés vides.

    Le choix esthétique cède devant la lisibilité : une carte illisible n'est
    pas une carte (registre A).
    """
    repli = (registre.get("replis") or {}).get(langue)
    if not repli:
        return jeton
    entree = registre["polices"].get(jeton) or {}
    # Si la police demandée couvre déjà l'alphabet, on n'y touche pas.
    script = {"ar": "arabe", "zh": "chinois"}[langue]
    if script in (entree.get("scripts") or []):
        return jeton
    gras = (entree.get("graisse") == "bold")
    return repli["titre"] if gras else repli["texte"]


def plancher_apres_repli(objet, registre):
    """Le corps minimal d'un texte DONT LA POLICE VIENT D'ÊTRE REMPLACÉE.

    LA CONFUSION QUE CECI DÉNOUE, trouvée le 2026-08-08
    ---------------------------------------------------
    Sur une carte arabe ou chinoise, « Marie-Christine / Ouédraogo-Kaboré »
    débordait de sa boîte : trois lignes là où deux étaient prévues, sur les
    cinq structures. Toutes les vérifications précédentes étaient au vert.

    La cause n'est pas la boîte. Les prénoms sont composés en Great Vibes, dont
    le plancher mesuré est 29,8 pt — d'où le `corps_min: 30` des structures. Sur
    une carte arabe, `police_pour` remplace Great Vibes par Noto Naskh Arabic,
    qui est bien plus large pour du latin… **et le plancher de 30 restait.** Le
    texte ne pouvait donc pas rétrécir, alors qu'il aurait tenu à 20.

    Autrement dit : on appliquait le plancher d'une police qui n'est plus
    employée. `corps_min` conflait deux choses différentes —

        le plancher d'IMPRESSION  : propre à la police, mesuré, il protège des
                                    déliés qui disparaissent au tirage ;
        le minimum de COMPOSITION : propre au dessin, il dit jusqu'où le
                                    designer accepte de descendre.

    Quand la police change, seul le premier doit changer. Et comme `corps_min`
    est un PLANCHER et non une cible, l'abaisser ne rapetisse rien : le
    rétrécissement s'arrête dès que le texte tient.

    ⚠ LACUNE CONNUE. Les polices Noto n'ont pas de `corps_min_pt` mesuré — le
    script de mesure n'a tourné que sur le latin. On retombe donc sur le
    plancher global du format. C'est sans danger ici (ce sont des polices de
    labeur, dessinées pour le texte courant, pas des calligraphies à déliés
    fins), mais c'est un nombre non mesuré et il doit le rester à vue.
    """
    entree = (registre.get("polices") or {}).get(objet["police"]) or {}
    mesure = entree.get("corps_min_pt")
    return min(objet.get("corps_min", objet["corps"]),
               mesure if mesure else cd.CORPS_PT_MIN)


def est_rtl(langue):
    return langue == "ar"


# --- Images -----------------------------------------------------------------

def _en_donnees(cle, octets):
    ext = cle.rsplit(".", 1)[-1].lower() if "." in cle else "jpg"
    mime = _TYPES_MIME.get(ext, "image/jpeg")
    return f"data:{mime};base64," + base64.b64encode(octets).decode("ascii")


def rassembler_images(doc, face, evenement_id):
    """Lit dans le stockage les images de cette face, en base64.

    `carte_document` a déjà refusé les clés hors de l'événement et les URL
    distantes. On revérifie le préfixe : ce module lit des octets, et un
    lecteur d'octets ne fait pas confiance à un validateur situé ailleurs.
    """
    store = storage.get_storage()
    prefixe = f"{evenement_id}/"
    images, total = {}, 0
    for objet in doc["faces"][face]["objets"]:
        if objet["t"] != "image":
            continue
        cle = objet["cle"]
        if not cle:
            # Emplacement vide (STRUCTURES_ET_HABILLAGES §5.5) : il n'y a rien
            # à lire. Le convertisseur Node dessinera une attente lisible.
            #
            # Ce chemin ne peut être atteint QUE par un aperçu : la génération
            # refuse une carte incomplète en amont (`studio.generer_pour`).
            # Si un jour ce refus tombait, on verrait une hachure sur trois
            # cents cartes plutôt qu'une photo d'agence choisie par personne —
            # visible, donc réparable.
            continue
        if not cle.startswith(prefixe):
            raise RenduImpossible(f"image hors de l'événement : {cle[:60]}")
        if cle in images:
            continue
        octets = store.read(cle)
        if octets is None:
            raise RenduImpossible(f"image introuvable dans le stockage : {cle[:60]}")
        total += len(octets)
        if total > MAX_IMAGES_OCTETS:
            raise RenduImpossible(
                "les images de cette carte dépassent la taille admise "
                f"({total} octets) — elles seraient rendues une fois par invité")
        images[cle] = _en_donnees(cle, octets)
    return images


# --- Préparation du document pour un invité ---------------------------------

def personnaliser(doc, face, invite, langue, evenement=None):
    """Copie du document où les textes sont résolus et la police adaptée.

    On ne modifie jamais le document d'origine : il est partagé entre tous les
    invités de l'événement, et une substitution en place les contaminerait
    l'un après l'autre.

    ⚠ ON N'APPLIQUE PLUS DE MISE EN FORME ARABE ICI.
    ---------------------------------------------
    La première version appelait `arabic_reshaper` + `get_display` avant
    d'envoyer le texte, comme le fait `invitations.py` — parce que Pillow ne
    sait pas façonner l'arabe. Mais le moteur de rendu n'est plus Pillow : il
    passe par Pango/HarfBuzz, qui façonne ET réordonne tout seul.

    Faire les deux produit une carte mangée : le texte, déjà retourné, était
    de nouveau façonné avec une direction de base fausse — les lettres se
    joignaient à l'envers. Constaté le 2026-08-06 en comparant la carte à un
    rendu de référence.

    On envoie donc le texte LOGIQUE et on déclare la direction (voir
    `est_rtl`). L'ADR-004 §9 est corrigé en conséquence.
    """
    registre = cd.charger_registre()
    valeurs = valeurs_invite(invite, langue, evenement)
    copie = copy.deepcopy({"v": doc["v"], "format": doc["format"],
                           "fond": doc["fond"], "acces": doc["acces"],
                           "faces": {face: doc["faces"][face]}})
    gardes = []
    for objet in copie["faces"][face]["objets"]:
        # Un objet dont TOUS les marqueurs déclarés sont vides s'en va, quel
        # que soit son type. C'est ce qui replie une composition à deux
        # colonnes en une seule : le libellé « RÉCEPTION », le filet qui
        # sépare les colonnes et l'ornement qui les coiffe partent avec le
        # lieu de réception absent — alors qu'aucun des trois ne l'affiche.
        # Voir carte_document._valider_depend_de.
        if objet["depend_de"] and not any(valeurs.get(m)
                                          for m in objet["depend_de"]):
            continue
        if objet["t"] == "texte":
            objet["contenu"] = resoudre_texte(objet["contenu"], valeurs)
            avant = objet["police"]
            objet["police"] = police_pour(avant, langue, registre)
            if objet["police"] != avant:
                objet["corps_min"] = plancher_apres_repli(objet, registre)
            # Une ligne vide en tête ou en pied reste une ligne : elle pousse
            # le reste du bloc vers le bas et décentre la composition. Ce qui
            # a disparu doit disparaître aussi de la mesure.
            if not objet["contenu"].strip():
                continue
        gardes.append(objet)
    copie["faces"][face]["objets"] = gardes
    return copie


# --- Appel au service -------------------------------------------------------

def rendre_annonce(doc_perso, face, ppp, images, langue="fr", rapport=None):
    """Rend la zone d'annonce. `rapport`, s'il est fourni, reçoit les ajustements.

    Pourquoi une liste optionnelle plutôt qu'un tuple en retour : cette
    fonction renvoie des octets à des appelants qui n'ont que faire du
    rapport, et changer sa signature pour eux serait leur faire payer un
    besoin qui n'est pas le leur. Qui veut savoir passe une liste.
    """
    try:
        reponse = requests.post(
            f"{URL_RENDU}/rendre",
            json={"document": doc_perso, "face": face, "ppp": ppp,
                  "images": images, "rtl": est_rtl(langue)},
            timeout=DELAI_RENDU_S,
        )
    except requests.RequestException as e:
        raise RenduImpossible(f"service de rendu injoignable : {e}") from e

    if reponse.status_code != 200:
        detail = ""
        try:
            detail = reponse.json().get("erreur", "")
        except ValueError:
            detail = reponse.text[:200]
        raise RenduImpossible(f"rendu refusé ({reponse.status_code}) : {detail}")

    if rapport is not None:
        entete = reponse.headers.get("X-Ajustements")
        if entete:
            try:
                for a in json.loads(base64.b64decode(entete)):
                    rapport.append(dict(a, face=face))
            except (ValueError, TypeError, binascii.Error):
                # Un rapport illisible ne doit JAMAIS empêcher une carte de
                # sortir : il est là pour informer, pas pour décider.
                rapport.append({"face": face, "illisible": True})
    return reponse.content


# --- Entrée publique --------------------------------------------------------

def rendre_invitation(doc, invite, cle_hmac, evenement_id,
                      langue="fr", ppp=150, chemin_police=None,
                      evenement=None, rapport=None):
    """Rend l'invitation d'UN invité. Renvoie `{face: octets PNG}`.

    `doc` doit déjà être passé par `carte_document.valider`.

    `rapport` : liste optionnelle qui reçoit ce que l'ajustement du texte a dû
    faire pour que tout tienne — rétrécir, resserrer, ou COUPER. Le troisième
    est le seul qui perde de l'information, et c'est celui qu'on ne voyait pas :
    « Awa Ouédraogo » sorti « Awa… », le patronyme de l'invité disparu, tous
    les contrôles au vert (constaté le 2026-08-08 sur la structure paysage).
    """
    if not isinstance(doc, dict) or "faces" not in doc:
        raise RenduImpossible("document non validé")

    sorties = {}
    for face in doc["faces"]:
        # Personnaliser d'abord : un objet retiré par `depend_de` emporte son
        # image, qu'il devient inutile de lire et de transporter en base64.
        doc_perso = personnaliser(doc, face, invite, langue, evenement)
        images = rassembler_images(doc_perso, face, evenement_id)
        png = rendre_annonce(doc_perso, face, ppp, images, langue,
                             rapport=rapport)

        # Le bloc d'accès ne vit que sur une face. L'autre reste telle quelle.
        if doc["acces"]["face"] == face:
            png = carte_tampon.tamponner(png, doc, invite, cle_hmac, ppp,
                                         chemin_police=chemin_police)
        sorties[face] = png
    return sorties


def cle_stockage(evenement_id, code, face):
    """Où se range l'invitation d'un invité.

    Même schéma que le moteur actuel (`{evenement}/{code}/{face}.png`) — ce
    n'est pas de la nostalgie : `purge_rgpd` supprime par préfixe
    `{evenement}/`, et `delete_prefix(f"{ev}/{code}/")` sert déjà au retrait
    d'un invité. Changer ce chemin déplacerait des fichiers hors de portée de
    la purge, sans que rien ne le signale.
    """
    return f"{evenement_id}/{code}/{face}.png"
