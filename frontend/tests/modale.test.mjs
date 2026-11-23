// Un panneau qui couvre l'écran rend le reste inerte (ui/modale.js ; audit
// d'accessibilité du 2026-11-23), et rend la page telle quelle en partant.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

test("tout sauf le panneau et ses ancêtres devient inerte ; rien de plus ; tout est rendu", async () => {
  const dom = new JSDOM(`<body><a id="evit">x</a><div id="page"><nav id="onglets"></nav><main id="m"><div id="panneau"><button>ok</button></div><p id="frere">t</p></main></div><div id="deja" inert></div></body>`);
  globalThis.document = dom.window.document;
  const { rendreLeResteInerte } = await import("../src/ui/modale.js");
  const $ = (id) => dom.window.document.getElementById(id);
  const rendre = rendreLeResteInerte($("panneau"));
  for (const id of ["evit", "onglets", "frere"]) assert.ok($(id).hasAttribute("inert"), id);
  for (const id of ["panneau", "m", "page"]) assert.ok(!$(id).hasAttribute("inert"), id);
  rendre();
  for (const id of ["evit", "onglets", "frere"]) assert.ok(!$(id).hasAttribute("inert"), `${id} rendu`);
  assert.ok($("deja").hasAttribute("inert"), "ce qui était déjà inerte le reste");
  delete globalThis.document;
});
