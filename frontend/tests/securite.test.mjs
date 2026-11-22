// Audit de sécurité du 2026-11-22, M1 : le jeton de session vit dans
// localStorage (décision gardée : un cookie HttpOnly demanderait une
// protection CSRF sur toute l'API). Ce choix ne tient QUE si aucun script
// étranger ne peut s'exécuter dans la page : la CSP en est la condition, on
// la garde ici. Qui l'affaiblit fait tomber ce test, et doit rouvrir M1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const csp = readFileSync(new URL("../../Caddyfile", import.meta.url), "utf8")
  .split(/\r?\n/)
  .find((l) => /^\s*Content-Security-Policy "/.test(l));

function directive(nom) {
  const m = csp.match(new RegExp(`${nom} ([^;"]+)`));
  return m ? m[1].trim().split(/\s+/) : null;
}

test("M1 : la CSP interdit tout script qui ne vient pas de Convivio", () => {
  assert.ok(csp, "CSP introuvable dans le Caddyfile");
  const scripts = directive("script-src");
  assert.ok(scripts, "script-src absent : default-src ne suffit pas à le dire");
  for (const interdit of ["'unsafe-inline'", "'unsafe-eval'", "data:", "blob:", "*", "http:", "https:"]) {
    assert.ok(!scripts.includes(interdit), `script-src admet ${interdit}`);
  }
  assert.deepEqual(directive("object-src"), ["'none'"]);
  assert.deepEqual(directive("base-uri"), ["'self'"]);
});

test("M1 : aucun script inline dans la page servie", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const balise of html.match(/<script\b[^>]*>/g) || []) {
    assert.match(balise, /\bsrc=/, `script inline dans index.html : ${balise}`);
  }
});
