// LA CRÉATION DE LA REFONTE (ADR-007 phase 3) : la logique pure des étapes.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  actionEnvoi, canal, cleNombre, compterCanaux, corpsFete, deuxNoms, depuisAdresse, erreursEtape1, formuleConseillee, formuleSuffit, momentsProposes, typeEtGenre, PALETTES,
} from "../src/orga/creation/logique.js";
import { TEXTES } from "../src/textes/index.js";

// « 1 invités dans 1 groupes » (2026-12-02, vu à l'essai en production).
test("le résumé des invités s'accorde au nombre, selon la règle de chaque langue", () => {
  assert.equal(cleNombre("c3.r.invites", 1, "fr"), "c3.r.invites.un");
  assert.equal(cleNombre("c3.r.invites", 0, "fr"), "c3.r.invites.un", "en français, 0 invité");
  assert.equal(cleNombre("c3.r.invites", 2, "fr"), "c3.r.invites");
  assert.equal(cleNombre("c3.r.invites", 0, "en"), "c3.r.invites", "in English, 0 guests");
  assert.equal(cleNombre("c3.r.invites", 1, "en"), "c3.r.invites.un");
  assert.equal(cleNombre("x", 1, "langue-inconnue-!!"), "x.un", "une langue inconnue garde la règle « 1 seul »");
  const phrase = (l, n, g, p) => [["c3.r.invites", n], ["c3.r.groupes", g], ["c3.r.places", p]]
    .map(([b, x]) => TEXTES[l][cleNombre(b, x, l)].replace("{n}", x)).join(" ");
  assert.equal(phrase("fr", 1, 1, 1), "1 invité dans 1 groupe 1 place au total avec les accompagnants");
  assert.equal(phrase("fr", 2, 1, 3), "2 invités dans 1 groupe 3 places au total avec les accompagnants");
  assert.equal(phrase("en", 1, 0, 2), "1 guest in 0 groups 2 seats in total with plus-ones");
});

const f = (x = {}) => ({ univers: "mariage", autre: "", noms: "Awa & Kofi", date: "2027-06-12", ville: "Montréal", combien: "200_500",
  moments: [{ cle: "civile", nom: "Cérémonie civile", coche: true }], ...x });

test("étape 1 : prénoms, date future, au moins un moment", () => {
  assert.deepEqual(erreursEtape1(f(), "2026-11-11"), {});
  assert.equal(erreursEtape1(f({ noms: "  " }), "2026-11-11").noms, "c1.err.prenoms");
  assert.equal(erreursEtape1(f({ univers: "anniversaire", noms: "" }), "").noms, "c1.err.intitule");
  assert.equal(erreursEtape1(f({ date: "" }), "").date, "c1.err.date");
  assert.equal(erreursEtape1(f({ date: "2025-01-01" }), "2026-11-11").date, "c1.err.passee");
  assert.equal(erreursEtape1(f({ date: "2025-01-01" }), "").date, undefined, "une fête existante peut garder sa date");
  assert.equal(erreursEtape1(f({ moments: [{ cle: "x", coche: false }] }), "").moments, "c1.err.moments");
});

test("genre de fête : un univers, ou une autre fête sur l'anniversaire avec son genre", () => {
  assert.deepEqual(typeEtGenre("bapteme", ""), { type: "bapteme", genre: "" });
  assert.deepEqual(typeEtGenre("autre", "hommage"), { type: "anniversaire", genre: "hommage" });
  assert.deepEqual(typeEtGenre("autre", "n-importe"), { type: "anniversaire", genre: "autre" });
  assert.equal(deuxNoms("autre", "fiancailles"), true);
  assert.equal(deuxNoms("autre", "retraite"), false);
});

test("corps de création : deux prénoms ou un intitulé, et la fourchette en nombre", () => {
  const c = corpsFete(f(), "fr", "America/Toronto");
  assert.equal(c.nom_marie, "Awa"); assert.equal(c.nom_mariee, "Kofi"); assert.equal(c.titre, "");
  assert.equal(c.invites_prevus, 500); assert.equal(c.ville, "Montréal"); assert.equal(c.fuseau, "America/Toronto");
  const a = corpsFete(f({ univers: "anniversaire", noms: " Les 50 ans de Paul " }), "fr", "");
  assert.equal(a.titre, "Les 50 ans de Paul"); assert.equal(a.nom_marie, "");
});

