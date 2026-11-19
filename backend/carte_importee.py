"""
« Ma propre carte » (ADR-010, D7 ; lot 4). Registre B, avec deux garde-fous
de registre A : rien d'un fichier venu de l'extérieur n'est servi tel quel,
et une carte importée ne peut pas faire croire qu'elle ouvre la porte.

L'organisateur importe la carte faite ailleurs (Canva, Etsy, un graphiste) :
JPG, PNG, WEBP, HEIC (iPhone) ou PDF (il choisit la page). Ce module :

  · ouvre le fichier par le seul chemin sûr — `images_sures.ouvrir` pour les
    photos, `pillow-heif` pour le HEIC, `pypdfium2` pour UNE page de PDF ;
  · RÉENCODE toujours en JPEG neuf : l'EXIF (dont la position GPS du
    téléphone) ne passe jamais, ni rien d'autre que des pixels ;
  · AVERTIT sans bloquer : image petite (floue à l'écran), QR déjà présent
    (il n'ouvre pas la porte — ADR-009 : l'entrée est la carte d'entrée,
    remise après le « oui »), moments différents selon les groupes (une
    carte unique dirait le même programme à tous) ;
  · garde, à la CONFIRMATION, la date et une copie des date/heure/lieux :
    si l'un change ensuite, l'organisateur est alerté (« votre carte
    importée indique sans doute encore… ») — décision de Christian du
    2026-11-19 : alerter l'organisateur, pas écrire aux invités ; le bandeau
    de leur page les prévient déjà (mises_a_jour.py).

Où vivent les octets : `{evenement}/importee/{face}-{empreinte}.jpg`. Le nom
porte l'empreinte du contenu : une carte remplacée change d'adresse, et
WhatsApp ne peut pas resservir l'ancienne. La purge RGPD efface tout
`{evenement}/` sauf la galerie (purge_rgpd.py) : la carte part avec la fête.

L'état (colonne `evenements.carte_importee`, JSON, migration 0058) :
  {"recto": {"cle", "largeur", "hauteur", "empreinte"}, "verso": {...}|null,
   "avertissements": {"recto": [...], "verso": [...]},
   "confirmee_le": iso|null, "infos_confirmees": instantané|null,
   "cadrage": 0-100 (hauteur du bandeau WhatsApp dans la carte)}
"""
import hashlib
import io
import json
from datetime import datetime, timezone

from PIL import Image

import images_sures

FACES = ("recto", "verso")
COTE_MAX = 2400          # px : au-delà, rien ne se voit mieux sur un téléphone
COTE_MIN_CONSEILLE = 1000  # px (petit côté) : en dessous, avertissement, pas refus
PAGES_MAX = 20
OCTETS_MAX = 20 * 1024 * 1024
OG = (1200, 630)


class ImportRefuse(ValueError):
    """Fichier illisible, format refusé, page inexistante (message lisible)."""


def _est_pdf(o):
    return o[:5] == b"%PDF-"


def _est_heic(o):
    return o[4:8] == b"ftyp" and o[8:12] in (b"heic", b"heix", b"hevc", b"heim", b"heis", b"mif1", b"msf1")


def nombre_pages(octets):
    import pypdfium2
    doc = pypdfium2.PdfDocument(octets)
    try:
        return len(doc)
    finally:
        doc.close()


def _ouvrir(octets, page):
    """L'image, quelle que soit sa forme d'arrivée. Lève ImportRefuse."""
    if len(octets) > OCTETS_MAX:
        raise ImportRefuse("Fichier trop lourd (20 Mo au plus).")
    if _est_pdf(octets):
        import pypdfium2
        try:
            doc = pypdfium2.PdfDocument(octets)
        except Exception as e:
            raise ImportRefuse("Ce PDF n'a pas pu être lu.") from e
        try:
            n = len(doc)
            if n == 0 or n > PAGES_MAX:
                raise ImportRefuse(f"Un PDF de 1 à {PAGES_MAX} pages est attendu.")
            i = int(page or 1) - 1
            if not 0 <= i < n:
                raise ImportRefuse(f"Ce PDF a {n} page(s) : choisissez une page entre 1 et {n}.")
            p = doc[i]
            largeur, hauteur = p.get_size()
            # Rendu au côté le plus long de COTE_MAX : une carte A5 à ~300 ppp.
            echelle = COTE_MAX / max(largeur, hauteur, 1)
            return p.render(scale=echelle).to_pil(), n
        finally:
            doc.close()
    if _est_heic(octets):
        try:
            import pillow_heif
            from PIL import ImageOps
            img = pillow_heif.read_heif(octets).to_pillow()
            return ImageOps.exif_transpose(img), None
        except Exception as e:
            raise ImportRefuse("Cette photo HEIC n'a pas pu être lue.") from e
    try:
        return images_sures.ouvrir(io.BytesIO(octets)), None
    except Exception as e:
        raise ImportRefuse("Format non reconnu. Formats acceptés : JPG, PNG, WEBP, HEIC ou PDF.") from e


def qr_present(img):
    """Un QR (ou autre code matriciel) est-il lisible sur la carte ? En local."""
    try:
        import zxingcpp
        return any(r.format in (zxingcpp.BarcodeFormat.QRCode, zxingcpp.BarcodeFormat.MicroQRCode)
                   for r in zxingcpp.read_barcodes(img))
    except Exception:
        # La détection est un AVERTISSEMENT : si elle échoue, on n'empêche pas
        # l'import, on ne prétend pas non plus qu'il n'y a pas de QR.
        return False


