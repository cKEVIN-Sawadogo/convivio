// LA PAGE DE L'INVITÉ (ADR-010, lot 3) : l'ambiance, l'ouverture de chaque
// fête, la carte. Les ambiances (contraste mesuré), les ouvertures par fête
// et la formule rendue sont prouvées côté serveur (backend/tests/
// test_ambiances.py) ; ici : ce que le site en fait.
import { test, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adressePolice, dejaOuverte, initiales, noterOuverte, stylesAmbiance } from "../src/invite/ambiance.js";
import page from "../src/textes/page.js";
import { LANGUES_TEXTES } from "../src/textes/index.js";
import { charger } from "./ui/banc.mjs";

const REGISTRE = JSON.parse(readFileSync(new URL("../../ambiances/ambiances.json", import.meta.url), "utf8"));
const AMB = REGISTRE.ambiances;

// --- Pur -----------------------------------------------------------------------

test("une ambiance claire passe l'espace en ivoire, une sombre en nuit", () => {
  assert.equal(stylesAmbiance(AMB.jardin).sombre, false);
  assert.equal(stylesAmbiance(AMB.minuit_champagne).sombre, true);
  const s = stylesAmbiance(AMB.ciel).style;
  assert.equal(s.background, AMB.ciel.fond);
  assert.equal(s["--texte"], AMB.ciel.encre);
  assert.equal(s["--or"], AMB.ciel.accent);
  assert.match(s["--police-titres"], /^"Cormorant Garamond".*Noto Naskh Arabic.*Noto Sans SC/);
  // Sans fiche (ancienne réponse du serveur) : la nuit de Convivio, rien de cassé.
  assert.deepEqual(stylesAmbiance(undefined), { sombre: true, style: {} });
});

test("les polices non chargées par index.html sont demandées à Google Fonts", () => {
  assert.equal(adressePolice("Outfit"), "");
  assert.equal(adressePolice("Cormorant Garamond"), "");
  assert.match(adressePolice("Playfair Display"), /^https:\/\/fonts\.googleapis\.com\/css2\?family=Playfair\+Display:/);
  // Chaque police d'ambiance est soit chargée, soit chargeable.
  for (const a of Object.values(AMB)) for (const f of [a.titre, a.texte]) assert.ok(typeof adressePolice(f) === "string");
});

test("les initiales du cachet", () => {
  assert.equal(initiales("Awa", "Moussa"), "A&M");
  assert.equal(initiales("", "", "gala annuel"), "G");
  assert.equal(initiales("", "", ""), "✦");
});

test("l'ouverture se note par invité, et un stockage refusé ne casse rien", () => {
  const m = new Map();
  const s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.equal(dejaOuverte("ev-A1", s), false);
  noterOuverte("ev-A1", s);
  assert.equal(dejaOuverte("ev-A1", s), true);
  assert.equal(dejaOuverte("ev-B2", s), false);
  const refuse = { getItem: () => { throw new Error("privé"); }, setItem: () => { throw new Error("privé"); } };
  assert.equal(dejaOuverte("x", refuse), false);
  assert.doesNotThrow(() => noterOuverte("x", refuse));
});

test("les textes de la page existent dans les six langues, non vides", () => {
  const cles = Object.keys(page.fr);
  for (const l of LANGUES_TEXTES) {
    assert.deepEqual(Object.keys(page[l]).sort(), [...cles].sort(), `clés différentes en ${l}`);
    for (const k of cles) assert.ok(String(page[l][k]).trim(), `${l} « ${k} » vide`);
  }
});

test("chaque ouverture du registre a son invitation à toucher (sauf l'hommage et la carte directe)", () => {
  const types = new Set(Object.entries(REGISTRE.ouvertures).filter(([k]) => !k.startsWith("_")).map(([, v]) => v));
  for (const o of types) {
    if (o === "lumiere" || o === "directe") continue;
    assert.ok(page.fr[`pg.toucher.${o}`], `pg.toucher.${o} manquant`);
  }
});

// --- Dans un vrai DOM ------------------------------------------------------------

let B;
const MessageChannelReel = globalThis.MessageChannel;
before(async () => {
  globalThis.MessageChannel = class {
    constructor() {
      const port1 = { onmessage: null };
      this.port1 = port1;
      this.port2 = { postMessage: (m) => setImmediate(() => port1.onmessage && port1.onmessage({ data: m })) };
    }
  };
  B = await charger();
});
after(() => { B.dom.window.close(); globalThis.MessageChannel = MessageChannelReel; });
const montes = [];
afterEach(async () => { while (montes.length) await montes.pop()(); });

