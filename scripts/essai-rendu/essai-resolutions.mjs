/**
 * Le même document, rendu à trois résolutions (ADR-004 §2.3).
 *
 *   node essai-resolutions.mjs police.ttf
 *
 * Ce qu'on cherche
 * ----------------
 * La production rend le MÊME document à 96 ppp (aperçu), 150 (envoi) et 300
 * (impression). Si la mesure du texte s'arrondit différemment selon l'échelle,
 * un retour à la ligne bascule : l'organisateur valide une carte à l'écran et
 * en reçoit une autre chez l'imprimeur.
 *
 * Le test est donc simple et brutal : à toutes les résolutions, chaque bloc
 * doit compter LE MÊME nombre de lignes, et ses proportions doivent suivre
 * l'échelle. Sinon le studio ne peut pas promettre ce qu'il montre.
 */

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Carte A6 : 105 x 148 mm. La conversion est celle de carte_document.py —
// une seule formule dans tout le produit.
const LARGEUR_MM = 105;
const HAUTEUR_MM = 148;
const MM_PAR_POUCE = 25.4;
const PPP = [96, 150, 300];

const mmEnPx = (mm, ppp) => (mm / MM_PAR_POUCE) * ppp;

const { StaticCanvas } = await import('fabric/node');

const chemin = process.argv[2];
if (!chemin || !existsSync(chemin)) {
  console.error('Usage : node essai-resolutions.mjs police.ttf');
  console.error('Une police embarquee est INDISPENSABLE : voir ADR-004 §2.2.');
  process.exit(1);
}
const { registerFont } = await import('canvas');
registerFont(resolve(chemin), { family: 'EssaiCarte' });

const source = JSON.parse(readFileSync('document.json', 'utf8'));

// Le document d'essai est en pixels a 1240x1780. On le ramene en proportions
// de la carte, puis on le redeploie a chaque resolution — c'est ce que fera
// le vrai moteur a partir de millimetres.
const REF_L = 1240, REF_H = 1780;

function aLEchelle(doc, ppp) {
  const l = mmEnPx(LARGEUR_MM, ppp);
  const h = mmEnPx(HAUTEUR_MM, ppp);
  const k = l / REF_L;
  const copie = JSON.parse(JSON.stringify(doc));
  for (const o of copie.objects) {
    for (const champ of ['left', 'top', 'width', 'height', 'radius',
                         'fontSize', 'strokeWidth']) {
      if (typeof o[champ] === 'number') o[champ] *= k;
    }
  }
  return { doc: copie, l, h, k };
}

const resultats = [];

for (const ppp of PPP) {
  const { doc, l, h, k } = aLEchelle(source, ppp);
  const canvas = new StaticCanvas(null, { width: Math.round(l), height: Math.round(h) });
  await canvas.loadFromJSON(doc);
  canvas.renderAll();

  const blocs = canvas.getObjects()
    .filter(o => String(o.type).toLowerCase() === 'textbox')
    .map(o => ({
      lignes: o.textLines ? o.textLines.length : -1,
      // Hauteur ramenee a l'echelle de reference : si le rendu est stable,
      // ce nombre est le meme a toutes les resolutions.
      hauteurNormalisee: +(o.height / k).toFixed(2),
    }));

  resultats.push({ ppp, taille: `${Math.round(l)}x${Math.round(h)}`, blocs });
  console.log(`${ppp} ppp — ${Math.round(l)}x${Math.round(h)} px`);
  blocs.forEach((b, i) =>
    console.log(`   bloc ${i + 1} : ${b.lignes} ligne(s), hauteur normalisee ${b.hauteurNormalisee}`));
}

// --- Verdict ----------------------------------------------------------------

const reference = resultats[0].blocs;
let rupture = false;

for (const r of resultats.slice(1)) {
  r.blocs.forEach((b, i) => {
    if (b.lignes !== reference[i].lignes) {
      rupture = true;
      console.log(`\nRUPTURE — bloc ${i + 1} : ${reference[i].lignes} ligne(s) a ` +
                  `${PPP[0]} ppp, ${b.lignes} a ${r.ppp} ppp.`);
    }
  });
}

console.log('');
if (rupture) {
  console.log('ECHEC : le nombre de lignes change selon la resolution.');
  console.log('L apercu ecran et le fichier d imprimeur donneraient deux cartes');
  console.log('differentes. Il faut mesurer le texte a UNE seule resolution de');
  console.log('reference, puis mettre a l echelle le resultat — au lieu de');
  console.log('remesurer a chaque echelle. Voir ADR-004 §2.3.');
  process.exit(1);
}

const ecarts = resultats.slice(1).flatMap(r =>
  r.blocs.map((b, i) => Math.abs(b.hauteurNormalisee - reference[i].hauteurNormalisee)));
const pire = Math.max(0, ...ecarts);

console.log(`OK : nombre de lignes stable aux ${PPP.length} resolutions.`);
console.log(`Ecart de hauteur normalisee le plus grand : ${pire.toFixed(2)} px.`);
console.log(pire < 1
  ? 'Sous le pixel : la mise en page suit fidelement l echelle.'
  : 'Ecart superieur au pixel : a examiner avant de promettre l identite.');
