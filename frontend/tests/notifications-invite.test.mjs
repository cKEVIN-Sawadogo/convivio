// LES NOTIFICATIONS DU TÉLÉPHONE DE L'INVITÉ (ADR-012, 2026-11-24), dans un
// vrai DOM. Le serveur est prouvé dans backend/tests/test_notifications_invites.py.
//   - activer : autorisation AU CLIC, abonnement envoyé par SON lien, avec sa langue ;
//   - les trois choix, cochés, et décocher envoie le choix au serveur ;
//   - un téléphone abonné pour un AUTRE invité ne compte pas pour celui-ci ;
//   - désactiver ne coupe que CET invité (l'abonnement du navigateur reste) ;
//   - le manifeste de la page est celui de CET invité, et revient en partant.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./ui/banc.mjs";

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

const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36";
const CLE = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
const TOUT = { annonces: true, changements: true, publications: true };

function navigateur({ permission = "default", abonnement = null, prefsServeur = null }) {
  const appels = [];
  const w = B.dom.window;
  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/tel", toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/tel", keys: { p256dh: "P", auth: "A" } }),
    unsubscribe: async () => { appels.push(["unsubscribe"]); return true; } };
  let actuel = abonnement ? sub : null;
  const reg = { pushManager: { getSubscription: async () => actuel, subscribe: async () => { appels.push(["subscribe"]); actuel = sub; return sub; } } };
  const Notification = { permission, requestPermission: async () => { appels.push(["permission"]); Notification.permission = "granted"; return "granted"; } };
  Object.defineProperty(w.navigator, "userAgent", { value: ANDROID, configurable: true });
  Object.defineProperty(w.navigator, "serviceWorker", { value: { register: async () => reg, ready: Promise.resolve(reg) }, configurable: true });
  w.PushManager = function PushManager() {};
  w.Notification = Notification;
  globalThis.Notification = Notification;
  w.matchMedia = () => ({ matches: false });
  B.viderCacheApi();
  let prefs = prefsServeur;
  globalThis.fetch = async (url, init = {}) => {
    const chemin = String(url).replace(/^.*\/api/, "/api");
    const corps = init.body ? JSON.parse(init.body) : undefined;
    appels.push([init.method || "GET", chemin, corps]);
    let r = { ok: true };
    if (chemin.endsWith("/api/push/cle")) r = { actif: true, cle: CLE };
    else if (chemin.endsWith("/push/lire")) r = { preferences: prefs };
    else if (chemin.endsWith("/push") && init.method === "POST") { prefs = { ...(prefs || TOUT), ...(corps.preferences || {}) }; r = { preferences: prefs }; }
    else if (chemin.endsWith("/push/essai")) r = { appareils: 1 };
    else if (chemin.endsWith("/push") && init.method === "DELETE") r = { retire: true };
    return { ok: true, status: 200, json: async () => r, text: async () => JSON.stringify(r), headers: new Map([["content-type", "application/json"]]) };
  };
  return appels;
}

