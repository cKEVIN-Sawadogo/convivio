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

// Ne laisser partir vers le navigateur que ce qui doit être vu (2026-11-24) :
// les fichiers de configuration lus par le site (valeurs, ambiances,
// palettes…) portent des NOTES pour les développeurs — clés qui commencent
// par « _ » (`_lisez_moi`, `_note`, `_repris`…) : qui remplit quoi, quelle
// décision, quel document interne. Le site ne les lit pas ; elles partaient
// pourtant, telles quelles, dans le JavaScript de chaque visiteur. Elles sont
// retirées à la construction ; les fichiers sources (et les tests, qui les
// lisent directement) ne changent pas.
export function sansNotes(valeur) {
  if (Array.isArray(valeur)) return valeur.map(sansNotes);
  if (valeur && typeof valeur === "object") {
    return Object.fromEntries(Object.entries(valeur).filter(([k]) => !k.startsWith("_")).map(([k, v]) => [k, sansNotes(v)]));
  }
  return valeur;
}
const notesInternes = {
  name: "convivio-sans-notes-internes",
  enforce: "pre",
  transform(code, id) {
    if (!/\.json$/.test(id.split("?")[0])) return null;
    try { return { code: JSON.stringify(sansNotes(JSON.parse(code))), map: null }; } catch { return null; }
  },
};

export default defineConfig({
  plugins: [notesInternes, react()],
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
