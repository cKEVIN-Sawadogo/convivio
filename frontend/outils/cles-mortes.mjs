// LES CLÉS DE TEXTE QUE PLUS AUCUN ÉCRAN N'UTILISE (2026-11-24).
//
// Les anciens dictionnaires (src/i18n/locales) datent d'avant la refonte :
// beaucoup de leurs clés appartiennent à des écrans retirés (l'éditeur,
// l'ancien accueil…). Elles partaient vers chaque visiteur, et décrivaient
// un produit qui n'existe plus. Ce script liste les clés qu'aucun fichier
// de src/ ne cite.
//
// Une clé est UTILISÉE si son nom apparaît en toutes lettres dans le code
// (t("a.b"), un tableau de clés, une valeur par défaut…), OU si elle commence
// par un préfixe construit à l'exécution (t(`a.${x}`) → « a. ») — prudent :
// dans le doute, une clé est gardée.
//
//   node outils/cles-mortes.mjs            → le bilan
//   node outils/cles-mortes.mjs --liste    → les clés, une par ligne
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ANCIENS } from "./paquets-langues.mjs";
import { TEXTES } from "../src/textes/index.js";

const SRC = fileURLToPath(new URL("../src/", import.meta.url));

function fichiers(d) {
  return readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    if (statSync(p).isDirectory()) return /(^|\\|\/)(locales|paquets|textes)$/.test(p) ? [] : fichiers(p);
    return /\.(jsx?|mjs)$/.test(f) ? [p] : [];
  });
}

export function analyse() {
  const code = fichiers(SRC).map((f) => readFileSync(f, "utf8")).join("\n");
  // Les préfixes dynamiques : `a.b.${…}` ou "a.b." + x.
  const prefixes = new Set([...code.matchAll(/[`"']([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)*\.)(?:\$\{|["'`]\s*\+)/g)].map((m) => m[1]));
  const utilisee = (cle) => code.includes(`"${cle}"`) || code.includes(`'${cle}'`) || code.includes(`\`${cle}\``)
    || [...prefixes].some((p) => cle.startsWith(p))
    // Pluriels (i18n/pluriel.js) : « cle.un », « cle.plusieurs »… viennent de « cle ».
    || /\.(un|zero|plusieurs|other|one|few|many)$/.test(cle) && utilisee(cle.replace(/\.(un|zero|plusieurs|other|one|few|many)$/, ""));
  const anciennes = Object.keys(ANCIENS.fr);
  const refonte = Object.keys(TEXTES.fr);
  return {
    anciennesMortes: anciennes.filter((c) => !utilisee(c)),
    refonteMortes: refonte.filter((c) => !utilisee(c)),
    total: { anciennes: anciennes.length, refonte: refonte.length },
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = analyse();
  if (process.argv.includes("--liste")) { console.log([...a.anciennesMortes, ...a.refonteMortes].join("\n")); }
  else {
    const fam = (l) => Object.entries(l.reduce((o, c) => { const f = c.split(".")[0]; o[f] = (o[f] || 0) + 1; return o; }, {})).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([f, n]) => `${f}.(${n})`).join(" ");
    console.log(`anciens dictionnaires : ${a.anciennesMortes.length} mortes sur ${a.total.anciennes} — ${fam(a.anciennesMortes)}`);
    console.log(`textes de la refonte  : ${a.refonteMortes.length} mortes sur ${a.total.refonte} — ${fam(a.refonteMortes)}`);
  }
}
