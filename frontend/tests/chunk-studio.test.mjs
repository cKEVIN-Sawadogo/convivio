// LE MOTEUR NE VOYAGE QU'AVEC LE STUDIO — ADR-005 §2.1.
//
// fabric (94 Ko compressés) n'est acceptable que parce qu'il n'est chargé
// QUE sur la page du studio. Le préchargement à l'inactivité, lui, tourne
// pour tout visiteur — l'invité qui ouvre son RSVP compris. Il suffirait
// qu'une page préchargée importe « pour voir » un fichier du studio pour que
// chaque invité télécharge le moteur, sans que rien ne casse ni ne se voie.
//
// Ce test suit les imports STATIQUES depuis l'entrée de l'application et
// depuis chaque page préchargée : ni fabric, ni le module partagé, ni les
// fichiers qui les chargent ne doivent être atteints. Les imports
// dynamiques (`import("…")`) sont, eux, des frontières de chunk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = fileURLToPath(new URL("../src", import.meta.url));
const INTERDITS = ["fabric", "@moteur-carte"];
const FICHIERS_DU_MOTEUR = ["studio/useRenduLocal.js", "studio/moteur.js",
                            "studio/StudioPleinEcran.jsx", "pages/Studio.jsx"]
  .map((f) => join(SRC, f));

const STATIQUE = /^\s*import\s+(?:[^"';]*?\s+from\s+)?["']([^"']+)["']/gm;
const EXTENSIONS = ["", ".js", ".jsx", "/index.js", "/index.jsx"];

function resoudre(depuis, specificateur) {
  if (!specificateur.startsWith(".")) return specificateur;   // paquet ou alias
  const base = resolve(dirname(depuis), specificateur);
  return EXTENSIONS.map((e) => base + e).find((c) => existsSync(c) && !c.endsWith("/")) || base;
}

function fermeture(entree) {
  const vus = new Set();
  const pile = [entree];
  while (pile.length) {
    const f = pile.pop();
    if (vus.has(f)) continue;
    vus.add(f);
    if (!f.startsWith("/") || !existsSync(f) || !/\.(m?js|jsx)$/.test(f)) continue;
    for (const [, spec] of readFileSync(f, "utf8").matchAll(STATIQUE)) {
      pile.push(resoudre(f, spec));
    }
  }
  return vus;
}

function pagesPrechargees() {
  const source = readFileSync(join(SRC, "routes/prefetch.js"), "utf8");
  const bloc = source.slice(source.indexOf("export const importeurs = {"),
                            source.indexOf("export const importeursALaDemande"));
  return [...bloc.matchAll(/import\("([^"]+)"\)/g)].map(([, s]) => resoudre(join(SRC, "routes/prefetch.js"), s));
}

test("le studio n'est pas dans le préchargement à l'inactivité", () => {
  const pages = pagesPrechargees();
  assert.ok(pages.length > 10, "la liste des pages préchargées n'a pas été lue");
  assert.ok(!pages.some((p) => p.endsWith("pages/Studio.jsx")));
});

test("aucune page préchargée, ni l'entrée, n'atteint le moteur par import statique", () => {
  for (const entree of [join(SRC, "main.jsx"), ...pagesPrechargees()]) {
    const atteints = fermeture(entree);
    for (const x of [...INTERDITS, ...FICHIERS_DU_MOTEUR]) {
      assert.ok(!atteints.has(x), `${entree.replace(SRC, "src")} atteint ${x.replace(SRC, "src")}`);
    }
  }
});

test("le moteur n'est chargé que dynamiquement, et à un seul endroit", () => {
  // Si fabric était importé statiquement dans le studio, il entrerait dans
  // le chunk de la page — acceptable — mais un second import statique
  // ailleurs l'en ferait sortir. Un seul point d'entrée, dynamique.
  const source = readFileSync(join(SRC, "studio/useRenduLocal.js"), "utf8");
  assert.match(source, /import\("fabric"\)/);
  assert.match(source, /import\("@moteur-carte"\)/);
  for (const f of fermeture(join(SRC, "pages/Studio.jsx"))) {
    assert.ok(!INTERDITS.includes(f), `import statique de ${f} dans le studio`);
  }
});
