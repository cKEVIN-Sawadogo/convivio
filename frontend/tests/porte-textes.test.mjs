// Les textes de la porte (ADR-009) existent dans les SIX langues : l'agent
// d'accueil n'est pas forcément francophone, et un refus incompris se
// contourne. Les autres modules exigent fr et en ; celui-ci, tout.
import { test } from "node:test";
import assert from "node:assert/strict";
import porte from "../src/textes/porte.js";
import { LANGUES_TEXTES } from "../src/textes/index.js";

test("chaque texte de la porte existe dans les six langues, non vide", () => {
  const cles = Object.keys(porte.fr);
  for (const l of LANGUES_TEXTES) {
    assert.ok(porte[l], `langue absente : ${l}`);
    assert.deepEqual(Object.keys(porte[l]).sort(), [...cles].sort(), `clés différentes en ${l}`);
    for (const k of cles) assert.ok(String(porte[l][k]).trim(), `${l} « ${k} » vide`);
  }
});
