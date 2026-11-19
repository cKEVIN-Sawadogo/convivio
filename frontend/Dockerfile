# Frontend React — build puis service statique via nginx
#
# CONTEXTE DE CONSTRUCTION : LA RACINE DU DÉPÔT (2026-10-29).
# Le site importe `valeurs/valeurs.json` (ADR-007), hors de `frontend/`. Le
# `.dockerignore` qui s'applique est donc celui de la racine. (Le moteur de
# carte `rendu/document-vers-fabric.mjs` y était aussi copié jusqu'au
# 2026-11-19 : parti avec le studio, ADR-010.)
FROM node:20-alpine AS build
WORKDIR /app/frontend
# LE VERROU AVANT L'INSTALLATION, ET `npm ci` — corrigé le 2026-10-28.
#
# C'était `COPY package.json ./` puis `npm install` : le package-lock.json
# n'arrivait qu'avec le `COPY . .` qui suit, APRÈS l'installation. Chaque
# construction de production résolvait donc les DERNIÈRES versions permises
# par les `^`, pas celles du verrou. Deux conséquences, toutes deux muettes :
#
#   · `npm audit` et les alertes GitHub examinaient un fichier que la
#     production n'utilisait pas — on auditait une image, pas l'objet ;
#   · une version piégée publiée sur npm entre deux déploiements serait
#     entrée en production sans que personne l'ait choisie.
#
# `npm ci` installe EXACTEMENT le verrou, et échoue s'il ne correspond pas à
# package.json — ce qui est le comportement voulu : un désaccord entre les
# deux est une erreur à corriger, pas à arbitrer en silence au build.
#
# `--ignore-scripts` (2026-10-29) : aucun script d'installation ne s'exécute.
# Introduit pour le `canvas` optionnel de fabric (parti avec le studio,
# ADR-010) ; gardé parce que c'est une porte fermée : un paquet piégé ne
# peut pas s'exécuter à l'installation.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY frontend/ ./
# Les valeurs pas encore décidées (ADR-007), importées par src/valeurs.js.
COPY valeurs/valeurs.json /app/valeurs/valeurs.json
# Les ambiances de la page invité (ADR-010, lot 3), importées par src/invite/ambiances.js.
COPY ambiances/ambiances.json /app/ambiances/ambiances.json
# L'API est servie sur la meme origine (nginx relaie /api) -> base vide.
# Les chemins du client commencent deja par /api, donc VITE_API_URL doit etre vide.
ARG VITE_API_URL=
ENV VITE_API_URL=$VITE_API_URL
# Analytics (Umami) — optionnel, injecté au build s'il est fourni.
ARG VITE_UMAMI_SRC=
ARG VITE_UMAMI_WEBSITE_ID=
ENV VITE_UMAMI_SRC=$VITE_UMAMI_SRC
ENV VITE_UMAMI_WEBSITE_ID=$VITE_UMAMI_WEBSITE_ID
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/frontend/dist /usr/share/nginx/html
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
