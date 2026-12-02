// La caméra qui ne démarre pas, en mots de l'accueil (scan/camera.js,
// 2026-12-02). Le message brut du navigateur (« Permission denied ») ne doit
// plus jamais atteindre l'écran : on le classe, puis on le dit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { raisonCamera, messageCamera } from "../src/scan/camera.js";
import { TEXTES } from "../src/textes/index.js";

const erreur = (name, message = "") => Object.assign(new Error(message), { name });

test("chaque erreur de getUserMedia ou de html5-qrcode trouve sa raison", () => {
  const cas = [
    [erreur("NotAllowedError", "Permission denied"), "refusee"],
    [erreur("SecurityError"), "refusee"],
    ["NotAllowedError: Permission denied", "refusee"],            // html5-qrcode : une chaîne
    [erreur("NotFoundError", "Requested device not found"), "absente"],
    [erreur("OverconstrainedError"), "absente"],
    [erreur("NotFoundError", "no camera"), "absente"],
    [erreur("NotReadableError", "Could not start video source"), "occupee"],
    ["Could not start video source", "occupee"],
    [erreur("TypeError", "quelque chose d'imprévu"), "autre"],
    [undefined, "autre"],
    [null, "autre"],
  ];
  for (const [e, attendu] of cas) assert.equal(raisonCamera(e), attendu, String(e && (e.name || e)));
});

test("chaque raison a son message, en français et en anglais, et aucun ne recopie l'erreur brute", () => {
  for (const raison of ["refusee", "absente", "occupee", "autre"]) {
    const cle = messageCamera(erreur(raison === "refusee" ? "NotAllowedError" : raison === "absente" ? "NotFoundError" : raison === "occupee" ? "NotReadableError" : "X"));
    assert.equal(cle, `jj.camera.${raison}`);
    for (const l of ["fr", "en"]) {
      assert.ok(TEXTES[l][cle], `${l} « ${cle} » manque`);
      assert.doesNotMatch(TEXTES[l][cle], /NotAllowed|Permission denied|DOMException/);
    }
  }
  // Le message de refus dit QUOI FAIRE : autoriser, puis réessayer, et le recours par le nom.
  assert.match(TEXTES.fr["jj.camera.refusee"], /Autorisez/);
  assert.match(TEXTES.fr["jj.camera.refusee"], /par leur nom/);
});
