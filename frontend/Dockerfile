# Frontend React — build puis service statique via nginx
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install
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
