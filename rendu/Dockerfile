# Service de rendu des cartes (ADR-004).
#
# Mesuré le 2026-08-06 : `canvas` récupère un binaire précompilé — aucune
# compilation n'a lieu. L'image n'embarque donc NI build-essential NI paquets
# `-dev`, seulement les bibliothèques d'exécution. 8,7 s, 71 Mo de modules.
#
# Contrepartie assumée : on dépend de la disponibilité de ce binaire au moment
# du build, depuis une origine qui n'est pas le registre npm. D'où l'image
# épinglée par empreinte et une reconstruction délibérée, jamais automatique.

FROM node:22-slim

# Bibliothèques d'exécution de Cairo/Pango uniquement.
RUN apt-get update -qq \
 && apt-get install -y -qq --no-install-recommends \
      libcairo2 libpango-1.0-0 libpangocairo-1.0-0 \
      libjpeg62-turbo libgif7 librsvg2-2 \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# ⚠ Le contexte de build est la RACINE du dépôt, pas `rendu/` : l'image a
# besoin de `polices/`, qui est la source unique partagée avec le backend.
# Voir docker-compose.prod.yml (`context: .` + `dockerfile: rendu/Dockerfile`).

# `npm ci` et non `npm install` : le lockfile fait foi, comme requirements.lock
# côté Python. Une version qui glisse ici, et le rendu serveur cesse de
# correspondre au rendu de l'éditeur (ADR-004 §2.2).
COPY rendu/package.json rendu/package-lock.json ./
RUN npm ci --omit=dev

# Les tests entrent dans l'image. Ils mesurent du texte composé : hors de cet
# environnement, une police manquante fait retomber node-canvas sur une autre
# fonte et la mesure ne veut plus rien dire (voir test-ajustement.mjs).
COPY rendu/document-vers-fabric.mjs rendu/serveur.mjs rendu/test-ajustement.mjs \
     rendu/test-assemblage.mjs ./
# Les registres ET les fichiers. Le service refuse de démarrer s'il manque une
# police ou un ornement déclaré : c'est voulu (polices/README.md,
# ornements/README.md). Mieux vaut un service arrêté qu'une carte à laquelle
# il manque un élément sans que personne ne le sache.
COPY polices ./polices
COPY ornements ./ornements

# LES POLICES SONT INSTALLÉES DANS LE SYSTÈME, pas seulement copiées.
#
# `registerFont` de node-canvas ne suffit pas : il lit le fichier, en extrait
# le nom de famille, puis échoue à le charger — et node-canvas retombe alors
# sur sa fonte par défaut SANS RIEN SIGNALER. Une carte entière dans la
# mauvaise typographie est une panne parfaitement silencieuse (constatée le
# 2026-08-06 avec rendu/diagnostic-polices.mjs).
#
# Passées par fontconfig, les familles sont retrouvées par leur vrai nom
# (« Cormorant », « EB Garamond »), avec graisse et style résolus normalement.
# C'est la voie que le moteur Pillow utilise déjà de son côté.
#
# `fontconfig` est le seul paquet ajouté pour ça ; `fc-cache` construit
# l'index une fois, à la construction, jamais au démarrage.
RUN apt-get update -qq \
 && apt-get install -y -qq --no-install-recommends fontconfig \
 && mkdir -p /usr/share/fonts/truetype/convivio \
 && cp /app/polices/*.ttf /usr/share/fonts/truetype/convivio/ \
 && fc-cache -f \
 && fc-list : family | sort -u | head -40 \
 && rm -rf /var/lib/apt/lists/*

# Le service ne doit jamais écrire. Le conteneur tourne en lecture seule
# (voir docker-compose) ; l'utilisateur non privilégié est la seconde ceinture.
USER node

ENV NODE_ENV=production \
    PORT=5001 \
    DOSSIER_POLICES=/app/polices

EXPOSE 5001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:5001/sante').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "serveur.mjs"]
