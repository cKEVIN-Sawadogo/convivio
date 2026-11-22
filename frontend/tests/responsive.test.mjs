// La responsivité tenue dans le code (audit visuel, docs/AUDIT_VISUEL.md).
// La mesure dans un vrai navigateur, elle, est faite par outils/audit-visuel.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = fileURLToPath(new URL("../src", import.meta.url));
function css(dir = SRC, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (n === ".omc") continue;
    if (statSync(p).isDirectory()) css(p, out);
    else if (n.endsWith(".css")) out.push(p);
  }
  return out;
}

test("trois points de rupture seulement : 560, 900, 1200 px", () => {
  const permis = new Set(["max-width:560", "max-width:900", "max-width:1200", "min-width:561", "min-width:901", "min-width:1201"]);
  const fautes = [];
  for (const f of css()) {
    for (const m of readFileSync(f, "utf8").matchAll(/@media[^{]*?\((max|min)-width:\s*(\d+)px\)/g)) {
      if (!permis.has(`${m[1]}-width:${m[2]}`)) fautes.push(`${f.slice(SRC.length)} : ${m[1]}-width ${m[2]}px`);
    }
  }
  assert.deepEqual(fautes, []);
});

test("la page déclare son viewport", () => {
  const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1(\.0)?"/);
  // Jamais de zoom interdit : WCAG 1.4.4 (agrandir le texte à 200 %).
  assert.doesNotMatch(html, /user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?!\d)/);
});

test("une image ne dépasse jamais son conteneur", () => {
  const base = readFileSync(join(SRC, "ui", "convivio.css"), "utf8") + readFileSync(join(SRC, "ui", "jetons.css"), "utf8");
  assert.match(base, /^img, video \{ max-width: 100%; height: auto; \}$/m);
});
