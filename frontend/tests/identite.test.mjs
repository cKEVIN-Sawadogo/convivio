// L'identité Convivio (ADR-006 §6) : contrastes mesurés, et aucune copie qui
// dérive de la source unique (src/identite/jetons.json).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { JETONS, jeton, contraste, MONOGRAMME } from "../src/identite/index.js";

const racine = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const lire = (p) => readFileSync(racine(p), "utf8").toLowerCase();

test("contraste : les valeurs de référence WCAG", () => {
  assert.equal(contraste("#000000", "#ffffff").toFixed(1), "21.0");
  assert.equal(contraste("#ffffff", "#ffffff").toFixed(1), "1.0");
  assert.equal(contraste("#777777", "#ffffff").toFixed(2), "4.48", "le gris célèbre, juste sous AA");
});

test("chaque couple texte/fond déclaré atteint son contraste minimal", () => {
  const echecs = JETONS.contrastes_exiges
    .map(([texte, fond, min]) => [texte, fond, min, contraste(jeton(texte), jeton(fond))])
    .filter(([, , min, r]) => r < min)
    .map(([t, f, min, r]) => `${t} sur ${f} : ${r.toFixed(2)} (exigé ${min})`);
  assert.deepEqual(echecs, []);
});

test("le champagne n'est jamais déclaré comme texte sur fond de jour", () => {
  // 1,5 : 1 sur l'ivoire. C'est l'or profond qui le remplace le jour.
  assert.ok(contraste(jeton("nuit.champagne"), jeton("jour.fond")) < 3);
  const fautif = JETONS.contrastes_exiges.find(([t, f]) => t === "nuit.champagne" && f.startsWith("jour."));
  assert.equal(fautif, undefined);
});

test("la console reprend les couleurs de la marque", () => {
  const css = lire("frontend/src/console/console.css");
  for (const cle of ["fond", "champagne", "champagne_clair", "rose", "prune"]) {
    assert.ok(css.includes(JETONS.nuit[cle]), `console.css : nuit.${cle} ${JETONS.nuit[cle]} absent`);
  }
});

test("la page d'attente reprend les couleurs, les polices et le monogramme", () => {
  const page = lire("maintenance/index.html");
  for (const v of [JETONS.nuit.fond, JETONS.nuit.champagne, JETONS.nuit.texte]) {
    assert.ok(page.includes(v), `maintenance/index.html : ${v} absent`);
  }
  assert.ok(page.includes("cormorant+garamond") && page.includes("outfit"), "polices de la marque absentes");
  assert.ok(!page.includes("playfair"), "l'ancienne police est encore là");
  assert.ok(page.includes(MONOGRAMME.arc.toLowerCase()), "le monogramme n'y est pas");
});

test("le favicon de l'application est le monogramme", () => {
  const html = lire("frontend/index.html");
  // Le favicon est un SVG encodé dans l'URL : on cherche le tracé encodé.
  const icone = html.match(/<link rel="icon" href="([^"]+)"/);
  assert.ok(icone, "aucun favicon déclaré");
  assert.ok(decodeURIComponent(icone[1]).includes(MONOGRAMME.arc.toLowerCase()), "favicon : monogramme absent");
  assert.ok(!html.includes("playfair"), "index.html charge encore l'ancienne police");
});

test("les jetons de la refonte reprennent les couleurs de la marque et des univers", () => {
  // Jusqu'au retrait 2 (2026-11-12) : l'ancien vitrine/accueil.css. La refonte
  // n'écrit ses couleurs qu'une fois, dans ui/jetons.css. Le texte doux de
  // nuit y est celui des maquettes (creme-douce), pas l'ancien gris rosé.
  const css = lire("frontend/src/ui/jetons.css");
  for (const cle of ["fond", "fond_2", "texte", "champagne", "champagne_clair"]) {
    assert.ok(css.includes(JETONS.nuit[cle]), `jetons.css : nuit.${cle} absent`);
  }
  for (const [u, v] of Object.entries(JETONS.univers)) {
    assert.ok(css.includes(v), `jetons.css : univers ${u} absent`);
  }
});
