// LES FICHES D'EXEMPLE NE SE DISENT JAMAIS « VÉRIFIÉES » (2026-12-02).
// L'accueil montre trois artisans inventés (Studio Lumière d'Ébène, La Table
// de Mama Aïssa, DJ Kora Nights). Ils portaient le badge vert « Artisan
// vérifié » et le bouclier, sous un titre promettant des artisans « vérifiés
// par l'équipe Convivio » : une invention présentée comme un engagement. Le
// mot « vérifié » appartient à l'annuaire réel, qui ne montre que des fiches
// vérifiées par le serveur.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TEXTES } from "../src/textes/index.js";

const SRC = readFileSync(new URL("../src/public/Accueil.jsx", import.meta.url), "utf8");

// Le rendu d'une fiche d'exemple : le corps du `ARTISANS_EXEMPLE.map(…)`.
function rendu() {
  const debut = SRC.indexOf("ARTISANS_EXEMPLE.map(");
  assert.ok(debut > 0, "les fiches d'exemple de l'accueil sont introuvables");
  return SRC.slice(debut, SRC.indexOf("</article>", debut));
}

test("une fiche d'exemple de l'accueil ne porte ni « vérifié » ni le bouclier", () => {
  const bloc = rendu();
  assert.doesNotMatch(bloc, /nom="bouclier"/, "le bouclier est réservé aux artisans vérifiés");
  // Toutes les clés de texte affichées sur la fiche, y compris celles
  // composées (`acc.art.${a.n}.metier` → acc.art.1.metier, 2, 3).
  const cles = [...bloc.matchAll(/t\((?:"([^"]+)"|`([^`]+)`)\)/g)].flatMap((m) => {
    const c = m[1] ?? m[2];
    return c.includes("${a.n}") ? [1, 2, 3].map((n) => c.replace("${a.n}", n)) : [c];
  });
  assert.ok(cles.includes("acc.art.badgeExemple"), "chaque fiche d'exemple se dit « Exemple »");
  for (const l of ["fr", "en"]) {
    for (const c of cles) {
      const v = TEXTES[l][c];
      assert.ok(v != null, `${l} « ${c} » manque`);
      assert.doesNotMatch(v, /v[ée]rifi|verified/i, `${l} « ${c} » : « ${v} »`);
    }
  }
});
