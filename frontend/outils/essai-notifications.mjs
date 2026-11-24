// LES NOTIFICATIONS DANS UN VRAI NAVIGATEUR (ADR-011 et ADR-012, 2026-11-24).
//
// Le bout-en-bout que les tests ne font pas : le navigateur s'abonne auprès
// du VRAI service de push, le serveur chiffre et signe, le service de push
// accepte, le service worker affiche.
//
//   QUI=orga   (défaut) Réglages d'une fête → « Activer sur ce téléphone »,
//              puis « Envoyer un essai ».
//   QUI=invite page « Moi » d'un invité → « Être prévenu », puis
//              l'organisateur publie une ANNONCE ; on vérifie qu'elle arrive,
//              et qu'elle ouvre la page de CET invité.
//
//   QUI=… CHROME=… SITE=… API=… [HEADLESS=0] node outils/essai-notifications.mjs
// (le serveur de développement doit avoir une VAPID_CLE_PRIVEE jetable).
//
// Ce qui marche (2026-11-24) : Microsoft Edge (service de push de Microsoft).
// Deux pièges, dits ici pour ne pas les reprendre pour des pannes :
//   - un contexte Playwright ordinaire est une navigation PRIVÉE, où Chromium
//     coupe le push (« Registration failed - permission denied » malgré
//     l'autorisation) : d'où le profil persistant ci-dessous ;
//   - un Chromium compilé sans les clés de Google n'obtient rien de FCM.
// Seul un vrai téléphone prouve Android et iPhone (RUNBOOK).
import { chromium } from "playwright-core";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { preparer } from "./audit-visuel.mjs";

const SITE = process.env.SITE || "http://localhost:4173";
const API = process.env.API || "http://127.0.0.1:5000";
const QUI = process.env.QUI === "invite" ? "invite" : "orga";

const p = await preparer();
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "convivio-push-")), {
  executablePath: process.env.CHROME, headless: process.env.HEADLESS !== "0", viewport: { width: 390, height: 844 }, locale: "fr-FR" });
await ctx.grantPermissions(["notifications"], { origin: SITE });
const page = await ctx.newPage();
await page.addInitScript(({ jeton, compte, cle, orga }) => {
  localStorage.setItem("langue", "fr");
  localStorage.setItem(cle, "1");      // l'ouverture animée de l'invitation, déjà vue
  if (orga) { localStorage.setItem("jeton", jeton); localStorage.setItem("compte", JSON.stringify(compte)); }
}, { jeton: p.jeton, compte: p.compte, cle: `convivio.ouverte.${p.lien}`, orga: QUI === "orga" });

const reponses = [];
page.on("response", (r) => { if (/\/push(\/|$)/.test(r.url())) reponses.push(`${r.request().method()} ${new URL(r.url()).pathname.replace(p.lien, "<lien>")} → ${r.status()}`); });

await page.goto(QUI === "orga" ? `${SITE}/f/${p.ev}/reglages` : `${SITE}/i/${p.lien}/moi`, { waitUntil: "networkidle" });
const bouton = page.getByRole("button", { name: QUI === "orga" ? "Activer sur ce téléphone" : "Être prévenu", exact: true });
console.log(`[${QUI}] carte affichée : ${await bouton.count() ? "oui" : "NON"}`);
if (QUI === "invite") {
  const manifeste = await page.evaluate(() => document.querySelector('link[rel="manifest"]')?.getAttribute("href"));
  console.log(`manifeste de la page : ${manifeste?.includes("/manifeste.webmanifest") ? "celui de l'invité" : manifeste}`);
}
await bouton.click();
await page.waitForTimeout(4000);

const sw = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  return { actif: Boolean(reg?.active), abonne: Boolean(sub), service: sub ? new URL(sub.endpoint).host : null };
});
console.log(`service worker actif : ${sw.actif}`);
if (!sw.abonne) {
  const brut = await page.evaluate(async (api) => {
    try {
      const cle = (await (await fetch(`${api}/api/push/cle`)).json()).cle;
      const b = atob(cle.replace(/-/g, "+").replace(/_/g, "/") + "=");
      await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(b, (c) => c.charCodeAt(0)) });
      return "abonnement obtenu au second essai";
    } catch (e) { return `${e.name} : ${e.message} (permission : ${Notification.permission})`; }
  }, API);
  console.log(`réponse du navigateur : ${brut}`);
}
console.log(`abonnement : ${sw.abonne ? `oui, chez ${sw.service}` : "non"}`);
console.log(`à l'écran : ${(await page.locator('[role="status"]').allTextContents()).filter(Boolean).join(" | ") || "—"}`);
if (QUI === "invite") console.log(`choix proposés : ${(await page.locator('input[role="switch"]').evaluateAll((l) => l.map((x) => x.checked))).join(", ")}`);
console.log(`appels : ${reponses.join(" ; ") || "—"}`);

if (sw.abonne) {
  const h = { Authorization: `Bearer ${p.jeton}`, "Content-Type": "application/json" };
  const r = QUI === "orga"
    ? await fetch(`${API}/api/push/essai`, { method: "POST", headers: h })
    : await fetch(`${API}/api/evenements/${p.ev}/fil/annonces`, { method: "POST", headers: h, body: JSON.stringify({ texte: "Le dîner est servi au jardin." }) });
  console.log(`déclencheur (${QUI === "orga" ? "essai" : "annonce de l'organisateur"}) : HTTP ${r.status}`);
  let vues = [];
  for (let i = 0; i < 20 && !vues.length; i++) {
    await page.waitForTimeout(1000);
    vues = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications())
      .map((n) => ({ titre: n.title, corps: n.body, url: n.data?.url || "" })));
  }
  for (const n of vues) console.log(`notification affichée : ${n.titre} — ${n.corps}   (ouvre ${n.url.replace(p.lien, "<lien de cet invité>")})`);
  if (!vues.length) console.log("notification affichée : AUCUNE en 20 s");
}
await ctx.close();
