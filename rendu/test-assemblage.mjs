// L'ASSEMBLAGE DE SCÈNE — partagé entre le serveur et le navigateur (ADR-005).
//
//   node --test test-assemblage.mjs
//
// Ce test ne charge PAS fabric : il lui substitue des classes factices qui
// enregistrent ce qu'on leur fait. Ce qu'on vérifie ici n'est pas le dessin
// (c'est le travail de fabric, et de la comparaison navigateur / serveur),
// c'est l'ENCHAÎNEMENT — l'ordre des calques, le sort des ornements et des
// emplacements vides, l'ajustement des images. C'est précisément la partie
// qui ne vivait que dans `serveur.mjs` et qu'un second assemblage aurait fait
// diverger. Il tourne donc partout, y compris là où Cairo n'est pas installé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { versFabric, peuplerScene, ConversionImpossible } from './document-vers-fabric.mjs';

class Objet { constructor(p = {}) { Object.assign(this, p); } set(p) { Object.assign(this, p); return this; } }
class FabricImage extends Objet {}
class Group extends Objet { constructor(objets, p) { super(p); this.genre = 'emplacement'; this._objects = objets; } }
class Line extends Objet { constructor(points, p) { super(p); } }
class Rect extends Objet {}
const util = {
  enlivenObjects: async (decl) => decl.map((d) => (d.type === 'Image'
    ? new FabricImage({ ...d, width: 200, height: 100 }) : new Objet({ ...d }))),
  groupSVGElements: (objets) => new Objet({ genre: 'ornement', _objects: objets, width: 100, height: 50 }),
};
const loadSVGFromString = async () => ({ objects: [new Objet({ stroke: '#000', fill: 'none' })], options: {} });
const OUTILS = { FabricImage, Group, Line, Rect, util, loadSVGFromString };

const canevas = () => ({ objets: [], add(o) { this.objets.push(o); }, backgroundColor: null });

// Un document sans texte : les textes demandent de vraies métriques de police,
// donc fabric — ils sont couverts par la comparaison navigateur / serveur.
const DOC = {
  v: 1, format: { largeur: 105, hauteur: 148, fond_perdu: 3, marge: 6 },
  fond: { couleur: '#FBF7F0' },
  faces: { recto: { objets: [
    { t: 'forme', forme: 'rect', x: 0, y: 0, largeur: 105, hauteur: 40, remplissage: '#2B2118', trait: null },
    { t: 'image', cle: 'ev/carte/photo.jpg', x: 10, y: 45, largeur: 85, hauteur: 40,
      cadrage: 'couvrir', zoom: 1, decalage_x: 50, decalage_y: 50, opacite: 1 },
    { t: 'ornement', id: 'cadre_coins', couleur: '#B08D57', x: 6, y: 6, largeur: 93, hauteur: 136 },
    { t: 'image', cle: '', x: 10, y: 90, largeur: 40, hauteur: 20,
      cadrage: 'couvrir', zoom: 1, decalage_x: 50, decalage_y: 50, opacite: 1 },
  ] } },
  acces: { face: 'recto', ancrage: 'centre', x: 52.5, y: 121.5, taille: 21 },
};
const IMAGES = { 'ev/carte/photo.jpg': 'data:image/jpeg;base64,AAAA' };
// Dans le dépôt, `ornements/` est un cran au-dessus ; dans l'image, à côté.
// Même recherche que `serveur.mjs`, pour que le test tourne aux deux endroits.
const SVG = ['./ornements/cadre_coins.svg', '../ornements/cadre_coins.svg']
  .map((c) => new URL(c, import.meta.url)).find((u) => existsSync(u));
const ORNEMENTS = { cadre_coins: readFileSync(SVG, 'utf8') };
const METAS = { cadre_coins: { mise_a_l_echelle: 'remplir' } };

async function assembler() {
  const { scene } = versFabric(DOC, 'recto', 150, IMAGES, {}, false, ORNEMENTS);
  const c = canevas();
  const ajustements = await peuplerScene(c, scene, OUTILS, METAS);
  return { scene, c, ajustements };
}

test("l'ordre des calques du document est l'ordre du canevas", async () => {
  // Un cadre posé sous une photo n'est pas un cadre posé dessus. Les
  // ornements et les emplacements vides passent par un autre chemin que les
  // objets déclaratifs ; ils doivent pourtant garder leur PLACE.
  const { c } = await assembler();
  assert.deepEqual(c.objets.map((o) => o.genre || o.type),
                   ['Rect', 'Image', 'ornement', 'emplacement']);
});

test("le fond de la carte est posé", async () => {
  const { scene, c } = await assembler();
  assert.equal(c.backgroundColor, scene.background);
});

test("une photo est cadrée selon sa boîte, et ses consignes ne fuient pas vers fabric", async () => {
  const { c } = await assembler();
  const photo = c.objets[1];
  assert.ok(photo instanceof FabricImage);
  assert.ok(photo.scaleX > 0 && photo.scaleX === photo.scaleY, 'ajusterImage non appliqué');
  assert.equal(photo._boite, undefined, '_boite aurait été transmise à fabric');
});

test("un ornement « remplir » épouse sa boîte (échelles X et Y distinctes)", async () => {
  // Letterboxé, un cadre laisse des marges inégales visibles ; étiré, il
  // épouse la carte. La consigne vient du registre des ornements.
  const { c } = await assembler();
  const orn = c.objets[2];
  assert.notEqual(orn.scaleX, orn.scaleY);
});

test("l'emplacement vide est dessiné, pas sauté", async () => {
  const { c } = await assembler();
  assert.equal(c.objets[3].genre, 'emplacement');
});

test("sans les classes fabric, on le dit au lieu de planter plus loin", async () => {
  const { scene } = versFabric(DOC, 'recto', 150, IMAGES, {}, false, ORNEMENTS);
  await assert.rejects(peuplerScene(canevas(), scene, {}, METAS), ConversionImpossible);
});

test("l'assemblage n'existe qu'à UN endroit", async () => {
  // Le garde-fou structurel de l'ADR-005 §2.2. `enlivenObjects` est le cœur
  // de l'assemblage : s'il réapparaît dans le serveur (ou demain dans le
  // navigateur), c'est qu'un second assemblage est en train de naître.
  const serveur = readFileSync(new URL('./serveur.mjs', import.meta.url), 'utf8');
  assert.ok(!serveur.includes('enlivenObjects'), 'le serveur réassemble lui-même');
  assert.ok(serveur.includes('peuplerScene('), "le serveur n'appelle plus l'assemblage partagé");
});
