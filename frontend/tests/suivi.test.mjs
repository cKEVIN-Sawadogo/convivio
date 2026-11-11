// Le suivi de l'organisateur (refonte, phase 5) : la logique pure.
import { test } from "node:test";
import assert from "node:assert/strict";
import { convives, numero } from "../src/orga/fete/plan.js";

test("une ligne par place, prénoms et menus des accompagnants, allergie du foyer une fois", () => {
  const l = convives({ id: "a", prenom: "Mariam", nom: "Koné", places: 3, accompagnants: ["Ibrahim"], menus: ["Yassa", "Risotto"], allergies: "arachides" });
  assert.deepEqual(l.map((x) => x.nom), ["Mariam Koné", "Ibrahim", "+ 2"]);
  assert.deepEqual(l.map((x) => x.menu), ["Yassa", "Risotto", ""]);
  assert.deepEqual(l.map((x) => x.allergies), ["arachides", "", ""]);
});

test("une réponse d'avant la refonte : le menu du foyer sur la première ligne", () => {
  const l = convives({ id: "b", nom: "Diallo", places: 2, extra: { m1: "Poisson" } }, [{ id: "m1", type: "choix", label: "Votre menu" }]);
  assert.deepEqual(l.map((x) => x.menu), ["Poisson", ""]);
});

test("le numéro d'une table : celui de son nom, sinon son rang", () => {
  assert.equal(numero({ nom: "Table 7" }, 0), "7");
  assert.equal(numero({ nom: "Les Koné" }, 4), "5");
});
