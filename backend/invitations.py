"""
Generateur d'invitations multi-tenant, multi-gabarits et personnalisable.
Le QR est signe avec la cle HMAC propre a l'evenement et TOUJOURS pose par
ce moteur deterministe (jamais par une IA).
"""

import io
import textwrap

from PIL import Image, ImageDraw, ImageFont

import qr_signing
import types_evenement as te

try:
    import qrcode
    from qrcode.constants import ERROR_CORRECT_M
    _QR_LIB = True
except ImportError:
    _QR_LIB = False

LARGEUR, HAUTEUR = 1080, 1530
_FONT_DIR = "/usr/share/fonts/truetype/dejavu"

THEMES = {
    "classique": {"nom": "Classique", "photo": True, "fond": "#23190F",
        "primaire": "#C9A96E", "description": "Photo en haut, fond sombre, accent dore."},
    "clair": {"nom": "Clair", "photo": True, "fond": "#FAF3E9",
        "primaire": "#8B4513", "description": "Fond creme, texte sombre, accent terracotta."},
    "bandeau": {"nom": "Bandeau", "photo": True, "fond": "#1C2B2D",
        "primaire": "#D4A574", "description": "Bandeau de couleur sous la photo, moderne."},
    "minimal": {"nom": "Minimal", "photo": False, "fond": "#FFFFFF",
        "primaire": "#222222", "description": "Sans photo, typographie centree, epure."},
}


def liste_themes():
    return [{"id": k, "nom": v["nom"], "description": v["description"],
             "primaire": v["primaire"], "fond": v["fond"], "photo": v["photo"]}
            for k, v in THEMES.items()]


def _hex_rgb(h, defaut=(0, 0, 0)):
    if not h:
        return defaut
    h = h.lstrip("#")
    try:
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
    except (ValueError, IndexError):
        return defaut


def _luminance(rgb):
    r, g, b = rgb
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255


def _texte_sur(fond):
    return (245, 238, 225) if _luminance(fond) < 0.5 else (40, 30, 20)


def _eclaircir(rgb, f=0.5):
    return tuple(int(c + (255 - c) * f) for c in rgb)


def _assombrir(rgb, f=0.4):
    return tuple(int(c * (1 - f)) for c in rgb)


def _hex(rgb):
    return "#%02X%02X%02X" % tuple(rgb)


def extraire_palette(photo_bytes):
    """Suggere {primaire, secondaire} a partir des couleurs dominantes de la photo (octets)."""
    img = Image.open(io.BytesIO(photo_bytes)).convert("RGB")
    img.thumbnail((120, 120))
    pal = img.convert("P", palette=Image.ADAPTIVE, colors=8)
    palette = pal.getpalette()
    couleurs = []
    for count, index in (pal.getcolors() or []):  # (compte, index)
        rgb = tuple(palette[index * 3: index * 3 + 3])
        if len(rgb) == 3:
            couleurs.append((count, rgb))
    couleurs.sort(reverse=True)
    if not couleurs:
        return {"primaire": "#C9A96E", "secondaire": "#23190F"}
    sombre = min((c for _, c in couleurs), key=_luminance)
    def sat(rgb):
        return max(rgb) - min(rgb)
    accent = max((c for _, c in couleurs), key=sat)
    if sat(accent) < 25:
        accent = (201, 169, 110)
    return {"primaire": _hex(accent), "secondaire": _hex(_assombrir(sombre, 0.2))}


# Famille de police active pour le rendu (choisie par l'organisateur).
# "serif" (élégant, par défaut) ou "sans" (moderne). Mis à jour dans construire().
_POLICE_ACTIVE = "serif"


def _font(nom, taille):
    chemins = {
        "serif": f"{_FONT_DIR}/DejaVuSerif.ttf",
        "serif_it": f"{_FONT_DIR}/DejaVuSerif-Italic.ttf",
        "serif_bold": f"{_FONT_DIR}/DejaVuSerif-Bold.ttf",
        "sans": f"{_FONT_DIR}/DejaVuSans.ttf",
        "sans_it": f"{_FONT_DIR}/DejaVuSans-Oblique.ttf",
        "sans_bold": f"{_FONT_DIR}/DejaVuSans-Bold.ttf",
    }
    # Si l'organisateur a choisi "sans", on remappe les styles serif vers sans.
    if _POLICE_ACTIVE == "sans" and nom.startswith("serif"):
        nom = "sans" + nom[len("serif"):]
    for p in (chemins.get(nom), chemins["serif"]):
        try:
            return ImageFont.truetype(p, taille)
        except (IOError, OSError):
            continue
    return ImageFont.load_default()


