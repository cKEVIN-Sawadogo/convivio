// Écrire directement sur la carte (ADR-005, P1·a) — les règles pures.
//
// La zone d'écriture est un <textarea> posé sur la boîte du texte. Elle ne
// dessine pas la carte : le moteur le fait. Mais elle doit DIRE LA MÊME CHOSE
// que lui — police, corps, interligne, interlettrage, alignement, sens —
// sinon le texte saute au moment où l'on quitte la boîte. Le garde-fou
// central compare donc `styleEcriture` à ce que `versFabric`, le VRAI module
// partagé, produit pour le même objet.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { versFabric } from "../../rendu/document-vers-fabric.mjs";
import {
  styleEcriture, masquerPourEcriture, toucheEcriture, FACTEUR_LIGNE_FABRIC,
  FRACTION_BASE_FABRIC, decalageBase, metriquesPolice,
} from "../src/studio/ecriture.js";

const ICI = path.dirname(fileURLToPath(import.meta.url));

const POLICES = [
  { jeton: "cormorant", famille: "Cormorant Garamond", graisse: "normal", style: "normal", scripts: ["latin"] },
  { jeton: "cormorant_gras", famille: "Cormorant Garamond", graisse: "bold", style: "italic", scripts: ["latin"] },
  { jeton: "amiri", famille: "Amiri", graisse: "normal", style: "normal", scripts: ["arabe"] },
];
const PALETTE = { polices: POLICES, replis: { ar: { titre: "amiri", texte: "amiri" } } };

const texte = (plus = {}) => ({
  t: "texte", contenu: "Awa & Ibrahim", police: "cormorant", corps: 18, couleur: "#2B2118",
  x: 10, y: 20, largeur: 60, hauteur: 12, interligne: 1.35, interlettre: 0.8,
  align: "gauche", ajustement: "retrecir", depend_de: [], ...plus,
});
const DOC = (objets) => ({
  v: 1, format: { largeur: 105, hauteur: 148, fond_perdu: 3, marge: 6 },
  fond: { couleur: "#fff" }, acces: { face: "recto" },
  faces: { recto: { objets }, verso: { objets: [] } },
});

// Ce que le moteur ferait du même objet, à la même échelle.
function specMoteur(o, ppp, rtl) {
  const polices = Object.fromEntries(POLICES.map((p) => [p.jeton, p]));
  return versFabric(DOC([o]), "recto", ppp, {}, polices, rtl).scene.objects[0];
}

test("le facteur d'interligne est CELUI de fabric 7.4.0, lu dans la bibliothèque", () => {
  // fabric multiplie chaque ligne par `_fontSizeMult`. Si une montée de
  // version le changeait, la zone d'écriture garderait l'ancien et chaque
  // ligne glisserait — ce test le lit à la source.
  const src = fs.readFileSync(path.join(ICI, "../node_modules/fabric/dist/index.mjs"), "utf-8");
  const m = src.match(/_fontSizeMult:\s*([\d.]+)/);
  assert.ok(m, "_fontSizeMult introuvable dans fabric");
  assert.equal(FACTEUR_LIGNE_FABRIC, Number(m[1]));
  const f = src.match(/_fontSizeFraction:\s*([\d.]+)/);
  assert.ok(f, "_fontSizeFraction introuvable dans fabric");
  assert.equal(FRACTION_BASE_FABRIC, Number(f[1]));
});

test("le décalage pose la ligne de base de la zone sur celle de fabric", () => {
  // Constaté dans Chromium le 2026-11-05 : sans lui, la zone écrivait
  // quelques pixels trop bas, d'un écart constant. L'identité vérifiée :
  // base CSS (demi-interlignage) + décalage = base fabric.
  for (const [corps, interligne, asc, desc] of [[21.3, 1.35, 0.92, 0.29], [40, 1.2, 1.05, 0.45], [12, 2.5, 0.8, 0.2]]) {
    const lh = interligne * FACTEUR_LIGNE_FABRIC;
    const d = decalageBase(corps, lh, { ascendante: asc, descendante: desc });
    const baseCss = (corps * lh - (asc + desc) * corps) / 2 + asc * corps;
    const baseFabric = corps * FACTEUR_LIGNE_FABRIC * (1 - FRACTION_BASE_FABRIC);
    assert.ok(Math.abs(baseCss + d - baseFabric) < 1e-9, `${corps}/${interligne}`);
  }
  const s = styleEcriture(texte(), { palette: PALETTE, pxParMm: 4, metriques: { ascendante: 0.9, descendante: 0.3 } });
  assert.notEqual(s.decalage, 0);
  assert.equal(styleEcriture(texte(), { palette: PALETTE, pxParMm: 4 }).decalage, 0, "sans métriques, pas de correction");
});

test("les métriques : rien sans OffscreenCanvas ; une police pas encore chargée n'est pas retenue", () => {
  const s = { fontFamily: '"Test", serif', fontWeight: "normal", fontStyle: "normal" };
  assert.equal(metriquesPolice(s, {}), null);
  let chargee = false;
  let mesures = 0;
  const env = {
    OffscreenCanvas: class { getContext() { return { set font(v) {}, measureText() {
      mesures += 1; return { fontBoundingBoxAscent: chargee ? 90 : 70, fontBoundingBoxDescent: 30 }; } }; } },
    document: { fonts: { check: () => chargee } },
  };
  assert.deepEqual(metriquesPolice(s, env), { ascendante: 0.7, descendante: 0.3 });
  chargee = true;
  // La remplaçante n'a pas été mise en cache : la vraie police est mesurée.
  assert.deepEqual(metriquesPolice(s, env), { ascendante: 0.9, descendante: 0.3 });
  metriquesPolice(s, env);
  assert.equal(mesures, 2, "une police chargée se mesure une fois");
});

