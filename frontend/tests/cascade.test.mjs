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

test("le bandeau de la démonstration, rendu hors de .cv-page, porte lui-même la police du texte", () => {
  // Sans elle, sa petite ligne tombait dans la police par défaut du navigateur
  // (2026-12-02). Le bandeau est un frère de l'espace invité, pas un enfant.
  const demo = readFileSync(new URL("../src/invite/Demo.jsx", import.meta.url), "utf8");
  assert.match(demo, /<aside className="iv-demo"/);
  const css = readFileSync(new URL("../src/invite/invite.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.iv-demo\s*\{[^}]*font-family:\s*var\(--police-texte\)/);
});

test("la phrase des mariés garde son centrage, et la remise à zéro existe encore", () => {
  const page = readFileSync(new URL("../src/invite/page.css", import.meta.url), "utf8");
  assert.match(page, /\.pg-phrase\s*\{[^}]*margin:\s*0 auto/, "la phrase se centre par margin auto");
  const ui = readFileSync(new URL("convivio.css", UI), "utf8");
  assert.match(ui, /:where\(\.cv-page\)\s*:where\(h1, h2, h3, p\)\s*\{\s*margin:\s*0;\s*\}/, "la remise à zéro reste, sans poids");
});
