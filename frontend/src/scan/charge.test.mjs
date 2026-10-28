// node --test src/scan/charge.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { codeDepuisQr, codeConnu, PREFIXE } from "./charge.js";

const SIG = "PQ4HXCR3CUJ6JU5D";

test("la charge courte rend le code", () => {
  assert.equal(codeDepuisQr(`CV1.a3f91c0d.${SIG}`), "a3f91c0d");
  assert.equal(codeDepuisQr(`CV1.G0002.${SIG}`), "G0002");
});

test("un code importé qui contient des points reste entier", () => {
  // On coupe au DERNIER point : couper au premier rendrait « Table » au lieu
  // de « Table.3.B », un invité qui n'existe pas — refusé à la porte.
  assert.equal(codeDepuisQr(`CV1.Table.3.B.${SIG}`), "Table.3.B");
});

test("l'ancien JSON ouvre toujours la porte", () => {
  // Des cartons de ce format sont déjà dans des boîtes aux lettres.
  const ancien = JSON.stringify({ d: { c: "ABC123", n: "Kabore", p: "Moussa", acc: 2 }, s: "f".repeat(64) });
  assert.equal(codeDepuisQr(ancien), "ABC123");
});

test("un code tapé passe tel quel, espaces retirés", () => {
  assert.equal(codeDepuisQr("  a3f91c0d "), "a3f91c0d");
});

test("une charge courte mal formée n'est jamais prise pour un code", () => {
  // Signature tronquée : on rend le texte entier, qui ne correspond à aucun
  // invité. Rendre « a3f91c0d » ferait entrer hors ligne sur un QR abîmé
  // — ou forgé.
  for (const abime of [`CV1.a3f91c0d.${SIG.slice(0, 10)}`, "CV1.", "CV1..", `CV1.${SIG}`]) {
    assert.equal(codeDepuisQr(abime), abime.trim(), abime);
  }
});

test("le code imprimé en capitales retrouve le code en minuscules", () => {
  // Le défaut de 2026-10-28 : « A3F91C0D » tapé, « a3f91c0d » en liste.
  const liste = new Map([["a3f91c0d", {}], ["G0002", {}]]);
  assert.equal(codeConnu(liste, "A3F91C0D"), "a3f91c0d");
  assert.equal(codeConnu(liste, "g0002"), "G0002");
  assert.equal(codeConnu(liste, "a3f91c0d"), "a3f91c0d");
  assert.equal(codeConnu(liste, "inconnu"), null);
});

test("deux codes qui ne diffèrent que par la casse ne sont jamais départagés au hasard", () => {
  const liste = new Map([["Ab12", {}], ["AB12", {}]]);
  assert.equal(codeConnu(liste, "ab12"), null);
  assert.equal(codeConnu(liste, "AB12"), "AB12", "l'exact reste prioritaire");
});

test("hors ligne, la tolérance de casse s'arrête à l'ASCII, comme en ligne", () => {
  // Sinon le même code accentué serait trouvé hors ligne et refusé en ligne.
  const liste = new Map([["Café-1", {}]]);
  assert.equal(codeConnu(liste, "CAFÉ-1"), null);
  assert.equal(codeConnu(liste, "Café-1"), "Café-1");
});

test("rien en entrée ne fait planter", () => {
  for (const x of [null, undefined, "", "   ", "{", "{\"d\":1}"]) codeDepuisQr(x);
  assert.equal(PREFIXE, "CV1.");
});