const attendre = (ms = 0) => B.act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const bouton = (hote, re) => [...hote.querySelectorAll("button")].find((b) => re.test(b.textContent) || re.test(b.getAttribute("aria-label") || ""));
async function cliquer(el) { await B.act(async () => { el.dispatchEvent(new B.dom.window.MouseEvent("click", { bubbles: true })); }); await attendre(); }

function donnees(ouverture, ambiance = "minuit_champagne", { formule = "Mariam, voici votre invitation", reponse = "" } = {}) {
  return {
    phase: "avant",
    evenement: { type: "mariage", titre: "Awa & Moussa", nom_marie: "Awa", nom_mariee: "Moussa", texte_intro: "ont la joie de vous convier",
      date: "2026-12-12", ville: "Ouagadougou", langues: ["fr"], cagnotte_active: true, date_limite: "" },
    invite: { prenom: "Mariam", nom: "Ouédraogo", langue: "fr", rsvp_reponse: reponse },
    refonte: { moments: [] },
    carte: { ambiance: { id: ambiance, ...AMB[ambiance] }, tete: "ornement", formule, ouverture },
  };
}

async function page_(d, { jeton = "e1-A1", section = "" } = {}) {
  const h = B.React.createElement;
  const hote = document.createElement("div");
  document.body.appendChild(hote);
  const racine = B.ReactDOM.createRoot(hote);
  const source = { info: async () => d, apercu: false };
  await B.act(async () => { racine.render(h(B.MemoryRouter, null, h(B.EspaceInviteAvec, { jeton, section, source }))); });
  await attendre(); await attendre();
  let demonte = false;
  const fin = async () => { if (demonte) return; demonte = true; await B.act(async () => racine.unmount()); hote.remove(); };
  montes.push(fin);
  return { hote, fin };
}

