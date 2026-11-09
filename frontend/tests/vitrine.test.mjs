// La vitrine (ADR-006, lot 4) : des textes complets dans chaque langue
// prioritaire, et un registre des promesses tenu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TEXTES, textesPour, remplir } from "../src/vitrine/textes.js";
import { PROMESSES, promessesRestantes } from "../src/vitrine/promesses.js";

const racine = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));

test("fr, en et es ont exactement les mêmes clés, toutes remplies", () => {
  const cles = Object.keys(TEXTES.fr).sort();
  for (const langue of ["en", "es"]) {
    assert.deepEqual(Object.keys(TEXTES[langue]).sort(), cles, `clés différentes en ${langue}`);
    for (const [cle, v] of Object.entries(TEXTES[langue])) {
      const vide = Array.isArray(v) ? v.length === 0 : !String(v).trim();
      assert.ok(!vide, `${langue}.${cle} est vide`);
    }
  }
});

test("une langue sans traduction relue affiche l'anglais", () => {
  assert.equal(textesPour("ar"), TEXTES.en);
  assert.equal(textesPour("fr"), TEXTES.fr);
});

test("remplir : les variables connues, les autres laissées visibles", () => {
  assert.equal(remplir("jusqu'à {n} invités", { n: 150 }), "jusqu'à 150 invités");
  assert.equal(remplir("{x}", {}), "{x}");
});

test("chaque promesse livrée cite une preuve qui existe", () => {
  for (const [cle, p] of Object.entries(PROMESSES)) {
    assert.ok(["livree", "a_construire"].includes(p.statut), `${cle} : statut inconnu`);
    if (p.statut === "livree") {
      assert.ok(p.preuve, `${cle} : livrée sans preuve`);
      const fichier = p.preuve.split(/[ ,(]/)[0];
      if (fichier.includes("/")) assert.ok(existsSync(racine(fichier)), `${cle} : preuve introuvable (${fichier})`);
    } else {
      assert.ok(p.lot, `${cle} : à construire sans lot`);
    }
  }
});

test("chaque promesse citée par un texte existe au registre", () => {
  const source = readFileSync(racine("frontend/src/vitrine/textes.js"), "utf8");
  const citees = [...source.matchAll(/promesses? : ([a-z_, ]+)/g)]
    .flatMap((m) => m[1].split(",").map((s) => s.trim()).filter(Boolean));
  assert.ok(citees.length > 0);
  for (const c of citees) assert.ok(c in PROMESSES, `promesse citée inconnue : ${c}`);
});

test("liste de contrôle de la bascule (informatif)", () => {
  const restantes = promessesRestantes();
  // Ce test ne bloque pas le développement ; il affiche ce qui reste à livrer.
  // La bascule (lot 9) exige que cette liste soit vide.
  console.log(`# promesses restant à livrer avant la bascule : ${restantes.length}`);
  assert.ok(Array.isArray(restantes));
});
