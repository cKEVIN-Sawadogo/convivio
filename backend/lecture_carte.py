"""
Lire le texte d'une carte importée — un ASSISTANT, jamais un pilote
(ADR-010, chantier hors des lots ; décision de Christian du 2026-11-19 :
Tesseract, sur notre serveur).

Pourquoi : D7 demande à l'organisateur de CONFIRMER que sa carte dit la même
chose que Convivio. Relire une carte faite sur Canva et comparer de tête est
le moment où l'erreur passe (« le 13 » sur la carte, « le 14 » dans Convivio).
Ce module lit la carte, en extrait les dates, heures et lieux, et les met en
regard de ce que Convivio sait. Il PROPOSE ; l'organisateur décide (rien
n'est jamais rempli sans un geste de sa part).

Ce qu'il garantit :
  · la carte ne quitte jamais Convivio : Tesseract tourne dans le conteneur
    du serveur, sans réseau ;
  · le texte lu n'est PAS enregistré : il est rendu à l'organisateur, puis
    oublié (la carte, elle, est déjà stockée) ;
  · une lecture ratée n'empêche rien : la confirmation reste possible à la
    main.

Limites dites : Tesseract lit mal les écritures manuscrites et les polices
très ornées ; une date écrite en toutes lettres (« deux mille vingt-sept »)
n'est pas comprise.
"""
import io
import re
import shutil
import subprocess
import unicodedata
from datetime import date

TESSERACT = "tesseract"
# 12 s par face (audit M2) : une carte se lit en 2 à 5 s ; au-delà, elle ne
# sera pas mieux lue, et le worker est rendu.
DELAI_S = 12
LANGUES_TESS = {"fr": "fra", "en": "eng", "es": "spa", "pt": "por", "ar": "ara", "zh": "chi_sim"}

MOIS = {
    # fr
    "janvier": 1, "fevrier": 2, "mars": 3, "avril": 4, "mai": 5, "juin": 6, "juillet": 7,
    "aout": 8, "septembre": 9, "octobre": 10, "novembre": 11, "decembre": 12,
    # en
    "january": 1, "february": 2, "march": 3, "april": 4, "may": 5, "june": 6, "july": 7,
    "august": 8, "september": 9, "october": 10, "november": 11, "december": 12,
    # es
    "enero": 1, "febrero": 2, "marzo": 3, "abril": 4, "mayo": 5, "junio": 6, "julio": 7,
    "agosto": 8, "septiembre": 9, "setiembre": 9, "octubre": 10, "noviembre": 11, "diciembre": 12,
    # pt
    "janeiro": 1, "fevereiro": 2, "marco": 3, "maio": 5, "junho": 6, "julho": 7,
    "setembro": 9, "outubro": 10, "dezembro": 12,
}
LIEUX = ("eglise", "mairie", "salle", "hotel", "domaine", "chateau", "restaurant", "chapelle",
         "cathedrale", "mosquee", "temple", "paroisse", "jardin", "villa", "espace", "centre",
         "church", "hall", "venue", "chapel", "cathedral", "mosque", "garden", "manor",
         "iglesia", "salon", "finca", "igreja", "quinta", "capela", "residence", "maison")


class LectureImpossible(RuntimeError):
    """Tesseract absent ou en échec : la lecture n'a pas eu lieu."""


def disponible():
    return shutil.which(TESSERACT) is not None


def _sans_accents(t):
    return "".join(c for c in unicodedata.normalize("NFD", t) if unicodedata.category(c) != "Mn")


def lire_texte(jpeg, langues=("fr",)):
    """Le texte de l'image, par Tesseract, en local. Lève LectureImpossible."""
    if not disponible():
        raise LectureImpossible("Tesseract n'est pas installé sur ce serveur.")
    from PIL import Image, ImageOps
    img = ImageOps.grayscale(Image.open(io.BytesIO(jpeg)))   # nos octets, déjà réencodés
    if max(img.size) < 1600:   # Tesseract lit mieux un texte assez grand
        f = 1600 / max(img.size)
        img = img.resize((round(img.width * f), round(img.height * f)))
    png = io.BytesIO()
    img.save(png, "PNG")
    codes = [LANGUES_TESS[l] for l in langues if l in LANGUES_TESS]
    if "eng" not in codes:
        codes.append("eng")
    try:
        r = subprocess.run([TESSERACT, "stdin", "stdout", "-l", "+".join(dict.fromkeys(codes)), "--psm", "3"],
                           input=png.getvalue(), capture_output=True, timeout=DELAI_S)
    except (OSError, subprocess.TimeoutExpired) as e:
        raise LectureImpossible("La lecture de la carte a échoué.") from e
    if r.returncode != 0:
        raise LectureImpossible("La lecture de la carte a échoué.")
    return r.stdout.decode("utf-8", errors="replace")


