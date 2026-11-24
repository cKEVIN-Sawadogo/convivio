// LES NOTIFICATIONS DANS UN VRAI NAVIGATEUR (ADR-011, 2026-11-24).
//
// Ouvre les Réglages d'une fête dans Chromium, autorise les notifications,
// touche « Activer sur ce téléphone » et regarde : le service worker est-il
// enregistré, l'abonnement fait, le serveur prévenu ? Puis un invité dépose
// une photo à valider et l'on vérifie que le serveur a tenté l'envoi.
//
//   CHROME=… SITE=… API=… node outils/essai-notifications.mjs
// (le serveur de développement doit avoir une VAPID_CLE_PRIVEE jetable).
//
// Limite connue : un Chromium SANS les clés d'API de Google n'obtient pas
// d'abonnement de FCM (« push service error ») ; l'outil le dit au lieu de
// conclure à une panne de Convivio. Seul un vrai téléphone prouve la
// réception (RUNBOOK).
import { chromium } from "playwright-core";
import { preparer } from "./audit-visuel.mjs";

const SITE = process.env.SITE || "http://localhost:4173";

const p = await preparer();
// Un profil PERSISTANT, pas le contexte jetable habituel : Chromium désactive
// le push en navigation privée, et un contexte Playwright en est une
// (« Registration failed - permission denied » malgré l'autorisation,
// constaté le 2026-11-24).
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "convivio-push-")), {
  executablePath: process.env.CHROME, headless: process.env.HEADLESS !== "0", viewport: { width: 390, height: 844 }, locale: "fr-FR" });
const nav = ctx;
await ctx.grantPermissions(["notifications"], { origin: SITE });
const page = await ctx.newPage();
const journal = [];
page.on("console", (m) => journal.push(m.text()));
await page.addInitScript(({ jeton, compte }) => {
  localStorage.setItem("langue", "fr"); localStorage.setItem("jeton", jeton); localStorage.setItem("compte", JSON.stringify(compte));
}, { jeton: p.jeton, compte: p.compte });
await page.goto(`${SITE}/f/${p.ev}/reglages`, { waitUntil: "networkidle" });
const bouton = page.getByRole("button", { name: "Activer sur ce téléphone" });
console.log(`carte affichée : ${await bouton.count() ? "oui" : "NON"}`);
const reponses = [];
page.on("response", (r) => { if (r.url().includes("/api/push/")) reponses.push(`${r.request().method()} ${new URL(r.url()).pathname} → ${r.status()}`); });
await bouton.click();
await page.waitForTimeout(4000);
const sw = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  return { enregistre: Boolean(reg?.active), portee: reg?.scope, abonne: Boolean(sub), service: sub ? new URL(sub.endpoint).host : null };
});
console.log(`service worker actif : ${sw.enregistre} (portée ${sw.portee})`);
if (!sw.abonne) {
  // Ce que le navigateur répond lui-même, pour distinguer « Chromium sans
  // clés Google » d'une panne de Convivio.
  const brut = await page.evaluate(async (api) => {
    try {
      const cle = (await (await fetch(`${api}/api/push/cle`)).json()).cle;
      const b = atob(cle.replace(/-/g, "+").replace(/_/g, "/") + "=");
      const reg = await navigator.serviceWorker.ready;
      await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(b, (c) => c.charCodeAt(0)) });
      return "abonnement obtenu au second essai";
    } catch (e) { return `${e.name} : ${e.message} (permission : ${Notification.permission})`; }
  }, process.env.API || "http://127.0.0.1:5000");
  console.log(`réponse du navigateur : ${brut}`);
}
console.log(`abonnement : ${sw.abonne ? `oui, chez ${sw.service}` : "non"}`);
console.log(`message à l'écran : ${(await page.locator('[role="status"]').allTextContents()).join(" | ") || "—"}`);
console.log(`appels : ${reponses.join(" ; ") || "—"}`);
// Le bout-en-bout : le serveur chiffre, signe et envoie un « essai » au VRAI
// service de push ; le service worker doit l'afficher.
if (sw.abonne || (await page.evaluate(async () => Boolean(await (await navigator.serviceWorker.ready).pushManager.getSubscription())))) {
  const api = process.env.API || "http://127.0.0.1:5000";
  const r = await fetch(`${api}/api/push/essai`, { method: "POST", headers: { Authorization: `Bearer ${p.jeton}` } });
  console.log(`essai demandé au serveur : ${JSON.stringify(await r.json())}`);
  let affichees = [];
  for (let i = 0; i < 20 && !affichees.length; i++) {
    await page.waitForTimeout(1000);
    affichees = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => `${n.title} — ${n.body}`));
  }
  console.log(`notification affichée par le téléphone : ${affichees.join(" | ") || "AUCUNE en 20 s"}`);
}
await nav.close();
