// LA PAGE DE CONNEXION ET GOOGLE (2026-11-13), dans un vrai DOM (jsdom).
// Le bouton « Continuer avec Google » n'existe que si le serveur dit Google
// configuré (/api/auth/fournisseurs) ; Apple n'apparaît plus ; un retour en
// échec (?erreur=…) s'affiche au lieu de laisser la personne devant un
// formulaire muet. Le parcours lui-même est prouvé côté serveur
// (backend/tests/test_connexion_google.py).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./ui/banc.mjs";

let B;
// `await act(async …)` est nécessaire ici : la page lit /api/auth/fournisseurs
// après son premier rendu. Empaqueté par esbuild, React n'y trouve pas
// `setImmediate` (il le cherche par un `require` déguisé) et se rabat sur un
// MessageChannel dont les ports, jamais fermés, empêchaient le processus de
// finir : le fichier tombait en « délai dépassé » après des tests tous verts
// (trouvé le 2026-11-13). On lui donne un MessageChannel qui passe par
// setImmediate, le temps de ce fichier.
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

async function page(chemin, fournisseurs) {
  // Le client garde les lectures en cache : sans le vider, la page lirait
  // la réponse du test précédent.
  B.viderCacheApi();
  globalThis.fetch = async (url) => ({
    ok: true, status: 200,
    json: async () => (String(url).endsWith("/api/auth/fournisseurs") ? fournisseurs : {}),
    text: async () => JSON.stringify(fournisseurs),
    headers: new Map([["content-type", "application/json"]]),
  });
  const h = B.React.createElement;
  const hote = document.createElement("div");
  document.body.appendChild(hote);
  const racine = B.ReactDOM.createRoot(hote);
  await B.act(async () => {
    racine.render(h(B.MemoryRouter, { initialEntries: [chemin] }, h(B.AuthProvider, null, h(B.Connexion))));
  });
  // Laisser la promesse de /api/auth/fournisseurs se résoudre.
  await B.act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return { hote, fin: async () => { await B.act(async () => racine.unmount()); hote.remove(); } };
}

const boutonGoogle = (hote) => [...hote.querySelectorAll("a")].find((a) => /Google/.test(a.textContent));

test("Google configuré : un lien vers le serveur, avec la langue et la suite ; plus d'Apple", async () => {
  const { hote, fin } = await page("/connexion?suite=%2Ff%2F12", { google: true });
  const a = boutonGoogle(hote);
  assert.ok(a, "le bouton Google doit être là");
  const cible = new URL(a.getAttribute("href"), "http://x");
  assert.equal(cible.pathname, "/api/auth/google/debut");
  assert.equal(cible.searchParams.get("suite"), "/f/12");
  assert.equal(cible.searchParams.get("langue"), "fr");
  assert.doesNotMatch(hote.textContent, /Apple|bientôt/);
  await fin();
});

test("Google non configuré : ni bouton ni séparateur « ou par courriel »", async () => {
  const { hote, fin } = await page("/connexion", { google: false });
  assert.ok(!boutonGoogle(hote), "aucun bouton Google");
  assert.doesNotMatch(hote.textContent, /ou par courriel/);
  assert.doesNotMatch(hote.textContent, /Apple/);
  await fin();
});

test("retour de Google en échec : le message s'affiche", async () => {
  for (const [code, attendu] of [["google", /n'a pas abouti/], ["google_courriel", /pas confirmé/],
    ["inscriptions_fermees", /rouvrent/], ["inconnu", null]]) {
    const { hote, fin } = await page(`/connexion?erreur=${code}`, { google: true });
    const alerte = hote.querySelector("[role=alert]");
    if (attendu) assert.match(alerte?.textContent || "", attendu, code);
    else assert.ok(!alerte, "un code inconnu n'affiche rien");
    await fin();
  }
});