for (const [nom, o, rtl] of [
  ["gauche, interlettré", texte(), false],
  ["centré par défaut, gras italique", texte({ align: undefined, police: "cormorant_gras", interlettre: undefined, interligne: undefined }), false],
  ["droite, sens arabe", texte({ align: "droite", police: "amiri", contenu: "أهلا" }), true],
  ["corps minuscule, interlettrage négatif", texte({ corps: 6.5, interlettre: -0.4 }), false],
]) {
  test(`la zone d'écriture dit ce que dit le moteur : ${nom}`, () => {
    const ppp = 150;
    const pxParMm = ppp / 25.4;          // la même échelle des deux côtés
    const spec = specMoteur(o, ppp, rtl);
    const s = styleEcriture(o, { palette: PALETTE, langue: rtl ? "ar" : "fr", rtl, pxParMm });
    assert.ok(s.fontFamily.startsWith(`"${spec.fontFamily}"`), `${s.fontFamily} ≠ ${spec.fontFamily}`);
    assert.equal(s.fontWeight, spec.fontWeight);
    assert.equal(s.fontStyle, spec.fontStyle);
    assert.ok(Math.abs(s.fontSize - spec.fontSize) < 1e-9, `corps ${s.fontSize} ≠ ${spec.fontSize}`);
    assert.equal(s.textAlign, spec.textAlign);
    assert.equal(s.direction, spec.direction);
    assert.equal(s.color, spec.fill);
    // fabric : charSpacing en millièmes d'em → CSS : des pixels.
    assert.ok(Math.abs(s.letterSpacing - spec.charSpacing / 1000 * spec.fontSize) < 1e-9, "interlettrage");
    assert.ok(Math.abs(s.lineHeight - spec.lineHeight * FACTEUR_LIGNE_FABRIC) < 1e-9, "interligne");
    // L'espacement que CSS ajoute en fin de ligne, et que fabric n'ajoute pas.
    assert.ok(Math.abs(s.finDeLigne - s.letterSpacing) < 1e-9, "fin de ligne");
  });
}

test("la police de la zone est celle que la LANGUE impose, pas celle déclarée", () => {
  // Carte arabe, texte déclaré en Cormorant (sans glyphes arabes) : la
  // personnalisation passe au repli, le moteur dessine en Amiri. Écrire en
  // Cormorant montrerait des carrés vides — ou la fonte de secours du
  // navigateur, qui n'a pas la chasse d'Amiri.
  const s = styleEcriture(texte(), { palette: PALETTE, langue: "ar", rtl: true, pxParMm: 4 });
  assert.ok(s.fontFamily.startsWith('"Amiri"'), s.fontFamily);
  assert.equal(s.direction, "rtl");
});

test("sans moteur local, la zone se donne un fond : sinon on écrirait par-dessus l'ancien texte", () => {
  const o = texte();
  assert.equal(styleEcriture(o, { palette: PALETTE, langue: "fr", pxParMm: 4 }).background, "transparent");
  const opaque = styleEcriture(o, { palette: PALETTE, langue: "fr", pxParMm: 4, fond: "#FAF7F2" });
  assert.equal(opaque.background, "#FAF7F2");
});

test("masquer le texte qu'on écrit : seul lui, le document d'entrée intact", () => {
  const doc = DOC([texte({ contenu: "A" }), texte({ contenu: "B" })]);
  const gele = JSON.stringify(doc);
  const m = masquerPourEcriture(doc, "recto", 1);
  assert.equal(JSON.stringify(doc), gele, "l'entrée a été modifiée en place");
  assert.equal(m.faces.recto.objets[0].contenu, "A");
  assert.equal(m.faces.recto.objets[1].contenu, "");
  assert.equal(m.faces.recto.objets.length, 2, "la pile garde ses indices");
});

test("masquer : rien à masquer → le MÊME document (pas de rendu pour rien)", () => {
  const doc = DOC([texte(), { t: "forme", forme: "rect", x: 0, y: 0, largeur: 5, hauteur: 5 }]);
  assert.equal(masquerPourEcriture(doc, "recto", null), doc);
  assert.equal(masquerPourEcriture(doc, "recto", 1), doc, "une forme ne s'écrit pas");
  assert.equal(masquerPourEcriture(doc, "recto", 9), doc);
  assert.equal(masquerPourEcriture(doc, "verso", 0), doc);
});

test("les touches de la zone : Échap abandonne, Ctrl/Cmd+Entrée valide, Entrée va à la ligne", () => {
  const k = (key, plus = {}) => ({ key, ctrlKey: false, metaKey: false, isComposing: false, ...plus });
  assert.equal(toucheEcriture(k("Escape")), "abandonner");
  assert.equal(toucheEcriture(k("Enter", { ctrlKey: true })), "valider");
  assert.equal(toucheEcriture(k("Enter", { metaKey: true })), "valider");
  assert.equal(toucheEcriture(k("Enter")), null);
  assert.equal(toucheEcriture(k("a")), null);
});

test("pendant une composition (pinyin, clavier arabe), Échap et Entrée appartiennent à la saisie", () => {
  // En chinois, Échap annule la composition en cours, Entrée la valide. Les
  // intercepter jetterait la frappe entière — dans une des six langues.
  const k = (key, plus = {}) => ({ key, ctrlKey: false, metaKey: false, isComposing: true, ...plus });
  assert.equal(toucheEcriture(k("Escape")), null);
  assert.equal(toucheEcriture(k("Enter", { ctrlKey: true })), null);
  // Certains navigateurs signalent la composition par keyCode 229 seulement.
  assert.equal(toucheEcriture({ key: "Escape", keyCode: 229 }), null);
});
