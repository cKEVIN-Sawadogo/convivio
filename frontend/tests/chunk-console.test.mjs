// LA CONSOLE NE VOYAGE QU'AVEC L'ADMIN — ADR-006 §2.4.
//
// Le préchargement à l'inactivité (routes/prefetch.js, `importeurs`) tourne
// pour TOUT visiteur. Si la console y entrait, chaque invité téléchargerait
// le code d'administration : inutile, et c'est offrir à qui le lit la carte
// des routes d'administration. Elle doit rester dans `importeursALaDemande`,
// et aucune page préchargée ne doit l'importer statiquement.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = fileURLToPath(new URL("../src", import.meta.url));

test("la console est chargée à la demande, jamais préchargée", () => {
  const prefetch = readFileSync(join(SRC, "routes", "prefetch.js"), "utf8");
  const blocPrecharge = prefetch.split("export const importeursALaDemande")[0];
  assert.ok(!/console\/Console/.test(blocPrecharge),
    "la console ne doit pas figurer dans `importeurs` (préchargés pour tous)");
  const blocDemande = prefetch.split("export const importeursALaDemande")[1].split("};")[0];
  assert.match(blocDemande, /Console: \(\) => import\("\.\.\/console\/Console"\)/);
});

test("aucun fichier hors de la console ne l'importe statiquement", () => {
  const STATIQUE = /^\s*import\s+(?:[^"';]*?\s+from\s+)?["']([^"']*console\/[^"']*)["']/gm;
  const fautifs = [];
  const parcourir = (dossier) => {
    for (const nom of readdirSync(dossier, { withFileTypes: true })) {
      const chemin = join(dossier, nom.name);
      if (nom.isDirectory()) {
        if (nom.name !== "console") parcourir(chemin);
      } else if (/\.(jsx?|mjs)$/.test(nom.name)) {
        const texte = readFileSync(chemin, "utf8");
        if (STATIQUE.test(texte)) fautifs.push(chemin);
        STATIQUE.lastIndex = 0;
      }
    }
  };
  parcourir(SRC);
  assert.deepEqual(fautifs, []);
});
