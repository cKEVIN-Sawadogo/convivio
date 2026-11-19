import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// L'alias `@moteur-carte` (le moteur partagé avec le service de rendu,
// ADR-005) est parti le 2026-11-19 avec le studio (ADR-010).

// Les valeurs pas encore décidées (ADR-007) : un seul fichier, lu par le
// serveur ET par le site (src/valeurs.js). On n'ouvre que ce fichier-là hors
// de `frontend/`.
export const VALEURS = fileURLToPath(new URL("../valeurs/valeurs.json", import.meta.url));
// Les ambiances de la page invité (ADR-010, lot 3), lues aussi par le serveur.
export const AMBIANCES = fileURLToPath(new URL("../ambiances/ambiances.json", import.meta.url));

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Fixer `allow` remplace la valeur par défaut (la racine du dépôt) :
    // on rend explicite ce qui peut être lu, et rien d'autre.
    fs: { allow: [fileURLToPath(new URL(".", import.meta.url)), VALEURS, AMBIANCES] },
  },
  build: {
    // On relève simplement le seuil d'avertissement (le code est déjà
    // découpé par route via React.lazy). Pas de manualChunks : éviter tout
    // problème d'ordre de chargement de React.
    chunkSizeWarningLimit: 900,
  },
});
