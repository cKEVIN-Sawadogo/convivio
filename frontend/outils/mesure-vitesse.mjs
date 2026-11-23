// LA VITESSE RESSENTIE DES PAGES PUBLIQUES (référencement, 2026-11-23).
//
// Google classe aussi sur les « signaux Web essentiels » (Core Web Vitals),
// mesurés chez de VRAIS visiteurs — pour Convivio, souvent un téléphone
// modeste en 4G lente. On simule ce visiteur dans Chromium (protocole CDP) :
// processeur ralenti 4×, réseau « 4G lente » (1,6 Mb/s, 150 ms), cache vide.
//   LCP  — le plus grand élément affiché (bon : ≤ 2,5 s) ;
//   CLS  — ce qui saute pendant le chargement (bon : ≤ 0,1) ;
//   octets — ce qui a été téléchargé pour afficher la page.
//
//   CHROME=… SITE=http://localhost:4173 node outils/mesure-vitesse.mjs
import { chromium } from "playwright-core";

const SITE = process.env.SITE || "http://localhost:4173";
const PAGES = (process.env.PAGES || "/,/tarifs,/fetes/mariage,/comment-ca-marche,/aide").split(",");

// La mesure varie d'un passage à l'autre (charge de la machine, processeur
// ralenti 4×) : on garde la MÉDIANE de TOURS passages par page (TOURS=5).
const TOURS = Number(process.env.TOURS || 5);
const nav = await chromium.launch({ executablePath: process.env.CHROME });
const res = [];
for (let tour = 0; tour < TOURS; tour++) for (const chemin of PAGES) {
  const ctx = await nav.newContext({ viewport: { width: 375, height: 800 }, locale: "fr-FR", deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.CPU || 4) });
  let octets = 0;
  cdp.on("Network.loadingFinished", (e) => { octets += e.encodedDataLength || 0; });
  await page.addInitScript(() => {
    window.__lcp = 0; window.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true });
  });
  const t0 = Date.now();
  await page.goto(SITE + chemin, { waitUntil: "commit", timeout: 120000 });
  // Le CONTENU affiché : le titre principal visible (le LCP n'est pas
  // produit par Chromium sans fenêtre — un 0 serait un faux « bon »).
  await page.locator("h1").first().waitFor({ state: "visible", timeout: 120000 });
  const contenu = (Date.now() - t0) / 1000;
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1000);
  const m = await page.evaluate(() => ({ cls: window.__cls, fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime || 0 }));
  res.push({ chemin, lcp: contenu, fcp: Math.round(m.fcp) / 1000, cls: Math.round(m.cls * 1000) / 1000, ko: Math.round(octets / 1024), total: (Date.now() - t0) / 1000 });
  await ctx.close();
}
await nav.close();
const mediane = (l) => { const t = [...l].sort((a, b) => a - b); return t[Math.floor(t.length / 2)]; };
const parPage = PAGES.map((chemin) => {
  const l = res.filter((r) => r.chemin === chemin);
  return { chemin, lcp: mediane(l.map((r) => r.lcp)), fcp: mediane(l.map((r) => r.fcp)), cls: mediane(l.map((r) => r.cls)),
    ko: mediane(l.map((r) => r.ko)), total: mediane(l.map((r) => r.total)), etendue: `${Math.min(...l.map((r) => r.lcp)).toFixed(1)}–${Math.max(...l.map((r) => r.lcp)).toFixed(1)}` };
});
console.log(`médiane de ${TOURS} passages (étendue du contenu affiché entre parenthèses)`);
for (const r of parPage) {
  const verdict = r.lcp <= 2.5 ? "bon" : r.lcp <= 4 ? "à améliorer" : "MAUVAIS";
  console.log(`${r.chemin.padEnd(20)} contenu affiché ${r.lcp.toFixed(1)} s [${r.etendue}] (${verdict}) · 1er affichage ${r.fcp.toFixed(1)} s · CLS ${r.cls} · ${r.ko} Ko téléchargés · chargé en ${r.total.toFixed(1)} s`);
}
