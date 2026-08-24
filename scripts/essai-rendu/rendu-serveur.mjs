/**
 * Rendu serveur du document d'essai (ADR-004, étape 1).
 *
 *   node rendu-serveur.mjs            → police système (repli)
 *   node rendu-serveur.mjs police.ttf → police embarquée
 *
 * Produit `serveur.png`. Le pendant navigateur est `page.html`.
 * Les deux images doivent être identiques : c'est tout l'enjeu.
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const LARGEUR = 1240;
const HAUTEUR = 1780;

const fabric = await import('fabric/node');
const { StaticCanvas } = fabric;

if (!StaticCanvas) {
  console.error('ECHEC : `StaticCanvas` absent de fabric/node.');
  console.error('Exports disponibles :', Object.keys(fabric).join(', '));
  process.exit(1);
}

// --- Police -----------------------------------------------------------------
// Le pari le plus fragile de l'essai. `serif` ne désigne pas le même fichier
// côté Node et côté navigateur : largeurs différentes, donc retours à la ligne
// différents, donc deux cartes différentes. On enregistre donc une police
// nommée, et le navigateur doit charger EXACTEMENT le même fichier.
const chemin = process.argv[2];
let policeEmbarquee = false;

if (chemin) {
  if (!existsSync(chemin)) {
    console.error(`ECHEC : police introuvable : ${resolve(chemin)}`);
    process.exit(1);
  }
  const { registerFont } = await import('canvas');
  registerFont(resolve(chemin), { family: 'EssaiCarte' });
  policeEmbarquee = true;
  console.log(`police embarquee : ${resolve(chemin)}`);
} else {
  console.log('police systeme (repli) — resultat NON concluant, voir README');
}

// --- Rendu ------------------------------------------------------------------

const doc = JSON.parse(readFileSync('document.json', 'utf8'));

if (!policeEmbarquee) {
  // Sans police enregistrée, `EssaiCarte` n'existe pas : on retombe sur serif
  // pour que l'essai produise quand même une image comparable.
  for (const o of doc.objects) {
    if (o.fontFamily === 'EssaiCarte') o.fontFamily = 'serif';
  }
}

const canvas = new StaticCanvas(null, { width: LARGEUR, height: HAUTEUR });
await canvas.loadFromJSON(doc);
canvas.renderAll();

// L'API de sortie a bougé entre les versions : on essaie les voies connues
// plutôt que de supposer laquelle est la bonne.
let buffer = null;
if (typeof canvas.getNodeCanvas === 'function') {
  buffer = canvas.getNodeCanvas().toBuffer('image/png');
} else if (typeof canvas.toBuffer === 'function') {
  buffer = canvas.toBuffer();
} else {
  const el = canvas.toCanvasElement();
  buffer = el.toBuffer ? el.toBuffer('image/png') : null;
}

if (!buffer) {
  console.error('ECHEC : aucune voie de sortie PNG trouvee sur le canvas.');
  console.error('Methodes :', Object.getOwnPropertyNames(Object.getPrototypeOf(canvas)).join(', '));
  process.exit(1);
}

writeFileSync('serveur.png', buffer);
console.log(`serveur.png ecrit — ${LARGEUR}x${HAUTEUR}, ${buffer.length} octets`);

// Les mesures de texte sont ce qui diverge en premier. On les imprime pour
// pouvoir comparer des NOMBRES et pas seulement des images : si les largeurs
// diffèrent, inutile d'aller chercher plus loin, c'est la police.
console.log('\nmesures de texte (serveur) :');
for (const o of canvas.getObjects()) {
  if (o.type === 'Textbox' || o.type === 'textbox') {
    const lignes = o.textLines ? o.textLines.length : '?';
    console.log(`  corps ${o.fontSize} | largeur ${Math.round(o.width)} | ` +
                `hauteur ${Math.round(o.height)} | ${lignes} ligne(s)`);
  }
}
