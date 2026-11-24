// LES NOTIFICATIONS DU TÉLÉPHONE (ADR-011, 2026-11-24), côté navigateur.
//
// Trois choses prouvées ici (le serveur l'est dans
// backend/tests/test_notifications.py et test_push_web.py) :
//   1. l'état montré à l'organisateur selon ce que son navigateur sait faire
//      (iPhone pas encore installé, notifications bloquées, actif…) ;
//   2. le service worker (public/sw.js) : il affiche le message, garde une
//      étiquette par événement, et ses boutons appellent le serveur avec le
//      jeton — ou, en cas d'échec, ouvrent la page où décider ;
//   3. la carte « Être prévenu sur ce téléphone », dans un vrai DOM.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { capacites, etat, cleEnOctets, memeCle } from "../src/orga/fete/push.js";
import { charger } from "./ui/banc.mjs";

// --- 1. L'état ---------------------------------------------------------------

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1";
const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.4 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36";
const fen = (standalone, api = true) => ({
  matchMedia: () => ({ matches: standalone }), ...(api ? { PushManager: 1, Notification: 1 } : {}),
});

test("l'iPhone et l'iPad non installés sont guidés ; installés, ils ont l'API", () => {
  assert.deepEqual(capacites({ userAgent: IPHONE }, fen(false, false)), { ios: true, installe: false, api: false });
  assert.equal(capacites({ userAgent: IPAD, maxTouchPoints: 5 }, fen(false, false)).ios, true, "iPadOS se dit Mac");
  assert.equal(capacites({ userAgent: IPAD, maxTouchPoints: 0 }, fen(false)).ios, false, "un vrai Mac n'est pas un iPad");
  const installe = capacites({ userAgent: IPHONE, serviceWorker: {} }, fen(true));
  assert.deepEqual(installe, { ios: true, installe: true, api: true });
  assert.equal(etat({ serveurActif: true, ...capacites({ userAgent: IPHONE }, fen(false, false)), permission: "default", abonne: false }),
    "ios-a-installer");
});

test("les états : indisponible, non supporté, refusé, inactif, actif", () => {
  const android = capacites({ userAgent: ANDROID, serviceWorker: {} }, fen(false));
  assert.equal(etat({ serveurActif: false, ...android, permission: "granted", abonne: true }), "indisponible");
  assert.equal(etat({ serveurActif: true, ios: false, installe: false, api: false, permission: "default" }), "non-supporte");
  assert.equal(etat({ serveurActif: true, ...android, permission: "denied", abonne: false }), "refuse");
  assert.equal(etat({ serveurActif: true, ...android, permission: "default", abonne: false }), "inactif");
  assert.equal(etat({ serveurActif: true, ...android, permission: "granted", abonne: false }), "inactif");
  assert.equal(etat({ serveurActif: true, ...android, permission: "granted", abonne: true }), "actif");
  assert.equal(etat({ serveurActif: true, ...android, permission: "default", abonne: true }), "inactif",
    "autorisation retirée dans les réglages : plus actif, même si un abonnement traîne");
});

test("la clé du serveur se lit en octets et un changement de clé se voit", () => {
  const cle = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
  const o = cleEnOctets(cle);
  assert.equal(o.length, 65);
  assert.equal(o[0], 4, "point non compressé");
  assert.equal(memeCle({ options: { applicationServerKey: o.buffer } }, o), true);
  const autre = o.slice(); autre[10] ^= 1;
  assert.equal(memeCle({ options: { applicationServerKey: autre.buffer } }, o), false);
});

// --- 2. Le service worker ----------------------------------------------------

