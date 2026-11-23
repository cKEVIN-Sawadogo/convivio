// Une page HTML par page publique, dès l'arrivée (outils/pages-seo.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PUBLIQUES } from "../src/routes/seo.js";
import { donnees, tete, SITE } from "../outils/pages-seo.mjs";

const GABARIT = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("chaque page publique : son titre, sa description, son adresse canonique, des données structurées lisibles", () => {
  const titres = new Set();
  for (const [chemin, cle] of Object.entries(PUBLIQUES)) {
    const d = donnees(chemin, cle);
    const html = tete(GABARIT, d);
    const titre = html.match(/<title>([^<]*)<\/title>/)[1];
    assert.ok(titre && titre !== "Convivio", `${chemin} : titre propre`);
    titres.add(titre);
    assert.match(html, new RegExp(`<link rel="canonical" href="${SITE}${chemin === "/" ? "/" : chemin}" />`));
    assert.match(html, /<meta name="description" content="[^"]{40,}"/, `${chemin} : description`);
    assert.match(html, /<meta property="og:url"/);
    for (const [, bloc] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      const o = JSON.parse(bloc);
      assert.equal(o["@context"], "https://schema.org");
    }
    assert.equal((html.match(/<title>/g) || []).length, 1);
  }
  assert.equal(titres.size, Object.keys(PUBLIQUES).length, "aucun titre en double");
});

test("le secours des pages privées est neutre, et ne parle plus d'avant le recentrage", () => {
  assert.doesNotMatch(GABARIT, /canonical|application\/ld\+json/);
  assert.doesNotMatch(GABARIT, /conférences et concerts|contrôle d'accès/);
});

test("un texte de titre ne peut pas fermer la balise des données structurées", () => {
  const html = tete(GABARIT, { url: SITE + "/x", titre: "a", description: "b".repeat(50), blocs: [{ "@context": "https://schema.org", n: "</script><script>alert(1)</script>" }] });
  assert.doesNotMatch(html, /<\/script><script>alert/);
});
