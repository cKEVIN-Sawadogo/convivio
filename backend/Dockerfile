# Backend Flask — image de production
#
# ⚠ LE CONTEXTE DE BUILD EST LA RACINE DU DÉPÔT, pas `backend/`.
#   Voir docker-compose.prod.yml (`context: .` + `dockerfile: backend/Dockerfile`).
#
# Pourquoi la racine : le passe imprimable (`passe_entree.py`, ADR-009) et la
# planche d'essai du QR (`planche_qr.py`) lisent `polices/` (Inter, Noto Sans
# SC, Noto Naskh Arabic), et `valeurs.py` lit `valeurs/`. Ces dossiers vivent
# à la racine du dépôt.
#
# Jusqu'au 2026-11-19, l'image portait aussi `ornements/` et `modeles/`, et le
# build vérifiait les registres du studio. Le studio et le moteur sont partis
# (ADR-010) ; leurs registres aussi.
FROM python:3.11-slim

# Dependances systeme : libs Pillow/pdfplumber. Les polices systeme (DejaVu,
# Noto, Noto CJK) servaient au moteur historique des invitations, retire le
# 2026-11-19 (ADR-010) ; le passe imprimable a ses propres fichiers (polices/).
# Tesseract (ADR-010, lecture des cartes importées, décision de Christian du
# 2026-11-19) : la carte se lit SUR le serveur, elle ne part chez personne.
# Les six langues de Convivio (environ 15 Mo de données de langue).
RUN apt-get update && apt-get install -y --no-install-recommends \
        tesseract-ocr tesseract-ocr-fra tesseract-ocr-eng tesseract-ocr-spa \
        tesseract-ocr-por tesseract-ocr-ara tesseract-ocr-chi-sim \
        libjpeg62-turbo \
        zlib1g \
        libfreetype6 \
    && rm -rf /var/lib/apt/lists/*

# On reproduit la disposition du DEPOT dans l'image (/app/backend, /app/polices,
# /app/valeurs) au lieu de tout aplatir. Les modules resolvent
# leurs chemins par `dirname(dirname(__file__))` : garder la meme forme des deux
# cotes evite d'avoir a raisonner deux fois sur les memes chemins.
WORKDIR /app/backend

COPY backend/requirements.txt backend/requirements.lock ./
# Met à jour pip/wheel (corrige les alertes des outils d'installation) puis installe.
RUN pip install --no-cache-dir --upgrade pip wheel
# Versions EPINGLEES : l'image doit etre reproductible. Un `docker build`
# relance dans six mois doit produire exactement le meme code — sinon un
# incident de production n'est pas rejouable.
RUN pip install --no-cache-dir -r requirements.lock

# Les sources partagees AVANT le code applicatif : elles changent bien moins
# souvent, donc le cache de couches tient plus longtemps.
COPY polices   /app/polices
# Les ambiances de la page invité (ADR-010, lot 3) : backend/ambiances.py
# les lit en ../ambiances, le site aussi.
COPY ambiances /app/ambiances
# Les valeurs pas encore décidées (ADR-007) : backend/valeurs.py les lit en ../valeurs.
COPY valeurs   /app/valeurs

COPY backend/ /app/backend/

# Les polices du passe doivent etre DANS l'image : on le verifie a la
# construction plutot qu'a la premiere impression d'un passe, la veille de la
# fete.
RUN python -c "import os, passe_entree as p; \
[open(os.path.join(p.POLICES, f), 'rb').close() for f in ('Inter-Regular.ttf', 'Inter-Bold.ttf', 'NotoSansSC-Regular.ttf', 'NotoNaskhArabic-Regular.ttf')]; \
print('polices du passe ok')"
# « Ma propre carte » (ADR-010, lot 4) : HEIC, page de PDF, QR déjà présent.
# Des roues précompilées ; on vérifie à la construction qu'elles se chargent.
RUN python -c "import pillow_heif, pypdfium2, zxingcpp; print('import de carte ok')"
RUN tesseract --list-langs 2>&1 | grep -q chi_sim && echo "tesseract et ses langues ok"

# Stockage persistant des invitations/photos (monter un volume en prod)
ENV STORAGE_DIR=/data/storage
RUN mkdir -p /data/storage

EXPOSE 5000

# create_app() applique les migrations au demarrage via entrypoint (voir compose)
CMD ["gunicorn", "app:create_app()", "--bind", "0.0.0.0:5000", "--workers", "2", "--timeout", "120"]