test("mariage : l'enveloppe d'abord, « Passer » mène à la carte, et la seconde visite va droit à la carte", async () => {
  localStorage.clear();
  const p = await page_(donnees("enveloppe"));
  assert.ok(p.hote.querySelector(".pg-seuil--enveloppe"), "l'enveloppe est là");
  assert.match(p.hote.textContent, /Pour Mariam/);
  assert.ok(bouton(p.hote, /Ouvrir l'invitation/), "un vrai bouton, au clavier aussi");
  assert.ok(!/Je serai là/.test(p.hote.textContent), "la carte attend l'ouverture");
  await cliquer(bouton(p.hote, /^Passer$/));
  assert.ok(!p.hote.querySelector(".pg-seuil"));
  assert.match(p.hote.textContent, /Mariam, voici votre invitation/);
  assert.match(p.hote.textContent, /Je serai là/);
  assert.ok(!p.hote.querySelector(".iv-infos"), "aucun bloc d'infos pratiques sous la carte (D5)");
  await p.fin();
  const q = await page_(donnees("enveloppe"));
  assert.ok(!q.hote.querySelector(".pg-seuil"), "déjà ouverte sur cet appareil");
  await q.fin();
});

test("toucher l'ouverture joue l'animation puis montre la carte", async () => {
  localStorage.clear();
  const p = await page_(donnees("bougie", "jardin"), { jeton: "e2-B1" });
  assert.match(p.hote.textContent, /Toucher pour souffler la bougie/);
  await cliquer(bouton(p.hote, /Ouvrir l'invitation/));
  assert.ok(p.hote.querySelector(".pg-ouvre"), "l'animation joue");
  await attendre(1400);
  assert.match(p.hote.textContent, /Je serai là/);
  await p.fin();
});

test("hommage : aucun geste demandé, la carte vient seule", async () => {
  localStorage.clear();
  const p = await page_(donnees("lumiere", "blanc_nuage"), { jeton: "e3-C1" });
  assert.ok(p.hote.querySelector(".pg-seuil--lumiere"));
  assert.ok(!bouton(p.hote, /Ouvrir l'invitation/), "rien à toucher");
  await attendre(2000);
  assert.match(p.hote.textContent, /Je serai là/);
  await p.fin();
});

test("carte directe : pas d'ouverture ; l'ambiance claire habille tout l'espace ; sans formule, rien", async () => {
  localStorage.clear();
  const p = await page_(donnees("directe", "jardin", { formule: "" }), { jeton: "e4-D1" });
  assert.ok(!p.hote.querySelector(".pg-seuil"));
  const espace = p.hote.querySelector(".cv-invite");
  assert.equal(espace.getAttribute("data-ambiance"), "ivoire");
  assert.match(espace.getAttribute("style"), /--or: #9C3C58/i);
  assert.ok(!p.hote.querySelector(".pg-formule"));
  assert.match(p.hote.textContent, /Programme/);
  assert.match(p.hote.textContent, /Lieux/);
  assert.match(p.hote.textContent, /Cagnotte/);
  await p.fin();
});

test("un invité qui a déjà dit oui voit sa carte d'entrée, pas les deux boutons", async () => {
  localStorage.clear();
  const p = await page_(donnees("directe", "minuit_champagne", { reponse: "present" }), { jeton: "e5-E1" });
  assert.match(p.hote.textContent, /Ma carte d'entrée/);
  assert.ok(!/Je ne pourrai pas venir/.test(p.hote.textContent));
  await p.fin();
});

// CHANGER D'AVIS DANS LES DEUX SENS (2026-12-02). Défaut trouvé à l'essai en
// production : après un « oui », aucun lien ne menait à la page d'absence.
const lien = (hote, re) => [...hote.querySelectorAll("a")].find((a) => re.test(a.textContent));

test("après un « oui », la carte offre « Je ne pourrai plus venir », qui mène à la page d'absence", async () => {
  localStorage.clear();
  const p = await page_(donnees("directe", "minuit_champagne", { reponse: "present" }), { jeton: "e8-H1" });
  const a = lien(p.hote, /Je ne pourrai plus venir/);
  assert.ok(a, "le lien existe");
  assert.match(a.getAttribute("href"), /\/i\/e8-H1\/absent$/);
  assert.match(lien(p.hote, /Modifier ma réponse/).getAttribute("href"), /\/reponse$/, "modifier reste le formulaire du oui");
  await p.fin();
});

test("après un « non », la carte offre « Finalement, je serai là », qui mène au formulaire du oui", async () => {
  localStorage.clear();
  const p = await page_(donnees("directe", "minuit_champagne", { reponse: "absent" }), { jeton: "e9-I1" });
  const a = lien(p.hote, /Finalement, je serai là/);
  assert.ok(a, "le lien existe");
  assert.match(a.getAttribute("href"), /\/i\/e9-I1\/reponse$/);
  assert.ok(!lien(p.hote, /Je ne pourrai plus venir/), "pas de « plus venir » pour qui a déjà dit non");
  await p.fin();
});

test("le formulaire du « oui », rouvert par qui a déjà dit oui, offre aussi « Je ne pourrai plus venir »", async () => {
  localStorage.clear();
  const p = await page_(donnees("directe", "minuit_champagne", { reponse: "present" }), { jeton: "e10-J1", section: "reponse" });
  assert.match(p.hote.textContent, /Confirmer ma réponse/, "c'est bien le formulaire");
  const a = lien(p.hote, /Je ne pourrai plus venir/);
  assert.ok(a, "le lien est dans le formulaire");
  assert.match(a.getAttribute("href"), /\/absent$/);
  await p.fin();
  const q = await page_(donnees("directe", "minuit_champagne", { reponse: "" }), { jeton: "e11-K1", section: "reponse" });
  assert.ok(!lien(q.hote, /Je ne pourrai plus venir/), "pas pour une première réponse : la carte offre déjà « Je ne pourrai pas venir »");
  await q.fin();
});

test("le bandeau « mis à jour » ne paraît que si le serveur signale un changement", async () => {
  localStorage.clear();
  const sans = await page_(donnees("directe"), { jeton: "e6-F1" });
  assert.ok(!sans.hote.querySelector(".pg-change"), "aucun bandeau par défaut (D5)");
  await sans.fin();
  const d = donnees("directe");
  d.changements = [{ champ: "heure", moment: "Dîner", apres: "21:00" }];
  const avec = await page_(d, { jeton: "e7-G1" });
  const b = avec.hote.querySelector(".pg-change");
  assert.ok(b && b.getAttribute("role") === "status");
  assert.match(b.textContent, /Mis à jour depuis votre invitation/);
  assert.match(b.textContent, /Dîner : nouvelle heure/);
  await avec.fin();
});

test("carte importée : la carte en tête, rien de répété à l'œil, tout lisible par un lecteur d'écran (D5, D7)", async () => {
  localStorage.clear();
  const d = donnees("directe");
  d.carte.tete = "importee";
  d.carte.importee = { recto: { url: "/api/public/evenement/e8/carte/recto?v=abc", largeur: 1200, hauteur: 1700 },
    verso: { url: "/api/public/evenement/e8/carte/verso?v=def", largeur: 1200, hauteur: 1700 } };
  const p = await page_(d, { jeton: "e8-H1" });
  const img = p.hote.querySelector(".pg-importee img");
  assert.ok(img, "la carte importée est en tête");
  assert.match(img.getAttribute("src"), /\/carte\/recto\?v=abc$/);
  assert.equal(img.getAttribute("alt"), "Carte d'invitation : Awa & Moussa");
  const noms = p.hote.querySelector(".pg-noms");
  assert.ok(noms.closest(".cv-invisible"), "les noms ne sont pas répétés à l'œil, mais restent dans la page");
  assert.match(p.hote.textContent, /Je serai là/);
  await cliquer(bouton(p.hote, /Voir le verso/));
  assert.match(p.hote.querySelector(".pg-importee img").getAttribute("src"), /verso\?v=def$/);
  await p.fin();
});

test("fête surprise : la consigne de discrétion paraît, et seulement pour une surprise (lot V2)", async () => {
  localStorage.clear();
  const sans = await page_(donnees("directe"), { jeton: "e20-S1" });
  assert.ok(!sans.hote.querySelector(".pg-chut"), "rien pour une fête ordinaire");
  await sans.fin();
  const d = donnees("directe");
  d.evenement.surprise = true;
  d.evenement.chut = "Chut, c'est une surprise : n'en parlez pas à la personne fêtée et ne transférez pas ce lien.";
  const avec = await page_(d, { jeton: "e21-S2" });
  const n = avec.hote.querySelector(".pg-chut");
  assert.ok(n && n.getAttribute("role") === "note");
  assert.match(n.textContent, /ne transférez pas ce lien/);
  await avec.fin();
});

test("venir de loin : le programme montre les hébergements recommandés et le covoiturage (lot V2)", async () => {
  localStorage.clear();
  const sans = await page_(donnees("directe"), { jeton: "e30-L1", section: "programme" });
  assert.ok(!sans.hote.querySelector(".iv-loin"), "rien quand les hôtes n'ont rien recommandé");
  assert.doesNotMatch(sans.hote.textContent, /Covoiturage/);
  await sans.fin();
  const d = donnees("directe");
  d.evenement.hebergements = [{ nom: "Hôtel du Port", adresse: "1 quai Est", lien: "https://hotel.example/r", code: "AWAKOFI", note: "" }];
  d.evenement.covoiturage = true;
  const avec = await page_(d, { jeton: "e31-L2", section: "programme" });
  const bloc = avec.hote.querySelector(".iv-loin");
  assert.ok(bloc);
  assert.match(bloc.textContent, /Hôtel du Port/);
  assert.match(bloc.textContent, /AWAKOFI/);
  const a = bloc.querySelector("a");
  assert.equal(a.getAttribute("href"), "https://hotel.example/r");
  assert.match(a.getAttribute("rel"), /noopener/);
  const covoit = [...avec.hote.querySelectorAll("a")].find((x) => /Covoiturage/.test(x.textContent));
  assert.ok(covoit && /salons\?s=covoiturage$/.test(covoit.getAttribute("href")));
  await avec.fin();
});

test("un seul lien d'évitement : l'espace invité en porte un, la démo le laisse à sa page (audit 2026-11-23)", async () => {
  localStorage.clear();
  const p = await page_(donnees("directe"), { jeton: "e40-V1" });
  assert.equal(p.hote.querySelectorAll(".cv-evitement").length, 1);
  await p.fin();
  const h = B.React.createElement;
  const hote = document.createElement("div");
  document.body.appendChild(hote);
  const racine = B.ReactDOM.createRoot(hote);
  const source = { info: async () => donnees("directe"), apercu: false };
  await B.act(async () => { racine.render(h(B.MemoryRouter, null, h(B.EspaceInviteAvec, { section: "", source, demo: { id: "e41", code: "D1" } }))); });
  await attendre(); await attendre();
  assert.equal(hote.querySelectorAll(".cv-evitement").length, 0, "la démo place le sien avant son bandeau");
  await B.act(async () => racine.unmount()); hote.remove();
});
