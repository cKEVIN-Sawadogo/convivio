// Le navigateur juge-t-il le QR recouvert EXACTEMENT comme le serveur ?
// Vecteurs produits par `carte_document.couvre` réel : `backend/vecteurs_couvre.py`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { couvre, couvreLeQr } from "../src/studio/couvre.js";

const V = JSON.parse(readFileSync(
  new URL("../../backend/tests/vecteurs_couvre.json", import.meta.url), "utf8"));

for (const cas of V.cas) {
  test(cas.raison, () => {
    assert.equal(couvre(cas.objet, V.zone, V.zones_libres, V.epaisseur_mm_min), cas.couvre);
  });
}

test("les vecteurs exercent les deux réponses", () => {
  // Un fichier où tout vaut `true` passerait contre l'ancien test de boîtes.
  const r = new Set(V.cas.map((c) => c.couvre));
  assert.deepEqual([...r].sort(), [false, true]);
  assert.ok(V.cas.some((c) => !c.couvre && c.objet.t === "ornement"));
  assert.ok(V.cas.some((c) => !c.couvre && c.objet.t === "forme"));
});

test("le prédicat lié à la palette lit les zones libres et l'épaisseur publiées", () => {
  const palette = {
    ornements_moteur: Object.fromEntries(Object.entries(V.zones_libres)
      .map(([id, z]) => [id, { svg: "<svg/>", zone_libre: z }])),
    limites: { epaisseur_mm_min: V.epaisseur_mm_min },
  };
  const p = couvreLeQr(V.zone, palette);
  for (const cas of V.cas) assert.equal(p(cas.objet), cas.couvre, cas.raison);
  assert.equal(couvreLeQr(null, palette)({}), false);
});
