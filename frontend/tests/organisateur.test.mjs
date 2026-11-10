// L'ESPACE DE LA FÊTE (ADR-006, lot 6·a) — ce que ces tests protègent :
//
//  - AUCUNE fonction de l'ancienne page à treize onglets ne se perd : chaque
//    panneau qu'elle affichait est rangé dans une section, et la section
//    l'affiche vraiment (le registre `sections.js` ne peut pas mentir sur ce
//    que rend EspaceFete.jsx) ;
//  - chaque tâche « À faire » calculée par le serveur ouvre une section qui
//    existe (le Python et le JavaScript sont tenus ensemble) ;
//  - les adresses sont stables (un lien partagé « /evenements/x/plan » doit
//    toujours ouvrir le plan de table) ;
//  - le temps relatif dit « hier » et « il y a 12 minutes ».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SECTIONS, A_FAIRE, adresse, sectionDe, tachesAFaire, titreFete } from "../src/organisateur/sections.js";
import { ilYa } from "../src/organisateur/temps.js";

const lire = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const espace = lire("../src/organisateur/EspaceFete.jsx");

// Ce que rendait pages/EventDetail.jsx avant le lot 6·a (13 onglets, plus la
// cagnotte logée dans l'onglet des réponses, le partage et la suppression).
const ANCIENS_PANNEAUX = [
  "OngletInfos", "OngletInvites", "InvitationsTab", "OngletPaiement", "OngletStats",
  "OngletRsvp", "PlanTable", "GaleriePanel", "BenedictionsPanel", "CotesPanel",
  "TrousseauPanel", "DonsPanel", "LivraisonPanel", "CagnotteOrga", "AccesPorte",
  "SupprimerFete",
];

function blocDuCas(cle) {
  const debut = espace.indexOf(`case "${cle}":`);
  assert.ok(debut >= 0, `EspaceFete ne traite pas la section « ${cle} »`);
  const suite = espace.slice(debut + 1);
  const fin = suite.search(/case "|default:/);
  return suite.slice(0, fin);
}

test("aucun panneau de l'ancienne page ne se perd", () => {
  const ranges = SECTIONS.flatMap((s) => s.panneaux);
  for (const p of ANCIENS_PANNEAUX) assert.ok(ranges.includes(p), `${p} n'a plus de section`);
});

test("chaque section affiche vraiment les panneaux qu'elle annonce", () => {
  for (const s of SECTIONS) {
    const bloc = blocDuCas(s.cle);
    for (const p of s.panneaux) assert.match(bloc, new RegExp(`<${p}\\b`), `${s.cle} n'affiche pas ${p}`);
  }
});

test("chaque tâche du serveur ouvre une section qui existe", () => {
  const py = lire("../../backend/tableau_bord.py");
  const cles = [...py.matchAll(/"cle": "(\w+)"/g)].map((m) => m[1]);
  assert.ok(cles.length >= 4, "tâches introuvables dans tableau_bord.py");
  for (const c of [...cles, "infos"]) {
    assert.ok(A_FAIRE[c], `tâche « ${c} » sans section`);
    assert.ok(SECTIONS.some((s) => s.cle === A_FAIRE[c]), `section « ${A_FAIRE[c]} » inconnue`);
  }
});

test("les adresses sont stables", () => {
  assert.equal(adresse("x", "tableau"), "/evenements/x");
  assert.equal(adresse("x", "plan"), "/evenements/x/plan");
  assert.equal(adresse("x", "jourj"), "/evenements/x/jour-j");
  assert.equal(sectionDe(undefined).cle, "tableau");
  assert.equal(sectionDe("jour-j").cle, "jourj");
  assert.equal(sectionDe("scanner"), null);
  assert.throws(() => adresse("x", "nimporte"));
  // Les chemins ne doivent pas avaler les pages fixes de la fête.
  for (const s of SECTIONS) assert.ok(!["scanner", "studio"].includes(s.chemin));
  const app = lire("../src/App.jsx");
  assert.match(app, /path="\/evenements\/:id" element=\{<Protected><EspaceFete \/>/);
  assert.match(app, /path="\/evenements\/:id\/:section" element=\{<Protected><EspaceFete \/>/);
});

test("« À faire » demande la date et le lieu quand ils manquent", () => {
  const r = { a_faire: [{ cle: "placer", n: 3 }, { cle: "inconnue", n: 1 }] };
  assert.deepEqual(tachesAFaire({ date_ceremonie: "", lieu_ceremonie: "x" }, r).map((x) => x.cle),
    ["infos", "placer"]);
  assert.deepEqual(tachesAFaire({ date_ceremonie: "2027-06-14", lieu_ceremonie: "x" }, r).map((x) => x.cle),
    ["placer"]);
  assert.equal(titreFete({ nom_marie: "Kofi", nom_mariee: "Awa" }), "Kofi & Awa");
  assert.equal(titreFete({ titre: "Gala" }), "Gala");
});

test("le temps se dit comme on le dit", () => {
  const maintenant = Date.parse("2027-04-12T12:00:00Z");
  assert.match(ilYa("2027-04-12T11:48:00Z", "fr", maintenant), /12 minutes/);
  assert.equal(ilYa("2027-04-11T12:00:00Z", "fr", maintenant), "hier");
  assert.equal(ilYa("2027-04-11T12:00:00Z", "en", maintenant), "yesterday");
  assert.equal(ilYa("pas une date", "fr", maintenant), "");
});

test("le singulier : « 1 a laissé un mot », pas « 1 ont laissé un mot »", async () => {
  const { cleSelonNombre } = await import("../src/i18n/pluriel.js");
  const { fr } = await import("../src/i18n/locales/fr.js");
  const { zh } = await import("../src/i18n/locales/zh.js");
  assert.equal(cleSelonNombre(fr, "fete.motsLaisses", { n: 1 }, "fr"), "fete.motsLaisses.un");
  assert.equal(cleSelonNombre(fr, "fete.motsLaisses", { n: 2 }, "fr"), "fete.motsLaisses");
  assert.equal(cleSelonNombre(fr, "fete.motsLaisses", { n: 0 }, "en"), "fete.motsLaisses");
  assert.equal(cleSelonNombre(zh, "fete.motsLaisses", { n: 1 }, "zh"), "fete.motsLaisses");
  assert.equal(cleSelonNombre(fr, "fete.reponses", { n: 1 }, "fr"), "fete.reponses");
  // Un singulier sans sa forme de base serait une clé morte.
  for (const k of Object.keys(fr).filter((k) => k.endsWith(".un"))) {
    assert.ok(k.slice(0, -3) in fr, `${k} sans forme de base`);
  }
});
