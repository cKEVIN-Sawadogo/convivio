// RETIRE DES ANCIENS DICTIONNAIRES LES CLÉS QUE PLUS AUCUN ÉCRAN N'UTILISE
// (2026-11-24 ; la liste vient de outils/cles-mortes.mjs).
//
// Une clé n'est retirée que si sa ligne est une entrée COMPLÈTE (« "clé":
// "valeur", » sur une seule ligne) : sinon elle est gardée et signalée. Les six
// langues perdent les mêmes clés : la parité (tests/parite.test.mjs) tient.
// Lancé une fois, à la main ; le résultat se relit dans le diff.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { analyse } from "./cles-mortes.mjs";

const mortes = new Set(analyse().anciennesMortes);
const ENTREE = /^\s*"((?:[^"\\]|\\.)+)":\s*"(?:[^"\\]|\\.)*",?\s*$/;
for (const l of ["fr", "en", "es", "pt", "ar", "zh"]) {
  const p = fileURLToPath(new URL(`../src/i18n/locales/${l}.js`, import.meta.url));
  const src = readFileSync(p, "utf8");
  const nl = src.includes("\r\n") ? "\r\n" : "\n";
  let retirees = 0;
  const gardees = [];
  const lignes = src.split(/\r?\n/).filter((ligne) => {
    const m = ligne.match(/^\s*"((?:[^"\\]|\\.)+)":/);
    if (!m || !mortes.has(m[1])) return true;
    if (!ENTREE.test(ligne)) { gardees.push(m[1]); return true; }
    retirees++;
    return false;
  });
  // Les lignes vides en double laissées par des groupes entiers retirés.
  const propre = lignes.join(nl).replace(new RegExp(`(${nl}\\s*){3,}`, "g"), nl + nl);
  writeFileSync(p, propre);
  console.log(`${l} : ${retirees} retirées${gardees.length ? ` ; GARDÉES (entrée sur plusieurs lignes) : ${gardees.join(", ")}` : ""}`);
}
