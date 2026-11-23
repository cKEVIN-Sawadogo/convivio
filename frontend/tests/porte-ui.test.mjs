// LA PORTE DE L'ADR-009 DANS UN VRAI DOM (jsdom) : le geste de l'agent et la
// carte d'entrée de l'invité. Les règles elles-mêmes sont prouvées côté
// serveur (backend/tests/test_porte*.py) et par les vecteurs (porte.test.mjs) ;
// ici, ce que l'écran en fait.
import { test, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./ui/banc.mjs";

let B;
// Même contournement que connexion-google.test.mjs : sous esbuild, React se
// rabat sur un MessageChannel jamais fermé, et le fichier ne finissait pas.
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
// Démonter même quand un test échoue : un écran resté monté garde sa
// minuterie de rafraîchissement, et le fichier ne finirait jamais.
const montes = [];
afterEach(async () => { while (montes.length) await montes.pop()(); });

const attendre = () => B.act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const bouton = (hote, re) => [...hote.querySelectorAll("button")].find((b) => re.test(b.textContent));
async function cliquer(el) { await B.act(async () => { el.dispatchEvent(new B.dom.window.MouseEvent("click", { bubbles: true })); }); await attendre(); }

let enLigne = true;
Object.defineProperty(globalThis.navigator ?? {}, "onLine", { get: () => enLigne, configurable: true });

const MOMENTS = [{ id: "cere", nom: "Cérémonie", date: "", heure: "14:00", ordre: 1 },
  { id: "diner", nom: "Dîner", date: "", heure: "19:00", ordre: 2 }];

async function scanner({ regle = "refuser", peut_forcer = false, verifier, confirmer, codes }) {
  localStorage.clear();
  Object.defineProperty(B.dom.window.navigator, "onLine", { get: () => enLigne, configurable: true });
  const appels = [];
  const h = B.React.createElement;
  const hote = document.createElement("div");
  document.body.appendChild(hote);
  const racine = B.ReactDOM.createRoot(hote);
  const props = {
    id: "ev1", titre: "Awa & Moussa",
    fnCodes: async () => codes || [{ code: "A1", prenom: "Awa", nom: "Traoré", rsvp_reponse: "", rsvp_nb: 0, moments: ["diner"] }],
    fnPorte: async () => ({ regle, moments: MOMENTS, date: "2026-12-12", moment_courant: "diner", peut_forcer, entres: [] }),
    fnVerifier: async (qr, moment) => { appels.push(["verifier", qr, moment]); return verifier(qr, moment); },
    fnConfirmer: async (...a) => { appels.push(["confirmer", ...a]); return confirmer ? confirmer(...a) : { confirme: true }; },
  };
  await B.act(async () => { racine.render(h(B.MemoryRouter, null, h(B.VueScan, props))); });
  await attendre(); await attendre();
  // Faire entrer par le nom : le même chemin que le QR (traiter), sans caméra.
  const chercherPuisToucher = async () => {
    await cliquer(bouton(hote, /Chercher un nom/));
    // La feuille de recherche s'ouvre dans un portail, hors de l'hôte.
    const li = [...document.querySelectorAll(".jj-liste button")].find((b) => /Awa/.test(b.textContent));
    await cliquer(li);
  };
  let demonte = false;
  const fin = async () => { if (demonte) return; demonte = true; await B.act(async () => racine.unmount()); hote.remove(); };
  montes.push(fin);
  return { hote, appels, chercherPuisToucher, fin };
}

test("l'agent choisit son entrée parmi les moments, et le moment part avec la vérification", async () => {
  enLigne = true;
  const s = await scanner({ verifier: () => ({ autorise: true, verdict: "admettre", raison: "ok", invite: { code: "A1", prenom: "Awa", nom: "Traoré" }, moment: "diner" }) });
  const choix = s.hote.querySelector(".jj-entree select");
  assert.ok(choix, "le choix de l'entrée est affiché pour une fête à deux moments");
  assert.deepEqual([...choix.options].map((o) => o.value), ["cere", "diner"]);
  await s.chercherPuisToucher();
  assert.equal(s.appels[0][0], "verifier");
  assert.ok(["cere", "diner"].includes(s.appels[0][2]), "le moment est transmis");
  await s.fin();
});

test("refus de la règle sans droit de forcer : le nom, la raison, « appelez l'organisateur », aucun bouton pour forcer", async () => {
  enLigne = true;
  const s = await scanner({ verifier: () => ({ autorise: false, verdict: "refuser", raison: "sans_reponse", forcable: false,
    invite: { code: "A1", prenom: "Awa", nom: "Traoré" }, moment: "diner" }) });
  await s.chercherPuisToucher();
  const r = s.hote.querySelector(".jj-resultat");
  assert.match(r.textContent, /Entrée non prévue/);
  assert.match(r.textContent, /Awa Traoré/);
  assert.match(r.textContent, /pas encore répondu/);
  assert.match(r.textContent, /Appelez l'organisateur/);
  assert.ok(!bouton(s.hote, /Faire entrer quand même/));
  assert.ok(!s.appels.some((a) => a[0] === "confirmer"), "aucune arrivée inscrite");
  await s.fin();
});

test("passage forcé : le bouton n'apparaît qu'avec le droit, et demande « forcer » au serveur", async () => {
  enLigne = true;
  const s = await scanner({ verifier: () => ({ autorise: false, verdict: "refuser", raison: "a_decline", forcable: true,
    invite: { code: "A1", prenom: "Awa", nom: "Traoré" }, moment: "diner" }) });
  await s.chercherPuisToucher();
  await cliquer(bouton(s.hote, /Faire entrer quand même/));
  const conf = s.appels.find((a) => a[0] === "confirmer");
  assert.deepEqual(conf[5], { moment: "diner", forcer: true });
  assert.match(s.hote.querySelector(".jj-resultat").textContent, /Passage forcé/);
  await s.fin();
});

test("avertir : ambre, la raison, puis « Laisser entrer » inscrit l'arrivée sans la forcer", async () => {
  enLigne = true;
  const s = await scanner({ regle: "avertir", verifier: () => ({ autorise: true, verdict: "avertir", raison: "sans_reponse",
    invite: { code: "A1", prenom: "Awa", nom: "Traoré" }, moment: "diner" }) });
  await s.chercherPuisToucher();
  assert.match(s.hote.querySelector(".jj-resultat--deja").textContent, /À vérifier/);
  assert.ok(!s.appels.some((a) => a[0] === "confirmer"), "rien d'inscrit avant le geste de l'agent");
  await cliquer(bouton(s.hote, /Laisser entrer/));
  assert.deepEqual(s.appels.find((a) => a[0] === "confirmer")[5], { moment: "diner", forcer: false });
  await s.fin();
});

test("un REFUS du serveur à la confirmation ne bascule jamais hors ligne", async () => {
  // Avant l'ADR-009, toute exception basculait hors ligne : un refus
  // serait devenu une entrée gardée sur le téléphone.
  enLigne = true;
  const s = await scanner({
    regle: "avertir",
    verifier: () => ({ autorise: true, verdict: "avertir", raison: "sans_reponse", invite: { code: "A1", prenom: "Awa", nom: "Traoré" }, moment: "diner" }),
    confirmer: () => { throw Object.assign(new Error("sans_reponse"), { statut: 409, donnees: { erreur: "sans_reponse" } }); },
  });
  await s.chercherPuisToucher();
  await cliquer(bouton(s.hote, /Laisser entrer/));
  assert.equal(JSON.parse(localStorage.getItem("scanner_queue_ev1") || "[]").length, 0, "rien en file hors ligne");
  assert.match(s.hote.querySelector(".jj-resultat").textContent, /Entrée non prévue/);
  await s.fin();
});

test("hors ligne : la même règle, et l'arrivée part en file avec son moment", async () => {
  enLigne = false;
  const s = await scanner({ regle: "avertir", peut_forcer: false, verifier: () => { throw new Error("pas de réseau"); } });
  await s.chercherPuisToucher();
  assert.ok(!s.appels.some((a) => a[0] === "verifier"), "hors ligne, le serveur n'est pas appelé");
  assert.match(s.hote.querySelector(".jj-resultat").textContent, /À vérifier/);
  await cliquer(bouton(s.hote, /Laisser entrer/));
  const file = JSON.parse(localStorage.getItem("scanner_queue_ev1") || "[]");
  assert.equal(file.length, 1);
  assert.equal(file[0].code, "A1");
  assert.ok(["cere", "diner"].includes(file[0].moment));
  await s.fin();
});

test("hors ligne, règle « refuser » : rouge, et sans le droit, pas de passage forcé", async () => {
  enLigne = false;
  const s = await scanner({ regle: "refuser", peut_forcer: false, verifier: () => { throw new Error("pas de réseau"); } });
  await s.chercherPuisToucher();
  assert.match(s.hote.querySelector(".jj-resultat").textContent, /Entrée non prévue/);
  assert.ok(!bouton(s.hote, /Faire entrer quand même/));
  assert.equal(JSON.parse(localStorage.getItem("scanner_queue_ev1") || "[]").length, 0);
  await s.fin();
});

// --- La carte d'entrée de l'invité ------------------------------------------

async function carteEntree(reponse, statutQr = 200) {
  const h = B.React.createElement;
  globalThis.fetch = async () => ({ ok: statutQr === 200, status: statutQr,
    blob: async () => new B.dom.window.Blob(["png"], { type: "image/png" }) });
  const donnees = { evenement: { titre: "Fête", date: "2026-12-12", langues: ["fr"] },
    invite: { prenom: "Awa", nom: "Traoré", rsvp_reponse: reponse, rsvp_nb: 0, langue: "fr" }, refonte: {} };
  const source = { info: async () => donnees, qrUrl: () => "/api/rsvp/ev1/A1/qr.png", apercu: false };
  const hote = document.createElement("div");
  document.body.appendChild(hote);
  const racine = B.ReactDOM.createRoot(hote);
  await B.act(async () => {
    racine.render(h(B.MemoryRouter, null, h(B.EspaceInviteAvec, { section: "entree", source, demo: { id: "ev1", code: "A1" } })));
  });
  await attendre(); await attendre();
  let demonte = false;
  const fin = async () => { if (demonte) return; demonte = true; await B.act(async () => racine.unmount()); hote.remove(); };
  montes.push(fin);
  return { hote, fin };
}

test("sans « oui », pas de carte d'entrée, et le QR gardé dans le téléphone est effacé", async () => {
  localStorage.setItem("convivio.qr.demo", "data:image/png;base64,ANCIEN");
  const c = await carteEntree("");
  assert.match(c.hote.textContent, /Votre carte d'entrée apparaîtra ici/);
  assert.ok(!c.hote.querySelector("img"), "aucun QR affiché");
  assert.equal(localStorage.getItem("convivio.qr.demo"), null, "le QR gardé est effacé");
  await c.fin();
});

test("un « oui » que le serveur ne reconnaît plus (403) efface le QR gardé", async () => {
  localStorage.setItem("convivio.qr.demo", "data:image/png;base64,ANCIEN");
  const c = await carteEntree("present", 403);
  assert.equal(localStorage.getItem("convivio.qr.demo"), null);
  await c.fin();
});

// L'invité de marque (lot V1 de la vitrine) : l'agent le LIT à l'écran.
test("invité de marque : annoncé à l'entrée, en ligne", async () => {
  enLigne = true;
  const s = await scanner({ verifier: () => ({ autorise: true, verdict: "admettre", raison: "ok", marque: true,
    invite: { code: "A1", prenom: "Awa", nom: "Traoré" }, moment: "diner" }) });
  await s.chercherPuisToucher();
  assert.match(s.hote.querySelector(".jj-resultat").textContent, /Invité de marque : conduisez-le à sa place/);
  await s.fin();
});

test("invité de marque : annoncé même sur un refus, pour appeler vite l'hôte", async () => {
  enLigne = true;
  const s = await scanner({ verifier: () => ({ autorise: false, verdict: "refuser", raison: "sans_reponse", forcable: false, marque: true,
    invite: { code: "A1", prenom: "Awa", nom: "Traoré" }, moment: "diner" }) });
  await s.chercherPuisToucher();
  assert.match(s.hote.querySelector(".jj-resultat").textContent, /Invité de marque/);
  await s.fin();
});

test("invité de marque : annoncé hors ligne, depuis la liste gardée", async () => {
  enLigne = false;
  const s = await scanner({ regle: "admettre", verifier: () => { throw new Error("pas de réseau"); },
    codes: [{ code: "A1", prenom: "Awa", nom: "Traoré", rsvp_reponse: "present", rsvp_nb: 0, moments: ["diner"], marque: true }] });
  await s.chercherPuisToucher();
  assert.match(s.hote.querySelector(".jj-resultat").textContent, /Invité de marque/);
  await s.fin();
  enLigne = true;
});

test("un invité ordinaire n'est pas annoncé de marque", async () => {
  enLigne = true;
  const s = await scanner({ verifier: () => ({ autorise: true, verdict: "admettre", raison: "ok",
    invite: { code: "A1", prenom: "Awa", nom: "Traoré" }, moment: "diner" }) });
  await s.chercherPuisToucher();
  assert.doesNotMatch(s.hote.querySelector(".jj-resultat").textContent, /Invité de marque/);
  await s.fin();
});

// Accessibilité (2026-11-23) : le résultat couvre l'écran — le focus y entre
// et ce qui est derrière devient inerte, puis est rendu.
test("le résultat du scan est une boîte de dialogue : focus dedans, le reste inerte", async () => {
  enLigne = true;
  const s = await scanner({ verifier: () => ({ autorise: false, verdict: "refuser", raison: "sans_reponse", forcable: false,
    invite: { code: "A1", prenom: "Awa", nom: "Traoré" }, moment: "diner" }) });
  await s.chercherPuisToucher();
  const r = s.hote.querySelector(".jj-resultat");
  assert.equal(r.getAttribute("role"), "alertdialog");
  assert.equal(r.getAttribute("aria-modal"), "true");
  assert.ok(r.contains(document.activeElement) && document.activeElement.tagName === "BUTTON", "le focus est sur un geste du résultat");
  assert.ok(s.hote.querySelector(".jj-bas").closest("[inert]"), "les commandes cachées derrière sont inertes");
  await cliquer(bouton(s.hote, /Suivant|Ne pas|Réessayer|Rescanner|Scanner/));
  assert.ok(!s.hote.querySelector("[inert]"), "rendues en partant");
  await s.fin();
});
