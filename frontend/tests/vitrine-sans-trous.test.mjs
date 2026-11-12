// Les pages publiques ne montrent pas leurs trous (2026-11-12, avant le premier
// déploiement). La refonte affichait les valeurs pas encore décidées entre
// crochets (« [PRIX] », « [NUMÉRO] », « [À DÉCIDER] ») : utile pendant le
// chantier, inacceptable devant un visiteur. Règle : sur une page publique,
// une valeur indécise CACHE sa ligne ou sa phrase ; seul le brouillon de la
// politique de confidentialité (Legal.jsx, derrière ?brouillon=1, pour le
// juriste) les garde.
//
// Ce test lit les sources : un emplacement écrit en dur ou un appel à
// ouEmplacement() qui réapparaît dans une page publique le fait tomber.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const PUBLIC = fileURLToPath(new URL("../src/public", import.meta.url));
const PERMIS = new Set(["Legal.jsx"]);

function fichiers(dossier) {
  return readdirSync(dossier).flatMap((n) => {
    const p = join(dossier, n);
    return statSync(p).isDirectory() ? fichiers(p) : /\.(jsx|js)$/.test(n) ? [p] : [];
  });
}

// Le code sans ses commentaires : un commentaire peut raconter l'ancien trou.
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

test("aucune page publique n'affiche d'emplacement entre crochets", () => {
  const fautes = [];
  for (const f of fichiers(PUBLIC)) {
    const nom = f.split(/[\\/]/).pop();
    if (PERMIS.has(nom)) continue;
    const code = sansCommentaires(readFileSync(f, "utf8"));
    if (/ouEmplacement\(/.test(code)) fautes.push(`${nom} : ouEmplacement()`);
    for (const m of code.matchAll(/["'`]\[[A-ZÀ-Ü][A-ZÀ-Ü ]{2,}\]["'`]/g)) {
      // « [PRIX] » comme valeur d'attente interne de formules.js (jamais
      // affichée : Tarifs et la création n'achètent qu'une formule chiffrée).
      if (nom === "formules.js" && m[0].includes("PRIX")) continue;
      fautes.push(`${nom} : ${m[0]}`);
    }
  }
  assert.deepEqual(fautes, []);
});
