// Le banc des composants de la refonte : empaquette tests/ui/entree.jsx avec
// esbuild, puis le charge dans un DOM
// jsdom installé dans CE processus. Les composants sont petits et sans état
// global : un seul processus suffit, contrairement au banc de l'éditeur.
import * as esbuild from "esbuild";
import path from "node:path";
import { rmSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

export async function charger() {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/", pretendToBeVisual: true });
  const g = globalThis;
  for (const cle of ["window", "document", "navigator", "localStorage", "sessionStorage", "HTMLElement", "Node", "KeyboardEvent", "MouseEvent", "Event", "getComputedStyle"]) {
    Object.defineProperty(g, cle, { value: cle === "window" ? dom.window : dom.window[cle], configurable: true, writable: true });
  }
  g.IS_REACT_ACT_ENVIRONMENT = true;
  // UN PAQUET PAR PROCESSUS (défaut trouvé le 2026-11-19). `node --test`
  // lance les fichiers de test en parallèle, et trois d'entre eux chargent ce
  // banc : tous écrivaient le MÊME `.bundle.cjs`. L'un pouvait lire le fichier
  // pendant qu'un autre le réécrivait — SyntaxError au hasard (vu sur
  // connexion-google.test.mjs, vert au passage suivant). Le numéro de
  // processus dans le nom supprime le partage ; le fichier est effacé une
  // fois chargé (`require` le garde en mémoire).
  const sortie = path.join(ICI, `.bundle.${process.pid}.cjs`);
  await esbuild.build({
    entryPoints: [path.join(ICI, "entree.jsx")], bundle: true, platform: "node", format: "cjs",
    outfile: sortie, jsx: "automatic", logLevel: "error",
    // import.meta.env : l'espace compte importe le client d'API (Vite) ; vide ici.
    define: { "process.env.NODE_ENV": '"development"', "import.meta.env": "{}" },
    loader: { ".js": "jsx", ".css": "empty" },
  });
  delete require.cache[sortie];
  const module = require(sortie);
  rmSync(sortie, { force: true });
  return { ...module, dom };
}
