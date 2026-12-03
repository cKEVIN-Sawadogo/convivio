// LE MÊME QR, TOUJOURS DEVANT LA CAMÉRA (2026-12-03). La caméra lit 24 images
// par seconde : un invité qui tient son téléphone deux secondes de trop était
// lu une seconde fois juste après « Bienvenue », et l'écran passait à « Déjà
// entré » (vu en filmant la vidéo de présentation, ADR-010 §9). Un QR qui
// reste dans le champ est UNE présentation, pas plusieurs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DELAI_RELECTURE, lecteurCamera } from "../src/scan/relecture.js";

function banc() {
  let maintenant = 1_000_000;
  const lus = [];
  const lu = lecteurCamera((txt) => lus.push(txt), () => maintenant);
  return { lu, lus, avancer: (ms) => { maintenant += ms; } };
}

test("la première lecture d'un QR passe", () => {
  const b = banc();
  b.lu("QR-CAMILLE");
  assert.deepEqual(b.lus, ["QR-CAMILLE"]);
});

test("le même QR relu pendant qu'il reste devant la caméra est ignoré, même longtemps", () => {
  const b = banc();
  b.lu("QR-CAMILLE");
  // L'agent prend 10 s pour choisir « 2 » ; la caméra voit le QR sans arrêt.
  for (let i = 0; i < 100; i++) { b.avancer(100); b.lu("QR-CAMILLE"); }
  assert.deepEqual(b.lus, ["QR-CAMILLE"], "une seule présentation");
});

test("le même QR, montré de nouveau après être sorti du champ, est relu (le « déjà entré » reste possible)", () => {
  const b = banc();
  b.lu("QR-CAMILLE");
  b.avancer(DELAI_RELECTURE + 1);
  b.lu("QR-CAMILLE");
  assert.deepEqual(b.lus, ["QR-CAMILLE", "QR-CAMILLE"]);
});

test("un AUTRE QR passe tout de suite : la file de l'entrée n'attend pas", () => {
  const b = banc();
  b.lu("QR-CAMILLE");
  b.avancer(50);
  b.lu("QR-MOUSSA");
  assert.deepEqual(b.lus, ["QR-CAMILLE", "QR-MOUSSA"]);
});

test("le délai reste court (au plus 4 s) : il ne doit pas gêner un vrai second passage", () => {
  assert.ok(DELAI_RELECTURE >= 1500 && DELAI_RELECTURE <= 4000, String(DELAI_RELECTURE));
});

test("la caméra du scanner lit par ce filtre (et non directement par traiter)", () => {
  const src = readFileSync(new URL("../src/scan/useScanneur.js", import.meta.url), "utf8");
  assert.match(src, /const lu = lecteurCamera\(/, "le rappel de la caméra doit passer par lecteurCamera");
  for (const appel of src.matchAll(/sc\.start\(([^;]+)\);/g)) assert.match(appel[1], /,\s*lu,/, `sc.start sans le filtre : ${appel[0]}`);
});
