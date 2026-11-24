// LE MENU D'UN MESSAGE (ADR-013, 2026-11-24), dans un vrai DOM. Le serveur
// est prouvé dans backend/tests/test_menu_messages.py.
//   - l'appui long ouvre (pas un défilement, pas un tapotement) ; le clic droit aussi ;
//   - six réactions, la mienne marquée ; la même une seconde fois l'enlève ;
//   - Supprimer demande confirmation ; Échap ferme ;
//   - dans un salon : répondre en citant, signaler avec un motif, supprimer
//     seulement le sien ; les hôtes retirent tout et ne réagissent pas.
import { test, before, after, afterEach } from "node:test";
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
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });
});
after(() => { B.dom.window.close(); globalThis.MessageChannel = MessageChannelReel; });
const montes = [];
afterEach(async () => { while (montes.length) await montes.pop()(); });

const attendre = async (ms = 0) => { await B.act(async () => { await new Promise((r) => setTimeout(r, ms)); }); };

async function monter(element) {
  const hote = document.createElement("div");
  document.body.appendChild(hote);
  const racine = B.ReactDOM.createRoot(hote);
  await B.act(async () => { racine.render(B.React.createElement(B.MemoryRouter, null, element)); });
  await attendre();
  let fini = false;
  const fin = async () => { if (fini) return; fini = true; await B.act(async () => racine.unmount()); hote.remove(); };
  montes.push(fin);
  return { hote, fin };
}

