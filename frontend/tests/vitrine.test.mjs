// La vitrine (ADR-006, lot 4) : des textes complets dans chaque langue
// prioritaire, et un registre des promesses tenu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TEXTES, textesPour, remplir } from "../src/vitrine/textes.js";
import { PROMESSES, promessesRestantes } from "../src/vitrine/promesses.js";

const racine = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));

test("fr, en et es ont exactement les mêmes clés, toutes remplies", () => {
  const cles = Object.keys(TEXTES.fr).sort();
  for (const langue of ["en", "es"]) {
    assert.deepEqual(Object.keys(TEXTES[langue]).sort(), cles, `clés différentes en ${langue}`);
    for (const [cle, v] of Object.entries(TEXTES[langue])) {
      const vide = Array.isArray(v) ? v.length === 0 : !String(v).trim();
      assert.ok(!vide, `${langue}.${cle} est vide`);
    }
  }
});

test("une langue sans traduction relue affiche l'anglais", () => {
  assert.equal(textesPour("ar"), TEXTES.en);
  assert.equal(textesPour("fr"), TEXTES.fr);
});

test("remplir : les variables connues, les autres laissées visibles", () => {
  assert.equal(remplir("jusqu'à {n} invités", { n: 150 }), "jusqu'à 150 invités");
  assert.equal(remplir("{x}", {}), "{x}");
});

test("chaque promesse livrée cite une preuve qui existe", () => {
  for (const [cle, p] of Object.entries(PROMESSES)) {
    assert.ok(["livree", "a_construire"].includes(p.statut), `${cle} : statut inconnu`);
    if (p.statut === "livree") {
      assert.ok(p.preuve, `${cle} : livrée sans preuve`);
      const fichier = p.preuve.split(/[ ,(]/)[0];
      if (fichier.includes("/")) assert.ok(existsSync(racine(fichier)), `${cle} : preuve introuvable (${fichier})`);
    } else {
      assert.ok(p.lot, `${cle} : à construire sans lot`);
    }
  }
});

test("chaque promesse citée par un texte existe au registre", () => {
  const source = readFileSync(racine("frontend/src/vitrine/textes.js"), "utf8");
  const citees = [...source.matchAll(/promesses? : ([a-z_, ]+)/g)]
    .flatMap((m) => m[1].split(",").map((s) => s.trim()).filter(Boolean));
  assert.ok(citees.length > 0);
  for (const c of citees) assert.ok(c in PROMESSES, `promesse citée inconnue : ${c}`);
});

test("liste de contrôle de la bascule (informatif)", () => {
  const restantes = promessesRestantes();
  // Ce test ne bloque pas le développement ; il affiche ce qui reste à livrer.
  // La bascule (lot 9) exige que cette liste soit vide.
  console.log(`# promesses restant à livrer avant la bascule : ${restantes.length}`);
  assert.ok(Array.isArray(restantes));
});

// --- L'invitation de démonstration (lot 4·c) --------------------------------
import { creerSourceDemo } from "../src/vitrine/sourceDemo.js";

const PAQUET = {
  langue: "fr",
  evenement: { id: "demo", titre: "Awa & Kofi", cagnotte_active: true },
  invite: { prenom: "Camille", code: "DEMO", rsvp_reponse: "", table: null },
  questions: [{ id: "menu", type: "choix", options: ["Poisson"] }],
  table: "Table Jasmin",
  cagnotte: { titre: "Voyage", contributions: [] },
};
const sourceDemo = () => creerSourceDemo(PAQUET, {
  decompte: async () => ({ paye: 1 }), carteUrl: "/api/demo/carte.png?langue=fr",
});

test("la source de démo offre chaque méthode que la page invité appelle", () => {
  const page = readFileSync(racine("frontend/src/pages/EventPublic.jsx"), "utf8");
  const appelees = new Set([...page.matchAll(/source\.(\w+)\(/g)].map((m) => m[1]));
  assert.ok(appelees.size >= 8, "la page n'appelle plus sa source ?");
  const s = sourceDemo();
  for (const m of appelees) assert.equal(typeof s[m], "function", `démo : ${m} manquante`);
});

test("la démo n'importe aucune route d'écriture de l'API", () => {
  for (const f of ["frontend/src/vitrine/sourceDemo.js", "frontend/src/vitrine/Demo.jsx"]) {
    const src = readFileSync(racine(f), "utf8");
    for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*"[^"]*api\/client"/g)) {
      for (const nom of m[1].split(",").map((x) => x.trim()).filter(Boolean)) {
        assert.match(nom, /^demo[A-Z]/, `${f} importe ${nom} de l'API`);
      }
    }
  }
});

test("démo : la table n'est révélée qu'à qui vient, et la réponse est retenue", async () => {
  const s = sourceDemo();
  assert.equal((await s.rsvpRepondre("demo", "DEMO", { reponse: "absent" })).table, null);
  assert.equal((await s.rsvpRepondre("demo", "DEMO", { reponse: "present", nb: 1 })).table, "Table Jasmin");
  const info = await s.rsvpInfo("demo", "DEMO");
  assert.equal(info.invite.rsvp_reponse, "present");
  assert.equal(info.invite.prenom, "Camille");
  assert.deepEqual(info.evenement.questions_rsvp, PAQUET.questions);
});

test("démo : la cagnotte ne mène à aucun paiement", async () => {
  const r = await sourceDemo().cagnotteContribuer("demo", { montant: 50 });
  assert.equal(r.url_paiement, undefined);
  assert.equal(r.demo, true);
});

test("aucun module ne diffère d'un voisin que par la casse ou l'extension", async () => {
  // Défaut du 2026-11-09 : vitrine/Demo.jsx et vitrine/demo.js cohabitaient.
  // Sous Windows (et macOS), `import("../vitrine/Demo")` ouvrait demo.js :
  // la page plantait, alors que tous les tests passaient. Sous Linux, ce
  // serait l'inverse — un comportement qui dépend de la machine.
  const { readdirSync, statSync } = await import("node:fs");
  const { join, extname, basename } = await import("node:path");
  const parcourir = (d) => {
    const vus = new Map();
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) { parcourir(p); continue; }
      if (![".js", ".jsx", ".mjs"].includes(extname(n))) continue;
      const cle = basename(n, extname(n)).toLowerCase();
      assert.ok(!vus.has(cle), `${d} : ${vus.get(cle)} et ${n} se confondent`);
      vus.set(cle, n);
    }
  };
  parcourir(racine("frontend/src"));
});

// --- La date lue par l'invité ---------------------------------------------
import { formaterDateFete } from "../src/utils/dateFete.js";

test("la date d'une fête se lit en toutes lettres, le bon jour, partout", () => {
  // Un téléphone à Toronto (UTC-4) : formatée dans SON fuseau, la date de
  // minuit UTC reculerait d'un jour. Node relit TZ à chaud.
  const tz = process.env.TZ;
  process.env.TZ = "America/Toronto";
  try {
    assert.equal(formaterDateFete("2027-04-10", "fr"), "samedi 10 avril 2027");
  } finally {
    if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
  }
  assert.match(formaterDateFete("2027-04-10", "en"), /Saturday, April 10, 2027/);
  assert.match(formaterDateFete("2027-04-10", "es"), /sábado, 10 de abril de 2027/);
  // Une date illisible n'est jamais remplacée par « Invalid Date ».
  assert.equal(formaterDateFete("2027-02-31", "fr"), "2027-02-31");
  assert.equal(formaterDateFete("bientôt", "fr"), "bientôt");
  assert.equal(formaterDateFete("", "fr"), "");
});
