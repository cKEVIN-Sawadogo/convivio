// L'espace de l'invité (refonte, phase 4) : les outils purs, et la source de
// démonstration qui doit offrir tout ce que les pages appellent sans jamais écrire.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { heureLisible, argent, commenceParVoyelle, lienCalendrier, sesMoments, premierDuMois, capitale } from "../src/invite/outils.js";
import { creerSourceDemo } from "../src/invite/sourceDemo.js";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const INV = path.join(ICI, "../src/invite");
const lire = (f) => readFileSync(path.join(INV, f), "utf8");

test("heures lisibles : « 15 h », « 15 h 30 », « 3 PM »", () => {
  assert.equal(heureLisible("15:00", "fr"), "15 h");
  assert.equal(heureLisible("15:30", "fr"), "15 h 30");
  assert.match(heureLisible("15:00", "en"), /^3\s?PM$/i);
  assert.equal(heureLisible("", "fr"), "");
  assert.equal(heureLisible("25h", "fr"), "");
});

test("dates : capitale, et « 1er » en français seulement", () => {
  assert.equal(capitale("sam. 12 juin"), "Sam. 12 juin");
  assert.equal(premierDuMois("1 mai", "fr"), "1er mai");
  assert.equal(premierDuMois("sam. 1 mai 2027", "fr"), "sam. 1er mai 2027");
  assert.equal(premierDuMois("11 mai", "fr"), "11 mai");
  assert.equal(premierDuMois("May 1", "en"), "May 1");
});

test("argent : sans centimes quand c'est rond, exact dans le décompte", () => {
  assert.doesNotMatch(argent(50, "CAD", "fr"), /,00/);
  assert.match(argent(50, "CAD", "fr", true), /50,00/);
  assert.match(argent(51.81, "CAD", "fr"), /51,81/);
  assert.doesNotMatch(argent(10000, "XOF", "fr", true), /,00/);
});

test("élision : d'Awa, de Kofi", () => {
  assert.ok(commenceParVoyelle("Awa et Kofi"));
  assert.ok(commenceParVoyelle("Éloïse"));
  assert.ok(!commenceParVoyelle("Kofi et Awa"));
});

test("calendrier : un .ics fabriqué sur place, échappé", () => {
  const l = lienCalendrier({ id: "e1", date: "2027-06-12" }, { heure: "15:00", lieu: "Les Jardins, Montréal" }, "Awa et Kofi");
  const ics = decodeURIComponent(l.split(",").slice(1).join(","));
  assert.match(ics, /DTSTART:20270612T150000/);
  assert.ok(ics.includes("LOCATION:Les Jardins" + String.fromCharCode(92) + ", Montréal"), ics);
  assert.equal(lienCalendrier({}, null, "x"), null);
});

test("programme : les moments, sinon cérémonie et réception", () => {
  assert.deepEqual(sesMoments({}, { moments: [{ id: "a" }] }), [{ id: "a" }]);
  assert.equal(sesMoments({ lieu_ceremonie: "Mairie", heure: "13:00", lieu_reception: "Salle" }, {}).length, 2);
  assert.equal(sesMoments({}, {}).length, 0);
});

const PAQUET = {
  langue: "fr",
  evenement: { id: "demo", titre: "Awa & Kofi", date: "2027-06-12", heure: "15:00", mot_hotes: "ont la joie", cagnotte_active: true },
  invite: { prenom: "Camille", nom: "Martin", code: "DEMO", accompagnants_max: 1, rsvp_reponse: "", rsvp_nb: 0, rsvp_extra: {}, table: null },
  questions: [{ id: "menu", label: "Menu", type: "choix", options: ["Poisson", "Volaille"] }, { id: "allergies", label: "Allergies", type: "texte" }],
  table: "Table Jasmin",
  cagnotte: { titre: "Voyage", devise: "CAD", contributions: [], moyen: "carte" },
};
const demo = () => creerSourceDemo(PAQUET, { decompte: async (m) => ({ paye: m }), qrUrl: "/qr" });

test("la source de démo offre chaque méthode de la vraie source", () => {
  const vraie = [...lire("source.js").matchAll(/^ {2}([a-zA-Z]+):/gm)].map((m) => m[1]).sort();
  const cles = Object.keys(demo()).sort();
  for (const k of vraie) assert.ok(cles.includes(k), `méthode absente de la démo : ${k}`);
});

test("chaque méthode appelée par une page existe dans la démo", () => {
  const cles = Object.keys(demo());
  for (const f of readdirSync(INV).filter((x) => x.endsWith(".jsx"))) {
    for (const [, m] of lire(f).matchAll(/source\.([a-zA-Z]+)/g)) assert.ok(cles.includes(m), `${f} appelle source.${m}`);
  }
});

test("la démo n'écrit jamais : ni fetch, ni client d'API", () => {
  const src = lire("sourceDemo.js");
  assert.doesNotMatch(src, /fetch\(|api\/client|XMLHttpRequest/);
  const page = lire("Demo.jsx");
  assert.doesNotMatch(page, /\b(repondre|contribuer|enregistrer)\w*\b.*from "\.\.\/api\/client"/);
});

test("la démo se comporte comme le serveur : accord des allergies, plafond, table scellée", async () => {
  const s = demo();
  await assert.rejects(s.repondre("demo", "DEMO", { reponse: "present", allergies: "arachides" }), (e) => e.statut === 400);
  await s.repondre("demo", "DEMO", { reponse: "present", nb: 5, allergies: "arachides", allergies_accord: true, menus: ["Poisson", "Volaille"] });
  const d = await s.info();
  assert.equal(d.invite.rsvp_nb, 1);
  assert.equal(d.invite.table, null);
  assert.equal(d.invite.table_scellee, true);
  assert.equal(d.refonte.allergies, "arachides");
  assert.deepEqual(d.refonte.menu_choix, ["Poisson", "Volaille"]);
  assert.ok(!d.evenement.questions_rsvp.some((q) => q.id === "allergies"), "les allergies ont leur champ propre");
  assert.deepEqual(await s.contribuer("demo", { montant: 50 }), { demo: true });
});

test("aucune couleur en dur dans l'espace invité", () => {
  for (const f of readdirSync(INV).filter((x) => /\.(css|jsx)$/.test(x))) {
    assert.doesNotMatch(lire(f), /#[0-9a-fA-F]{3,8}\b(?![\w-])|rgba?\(/, f);
  }
});
