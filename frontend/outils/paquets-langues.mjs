// UN PAQUET DE TEXTES PAR LANGUE (vitesse et référencement, 2026-11-23).
//
// Les textes vivaient tous dans le fichier principal, pour les SIX langues :
// ~700 Ko des 804 Ko que chaque visiteur téléchargeait avant de voir la
// moindre page (outils/mesure-vitesse.mjs). Un visiteur francophone recevait
// aussi l'anglais, l'espagnol, le portugais, l'arabe et le chinois.
//
// Les SOURCES ne changent pas : les anciens dictionnaires (src/i18n/locales)
// et les textes de la refonte (src/textes, un fichier par écran, toutes
// langues dedans). Ce script les fusionne langue par langue, exactement
// comme le faisait i18n/index.jsx, et écrit src/i18n/paquets/<langue>.js.
// Le français est importé d'office (langue par défaut, repli ultime) ; les
// autres se chargent à la demande (import dynamique : un fichier chacun).
//
// Les paquets sont GÉNÉRÉS, jamais écrits à la main ni versionnés
// (.gitignore) : `npm run dev`, `npm run build` et `npm test` lancent ce
// script d'abord.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fr } from "../src/i18n/locales/fr.js";
import { en } from "../src/i18n/locales/en.js";
import { es } from "../src/i18n/locales/es.js";
import { pt } from "../src/i18n/locales/pt.js";
import { ar } from "../src/i18n/locales/ar.js";
import { zh } from "../src/i18n/locales/zh.js";
import { TEXTES } from "../src/textes/index.js";

export const ANCIENS = { fr, en, es, pt, ar, zh };

// Les textes de l'ADMINISTRATION (modération, signalements, journal,
// vérification des artisans) ne partent pas vers le public (2026-11-24) :
// un paquet à part, chargé par les seuls écrans d'administration.
export const ADMIN = /^(bo|adm)\./;

/** Le dictionnaire complet d'une langue : ancien dictionnaire + textes de la refonte. */
export function paquet(langue) {
  return { ...ANCIENS[langue], ...(TEXTES[langue] || {}) };
}
/** Ce qui part vers chaque visiteur : tout, sauf l'administration. */
export function paquetPublic(langue) {
  return Object.fromEntries(Object.entries(paquet(langue)).filter(([k]) => !ADMIN.test(k)));
}
/** L'administration, toutes langues (petit : ~5 Ko par langue). */
export function paquetAdmin() {
  return Object.fromEntries(Object.keys(ANCIENS).map((l) => [l, Object.fromEntries(Object.entries(paquet(l)).filter(([k]) => ADMIN.test(k)))]));
}

const DOSSIER = fileURLToPath(new URL("../src/i18n/paquets/", import.meta.url));

function main() {
  mkdirSync(DOSSIER, { recursive: true });
  const tailles = [];
  for (const langue of Object.keys(ANCIENS)) {
    const corps = `// GÉNÉRÉ par outils/paquets-langues.mjs — ne pas modifier, ne pas versionner.\nexport default ${JSON.stringify(paquetPublic(langue))};\n`;
    writeFileSync(`${DOSSIER}${langue}.js`, corps);
    tailles.push(`${langue} ${Math.round(corps.length / 1024)} Ko`);
  }
  writeFileSync(`${DOSSIER}admin.js`, `// GÉNÉRÉ par outils/paquets-langues.mjs — l'administration seulement.\nexport default ${JSON.stringify(paquetAdmin())};\n`);
  console.log(`paquets-langues : ${tailles.join(", ")} (+ admin à part)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
