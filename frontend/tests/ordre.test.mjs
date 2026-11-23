// L'ordre de passage des groupes (lot V2) : la liste montrée à l'organisateur.
import { test } from "node:test";
import assert from "node:assert/strict";
import { deplacer, fusion } from "../src/organisateur/ordre.js";

test("fusion : l'ordre gardé, les groupes vidés retirés, les nouveaux à la fin", () => {
  assert.deepEqual(fusion(["Mariée", "Marié", "Partis"], ["Amis", "Marié", "Mariée"]), ["Mariée", "Marié", "Amis"]);
  assert.deepEqual(fusion([], ["B", "A"]), ["B", "A"]);
  assert.deepEqual(fusion(["amis"], ["Amis"]), ["Amis"]);   // la casse ne fait pas un autre groupe
});

test("deplacer : monter, descendre, jamais hors des bornes", () => {
  assert.deepEqual(deplacer(["A", "B", "C"], 1, -1), ["B", "A", "C"]);
  assert.deepEqual(deplacer(["A", "B", "C"], 1, 1), ["A", "C", "B"]);
  assert.deepEqual(deplacer(["A", "B"], 0, -1), ["A", "B"]);
  assert.deepEqual(deplacer(["A", "B"], 1, 1), ["A", "B"]);
});
