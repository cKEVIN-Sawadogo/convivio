// LE MOTEUR N'EST PAS SECOND — les garde-fous de l'ADR-005 §2.2.
//
//   npm test
//
// Le studio dessine la carte dans le navigateur avec le même moteur que le
// service de rendu. Cette décision ne tient que si « le même » reste vrai :
// même version de fabric, même module de conversion, jamais une copie. Chacun
// de ces tests tombe le jour où l'une de ces conditions cesse de l'être — sans
// attendre qu'une carte imprimée diffère de ce que l'hôte a vu à l'écran.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const FRONT = fileURLToPath(new URL("..", import.meta.url));
const RENDU = fileURLToPath(new URL("../../rendu", import.meta.url));
const json = (chemin) => JSON.parse(readFileSync(chemin, "utf8"));

const fabricDe = (dossier) => ({
  demande: json(join(dossier, "package.json")).dependencies?.fabric,
  installe: json(join(dossier, "package-lock.json")).packages?.["node_modules/fabric"]?.version,
});

test("fabric : la même version des deux côtés, au verrou comme au manifeste", () => {
  const front = fabricDe(FRONT);
  const rendu = fabricDe(RENDU);
  assert.ok(front.installe, "fabric absent du verrou du front");
  assert.ok(rendu.installe, "fabric absent du verrou du rendu");
  assert.equal(front.installe, rendu.installe,
    `fabric ${front.installe} dans le navigateur, ${rendu.installe} sur le serveur`);
});

test("fabric est épinglé, jamais une plage", () => {
  // Une plage (`^7.4.0`) laisse `npm install` monter un seul des deux côtés :
  // le verrou divergerait au prochain ajout de paquet, sans que personne ait
  // décidé de changer de moteur.
  for (const [cote, dossier] of [["front", FRONT], ["rendu", RENDU]]) {
    const { demande, installe } = fabricDe(dossier);
    assert.equal(demande, installe, `${cote} : « ${demande} » n'est pas une version exacte`);
  }
});

test("le studio importe le module du rendu, par un alias qui ne vise que lui", async () => {
  const { MOTEUR_CARTE } = await import("../vite.config.js");
  assert.equal(MOTEUR_CARTE, join(RENDU, "document-vers-fabric.mjs"));
});

test("aucune copie du moteur dans le front", () => {
  // `versFabric` et `peuplerScene` ne se DÉFINISSENT qu'à un endroit. Les
  // importer est attendu ; les réécrire, c'est faire naître un second moteur.
  const definition = /(?:function|const|let)\s+(versFabric|peuplerScene)\b/;
  const fautifs = [];
  const parcourir = (dossier) => {
    for (const nom of readdirSync(dossier)) {
      const chemin = join(dossier, nom);
      if (statSync(chemin).isDirectory()) parcourir(chemin);
      else if (/\.(m?js|jsx)$/.test(nom) && definition.test(readFileSync(chemin, "utf8"))) {
        fautifs.push(chemin);
      }
    }
  };
  parcourir(join(FRONT, "src"));
  assert.deepEqual(fautifs, []);
});

test("l'image du front embarque le module partagé, à sa place relative", () => {
  // Sans cette ligne, le build Docker échoue — mais seulement au déploiement.
  const dockerfile = readFileSync(join(FRONT, "Dockerfile"), "utf8");
  assert.match(dockerfile,
    /^COPY rendu\/document-vers-fabric\.mjs \/app\/rendu\/document-vers-fabric\.mjs$/m);
  assert.match(dockerfile, /^WORKDIR \/app\/frontend$/m);
});
