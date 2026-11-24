// LE MENU D'UN MESSAGE DANS UN VRAI NAVIGATEUR (ADR-013, 2026-11-24).
//
// Pour une ambiance claire et une sombre : une publication dans le fil, un
// message dans le salon « Tous » ; on ouvre le menu (clic droit = le même
// chemin que l'appui long), on photographie l'écran (largeur d'un téléphone)
// et on passe axe-core MENU OUVERT (contraste des actions, noms des émojis).
//
//   CHROME=… SITE=… API=… SORTIE=dossier node outils/essai-menu.mjs
import { chromium } from "playwright-core";
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { preparer } from "./audit-visuel.mjs";

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const SITE = process.env.SITE || "http://localhost:4173";
const API = process.env.API || "http://127.0.0.1:5000";
const SORTIE = process.env.SORTIE || "menu-captures";
mkdirSync(SORTIE, { recursive: true });

const p = await preparer();
const orga = { Authorization: `Bearer ${p.jeton}`, "Content-Type": "application/json" };
const fil = (chemin, init = {}) => fetch(`${API}/api/fil/${p.lien}${chemin}`, init);
await fetch(`${API}/api/evenements/${p.ev}`, { method: "PATCH", headers: orga, body: JSON.stringify({ fil_validation: false }) });
await fil("/profil", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accueilli: true }) });
const f = new FormData();
f.append("texte", "Quelle belle cérémonie, merci pour cette journée inoubliable !");
await fil("/publications", { method: "POST", body: f });
await fetch(`${API}/api/evenements/${p.ev}/salons/tous`, { method: "POST", headers: orga, body: JSON.stringify({ texte: "Le dîner est servi au jardin." }) });
await fil("/salons/tous", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texte: "On arrive dans dix minutes !" }) });

const nav = await chromium.launch({ executablePath: process.env.CHROME });
let fautes = 0;
for (const ambiance of ["jardin", "minuit_champagne"]) {
  await fetch(`${API}/api/evenements/${p.ev}`, { method: "PATCH", headers: orga, body: JSON.stringify({ ambiance }) });
  for (const [ecran, chemin, cible] of [["fil", `/i/${p.lien}/fil`, "article.fl-pub"], ["salon", `/i/${p.lien}/salons?s=tous`, ".sl-bulle"]]) {
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.addInitScript((cle) => { localStorage.setItem("langue", "fr"); localStorage.setItem(cle, "1"); }, `convivio.ouverte.${p.lien}`);
    await page.goto(SITE + chemin, { waitUntil: "networkidle" });
    await page.locator(cible).first().click({ button: "right" });
    await page.waitForSelector(".mm-menu");
    await page.waitForTimeout(400);   // la fin de l'animation d'entrée
    const fichier = join(SORTIE, `menu-${ecran}-${ambiance}.png`);
    await page.screenshot({ path: fichier });
    await page.addScriptTag({ content: AXE });
    const v = await page.evaluate(async () => {
      const r = await window.axe.run(document.querySelector(".mm"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] } });
      return r.violations.map((x) => `${x.id} (${x.nodes.length})`);
    });
    const dedans = await page.evaluate(() => { const r = document.querySelector(".mm-menu").getBoundingClientRect(); return r.left >= 16 && r.right <= innerWidth - 16 && r.top >= 0 && r.bottom <= innerHeight; });
    if (v.length || !dedans) fautes++;
    console.log(`${v.length || !dedans ? "KO" : "OK"} ${ecran.padEnd(6)} ${ambiance.padEnd(17)} axe : ${v.join(", ") || "0 violation"} · dans l'écran : ${dedans ? "oui" : "NON"} · ${fichier}`);
    await ctx.close();
  }
}
await nav.close();
process.exit(fautes ? 1 : 0);
