// Empaquette `entree.jsx` pour Node, comme Vite l'empaquette pour le navigateur.
import * as esbuild from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const FRONT = path.resolve(ICI, "../..");

// Les icônes MUI importées en profondeur (`@mui/icons-material/Undo`) visent
// le fichier CJS racine, dont `exports.default` n'est pas interprété comme
// Vite le fait. On les redirige vers la version ESM du même paquet. Sans ça,
// chaque icône arrive comme un objet et React refuse de la rendre — un échec
// du BANC, pas de l'application, qu'il ne faut pas confondre avec un défaut.
const icones = { name: "icones-esm", setup(b) {
  b.onResolve({ filter: /^@mui\/icons-material\/[A-Za-z0-9]+$/ }, (a) => ({
    path: path.resolve(FRONT, "node_modules",
      a.path.replace("@mui/icons-material/", "@mui/icons-material/esm/") + ".js"),
  }));
}};

export async function construire() {
  const sortie = path.join(ICI, ".bundle.cjs");
  await esbuild.build({
    entryPoints: [path.join(ICI, "entree.jsx")], bundle: true, platform: "browser",
    format: "cjs", outfile: sortie, jsx: "automatic", logLevel: "error", plugins: [icones],
    define: {
      "import.meta.env.VITE_UMAMI_SRC": '""', "import.meta.env.VITE_UMAMI_WEBSITE_ID": '""',
      "import.meta.env.VITE_API_URL": '""', "import.meta.env.DEV": "true",
      "import.meta.env.PROD": "false", "import.meta.env.MODE": '"test"',
      "process.env.NODE_ENV": '"development"',
    },
    // Le même alias que vite.config.js : le banc empaquette le VRAI module.
    alias: { "@moteur-carte": path.resolve(FRONT, "../rendu/document-vers-fabric.mjs") },
    loader: { ".js": "jsx", ".webp": "empty", ".png": "empty", ".svg": "empty",
              ".jpg": "empty", ".css": "empty" },
  });
  return sortie;
}