def preparer(octets, page=None):
    """Lit, vérifie, réencode. Renvoie {jpeg, largeur, hauteur, empreinte,
    avertissements, pages}. Lève ImportRefuse."""
    img, pages = _ouvrir(octets, page)
    img = img.convert("RGB")
    img.thumbnail((COTE_MAX, COTE_MAX))
    avert = []
    if min(img.size) < COTE_MIN_CONSEILLE:
        avert.append("petite")
    if qr_present(img):
        avert.append("qr_present")
    tampon = io.BytesIO()
    # Un JPEG NEUF : `save` n'écrit pas l'EXIF qu'on ne lui passe pas — la
    # position GPS d'une photo de téléphone ne survit pas à l'import.
    img.save(tampon, "JPEG", quality=88, optimize=True)
    jpeg = tampon.getvalue()
    return {"jpeg": jpeg, "largeur": img.width, "hauteur": img.height,
            "empreinte": hashlib.sha256(jpeg).hexdigest()[:16],
            "avertissements": avert, "pages": pages}


def recadrer_og(jpeg, cadrage):
    """L'image de l'aperçu WhatsApp (1200 × 630), prise dans la carte à la
    hauteur `cadrage` (0 = haut, 100 = bas)."""
    img = Image.open(io.BytesIO(jpeg))   # nos propres octets : déjà réencodés
    l, h = img.size
    cible_h = round(l * OG[1] / OG[0])
    if cible_h <= h:
        y = round((h - cible_h) * max(0, min(100, cadrage)) / 100)
        img = img.crop((0, y, l, y + cible_h))
    img = img.resize(OG)
    t = io.BytesIO()
    img.save(t, "JPEG", quality=85)
    return t.getvalue()


# --- L'état ------------------------------------------------------------------

def lire(ev):
    try:
        e = json.loads(getattr(ev, "carte_importee", "") or "") or {}
    except (TypeError, ValueError):
        e = {}
    return e if isinstance(e, dict) else {}


def ecrire(ev, etat):
    ev.carte_importee = json.dumps(etat, ensure_ascii=False)


def cle(ev_id, face, empreinte):
    return f"{ev_id}/importee/{face}-{empreinte}.jpg"


def cle_og(ev_id, empreinte, cadrage):
    return f"{ev_id}/importee/og-{empreinte}-{int(cadrage)}.jpg"


def confirmer(ev, instantane, maintenant=None):
    e = lire(ev)
    if not e.get("recto"):
        raise ImportRefuse("Importez d'abord le recto de votre carte.")
    e["confirmee_le"] = (maintenant or datetime.now(timezone.utc)).isoformat()
    e["infos_confirmees"] = instantane
    ecrire(ev, e)
    return e


def perimee(ev, instantane_actuel):
    """Ce que la carte importée dit SANS DOUTE encore : les champs confirmés
    qui ont changé depuis. [] si rien, ou si la carte n'est pas confirmée."""
    e = lire(ev)
    avant = e.get("infos_confirmees")
    if not e.get("recto") or not avant:
        return []
    sortie = []
    # Même règle que le bandeau (mises_a_jour.py) : une fête à moments compare
    # ses moments ; l'heure recopiée sur la fête ne compte pas deux fois.
    a_moments = bool(instantane_actuel.get("moments"))
    for c, v in instantane_actuel.items():
        if a_moments and c not in ("moments", "date_ceremonie"):
            continue
        if c == "moments":
            for mid, m in v.items():
                a = (avant.get("moments") or {}).get(mid)
                if a:
                    sortie += [{"champ": k, "moment": m["nom"], "avant": a.get(k) or "", "apres": m[k]}
                               for k in ("date", "heure", "lieu") if (a.get(k) or "") != m[k]]
        elif (avant.get(c) or "") != v:
            sortie.append({"champ": c, "avant": avant.get(c) or "", "apres": v})
    return sortie


def moments_par_groupe(moments):
    """Des moments réservés à certains groupes : une carte unique dirait le
    même programme à tous (D7, avertissement à l'import)."""
    return any(m.get("groupes") for m in moments)


def public(ev, base_api):
    """Ce que la page de l'invité reçoit (adresses versionnées)."""
    e = lire(ev)
    if not e.get("recto"):
        return None
    faces = {}
    for f in FACES:
        if e.get(f):
            faces[f] = {"url": f"{base_api}/api/public/evenement/{ev.id}/carte/{f}?v={e[f]['empreinte']}",
                        "largeur": e[f]["largeur"], "hauteur": e[f]["hauteur"]}
    return faces


def etat_organisateur(ev, moments, instantane_actuel):
    e = lire(ev)
    return {
        "recto": e.get("recto") and {k: e["recto"][k] for k in ("largeur", "hauteur", "empreinte")},
        "verso": e.get("verso") and {k: e["verso"][k] for k in ("largeur", "hauteur", "empreinte")},
        "avertissements": e.get("avertissements") or {},
        "confirmee_le": e.get("confirmee_le"),
        "cadrage": e.get("cadrage", 30),
        "moments_par_groupe": moments_par_groupe(moments),
        "perimee": perimee(ev, instantane_actuel),
    }
