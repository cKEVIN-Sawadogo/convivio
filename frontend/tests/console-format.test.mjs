// La mise en forme de la console (src/console/format.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  quandRelatif, initiales, echelleCommune, tonAction, motifValable,
} from "../src/console/format.js";

const MAINTENANT = new Date(2026, 10, 8, 15, 0, 0);

test("quandRelatif : récent, aujourd'hui, hier, plus ancien, invalide", () => {
  assert.equal(quandRelatif(new Date(2026, 10, 8, 14, 59, 50).toISOString(), MAINTENANT), "à l'instant");
  assert.equal(quandRelatif(new Date(2026, 10, 8, 14, 57, 0).toISOString(), MAINTENANT), "il y a 3 min");
  assert.match(quandRelatif(new Date(2026, 10, 8, 9, 5, 0).toISOString(), MAINTENANT), /^aujourd'hui, /);
  assert.match(quandRelatif(new Date(2026, 10, 7, 22, 0, 0).toISOString(), MAINTENANT), /^hier, /);
  assert.match(quandRelatif(new Date(2026, 9, 12, 9, 30, 0).toISOString(), MAINTENANT), /12/);
  assert.equal(quandRelatif("", MAINTENANT), "—");
  assert.equal(quandRelatif("pas une date", MAINTENANT), "—");
});

test("initiales : nom composé, nom seul, adresse, vide", () => {
  assert.equal(initiales("Awa Traoré", "a@x.com"), "AT");
  assert.equal(initiales("Christian", ""), "CH");
  assert.equal(initiales("", "kofi.mensah@example.com"), "KO");
  assert.equal(initiales("", ""), "?");
});

test("echelleCommune : deux séries sur la même échelle", () => {
  const [a, b] = echelleCommune([{ n: 10 }, { n: 5 }], [{ n: 2 }, { n: 0 }]);
  assert.deepEqual(a.map((p) => p.pct), [100, 50]);
  assert.deepEqual(b.map((p) => p.pct), [20, 0], "2 sur 10, pas 2 sur 2");
  const [vide] = echelleCommune([{ n: 0 }]);
  assert.equal(vide[0].pct, 0, "aucune division par zéro");
});

test("tonAction : ce qui demande une décision ressort", () => {
  assert.equal(tonAction("compte_banni"), "danger");
  assert.equal(tonAction("connexion_echec"), "alerte");
  assert.equal(tonAction("connexion"), "ok");
  assert.equal(tonAction("quelque_chose"), "neutre");
});

test("motifValable : même règle que le serveur", () => {
  assert.equal(motifValable("actif", ""), true);
  assert.equal(motifValable("suspendu", "abc"), false);
  assert.equal(motifValable("suspendu", "   abc   "), false, "les espaces ne comptent pas");
  assert.equal(motifValable("banni", "Pourriel massif"), true);
  assert.equal(motifValable("banni", "x".repeat(501)), false);
});
