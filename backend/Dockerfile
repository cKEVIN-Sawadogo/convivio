# Backend Flask — image de production
FROM python:3.11-slim

# Dependances systeme : polices (rendu des invitations), libs Pillow/pdfplumber.
# fonts-noto-core  : alphabet arabe (Noto Naskh/Sans Arabic).
# fonts-noto-cjk   : ideogrammes chinois (Noto Sans/Serif CJK).
RUN apt-get update && apt-get install -y --no-install-recommends \
        fonts-dejavu-core \
        fonts-noto-core \
        fonts-noto-cjk \
        libjpeg62-turbo \
        zlib1g \
        libfreetype6 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt requirements.lock ./
# Met à jour pip/wheel (corrige les alertes des outils d'installation) puis installe.
RUN pip install --no-cache-dir --upgrade pip wheel
# Versions EPINGLEES : l'image doit etre reproductible. Un `docker build`
# relance dans six mois doit produire exactement le meme code — sinon un
# incident de production n'est pas rejouable.
RUN pip install --no-cache-dir -r requirements.lock

COPY . .

# Stockage persistant des invitations/photos (monter un volume en prod)
ENV STORAGE_DIR=/data/storage
RUN mkdir -p /data/storage

EXPOSE 5000

# create_app() applique les migrations au demarrage via entrypoint (voir compose)
CMD ["gunicorn", "app:create_app()", "--bind", "0.0.0.0:5000", "--workers", "2", "--timeout", "120"]