def _centre(draw, txt, y, font, col, w=LARGEUR, x0=0):
    bb = draw.textbbox((0, 0), txt, font=font)
    draw.text((x0 + (w - (bb[2] - bb[0])) // 2, y), txt, fill=col, font=font)


def _espacer(txt):
    return " ".join(txt.upper())


def _fmt_heure(h):
    """'10:30' -> '10h30' ; '18:00' -> '18h'. Format français."""
    h = (h or "").strip()
    if not h:
        return ""
    p = h.split(":")
    if len(p) == 2:
        hh, mm = p[0], p[1]
        try:                       # retire le zéro initial de l'heure : '09' -> '9'
            hh = str(int(hh))
        except ValueError:
            pass
        return f"{hh}h{mm}" if mm not in ("", "00") else f"{hh}h"
    return h


def _lieu_court(s, maxlen=46):
    """Garde l'essentiel d'une adresse longue pour la carte (1er segment + ville).
    L'adresse complète reste affichée sur la page publique."""
    s = (s or "").strip()
    if not s:
        return ""
    bouts = [b.strip() for b in s.split(",") if b.strip()]
    if not bouts:
        return s[:maxlen]
    court = bouts[0]
    # Ajoute la ville (souvent vers la fin) si ça tient.
    if len(bouts) > 1 and len(court) + len(bouts[-1]) + 3 <= maxlen and bouts[-1] != court:
        court = f"{court}, {bouts[-1]}"
    return court[:maxlen]


def _qr_image(payload, taille, fg=(35, 25, 15)):
    if _QR_LIB:
        qr = qrcode.QRCode(error_correction=ERROR_CORRECT_M, box_size=10, border=2)
        qr.add_data(payload)
        qr.make(fit=True)
        return qr.make_image(fill_color=fg, back_color="white").get_image().resize(
            (taille, taille), Image.NEAREST)
    import hashlib, random
    img = Image.new("RGB", (taille, taille), "white")
    d = ImageDraw.Draw(img)
    rng = random.Random(int(hashlib.md5(payload.encode()).hexdigest()[:8], 16))
    cell = taille // 25
    for i in range(25):
        for j in range(25):
            if rng.random() > 0.5:
                d.rectangle([i*cell, j*cell, i*cell+cell-1, j*cell+cell-1], fill=fg)
    return img


def _filigrane(img, texte="SPECIMEN"):
    couche = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(couche)
    f = _font("sans_bold", 110)
    for k in range(-1, 4):
        d.text((90, 250 + k * 380), texte, font=f, fill=(180, 60, 40, 90))
    return Image.alpha_composite(img.convert("RGBA"), couche.rotate(30)).convert("RGB")


def _resoudre_couleurs(event, theme):
    fond = _hex_rgb(event.get("couleur_secondaire"), _hex_rgb(theme["fond"]))
    accent = _hex_rgb(event.get("couleur_primaire"), _hex_rgb(theme["primaire"]))
    texte = _texte_sur(fond)
    return fond, accent, texte


def _font_ajuste(draw, texte, nom, taille_max, largeur_max):
    """Renvoie la plus grande police (<= taille_max) pour que `texte` tienne
    dans `largeur_max`. Évite que les longs titres débordent du cadre."""
    t = taille_max
    while t > 24:
        f = _font(nom, t)
        bb = draw.textbbox((0, 0), texte, font=f)
        if bb[2] - bb[0] <= largeur_max:
            return f
        t -= 2
    return _font(nom, 24)


def _recto(event, invite, cle, photo_bytes, theme):
    fond, accent, texte = _resoudre_couleurs(event, theme)
    img = Image.new("RGB", (LARGEUR, HAUTEUR), fond)
    draw = ImageDraw.Draw(img)

    y = 60
    if theme["photo"] and photo_bytes:
        try:
            photo = Image.open(io.BytesIO(photo_bytes)).convert("RGB")
            h = 600
            try:
                zoom = max(1.0, min(2.5, float(event.get("photo_zoom") or 1)))
            except (TypeError, ValueError):
                zoom = 1.0
            try:
                offset = max(0.0, min(100.0, float(event.get("photo_offset") or 0)))
            except (TypeError, ValueError):
                offset = 0.0
            # Largeur cible = pleine largeur x zoom (le zoom agrandit le sujet)
            cible_w = int(LARGEUR * zoom)
            ratio = cible_w / photo.width
            photo = photo.resize((cible_w, int(photo.height * ratio)), Image.LANCZOS)
            # Recadrage horizontal centré
            x = max(0, (photo.width - LARGEUR) // 2)
            # Position verticale du cadre selon l'offset (0 = haut, 100 = bas)
            fenetre_h = min(h, photo.height)
            top = int(max(0, photo.height - fenetre_h) * (offset / 100.0))
            photo = photo.crop((x, top, x + LARGEUR, top + fenetre_h))
            img.paste(photo, (0, 0))
            y = photo.height + 40
            if theme["id"] == "bandeau":
                draw.rectangle([0, photo.height, LARGEUR, photo.height + 14], fill=accent)
                y += 14
        except Exception:
            pass

    draw.rectangle([25, 25, LARGEUR - 25, HAUTEUR - 25], outline=accent, width=2)

    motif = te.motif(event.get("type"))
    if motif:
        fm = _font("sans", 40)
        bb = draw.textbbox((0, 0), motif, font=fm)
        if bb[2] - bb[0] > 0:
            _centre(draw, motif, y, fm, accent); y += 54
    familles = (event.get("texte_familles") or "").strip()
    if familles:
        _centre(draw, familles, y, _font("serif_it", 20), accent); y += 38
    intro = (event.get("texte_intro") or "").strip() or te.intro_par_defaut(event.get("type"))
    _centre(draw, intro, y, _font("serif_it", 26), texte); y += 58
    titre = te.titre_evenement(event)
    _centre(draw, titre, y, _font_ajuste(draw, titre, "serif_bold", 64, LARGEUR - 130), accent); y += 100
    sous_titre = (event.get("sous_titre") or "").strip()
    if sous_titre:
        _centre(draw, sous_titre, y, _font("serif_it", 24), texte); y += 44
    if event.get("date_ceremonie"):
        _centre(draw, event["date_ceremonie"], y, _font("serif", 34), texte); y += 50
    y += 10
    if event.get("lieu_ceremonie") or event.get("heure_ceremonie"):
        label = "cérémonie"
        if event.get("heure_ceremonie"):
            label = f"cérémonie · {_fmt_heure(event['heure_ceremonie'])}"
        _centre(draw, _espacer(label), y, _font("sans", 16), accent); y += 28
        if event.get("lieu_ceremonie"):
            _centre(draw, _lieu_court(event["lieu_ceremonie"]), y, _font("serif", 24), texte); y += 50
    # La réception ne s'affiche QUE si une heure de réception est définie.
    if event.get("heure_reception"):
        _centre(draw, _espacer(f"réception · {_fmt_heure(event['heure_reception'])}"),
                y, _font("sans", 16), accent); y += 28
        if event.get("lieu_reception"):
            _centre(draw, _lieu_court(event["lieu_reception"]), y, _font("serif", 24), texte); y += 50

    # --- Bloc de clôture ancré en BAS de la carte ---
    # Le QR est l'élément fonctionnel critique : on le positionne à partir de la
    # bordure inférieure pour qu'il reste TOUJOURS dans le cadre, quelle que soit
    # la longueur des textes du haut ou la présence d'une photo.
    nom_aff = f"{invite.get('prenom','')} {invite.get('nom','')}".strip()
    acc = invite.get("accompagnants") or []
    # Modèle A : l'allocation (accompagnants_max) est la source unique.
    nb_places = int(invite.get("accompagnants_max") or len(acc) or 0)
    if nb_places > 0:
        nom_aff += " & famille"

    payload = qr_signing.encoder_qr(
        {"c": invite["code"], "n": invite.get("nom", ""),
         "p": invite.get("prenom", ""), "acc": nb_places}, cle)
    QR_BOX = 240
    qr = _qr_image(payload, QR_BOX - 20)

    # Hauteur totale du bloc bas (séparateur → code).
    bloc_h = 22 + 30 + 55 + QR_BOX + 12 + 26 + 22
    # Le bloc suit DIRECTEMENT le contenu du haut (marge de respiration) : pas
    # d'ancrage en bas, donc aucun grand vide au milieu quand il n'y a pas de photo.
    # Borné en bas pour que le QR reste toujours dans le cadre (cas photo + texte long).
    y = min(y + 48, HAUTEUR - 30 - bloc_h)

    draw.line([(LARGEUR//2 - 150, y), (LARGEUR//2 + 150, y)], fill=accent, width=1); y += 22
    _centre(draw, _espacer("invitation pour"), y, _font("sans", 15), accent); y += 30
    _centre(draw, nom_aff, y, _font("serif_bold", 30), texte); y += 55
    cadre = (LARGEUR - QR_BOX) // 2
    draw.rectangle([cadre, y, cadre + QR_BOX, y + QR_BOX], fill="white")
    img.paste(qr, (cadre + 10, y + 10))
    y += QR_BOX + 12
    _centre(draw, "Présentez ce QR code à l'entrée", y, _font("serif_it", 18), texte); y += 26
    _centre(draw, invite["code"], y, _font("sans", 13), accent)
    return img


def _verso(event, invite, theme):
    fond, accent, texte = _resoudre_couleurs(event, theme)
    fond_v = _eclaircir(accent, 0.88) if _luminance(fond) < 0.5 else fond
    texte_v = (60, 45, 30)
    img = Image.new("RGB", (LARGEUR, HAUTEUR), fond_v)
    draw = ImageDraw.Draw(img)
    draw.rectangle([25, 25, LARGEUR - 25, HAUTEUR - 25], outline=accent, width=2)

    # --- Mise en page justifiée : le contenu occupe toute la hauteur de la carte ---
    # On regroupe le contenu en blocs, puis on répartit l'espace libre entre eux
    # (espaces souples) pour que le verso soit aéré et remplisse toute la page.
    HAUT, BAS = 95, HAUTEUR - 75
    groupes = []  # chaque groupe = liste de (texte, police, couleur, hauteur_ligne)

    groupes.append([(_espacer("programme"), _font("sans", 18), accent, 30)])

    # Cérémonie (heure en ligne avec le label, comme au recto)
    g = []
    if event.get("heure_ceremonie") or event.get("lieu_ceremonie"):
        label = "Cérémonie"
        if event.get("heure_ceremonie"):
            label = f"Cérémonie · {_fmt_heure(event['heure_ceremonie'])}"
        g.append((label, _font("serif_bold", 28), texte_v, 42))
        if event.get("lieu_ceremonie"):
            g.append((_lieu_court(event["lieu_ceremonie"]), _font("serif", 22), texte_v, 36))
    if g:
        groupes.append(g)

    # Réception : affichée uniquement si une heure de réception est définie.
    if event.get("heure_reception"):
        g = [(f"Réception · {_fmt_heure(event['heure_reception'])}", _font("serif_bold", 28), texte_v, 42)]
        if event.get("lieu_reception"):
            g.append((_lieu_court(event["lieu_reception"]), _font("serif", 22), texte_v, 36))
        groupes.append(g)

    msg = (event.get("message_verso") or "").strip() or (
        "Votre présence est le plus beau des cadeaux. "
        "Nous serons honorés de partager ce jour avec vous.")
    gmsg = [(_espacer("avec joie"), _font("sans", 14), accent, 36)]
    for ligne in textwrap.wrap(msg, width=38):
        gmsg.append((ligne, _font("serif_it", 23), texte_v, 44))
    groupes.append(gmsg)

    acc = invite.get("accompagnants") or []
    nb_places = int(invite.get("accompagnants_max") or len(acc) or 0)
    if nb_places > 0:
        # Si des noms sont fournis on les liste, sinon on indique le nombre autorisé.
        detail = (" · ".join(str(a) for a in acc) if acc
                  else f"avec {nb_places} accompagnant(s)")
        groupes.append([
            (_espacer("vos accompagnants"), _font("sans", 13), accent, 32),
            (detail, _font("serif", 20), texte_v, 32),
        ])

    contenu_h = sum(h for grp in groupes for (_, _, _, h) in grp)
    n_gaps = max(1, len(groupes) - 1)
    espace = (BAS - HAUT) - contenu_h
    gap = int(max(30, espace / n_gaps)) if espace > 0 else 30

    y = HAUT
    for i, grp in enumerate(groupes):
        for (txt, police, couleur, h) in grp:
            _centre(draw, txt, int(y), police, couleur); y += h
        if i < len(groupes) - 1:
            y += gap
    return img


def _theme_de(event):
    t = dict(THEMES.get(event.get("theme_id") or "classique", THEMES["classique"]))
    t["id"] = event.get("theme_id") or "classique"
    return t


def construire(event, invite, cle, photo_bytes=None, paye=True):
    global _POLICE_ACTIVE
    _POLICE_ACTIVE = "sans" if (event.get("police") == "sans") else "serif"
    try:
        theme = _theme_de(event)
        recto = _recto(event, invite, cle, photo_bytes, theme)
        verso = _verso(event, invite, theme)
        if not paye:
            recto, verso = _filigrane(recto), _filigrane(verso)
        return recto, verso
    finally:
        _POLICE_ACTIVE = "serif"


def _png(img) -> bytes:
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _apercu_bytes(recto, verso) -> bytes:
    g = 20
    apercu = Image.new("RGB", (LARGEUR * 2 + g * 3, HAUTEUR + g * 2), (180, 175, 168))
    apercu.paste(recto, (g, g)); apercu.paste(verso, (LARGEUR + g * 2, g))
    return _png(apercu)


def generer_images(event, invite, cle, photo_bytes=None, paye=True) -> dict:
    """Retourne les images en octets : {'recto':..., 'verso':..., 'apercu':...}."""
    recto, verso = construire(event, invite, cle, photo_bytes, paye)
    return {"recto": _png(recto), "verso": _png(verso),
            "apercu": _apercu_bytes(recto, verso)}


def qr_signe_image(invite, cle, taille):
    """Image PIL du QR signé d'un invité (réutilisée pour les gabarits importés)."""
    acc = invite.get("accompagnants") or []
    payload = qr_signing.encoder_qr(
        {"c": invite["code"], "n": invite.get("nom", ""),
         "p": invite.get("prenom", ""), "acc": acc}, cle)
    return _qr_image(payload, max(40, int(taille)))


def _hex_rgb(h, defaut=(0, 0, 0)):
    h = (h or "").lstrip("#")
    if len(h) != 6:
        return defaut
    try:
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
    except ValueError:
        return defaut


def _composer_face(base_bytes, cfg, face, invite, cle):
    """Compose une face : colle le QR et/ou le prénom aux positions configurées (en %)."""
    img = Image.open(io.BytesIO(base_bytes)).convert("RGB")
    W, H = img.size
    draw = ImageDraw.Draw(img)
    qr = cfg.get("qr") or {}
    if qr.get("actif", True) and qr.get("face", "recto") == face:
        taille = int((float(qr.get("taille", 20)) / 100.0) * W)
        qimg = qr_signe_image(invite, cle, taille)
        cx = int((float(qr.get("x", 80)) / 100.0) * W)
        cy = int((float(qr.get("y", 80)) / 100.0) * H)
        # fond blanc léger derrière le QR pour la lisibilité au scan
        pad = max(6, taille // 12)
        draw.rectangle([cx - taille // 2 - pad, cy - taille // 2 - pad,
                        cx + taille // 2 + pad, cy + taille // 2 + pad], fill="white")
        img.paste(qimg, (cx - taille // 2, cy - taille // 2))
    nom = cfg.get("nom") or {}
    if nom.get("actif") and nom.get("face", "recto") == face:
        prenom = f"{invite.get('prenom', '')} {invite.get('nom', '')}".strip()
        if prenom:
            police = _font("serif_bold", max(12, int((float(nom.get("taille", 5)) / 100.0) * H)))
            col = _hex_rgb(nom.get("couleur", "#000000"))
            nx = int((float(nom.get("x", 50)) / 100.0) * W)
            ny = int((float(nom.get("y", 88)) / 100.0) * H)
            bb = draw.textbbox((0, 0), prenom, font=police)
            draw.text((nx - (bb[2] - bb[0]) // 2, ny - (bb[3] - bb[1]) // 2),
                      prenom, fill=col, font=police)
    return img


def generer_depuis_gabarit(recto_bytes, verso_bytes, cfg, invite, cle) -> dict:
    """Génère une invitation à partir du visuel importé (recto + verso optionnel)."""
    recto = _composer_face(recto_bytes, cfg, "recto", invite, cle)
    out = {"recto": _png(recto)}
    if verso_bytes:
        verso = _composer_face(verso_bytes, cfg, "verso", invite, cle)
        out["verso"] = _png(verso)
        out["apercu"] = _apercu_bytes(recto.resize((LARGEUR, HAUTEUR)), verso.resize((LARGEUR, HAUTEUR)))
    else:
        out["apercu"] = _png(recto)
    return out


def generer_apercu_demo_bytes(event, cle, photo_bytes=None) -> bytes:
    """Aperçu d'exemple (octets) pour la prévisualisation live du design."""
    invite_demo = {"code": "APERCU", "nom": "Exemple", "prenom": "Invite",
                   "accompagnants": ["Accompagnant 1"]}
    recto, verso = construire(event, invite_demo, cle, photo_bytes, paye=True)
    return _apercu_bytes(recto, verso)
