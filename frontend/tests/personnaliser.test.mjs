// La personnalisation du navigateur donne-t-elle EXACTEMENT ce que donne
// Python ? Les vecteurs viennent de la fonction Python réelle — voir
// `backend/vecteurs_personnaliser.py`. Ce test ne les écrit jamais.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { personnaliser, registreDepuisPalette } from "../src/studio/personnaliser.js";

const VECTEURS = JSON.parse(readFileSync(
  new URL("../../backend/tests/vecteurs_personnaliser.json", import.meta.url), "utf8"));

for (const cas of VECTEURS.cas) {
  test(cas.raison, () => {
    const avant = JSON.stringify(cas.document);
    const obtenu = personnaliser(cas.document, "recto", cas.valeurs, cas.langue,
                                 VECTEURS.registre);
    assert.deepEqual(obtenu, cas.attendu);
    // Le document de l'éditeur est partagé avec la pile d'annulation : une
    // personnalisation en place la contaminerait.
    assert.equal(JSON.stringify(cas.document), avant, "document reçu modifié");
  });
}

test("le registre tiré de la palette a la forme des vecteurs", () => {
  // La palette publie une LISTE de polices ; les vecteurs, un dictionnaire.
  // Sans ce test, la conversion pourrait perdre `scripts` sans que les
  // vecteurs (qui ne passent pas par elle) le voient.
  const palette = {
    polices: Object.entries(VECTEURS.registre.polices).map(([jeton, p]) => ({
      jeton, famille: "X", style: "normal", url: "/u", ...p })),
    replis: VECTEURS.registre.replis,
    limites: { corps_pt_min: VECTEURS.registre.corps_pt_min },
  };
  assert.deepEqual(registreDepuisPalette(palette), VECTEURS.registre);
});
