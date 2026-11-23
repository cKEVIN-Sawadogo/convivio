// Les polices servies par Convivio (src/ui/polices.css) sont TOUTES annoncées
// dans index.html (vitesse, 2026-11-23). Une police oubliée ne part qu'au
// premier affichage, et la page se recompose à son arrivée : l'italique des
// titres, non annoncé, faisait sauter « Comment ça marche » de 49 px.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/ui/polices.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("chaque police servie existe et est annoncée (preload) dans la page", () => {
  const fichiers = [...css.matchAll(/url\("(\/polices\/[^"]+\.woff2)"\)/g)].map((m) => m[1]);
  assert.ok(fichiers.length >= 3);
  for (const f of fichiers) {
    assert.ok(existsSync(new URL(`../public${f}`, import.meta.url)), `${f} absent de public/`);
    assert.match(html, new RegExp(`<link rel="preload" href="${f.replace(/[.]/g, "\.")}" as="font" type="font/woff2" crossorigin`), `${f} non annoncée`);
  }
});

test("plus de feuille Google bloquante dans la page ; l'arabe et le chinois à la demande seulement", () => {
  assert.doesNotMatch(html, /fonts\.googleapis\.com\/css2/);
  assert.doesNotMatch(html, /Noto\+Sans\+SC|Noto\+Naskh/);
});
