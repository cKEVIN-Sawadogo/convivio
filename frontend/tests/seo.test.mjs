// LE RÉFÉRENCEMENT (ADR-010, chantier hors des lots, 2026-11-19).
//
// Ce que ces tests tiennent ensemble : le plan du site (public/sitemap.xml),
// la liste des pages publiques (routes/seo.js), les routes d'App.jsx,
// robots.txt et les titres dans les six langues. Et le plus important : une
// page PRIVÉE (l'invitation d'un invité, l'espace d'une fête) n'est jamais
// annoncée aux moteurs, ni indexable.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { PUBLIQUES, appliquerSeo, seoDe } from "../src/routes/seo.js";
import seo from "../src/textes/seo.js";
import { LANGUES_TEXTES } from "../src/textes/index.js";

const lire = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const PLAN = [...lire("../public/sitemap.xml").matchAll(/<loc>https:\/\/conviviotech\.com([^<]*)<\/loc>/g)].map((m) => m[1] || "/");
const ROBOTS = lire("../public/robots.txt");
const ROUTES = [...lire("../src/App.jsx").matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]);
const PRIVEES = ["/i/abc-A1", "/e/abc", "/rsvp/abc/A1", "/f/abc", "/creer/abc/carte", "/scan/abc", "/cle/abc",
  "/compte", "/mes-fetes", "/console", "/admin/journal", "/evenements/abc", "/connexion"];

test("le plan du site et la liste des pages publiques sont la même liste", () => {
  assert.deepEqual([...PLAN].sort(), Object.keys(PUBLIQUES).sort());
});

test("chaque page du plan existe dans l'application", () => {
  for (const p of PLAN) assert.ok(ROUTES.includes(p), `${p} n'est pas une route d'App.jsx`);
});

test("aucune page privée n'est indexable ni annoncée", () => {
  for (const p of PRIVEES) {
    assert.deepEqual(seoDe(p), { cle: "prive", indexer: false }, p);
    assert.ok(!PLAN.includes(p), `${p} est dans le plan du site`);
  }
  for (const d of ["/api/", "/i/", "/e/", "/rsvp/", "/f/", "/scan/", "/cle/", "/compte"]) {
    assert.match(ROBOTS, new RegExp(`^Disallow: ${d.replace(/\//g, "\\/")}$`, "m"), `robots.txt : ${d}`);
  }
  assert.match(ROBOTS, /^Sitemap: https:\/\/conviviotech\.com\/sitemap\.xml$/m);
});

test("une fiche d'artisan est publique, la barre finale ne change rien", () => {
  assert.equal(seoDe("/artisans/studio-lumiere").indexer, true);
  assert.deepEqual(seoDe("/tarifs/"), seoDe("/tarifs"));
});

test("chaque page publique a son titre et sa description, dans les six langues", () => {
  for (const l of LANGUES_TEXTES) {
    for (const cle of Object.values(PUBLIQUES)) {
      assert.ok(seo[l][`seo.${cle}.titre`]?.trim(), `${l} seo.${cle}.titre`);
      assert.ok(seo[l][`seo.${cle}.description`]?.trim(), `${l} seo.${cle}.description`);
    }
  }
  // Des titres distincts : deux pages au même titre se font concurrence.
  const titres = Object.values(PUBLIQUES).map((c) => seo.fr[`seo.${c}.titre`]);
  assert.equal(new Set(titres).size, titres.length);
});

test("la page pose le titre, la description et la consigne aux robots", () => {
  const doc = new JSDOM("<!doctype html><html><head></head><body></body></html>").window.document;
  appliquerSeo(doc, { titre: "Tarifs — Convivio", description: "Trois formules", indexer: true });
  assert.equal(doc.title, "Tarifs — Convivio");
  assert.equal(doc.querySelector('meta[name="description"]').getAttribute("content"), "Trois formules");
  assert.equal(doc.querySelector('meta[name="robots"]').getAttribute("content"), "index, follow");
  appliquerSeo(doc, { titre: "Convivio", description: " ", indexer: false });
  assert.equal(doc.querySelector('meta[name="description"]'), null, "une page privée ne garde pas la description d'avant");
  assert.equal(doc.querySelector('meta[name="robots"]').getAttribute("content"), "noindex, nofollow");
});

test("Caddy : les pages privées portent noindex, et le référencement passe sous le rideau", () => {
  const caddy = lire("../../Caddyfile");
  const prive = caddy.match(/@prive path ([^\n]+)/)[1].split(/\s+/);
  for (const p of ["/i/*", "/e/*", "/rsvp/*", "/f/*", "/api/*", "/compte", "/scan/*"]) assert.ok(prive.includes(p), p);
  assert.match(caddy, /header @prive X-Robots-Tag "noindex, nofollow"/);
  const rideau = caddy.match(/@maintenance \{[\s\S]*?not path ([^\n]+)/)[1];
  assert.ok(rideau.includes("/robots.txt") && rideau.includes("/sitemap.xml"));
});
