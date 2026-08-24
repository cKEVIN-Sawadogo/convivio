/**
 * Les polices s'appliquent-elles vraiment ? (diagnostic, 2026-08-06)
 *
 *     cd rendu && node diagnostic-polices.mjs
 *
 * Pourquoi ce script existe
 * -------------------------
 * Le premier rendu réel a produit un titre en grotesque lourd là où le
 * document demandait Cormorant Bold — un serif à fort contraste. node-canvas
 * ne signale RIEN quand il ne trouve pas une famille : il retombe sur sa
 * fonte par défaut. Une carte sortie dans la mauvaise police est donc une
 * panne parfaitement silencieuse, invisible pour tous les tests.
 *
 * Le test est indirect mais décisif : on mesure la largeur d'une même chaîne
 * dans des familles très différentes. Si deux familles donnent EXACTEMENT la
 * même largeur, elles sont rendues par la même fonte — donc par le repli.
 *
 * On essaie les deux façons d'enregistrer, pour savoir laquelle marche :
 *   A. une famille par graisse   -> registerFont(f, { family: 'cormorant_bold' })
 *   B. famille + graisse         -> registerFont(f, { family: 'Cormorant', weight: 'bold' })
 */

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createCanvas, registerFont } from 'canvas';

const ICI = dirname(fileURLToPath(import.meta.url));
const DOSSIER = [join(ICI, 'polices'), join(ICI, '..', 'polices')].find(existsSync);
if (!DOSSIER) { console.error('dossier polices introuvable'); process.exit(1); }

const registre = JSON.parse(readFileSync(join(DOSSIER, 'registre.json'), 'utf8'));
const TEXTE = 'Awa Ba Ouedraogo';

// --- Methode A : un nom de famille par fichier ------------------------------

for (const [famille, e] of Object.entries(registre.polices)) {
  const chemin = join(DOSSIER, e.fichier);
  if (existsSync(chemin)) registerFont(chemin, { family: famille });
}

// --- Methode B : famille reelle + graisse -----------------------------------

const B = [
  ['Cormorant', 'Cormorant-Regular.ttf', 'normal', 'normal'],
  ['Cormorant', 'Cormorant-Bold.ttf', 'bold', 'normal'],
  ['Jost', 'Jost-Regular.ttf', 'normal', 'normal'],
  ['Inter', 'Inter-Bold.ttf', 'bold', 'normal'],
];
for (const [family, fichier, weight, style] of B) {
  const chemin = join(DOSSIER, fichier);
  if (existsSync(chemin)) registerFont(chemin, { family, weight, style });
}

// --- Mesure -----------------------------------------------------------------

const ctx = createCanvas(10, 10).getContext('2d');
const mesurer = (font) => { ctx.font = font; return +ctx.measureText(TEXTE).width.toFixed(2); };

const reference = mesurer('40px sans-serif');
console.log(`repli (sans-serif) : ${reference}\n`);

console.log('--- methode A : un nom de famille par fichier ---');
const largeursA = {};
for (const famille of Object.keys(registre.polices)) {
  const l = mesurer(`40px ${famille}`);
  largeursA[famille] = l;
  const suspect = l === reference ? '  <-- IDENTIQUE AU REPLI' : '';
  console.log(`  ${famille.padEnd(24)} ${String(l).padStart(8)}${suspect}`);
}

console.log('\n--- methode B : famille + graisse ---');
for (const [f, w] of [['Cormorant', 'normal'], ['Cormorant', 'bold'],
                      ['Jost', 'normal'], ['Inter', 'bold']]) {
  const l = mesurer(`${w === 'bold' ? 'bold ' : ''}40px ${f}`);
  const suspect = l === reference ? '  <-- IDENTIQUE AU REPLI' : '';
  console.log(`  ${(f + ' ' + w).padEnd(24)} ${String(l).padStart(8)}${suspect}`);
}

// --- Verdict ----------------------------------------------------------------

const distinctes = new Set(Object.values(largeursA)).size;
const total = Object.keys(largeursA).length;
console.log(`\nmethode A : ${distinctes} largeur(s) distincte(s) pour ${total} familles`);
if (distinctes <= 2) {
  console.log('ECHEC : les familles ne se distinguent pas. Le nom enregistre');
  console.log('n est pas retrouve, et tout part dans la fonte par defaut.');
  process.exit(1);
}
console.log('Les familles se distinguent : les polices sont bien appliquees.');
