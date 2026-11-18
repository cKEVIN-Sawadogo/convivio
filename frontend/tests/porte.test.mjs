// La règle de la porte hors ligne donne-t-elle EXACTEMENT ce que donne
// Python ? Les vecteurs viennent des fonctions Python réelles — voir
// `backend/vecteurs_porte.py`. Ce test ne les écrit jamais.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleEntree, decider, momentCourant, momentsDeLInvite } from "../src/scan/porte.js";

const V = JSON.parse(readFileSync(new URL("../../backend/tests/vecteurs_porte.json", import.meta.url), "utf8"));

for (const c of V.decider) test(`décider — ${c.raison}`, () => assert.deepEqual(decider(...c.entree), c.attendu));
for (const c of V.moments_invite) test(`moments de l'invité — ${c.raison}`, () => assert.deepEqual(momentsDeLInvite(...c.entree), c.attendu));
for (const c of V.moment_courant) test(`moment courant — ${c.raison}`, () => assert.equal(momentCourant(...c.entree), c.attendu));

test("les vecteurs ne sont pas vides", () => {
  assert.ok(V.decider.length >= 10 && V.moments_invite.length >= 5 && V.moment_courant.length >= 5);
});

test("la clé d'entrée d'une fête sans moment reste le code seul", () => {
  // Les entrées gardées sur le téléphone avant l'ADR-009 sont rangées par code.
  assert.equal(cleEntree("A1", ""), "A1");
  assert.equal(cleEntree("A1", "diner"), "A1|diner");
});
