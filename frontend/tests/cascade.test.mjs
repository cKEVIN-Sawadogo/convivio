// LA CASCADE : une remise à zéro générale ne doit jamais battre une classe
// (2026-12-02). `.cv-page p { margin: 0 }` (spécificité 0,1,1) écrasait
// `.pg-phrase { margin: 0 auto 20px }` (0,1,0) : la phrase des mariés n'était
// plus centrée sur aucune invitation. Une remise à zéro qui vise des BALISES
// (h1, p, ul…) doit être enveloppée dans :where(), qui lui retire tout poids.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const UI = new URL("../src/ui/", import.meta.url);
const BALISES = /(^|[\s>+~(,])(h[1-6]|p|ul|ol|li|figure|blockquote|dl|dd)(?=$|[\s>+~:.,)\[])/;

// Les règles « sélecteurs { déclarations } » d'une feuille, commentaires ôtés.
function regles(css) {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}@]+)\{([^{}]*)\}/g)]
    .map((m) => ({ selecteurs: m[1].split(",").map((s) => s.trim()).filter(Boolean), decl: m[2] }));
}
// Ce qui reste du sélecteur une fois ôté le contenu des :where(…).
const horsWhere = (sel) => sel.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, "");

test("aucune remise à zéro des marges sur des balises ne pèse plus qu'une classe (feuilles générales ui/)", () => {
  const fautes = [];
  for (const f of readdirSync(UI).filter((f) => f.endsWith(".css"))) {
    for (const { selecteurs, decl } of regles(readFileSync(new URL(f, UI), "utf8"))) {
      if (!/(^|;)\s*margin(-[a-z-]+)?\s*:/.test(decl)) continue;
      for (const sel of selecteurs) {
        const reste = horsWhere(sel);
        // Une balise visée hors :where, ET un préfixe qui lui ajoute du poids.
        if (BALISES.test(reste) && /[.#\[]|:(?!where)/.test(reste)) fautes.push(`${f} : ${sel}`);
      }
    }
  }
  assert.deepEqual(fautes, [], "envelopper la remise à zéro dans :where()");
});

test("une feuille chargée par main.jsx remet à zéro la marge de <body> (sinon : cadre blanc de 8 px)", () => {
  // Le navigateur donne 8 px de marge à <body>. Le CssBaseline de MUI la
  // retirait ; parti le 2026-11-24, un cadre blanc entourait toutes les pages
  // (2026-12-03). La règle doit vivre dans une feuille que main.jsx importe.
  const main = readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
  const feuilles = [...main.matchAll(/import\s+"\.\/(ui\/[^"]+\.css)"/g)].map((m) => m[1]);
  assert.ok(feuilles.length > 0, "main.jsx n'importe plus de feuille de ui/");
  const trouve = feuilles.some((f) => regles(readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8"))
    .some(({ selecteurs, decl }) => selecteurs.includes("body") && /(^|;)\s*margin\s*:\s*0(px)?\s*(;|$)/.test(decl.trim())));
  assert.ok(trouve, `aucune de ${feuilles.join(", ")} ne pose « body { margin: 0 } »`);
});

test("le bandeau de la démonstration, rendu hors de .cv-page, porte lui-même la police du texte", () => {
  // Sans elle, sa petite ligne tombait dans la police par défaut du navigateur
  // (2026-12-02). Le bandeau est un frère de l'espace invité, pas un enfant.
  const demo = readFileSync(new URL("../src/invite/Demo.jsx", import.meta.url), "utf8");
  assert.match(demo, /<aside className="iv-demo"/);
  const css = readFileSync(new URL("../src/invite/invite.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.iv-demo\s*\{[^}]*font-family:\s*var\(--police-texte\)/);
});

test("un <button> qui porte « cr-lien » quitte l'habit du navigateur (2026-12-02)", () => {
  // « Rejouer l'ouverture » s'affichait gris et carré : la classe, pensée pour
  // des <a>, ne retirait ni le fond ni le cadre d'un bouton.
  const css = readFileSync(new URL("../src/orga/creation/creation.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const regle = css.match(/\.cv-page button\.cr-lien\s*\{([^}]*)\}/);
  assert.ok(regle, "une règle pour button.cr-lien");
  for (const d of [/background:\s*none/, /border:\s*0/, /color:\s*var\(--lien\)/, /cursor:\s*pointer/]) assert.match(regle[1], d);
  const jsx = readFileSync(new URL("../src/orga/creation/EtapeCarte.jsx", import.meta.url), "utf8");
  assert.match(jsx, /<button type="button" className="cr-lien"[^\n]*\{t\("pc\.rejouer"\)\}<\/button>/, "« Rejouer l'ouverture » porte bien la classe");
});

test("la phrase des mariés garde son centrage, et la remise à zéro existe encore", () => {
  const page = readFileSync(new URL("../src/invite/page.css", import.meta.url), "utf8");
  assert.match(page, /\.pg-phrase\s*\{[^}]*margin:\s*0 auto/, "la phrase se centre par margin auto");
  const ui = readFileSync(new URL("convivio.css", UI), "utf8");
  assert.match(ui, /:where\(\.cv-page\)\s*:where\(h1, h2, h3, p\)\s*\{\s*margin:\s*0;\s*\}/, "la remise à zéro reste, sans poids");
});