test("corps de création : la règle de la porte part avec la fête, « avertir » par défaut (ADR-009)", () => {
  assert.equal(corpsFete(f(), "fr", "").porte_sans_oui, "avertir");
  assert.equal(corpsFete(f({ porte: "refuser" }), "fr", "").porte_sans_oui, "refuser");
  assert.equal(corpsFete(f({ porte: "ouvrir" }), "fr", "").porte_sans_oui, "avertir");
});

test("depuis l'adresse : essai de l'accueil, Autres fêtes ; un ancien ?modele= est ignoré", () => {
  const p = (s) => depuisAdresse(new URLSearchParams(s));
  assert.deepEqual([p("fete=dot").univers, p("fete=dot").autre], ["autre", "dot"]);
  assert.equal(p("fete=licorne").univers, "mariage");
  assert.equal(p("prenoms=Ama%20%26%20Yaw").noms, "Ama & Yaw");
  // La galerie des modèles est partie (ADR-010) : un lien gardé qui porte
  // encore `?modele=` ouvre la création sans rien en faire.
  assert.equal("modele" in p("modele=ample.affiche&prenoms=A"), false);
  assert.equal(p("modele=ample.affiche&prenoms=A").noms, "A");
});

test("moments proposés selon le genre", () => {
  assert.equal(momentsProposes("mariage").length, 5);
  assert.equal(momentsProposes("mariage").find(([c]) => c === "coutumiere")[1], false);
  assert.deepEqual(momentsProposes("inconnu"), momentsProposes("autre"));
});

test("canal d'envoi : courriel avant WhatsApp, rien sans contact", () => {
  assert.equal(canal({ courriel: "a@b.c", telephone: "+1" }), "courriel");
  assert.equal(canal({ courriel: " ", telephone: "+1" }), "whatsapp");
  assert.equal(canal({}), "");
  assert.deepEqual(compterCanaux([{ courriel: "a@b.c" }, { telephone: "1" }, {}]), { courriel: 1, whatsapp: 1, aucun: 1 });
});

test("formule : la carte peut exiger plus que la liste (décision 21, droits.py)", () => {
  const quotas = { essentiel: 150, signature: 350, prestige: 100000 };
  assert.equal(formuleConseillee(30, quotas, "signature"), "signature", "deux langues : Signature même pour 30 invités");
  assert.equal(formuleConseillee(30, quotas, "prestige"), "prestige", "plusieurs jours : Prestige");
  assert.equal(formuleConseillee(200, quotas, "essentiel"), "signature");
  assert.equal(formuleSuffit("essentiel", "signature"), false);
  assert.equal(formuleSuffit("prestige", "signature"), true);
});

test("formule : la plus petite qui couvre la liste ; envoyer si la fête est déjà couverte", () => {
  const quotas = { essentiel: 150, signature: null, prestige: 100000 };
  assert.equal(formuleConseillee(30, quotas), "essentiel");
  assert.equal(formuleConseillee(300, quotas), "prestige", "Signature sans quota décidé n'est jamais conseillée");
  assert.equal(formuleConseillee(10, { essentiel: null, signature: null, prestige: null }), null);
  assert.equal(actionEnvoi({ quota_invites: 25 }, 25, "essentiel"), "envoyer");
  assert.equal(actionEnvoi({ quota_invites: 25 }, 26, "essentiel"), "payer");
  assert.equal(actionEnvoi({ quota_invites: 25 }, 26, ""), "aucune");
});

test("les cinq couleurs de carte de la maquette, en hexadécimal", () => {
  assert.deepEqual(Object.keys(PALETTES), ["or_nuit", "ivoire_or", "emeraude", "terracotta", "bleu_nuit"]);
  for (const [p, s] of Object.values(PALETTES)) { assert.match(p, /^#[0-9A-F]{6}$/i); assert.match(s, /^#[0-9A-F]{6}$/i); }
});

test("l'aperçu de l'étape 2 est la vraie page invité, plus une imitation (ADR-010, D6)", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../src/orga/creation/EtapeCarte.jsx", import.meta.url), "utf8");
  assert.match(src, /<EspaceInviteAvec\b/);
  assert.match(src, /api\.apercuInvite\(/);
  for (const imitation of ["c2-tel", "c2-papier", "c2-format"]) assert.ok(!src.includes(imitation), `${imitation} est revenu`);
  const css = readFileSync(new URL("../src/orga/creation/creation.css", import.meta.url), "utf8");
  assert.ok(!/\.c2-(tel|papier)\b/.test(css));
});
