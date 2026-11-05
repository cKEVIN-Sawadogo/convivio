// LE GESTE COMPLET DE L'ÉDITEUR, dans un DOM simulé — `npm test`.
//
// Pourquoi ce test existe : le 2026-10-28, il a trouvé que le bouton
// « Annuler » de l'éditeur n'avait JAMAIS fonctionné. Chaque geste empilait
// `null` (une valeur lue trop tard dans une fonction de mise à jour React), et
// la première annulation faisait s'effondrer l'éditeur. Aucun test ne le
// voyait : la géométrie est testée seule, la compilation passait. Un défaut
// d'enchaînement ne se voit qu'en rejouant l'enchaînement.
//
// Chaque scénario tourne dans son propre processus : un DOM neuf, un état neuf.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { construire } from "./construire.mjs";

const ICI = path.dirname(fileURLToPath(import.meta.url));
let bundle;
before(async () => { bundle = await construire(); });

function jouer(nom) {
  const sortie = execFileSync(process.execPath, [path.join(ICI, "scenario.cjs"), bundle, nom],
                              { encoding: "utf-8", timeout: 60000 });
  const r = JSON.parse(sortie);
  assert.equal(r.echec, null, r.echec);
  assert.deepEqual(r.erreurs, [], "erreurs console : " + r.erreurs.join(" | "));
  return r.etapes;
}

test("ajouter une photo, la déposer, enregistrer : ce qui part au serveur est juste", () => {
  for (const [etape, ok] of Object.entries(jouer("deposer"))) assert.equal(ok, true, etape);
});

test("Annuler retire l'emplacement — et ne fait pas tomber l'éditeur", () => {
  assert.deepEqual(jouer("annuler"), { annule: true });
});

test("Retirer cette photo", () => {
  assert.deepEqual(jouer("retirer"), { retire: true, selection_videe: true });
});

test("le studio plein écran, sans moteur local : secours serveur, et l'édition tient", () => {
  for (const [etape, ok] of Object.entries(jouer("studio"))) assert.equal(ok, true, etape);
});

test("le studio, les textes : ajouter, écrire, dupliquer, supprimer, annuler", () => {
  for (const [etape, ok] of Object.entries(jouer("studio_textes"))) assert.equal(ok, true, etape);
});

test("le studio : une frappe est un seul pas d'annulation ; un geste sans effet n'en est pas un", () => {
  for (const [etape, ok] of Object.entries(jouer("studio_frappe"))) assert.equal(ok, true, etape);
});

test("le studio : écrire directement sur la carte, et en sortir de chaque façon", () => {
  for (const [etape, ok] of Object.entries(jouer("studio_ecriture"))) assert.equal(ok, true, etape);
});