const attendre = async () => { for (let i = 0; i < 5; i++) await B.act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

async function rendre(props) {
  const h = B.React.createElement;
  const hote = document.createElement("div");
  document.body.appendChild(hote);
  const racine = B.ReactDOM.createRoot(hote);
  await B.act(async () => { racine.render(h(B.MemoryRouter, null, h(B.NotificationsInvite, props))); });
  await attendre();
  return { hote, fin: async () => { await B.act(async () => racine.unmount()); hote.remove(); } };
}

const bouton = (hote, texte) => [...hote.querySelectorAll("button")].find((b) => b.textContent.includes(texte));
const interrupteurs = (hote) => [...hote.querySelectorAll('input[role="switch"]')];

test("activer par SON lien, avec sa langue ; les trois choix sont cochés ; décocher part au serveur", async () => {
  const appels = navigateur({});
  const { hote, fin } = await rendre({ jeton: "ev1-A1~sig" });
  assert.ok(!appels.some(([a]) => a === "permission"), "jamais de demande spontanée");
  await B.act(async () => { bouton(hote, "Être prévenu").click(); });
  await attendre();
  const envoi = appels.find(([m, u]) => m === "POST" && u === "/api/fil/ev1-A1~sig/push");
  assert.deepEqual(envoi[2], { endpoint: "https://fcm.googleapis.com/fcm/send/tel", keys: { p256dh: "P", auth: "A" }, langue: "fr" });
  const cases = interrupteurs(hote);
  assert.equal(cases.length, 3);
  assert.ok(cases.every((c) => c.checked), "tout est coché par défaut");
  assert.match(hote.textContent, /Annonces des hôtes/);
  assert.match(hote.textContent, /Changements d'heure ou de lieu/);
  assert.match(hote.textContent, /Photos et messages des invités/);
  await B.act(async () => { cases[2].click(); });
  await attendre();
  const choix = appels.filter(([m, u]) => m === "POST" && u === "/api/fil/ev1-A1~sig/push").at(-1);
  assert.deepEqual(choix[2].preferences, { publications: false });
  assert.equal(interrupteurs(hote)[2].checked, false);
  await fin();
});

test("un téléphone abonné pour un AUTRE invité ne compte pas : celui-ci voit le bouton", async () => {
  navigateur({ permission: "granted", abonnement: true, prefsServeur: null });
  const { hote, fin } = await rendre({ jeton: "ev1-B2~sig" });
  assert.ok(bouton(hote, "Être prévenu"), "pas abonné pour CE lien");
  await fin();
});

test("déjà abonné : ses choix reviennent ; désactiver ne coupe que lui", async () => {
  const appels = navigateur({ permission: "granted", abonnement: true, prefsServeur: { annonces: true, changements: false, publications: true } });
  const { hote, fin } = await rendre({ jeton: "ev1-A1~sig" });
  assert.deepEqual(interrupteurs(hote).map((c) => c.checked), [true, false, true]);
  await B.act(async () => { bouton(hote, "Ne plus être prévenu ici").click(); });
  await attendre();
  assert.ok(appels.some(([m, u, c]) => m === "DELETE" && u === "/api/fil/ev1-A1~sig/push" && c.endpoint.endsWith("/tel")));
  assert.ok(!appels.some(([a]) => a === "unsubscribe"), "l'abonnement du navigateur reste (un autre invité, l'organisateur…)");
  assert.ok(bouton(hote, "Être prévenu"));
  await fin();
});

test("en haut du fil : rien une fois activé", async () => {
  navigateur({ permission: "granted", abonnement: true, prefsServeur: TOUT });
  const { hote, fin } = await rendre({ jeton: "ev1-A1~sig", compacte: true });
  assert.equal(hote.textContent, "");
  await fin();
});

test("le manifeste de la page est celui de CET invité, et revient en partant", async () => {
  const lien = document.createElement("link");
  lien.setAttribute("rel", "manifest");
  lien.setAttribute("href", "/manifest.webmanifest");
  document.head.appendChild(lien);
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({}), blob: async () => new B.dom.window.Blob([""]) });
  const donnees = { evenement: { titre: "Fête", date: "2026-12-12", langues: ["fr"] },
    invite: { prenom: "Awa", nom: "Traoré", rsvp_reponse: "", rsvp_nb: 0, langue: "fr" }, refonte: {} };
  const source = { info: async () => donnees, qrUrl: () => "", apercu: false };
  const h = B.React.createElement;
  const hote = document.createElement("div");
  document.body.appendChild(hote);
  const racine = B.ReactDOM.createRoot(hote);
  await B.act(async () => { racine.render(h(B.MemoryRouter, null, h(B.EspaceInviteAvec, { jeton: "ev1-A1~sig", section: "entree", source }))); });
  await attendre();
  assert.match(lien.getAttribute("href"), /\/api\/fil\/ev1-A1~sig\/manifeste\.webmanifest$/);
  await B.act(async () => racine.unmount());
  hote.remove();
  assert.equal(lien.getAttribute("href"), "/manifest.webmanifest");
  // L'aperçu de l'organisateur ne touche pas au manifeste.
  const hote2 = document.createElement("div");
  document.body.appendChild(hote2);
  const racine2 = B.ReactDOM.createRoot(hote2);
  await B.act(async () => { racine2.render(h(B.MemoryRouter, null, h(B.EspaceInviteAvec, { jeton: "ev1-A1~sig", section: "entree", source: { ...source, apercu: true } }))); });
  await attendre();
  assert.equal(lien.getAttribute("href"), "/manifest.webmanifest");
  await B.act(async () => racine2.unmount());
  hote2.remove();
  lien.remove();
});
