// AUCUN NOM DE CLÉ À L'ÉCRAN (2026-11-24).
//
// Une clé de texte absente s'affiche telle quelle (« plan.titre ») : c'est le
// risque d'un retrait de clés mortes (outils/cles-mortes.mjs) ou d'un paquet
// séparé (l'administration). Cet outil ouvre les pages publiques, celles de
// l'organisateur et celles de l'administration, et refuse tout texte visible
// qui soit un NOM DE CLÉ connu.
//
//   CHROME=… SITE=… API=… ADMIN_DB=chemin/vers/base.sqlite node outils/audit-cles.mjs
// ADMIN_DB : la base jetable du serveur de développement, pour donner le rôle
// d'administrateur au compte d'audit (jamais une vraie base).
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { preparer, pages } from "./audit-visuel.mjs";
import { paquet } from "./paquets-langues.mjs";

const SITE = process.env.SITE || "http://localhost:4173";
const CLES = new Set(Object.keys(paquet("fr")));

async function main() {
  const p = await preparer();
  if (process.env.ADMIN_DB) {
    execFileSync(process.env.PYTHON || "python", ["-c",
      `import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); c.execute("update comptes set role='admin' where id=?", (sys.argv[2],)); c.commit()`,
      process.env.ADMIN_DB, p.compte.id]);
    // Le profil gardé par le navigateur doit le dire aussi : sinon l'écran
    // d'administration répond « introuvable » et l'audit ne voit RIEN de lui
    // (défaut de la première version de cet outil, trouvé par une mutation).
    p.compte = { ...p.compte, role: "admin" };
  }
  const liste = [...pages(p),
    ["admin-journal", "/admin/journal", { connecte: true }], ["admin-signalements", "/admin/signalements", { connecte: true }],
    ["admin-support", "/admin/support", { connecte: true }], ["admin-artisans", "/admin/artisans", { connecte: true }]];
  const nav = await chromium.launch({ executablePath: process.env.CHROME });
  let fautes = 0;
  for (const [nom, chemin, opt = {}] of liste) {
    const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
    const page = await ctx.newPage();
    await page.addInitScript(({ jeton, compte, cle }) => {
      try { localStorage.setItem("langue", "fr"); if (jeton) { localStorage.setItem("jeton", jeton); localStorage.setItem("compte", JSON.stringify(compte)); } localStorage.setItem(cle, "1"); } catch { /* rien */ }
    }, { jeton: opt.connecte ? p.jeton : null, compte: p.compte, cle: `convivio.ouverte.${p.lien}` });
    await page.goto(SITE + chemin, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    const textes = await page.evaluate(() => {
      const out = new Set();
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) for (const mot of n.textContent.split(/\s+/)) if (mot) out.add(mot.replace(/[«»"',:;!?()]/g, ""));
      for (const e of document.querySelectorAll("[aria-label],[placeholder],[title]")) for (const a of ["aria-label", "placeholder", "title"]) if (e.getAttribute(a)) out.add(e.getAttribute(a).trim());
      return [...out];
    });
    const cles = textes.filter((x) => CLES.has(x));
    // Un écran d'administration qui répond « introuvable » ne prouve rien.
    if (nom.startsWith("admin-") && await page.locator("text=/introuvable/i").count()) { fautes++; console.log(`KO ${nom.padEnd(20)} l'écran n'est pas affiché (accès refusé ?)`); await ctx.close(); continue; }
    if (cles.length) fautes++;
    console.log(`${cles.length ? "KO" : "OK"} ${nom.padEnd(20)} ${cles.length ? cles.join(", ") : ""}`);
    await ctx.close();
  }
  await nav.close();
  process.exit(fautes ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
