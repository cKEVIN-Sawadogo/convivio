// LES FICHIERS DE src/ QUE L'APPLICATION N'ATTEINT PLUS (2026-11-24).
//
// Parcourt les imports (statiques et dynamiques) depuis src/main.jsx ; tout
// fichier jamais atteint est du code mort — il n'est pas dans le site servi,
// mais il encombre, et peut tirer des dépendances (MUI). Les tests qui
// importent un fichier mort sont listés à part : ils testent du code mort.
//   node outils/code-mort.mjs
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RACINE = fileURLToPath(new URL("..", import.meta.url));
const SRC = join(RACINE, "src");
const EXT = ["", ".js", ".jsx", ".mjs", "/index.js", "/index.jsx"];

const tous = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (f === "paquets" ? [] : tous(p)) : [p]; });
const resoudre = (de, spec) => {
  if (!spec.startsWith(".")) return null;
  for (const e of EXT) { const p = resolve(dirname(de), spec + e); if (existsSync(p) && statSync(p).isFile()) return p; }
  return null;
};
const imports = (f) => {
  if (!/\.(jsx?|mjs)$/.test(f)) return [];
  const s = readFileSync(f, "utf8");
  return [...s.matchAll(/(?:import|export)\s[^;]*?from\s*["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["']/g)]
    .map((m) => resoudre(f, m[1] || m[2] || m[3])).filter(Boolean);
};

const vus = new Set();
const pile = [join(SRC, "main.jsx")];
while (pile.length) { const f = pile.pop(); if (vus.has(f)) continue; vus.add(f); pile.push(...imports(f)); }

const morts = tous(SRC).filter((f) => /\.(jsx?|mjs|css|json)$/.test(f) && !vus.has(f) && !/\.test\.mjs$/.test(f));
const tests = tous(join(RACINE, "tests")).filter((f) => f.endsWith(".mjs"));
console.log(`${morts.length} fichiers morts dans src/ :`);
for (const f of morts) {
  const par = tests.filter((t) => imports(t).includes(f) || readFileSync(t, "utf8").includes(relative(dirname(t), f).replace(/\\/g, "/")));
  console.log(`  ${relative(RACINE, f).replace(/\\/g, "/")}${par.length ? `   (testé par : ${par.map((t) => relative(RACINE, t).replace(/\\/g, "/")).join(", ")})` : ""}`);
}
