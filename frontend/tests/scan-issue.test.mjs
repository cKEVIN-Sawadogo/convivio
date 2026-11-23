// Ce que voit l'agent à la porte, en ligne et hors ligne (ADR-009).
// Le principe vérifié ici : pour une même situation, les deux chemins
// donnent la MÊME issue à l'écran.
import { test } from "node:test";
import assert from "node:assert/strict";
import { issueEnLigne, issueHorsLigne } from "../src/scan/issue.js";

const PORTE = (regle, peut_forcer = true) => ({
  regle, peut_forcer, moments: [{ id: "cere", nom: "Cérémonie" }, { id: "diner", nom: "Dîner" }],
});
const INV = { prenom: "Awa", nom: "Traoré", code: "A1" };

const cas = [
  // [nom, réponse serveur, info hors ligne, porte, moment, déjà, issue attendue]
  ["un oui", { autorise: true, verdict: "admettre", raison: "ok", invite: INV },
    { reponse: "present", moments: ["diner"], nom: "Awa Traoré" }, PORTE("refuser"), "diner", false, "admettre"],
  ["sans réponse, avertir", { autorise: true, verdict: "avertir", raison: "sans_reponse", invite: INV },
    { reponse: "", moments: ["diner"], nom: "Awa Traoré" }, PORTE("avertir"), "diner", false, "alerte"],
  ["a décliné, refuser", { autorise: false, verdict: "refuser", raison: "a_decline", invite: INV, forcable: true },
    { reponse: "absent", moments: ["diner"], nom: "Awa Traoré" }, PORTE("refuser"), "diner", false, "regle"],
  ["hors moment, refuser", { autorise: false, verdict: "refuser", raison: "hors_moment", invite: INV, forcable: true },
    { reponse: "present", moments: ["diner"], nom: "Awa Traoré" }, PORTE("refuser"), "cere", false, "regle"],
  ["déjà entré", { autorise: false, verdict: "refuser", raison: "deja_scanne", invite: INV, deja_heure: "19:00" },
    { reponse: "present", moments: ["diner"], nom: "Awa Traoré" }, PORTE("avertir"), "diner", "19:00", "deja"],
];

for (const [nom, r, info, porte, moment, deja, attendu] of cas) {
  test(`même issue en ligne et hors ligne — ${nom}`, () => {
    const a = issueEnLigne(r, "A1");
    const b = issueHorsLigne(info, "A1", porte, moment, deja);
    assert.equal(a.etat, attendu);
    assert.equal(b.etat, attendu);
    assert.equal(a.raison, b.raison);
    assert.equal(a.nom, b.nom);
  });
}

test("hors ligne, une clé sans le droit ne voit pas le bouton de passage forcé", () => {
  const info = { reponse: "", moments: [], nom: "X" };
  assert.equal(issueHorsLigne(info, "X", PORTE("refuser", false), "", false).forcable, false);
  assert.equal(issueHorsLigne(info, "X", PORTE("refuser", true), "", false).forcable, true);
});

test("hors ligne, les moments de l'invité sont nommés pour l'agent", () => {
  const i = issueHorsLigne({ reponse: "present", moments: ["diner"], nom: "X" }, "X", PORTE("avertir"), "cere", false);
  assert.deepEqual(i.momentsInvite, ["Dîner"]);
});

test("un QR faux reste « invalide », sans nom inventé", () => {
  const i = issueEnLigne({ autorise: false, raison: "Signature invalide" }, "CV1.zz");
  assert.equal(i.etat, "invalide");
  assert.equal(i.detail, "Signature invalide");
});

test("un serveur d'avant l'ADR-009 (sans verdict) continue de faire entrer", () => {
  assert.equal(issueEnLigne({ autorise: true, raison: "ok", invite: INV }, "A1").etat, "admettre");
});

test("la porte gardée absente : la règle par défaut (avertir) s'applique", () => {
  assert.equal(issueHorsLigne({ reponse: "", moments: [], nom: "X" }, "X", null, "", false).etat, "alerte");
});

test("l'invité de marque est annoncé, en ligne comme hors ligne (lot V1)", () => {
  const enLigne = issueEnLigne({ autorise: true, verdict: "admettre", invite: { code: "VIP1", nom: "Ministre" }, marque: true }, "VIP1");
  assert.equal(enLigne.marque, true);
  assert.equal(issueEnLigne({ autorise: true, verdict: "admettre", invite: { code: "S1", nom: "S" } }, "S1").marque, false);
  const horsLigne = issueHorsLigne({ reponse: "present", moments: [], nom: "Ministre", marque: true }, "VIP1", { regle: {}, moments: [] }, "", false);
  assert.equal(horsLigne.marque, true);
});
