# Frontend React — build puis service statique via nginx
FROM node:20-alpine AS build
WORKDIR /app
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
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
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
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
