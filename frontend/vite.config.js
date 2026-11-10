import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// LE MOTEUR DE LA CARTE EST PARTAGÉ AVEC LE SERVICE DE RENDU (ADR-005 §2).
//
// Le studio dessine la carte avec le même module que le serveur :
// `rendu/document-vers-fabric.mjs`, importé tel quel — jamais copié. Une copie
// serait un second moteur, et un second moteur dérive.
//
// L'alias ne vise qu'UN fichier, pas le dossier `rendu/` : le serveur de
// rendu, ses tests et ses dépendances n'ont rien à faire dans le bundle, et
// le serveur de développement n'a à servir que ce fichier-là hors de
// `frontend/` (`server.fs.allow`). Le test `tests/moteur-partage.test.mjs`
// tombe si l'alias change de cible.
export const MOTEUR_CARTE = fileURLToPath(
  new URL("../rendu/document-vers-fabric.mjs", import.meta.url),
);

// Les valeurs pas encore décidées (ADR-007) : un seul fichier, lu par le
// serveur ET par le site (src/valeurs.js). Même règle que le moteur : on
// n'ouvre que ce fichier-là.
export const VALEURS = fileURLToPath(new URL("../valeurs/valeurs.json", import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [{ find: /^@moteur-carte$/, replacement: MOTEUR_CARTE }],
  },
  server: {
    port: 5173,
    // Fixer `allow` remplace la valeur par défaut (la racine du dépôt) :
    // on rend explicite ce qui peut être lu, et rien d'autre.
    fs: { allow: [fileURLToPath(new URL(".", import.meta.url)), MOTEUR_CARTE, VALEURS] },
  },
  build: {
    // On relève simplement le seuil d'avertissement (le code est déjà
    // découpé par route via React.lazy). Pas de manualChunks : éviter tout
    // problème d'ordre de chargement de React.
    chunkSizeWarningLimit: 900,
  },
});