# --- Ce qui se cherche dans le texte (pur, testé sans Tesseract) ---------------

_MOIS_RE = "|".join(sorted(MOIS, key=len, reverse=True))
_D_MOIS_A = re.compile(rf"\b(\d{{1,2}}|1er)(?!\d)(?:er|st|nd|rd|th)?\s+(?:de\s+)?({_MOIS_RE})\.?(?:\s+(?:de\s+)?(\d{{4}}))?", re.I)
# (?!\d) : dans « juin 2031 », « 20 » n'est pas un jour (défaut vu au premier essai).
_MOIS_D_A = re.compile(rf"\b({_MOIS_RE})\.?\s+(\d{{1,2}})(?!\d)(?:st|nd|rd|th)?,?(?:\s+(\d{{4}}))?", re.I)
_NUM = re.compile(r"\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b")
# « 15h30 », « 15 h », « 15 heures », « 15:30 », « 3 pm ». Un « h » suivi d'une
# autre lettre n'est pas une heure : « 3 hôtel » n'est pas 3 h.
# L'écriture anglaise d'abord : sinon « 3:30 pm » serait lu 3 h 30.
_HEURE = re.compile(r"\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\b|\b(\d{1,2})\s*(?:h(?:eures?)?(?![a-z])|:)\s*(\d{2})?(?!\d)", re.I)


def _date(j, m, a, annee_ref):
    try:
        return date(int(a) if a else annee_ref, m, int(j)).isoformat()
    except (TypeError, ValueError):
        return None


def extraire(texte, annee_ref=None):
    """{dates: [iso], heures: ["HH:MM"], lieux: [ligne]} — dans l'ordre du texte."""
    annee_ref = annee_ref or date.today().year
    plat = _sans_accents(texte or "")
    dates = []
    for m in _D_MOIS_A.finditer(plat):
        j = "1" if m.group(1).lower() == "1er" else m.group(1)
        dates.append(_date(j, MOIS[m.group(2).lower()], m.group(3), annee_ref))
    for m in _MOIS_D_A.finditer(plat):
        dates.append(_date(m.group(2), MOIS[m.group(1).lower()], m.group(3), annee_ref))
    for m in _NUM.finditer(plat):
        dates.append(_date(m.group(1), int(m.group(2)), m.group(3), annee_ref))
    heures = []
    for m in _HEURE.finditer(plat):
        if m.group(3) is not None:
            h, mn = int(m.group(1)), int(m.group(2) or 0)
            h = (h % 12) + (12 if m.group(3).lower() == "p" else 0)
        else:
            h, mn = int(m.group(4)), int(m.group(5) or 0)
        if 0 <= h < 24 and 0 <= mn < 60:
            heures.append(f"{h:02d}:{mn:02d}")
    lieux = []
    for ligne in (texte or "").splitlines():
        propre = " ".join(ligne.split()).strip(" ,.-—·")
        if 3 <= len(propre) <= 90 and any(re.search(rf"\b{k}", _sans_accents(propre).lower()) for k in LIEUX):
            lieux.append(propre)
    unique = lambda xs: list(dict.fromkeys(x for x in xs if x))
    return {"dates": unique(dates), "heures": unique(heures), "lieux": unique(lieux)[:5]}


def _norm(t):
    return re.sub(r"[^a-z0-9]+", " ", _sans_accents(t or "").lower()).strip()


def comparer(ev, moments, trouve):
    """Ce que dit la carte, en regard de Convivio. Chaque ligne : {champ,
    carte, convivio, accord}. `accord` None = la carte n'en dit rien."""
    lignes = []
    d = ev.date_ceremonie or ""
    lignes.append({"champ": "date", "carte": trouve["dates"], "convivio": d,
                   "accord": (d in trouve["dates"]) if trouve["dates"] else None})
    heures = sorted({m.get("heure") for m in moments if m.get("heure")} | ({ev.heure_ceremonie} if ev.heure_ceremonie else set()))
    lignes.append({"champ": "heures", "carte": trouve["heures"], "convivio": heures,
                   "accord": (set(heures) <= set(trouve["heures"])) if trouve["heures"] and heures else None})
    lieux = [x for x in ([m.get("lieu") for m in moments] + [ev.lieu_ceremonie, ev.lieu_reception]) if x]
    lus = [_norm(x) for x in trouve["lieux"]]
    lignes.append({"champ": "lieux", "carte": trouve["lieux"], "convivio": list(dict.fromkeys(lieux)),
                   "accord": all(any(_norm(l) in t or t in _norm(l) for t in lus) for l in lieux) if lus and lieux else None})
    return lignes