const pointeur = (type, x, y, extra = {}) => {
  const e = new B.dom.window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, ...extra });
  Object.defineProperty(e, "pointerType", { value: "touch" });
  return e;
};
const bouton = (racine, texte) => [...racine.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") || b.textContent).includes(texte));

// --- 1. L'appui long ------------------------------------------------------------

function Cible({ onOuvrir }) {
  const gestes = B.useAppuiLong(onOuvrir);
  return B.React.createElement("p", { className: "cible", ...gestes }, "Message");
}

test("l'appui long ouvre ; un doigt qui défile ou un tapotement n'ouvre rien ; le clic droit ouvre", async () => {
  let ouvert = 0;
  const { hote } = await monter(B.React.createElement(Cible, { onOuvrir: () => { ouvert++; } }));
  const p = hote.querySelector(".cible");
  // Tapotement : on lève le doigt avant le délai.
  await B.act(async () => { p.dispatchEvent(pointeur("pointerdown", 10, 10)); });
  await attendre(100);
  await B.act(async () => { p.dispatchEvent(pointeur("pointerup", 10, 10)); });
  await attendre(500);
  assert.equal(ouvert, 0, "un tapotement n'ouvre pas");
  // Défilement : le doigt bouge de plus de 10 px.
  await B.act(async () => { p.dispatchEvent(pointeur("pointerdown", 10, 10)); p.dispatchEvent(pointeur("pointermove", 10, 40)); });
  await attendre(500);
  assert.equal(ouvert, 0, "faire défiler n'ouvre pas");
  // Appui long.
  await B.act(async () => { p.dispatchEvent(pointeur("pointerdown", 10, 10)); });
  await attendre(500);
  assert.equal(ouvert, 1, "l'appui long ouvre");
  // Clic droit (souris) : tout de suite, et le menu du système ne s'ouvre pas.
  const droit = pointeur("contextmenu", 10, 10);
  await B.act(async () => { p.dispatchEvent(droit); });
  assert.equal(ouvert, 2);
  assert.equal(droit.defaultPrevented, true);
});

// --- 2. Le menu -----------------------------------------------------------------

test("six réactions, la mienne marquée ; la même l'enlève ; une autre la remplace", async () => {
  const vus = [];
  let fermes = 0;
  const { hote } = await monter(B.React.createElement(B.MenuMessage, {
    maReaction: "rire", onReagir: (c) => vus.push(c), onFermer: () => { fermes++; }, actions: [] }));
  const reactions = [...hote.querySelectorAll(".mm-reaction")];
  assert.deepEqual(reactions.map((b) => b.textContent), ["👍", "❤️", "😂", "😮", "😢", "🙏"]);
  assert.deepEqual(reactions.map((b) => b.getAttribute("aria-pressed")), ["false", "false", "true", "false", "false", "false"]);
  assert.ok(reactions.every((b) => b.getAttribute("aria-label")), "chaque émoji a un nom pour les lecteurs d'écran");
  assert.ok(!hote.textContent.includes("+"), "pas de « + » (décision de Christian)");
  await B.act(async () => { reactions[2].click(); });
  await B.act(async () => { reactions[5].click(); });
  assert.deepEqual(vus, [null, "priere"]);
  assert.equal(fermes, 2, "réagir ferme le menu");
  assert.equal(document.activeElement, reactions[0], "le focus entre dans le menu");
});

test("Supprimer demande confirmation ; Échap ferme", async () => {
  let supprime = 0, fermes = 0;
  const { hote } = await monter(B.React.createElement(B.MenuMessage, {
    onFermer: () => { fermes++; },
    actions: [{ cle: "supprimer", icone: "fermer", libelle: "Supprimer", danger: true, confirmer: "Supprimer pour tout le monde ?", onClick: () => { supprime++; } }] }));
  await B.act(async () => { bouton(hote, "Supprimer").click(); });
  assert.equal(supprime, 0, "le premier toucher ne supprime pas");
  assert.match(hote.textContent, /Supprimer pour tout le monde \?/);
  await B.act(async () => { bouton(hote, "Supprimer pour tout le monde").click(); });
  assert.equal(supprime, 1);
  await B.act(async () => { document.dispatchEvent(new B.dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  assert.equal(fermes, 1);
});

// --- 3. Un salon ------------------------------------------------------------------

const MESSAGES = [
  { id: "m1", auteur: "Mariam Koné", texte: "Qui vient en voiture ?", de_moi: false, par_hotes: false, cree_le: "2031-06-14T10:00:00Z", reactions: { pouce: 2 }, ma_reaction: null, repond_a: null },
  { id: "m2", auteur: "Moi", texte: "Moi, deux places.", de_moi: true, par_hotes: false, cree_le: "2031-06-14T10:01:00Z", reactions: {}, ma_reaction: null,
    repond_a: { id: "m1", auteur: "Mariam Koné", texte: "Qui vient en voiture ?" } },
];

async function salon(props) {
  const appels = [];
  const el = B.React.createElement(B.Conversation, {
    salon: { cle: "tous", type: "tous", ecrire: true, nom: "Tous" },
    lire: async () => MESSAGES,
    ecrire: async (texte, repondA) => { appels.push(["ecrire", texte, repondA]); return MESSAGES; },
    ...props(appels) });
  const m = await monter(el);
  await attendre();
  return { ...m, appels };
}
const ouvrirMenu = async (hote, i) => { await B.act(async () => { hote.querySelectorAll(".sl-bulle")[i].dispatchEvent(pointeur("contextmenu", 5, 5)); }); };

test("dans un salon : la citation et les réactions s'affichent ; répondre cite le message", async () => {
  const { hote, appels } = await salon((a) => ({ reagir: async (mid, c) => { a.push(["reagir", mid, c]); return MESSAGES; }, supprimer: async () => MESSAGES, signaler: async () => {} }));
  assert.match(hote.querySelectorAll(".sl-bulle")[1].querySelector(".sl-cite").textContent, /Mariam Koné.*Qui vient en voiture/);
  assert.match(hote.querySelectorAll(".sl-bulle")[0].querySelector(".mm-compte").textContent, /👍2/);
  await ouvrirMenu(hote, 0);
  await B.act(async () => { bouton(hote, "Répondre").click(); });
  assert.match(hote.querySelector(".sl-repondre").textContent, /Réponse à Mariam Koné/);
  const saisie = hote.querySelector(".sl-ecrire input");
  await B.act(async () => {
    const pose = Object.getOwnPropertyDescriptor(B.dom.window.HTMLInputElement.prototype, "value").set;
    pose.call(saisie, "J'ai deux places");
    saisie.dispatchEvent(new B.dom.window.Event("input", { bubbles: true }));
  });
  await B.act(async () => { hote.querySelector(".sl-ecrire").dispatchEvent(new B.dom.window.Event("submit", { bubbles: true, cancelable: true })); });
  await attendre();
  assert.deepEqual(appels.find((x) => x[0] === "ecrire"), ["ecrire", "J'ai deux places", "m1"]);
  assert.equal(hote.querySelector(".sl-repondre"), null, "la citation part avec l'envoi");
});

test("un invité : réagir, signaler avec un motif, supprimer SEULEMENT le sien", async () => {
  const { hote, appels } = await salon((a) => ({
    reagir: async (mid, c) => { a.push(["reagir", mid, c]); return MESSAGES; },
    supprimer: async (mid) => { a.push(["supprimer", mid]); return MESSAGES; },
    signaler: async (mid, motif) => { a.push(["signaler", mid, motif]); } }));
  await ouvrirMenu(hote, 0);
  assert.equal(bouton(hote, "Supprimer"), undefined, "pas de Supprimer sur le message d'un autre");
  await B.act(async () => { hote.querySelectorAll(".mm-reaction")[1].click(); });
  assert.deepEqual(appels.at(-1), ["reagir", "m1", "coeur"]);
  await ouvrirMenu(hote, 0);
  await B.act(async () => { bouton(hote, "Signaler").click(); });
  assert.equal(hote.querySelectorAll(".mm-reaction").length, 0, "la vue des motifs n'a pas de réactions");
  await B.act(async () => { hote.querySelectorAll(".mm-action")[0].click(); });
  await attendre();
  assert.deepEqual(appels.at(-1), ["signaler", "m1", "inapproprie"]);
  await ouvrirMenu(hote, 1);
  assert.equal(bouton(hote, "Signaler"), undefined, "on ne signale pas le sien");
  await B.act(async () => { bouton(hote, "Supprimer").click(); });
  await B.act(async () => { bouton(hote, "Supprimer pour tout le monde").click(); });
  await attendre();
  assert.deepEqual(appels.at(-1), ["supprimer", "m2"]);
});

test("les hôtes : pas de réactions, ils retirent n'importe quel message", async () => {
  const { hote, appels } = await salon((a) => ({ retirer: async (mid) => { a.push(["retirer", mid]); } }));
  await ouvrirMenu(hote, 0);
  assert.equal(hote.querySelectorAll(".mm-reaction").length, 0);
  assert.equal(bouton(hote, "Signaler"), undefined);
  await B.act(async () => { bouton(hote, "Supprimer").click(); });
  await B.act(async () => { bouton(hote, "Supprimer pour tout le monde").click(); });
  await attendre();
  assert.deepEqual(appels.at(-1), ["retirer", "m1"]);
});

test("le bouton « ⋯ » ouvre le même menu (clavier, lecteur d'écran)", async () => {
  const { hote } = await salon(() => ({ reagir: async () => MESSAGES }));
  const ouvrir = hote.querySelectorAll(".mm-ouvrir")[0];
  assert.equal(ouvrir.getAttribute("aria-haspopup"), "dialog");
  await B.act(async () => { ouvrir.click(); });
  assert.equal(hote.querySelectorAll(".mm-reaction").length, 6);
});