function serviceWorker({ fetchOk = true, fenetres = [] } = {}) {
  const ecoute = {};
  const vu = { notifications: [], appels: [], ouvertes: [], navigations: [] };
  const self = {
    location: { origin: "https://conviviotech.com" },
    addEventListener: (type, f) => { ecoute[type] = f; },
    skipWaiting: () => {},
    clients: {
      claim: async () => {},
      matchAll: async () => fenetres.map((url) => ({
        url, focus: async function () { return this; },
        navigate: async (u) => { vu.navigations.push(u); },
      })),
      openWindow: async (u) => { vu.ouvertes.push(u); },
    },
    registration: { showNotification: async (titre, options) => { vu.notifications.push({ titre, options }); } },
  };
  const fetch = async (url, init) => {
    vu.appels.push({ url, corps: JSON.parse(init.body) });
    if (fetchOk === "panne") throw new Error("hors ligne");
    return { ok: fetchOk };
  };
  new Function("self", "fetch", readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"))(self, fetch);
  const attendre = [];
  const ev = (extra) => ({ waitUntil: (p) => attendre.push(p), ...extra });
  return {
    vu,
    async push(message) { ecoute.push(ev({ data: { json: () => message, text: () => JSON.stringify(message) } })); await Promise.all(attendre); },
    async toucher(notification, action = "") {
      let fermee = false;
      ecoute.notificationclick(ev({ action, notification: { ...notification, close: () => { fermee = true; } } }));
      await Promise.all(attendre);
      return fermee;
    },
  };
}

test("le service worker affiche le message avec son étiquette et ses boutons", async () => {
  const sw = serviceWorker();
  await sw.push({ titre: "Photo à valider · Awa & Kofi", corps: "Mariam vient d'en ajouter.", url: "/f/e1/souvenirs",
    tag: "photo_attente-m1-", jeton: "J", actions: [{ action: "accepter", titre: "Accepter" }, { action: "retirer", titre: "Retirer" }] });
  const [n] = sw.vu.notifications;
  assert.equal(n.titre, "Photo à valider · Awa & Kofi");
  assert.equal(n.options.tag, "photo_attente-m1-");
  assert.deepEqual(n.options.actions, [{ action: "accepter", title: "Accepter" }, { action: "retirer", title: "Retirer" }]);
  assert.deepEqual(n.options.data, { url: "/f/e1/souvenirs", jeton: "J" });
});

test("un bouton décide sans ouvrir l'application ; s'il échoue, la page où décider s'ouvre", async () => {
  const notif = { data: { url: "/f/e1/souvenirs", jeton: "J" } };
  const ok = serviceWorker();
  assert.equal(await ok.toucher(notif, "accepter"), true, "la notification se ferme");
  assert.deepEqual(ok.vu.appels, [{ url: "/api/push/action", corps: { jeton: "J", decision: "accepter" } }]);
  assert.deepEqual(ok.vu.ouvertes, []);
  const refuse = serviceWorker({ fetchOk: false });
  await refuse.toucher(notif, "retirer");
  assert.deepEqual(refuse.vu.ouvertes, ["https://conviviotech.com/f/e1/souvenirs"]);
  const panne = serviceWorker({ fetchOk: "panne" });
  await panne.toucher(notif, "retirer");
  assert.deepEqual(panne.vu.ouvertes, ["https://conviviotech.com/f/e1/souvenirs"]);
});

test("toucher la notification ouvre la page, ou y emmène la fenêtre déjà ouverte", async () => {
  const seule = serviceWorker();
  await seule.toucher({ data: { url: "/f/e1/invites" } });
  assert.deepEqual(seule.vu.ouvertes, ["https://conviviotech.com/f/e1/invites"]);
  const ouverte = serviceWorker({ fenetres: ["https://conviviotech.com/mes-fetes"] });
  await ouverte.toucher({ data: { url: "/f/e1/invites" } });
  assert.deepEqual(ouverte.vu.navigations, ["https://conviviotech.com/f/e1/invites"]);
  assert.deepEqual(ouverte.vu.ouvertes, []);
});

// --- 3. La carte, dans un vrai DOM -------------------------------------------

let B;
const MessageChannelReel = globalThis.MessageChannel;
before(async () => {
  // Même contournement que connexion-google.test.mjs : React empaqueté se
  // rabat sur un MessageChannel jamais fermé, qui retient le processus.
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

function navigateur({ actif = true, ua = ANDROID, permission = "default", reponse = "granted", abonnement = null, installe = false }) {
  const appels = [];
  const w = B.dom.window;
  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/x", toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: "P", auth: "A" } }), unsubscribe: async () => true };
  let actuel = abonnement;
  const reg = { pushManager: { getSubscription: async () => actuel, subscribe: async (o) => { appels.push(["subscribe", o.userVisibleOnly]); actuel = sub; return sub; } } };
  const Notification = { permission, requestPermission: async () => { appels.push(["permission"]); Notification.permission = reponse; return reponse; } };
  Object.defineProperty(w.navigator, "userAgent", { value: ua, configurable: true });
  Object.defineProperty(w.navigator, "serviceWorker", { value: { register: async (u) => { appels.push(["register", u]); return reg; }, ready: Promise.resolve(reg) }, configurable: true });
  w.PushManager = function PushManager() {};
  w.Notification = Notification;
  globalThis.Notification = Notification;
  w.matchMedia = () => ({ matches: installe });
  B.viderCacheApi();
  globalThis.fetch = async (url, init = {}) => {
    appels.push([init.method || "GET", String(url).replace(/^.*\/api/, "/api"), init.body ? JSON.parse(init.body) : undefined]);
    const corps = String(url).endsWith("/api/push/cle") ? { actif, cle: actif ? "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8" : null }
      : String(url).endsWith("/api/push/essai") ? { appareils: 1 } : { ok: true };
    return { ok: true, status: 200, json: async () => corps, text: async () => JSON.stringify(corps), headers: new Map([["content-type", "application/json"]]) };
  };
  return appels;
}

async function rendre(props = {}) {
  const h = B.React.createElement;
  const hote = document.createElement("div");
  document.body.appendChild(hote);
  const racine = B.ReactDOM.createRoot(hote);
  await B.act(async () => { racine.render(h(B.MemoryRouter, null, h(B.AuthProvider, null, h(B.Notifications, props)))); });
  for (let i = 0; i < 4; i++) await B.act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return { hote, fin: async () => { await B.act(async () => racine.unmount()); hote.remove(); } };
}

const bouton = (hote, texte) => [...hote.querySelectorAll("button")].find((b) => b.textContent.includes(texte));

test("serveur sans clé : la carte n'apparaît pas", async () => {
  navigateur({ actif: false });
  const { hote, fin } = await rendre();
  assert.equal(hote.textContent, "");
  await fin();
});

test("activer : l'autorisation est demandée AU CLIC, puis l'abonnement part au serveur", async () => {
  const appels = navigateur({});
  const { hote, fin } = await rendre({ compacte: true });
  assert.ok(!appels.some(([a]) => a === "permission"), "jamais de demande spontanée");
  const b = bouton(hote, "Activer sur ce téléphone");
  assert.ok(b, "le bouton d'activation est là");
  await B.act(async () => { b.click(); });
  for (let i = 0; i < 4; i++) await B.act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  assert.deepEqual(appels.filter(([a]) => a === "permission" || a === "subscribe"), [["permission"], ["subscribe", true]]);
  const envoi = appels.find(([m, u]) => m === "POST" && u === "/api/push/abonnements");
  assert.deepEqual(envoi[2], { endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: "P", auth: "A" } });
  assert.match(hote.textContent, /C'est activé/);
  await fin();
});

test("refusé au clic : la carte explique comment débloquer", async () => {
  navigateur({ reponse: "denied" });
  const { hote, fin } = await rendre();
  await B.act(async () => { bouton(hote, "Activer").click(); });
  for (let i = 0; i < 4; i++) await B.act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  assert.match(hote.textContent, /bloquées sur cet appareil/);
  await fin();
});

test("iPhone pas encore sur l'écran d'accueil : les trois étapes, pas de bouton", async () => {
  navigateur({ ua: IPHONE });
  const { hote, fin } = await rendre({ compacte: true });
  assert.equal(hote.querySelectorAll(".nt-etapes li").length, 3);
  assert.match(hote.textContent, /Sur l'écran d'accueil/);
  assert.equal(bouton(hote, "Activer"), undefined);
  await fin();
});

test("déjà actif : rien sur le tableau de bord ; dans les réglages, l'essai et la désactivation", async () => {
  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/x", toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: "P", auth: "A" } }), unsubscribe: async () => true };
  let appels = navigateur({ permission: "granted", abonnement: sub });
  const compacte = await rendre({ compacte: true });
  assert.equal(compacte.hote.textContent, "", "une fois activé, plus de rappel");
  assert.ok(appels.some(([m, u]) => m === "POST" && u === "/api/push/abonnements"), "l'appareil est redonné au serveur");
  await compacte.fin();
  appels = navigateur({ permission: "granted", abonnement: sub });
  const { hote, fin } = await rendre();
  await B.act(async () => { bouton(hote, "Envoyer un essai").click(); });
  for (let i = 0; i < 4; i++) await B.act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  assert.match(hote.textContent, /Essai envoyé/);
  await B.act(async () => { bouton(hote, "Ne plus être prévenu ici").click(); });
  for (let i = 0; i < 4; i++) await B.act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  assert.ok(appels.some(([m, u, c]) => m === "DELETE" && u === "/api/push/abonnements" && c.endpoint.endsWith("/x")));
  assert.ok(bouton(hote, "Activer"), "revenu à l'état inactif");
  await fin();
});

test("une erreur du navigateur n'est jamais montrée brute ; un refus mène à l'état bloqué", async () => {
  navigateur({});
  const reg = await navigator.serviceWorker.ready;
  reg.pushManager.subscribe = async () => { throw Object.assign(new Error("Registration failed - permission denied"), { name: "NotAllowedError" }); };
  const { hote, fin } = await rendre();
  await B.act(async () => { bouton(hote, "Activer").click(); });
  for (let i = 0; i < 4; i++) await B.act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  assert.doesNotMatch(hote.textContent, /Registration failed/);
  assert.match(hote.textContent, /L'activation n'a pas abouti/);
  assert.match(hote.textContent, /bloquées sur cet appareil/);
  await fin();
});
