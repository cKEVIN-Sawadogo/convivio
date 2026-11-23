// L'UTILISABILITÉ MESURÉE : les parcours qui comptent, dans un vrai navigateur
// (ISO 9241-11 : efficacité, efficience ; 2026-11-23).
//
// Pour chaque parcours : arrive-t-on au bout (efficacité) ? en combien de
// gestes et de secondes (efficience) ? Deux façons, et les deux doivent
// aboutir — à la souris (le doigt) ET au clavier seul (WCAG 2.1.1) :
//   P1 l'invité dit oui : son lien → « Je serai là » → « Confirmer ma
//      réponse » → sa carte d'entrée ;
//   P2 l'invité ne vient pas : son lien → « Je ne pourrai pas venir » →
//      « Envoyer ma réponse » → le merci.
// Le serveur est relu après coup : la réponse doit y être ENREGISTRÉE.
//
//   CHROME=… SITE=http://localhost:4173 API=http://127.0.0.1:5000 node outils/audit-usage.mjs
import { chromium } from "playwright-core";
import { preparer } from "./audit-visuel.mjs";

const SITE = process.env.SITE || "http://localhost:4173";
const API = process.env.API || "http://localhost:5000";
const CHROME = process.env.CHROME;
const MAX_TAB = 40;

async function lire(chemin, jeton) {
  const r = await fetch(`${API}${chemin}`, { headers: { Authorization: `Bearer ${jeton}` } });
  return r.json();
}
async function nouvelInvite(p, code) {
  const r = await fetch(`${API}/api/evenements/${p.ev}/invites`, { method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.jeton}` },
    body: JSON.stringify({ nom: "Parcours", prenom: code, code }) });
  if (!r.ok) throw new Error(`invité ${code} : ${r.status}`);
  return (await lire(`/api/evenements/${p.ev}/invites`, p.jeton)).find((i) => i.code === code).jeton;
}

// Au clavier seul : Tab jusqu'à l'élément dont le texte correspond, puis Entrée.
async function auClavier(page, texte) {
  for (let i = 1; i <= MAX_TAB; i++) {
    await page.keyboard.press("Tab");
    const nom = await page.evaluate(() => (document.activeElement?.textContent || "").trim());
    if (texte.test(nom)) { await page.keyboard.press("Enter"); return i; }
  }
  throw new Error(`« ${texte} » jamais atteint au clavier (${MAX_TAB} Tab)`);
}

async function parcours(nav, nom, lien, etapes, fin, mode) {
  const ctx = await nav.newContext({ viewport: { width: 375, height: 800 }, locale: "fr-FR", reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.addInitScript(({ cle }) => { try { localStorage.setItem("convivio.langue", "fr"); localStorage.setItem(cle, "1"); } catch { /* rien */ } },
    { cle: `convivio.ouverte.${lien}` });
  const t0 = Date.now();
  let gestes = 0, tabs = 0;
  const r = { parcours: nom, mode };
  try {
    await page.goto(`${SITE}/i/${lien}`, { waitUntil: "networkidle" });
    for (const texte of etapes) {
      if (mode === "clavier") { tabs += await auClavier(page, texte); gestes += 1; }
      else { await page.getByRole(/Envoyer|Confirmer/.test(String(texte)) ? "button" : "link", { name: texte }).first().click(); gestes += 1; }
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(200);
    }
    await page.getByText(fin).first().waitFor({ timeout: 5000 });
    r.abouti = true;
  } catch (e) {
    r.abouti = false;
    r.erreur = String(e.message || e).split("\n")[0].slice(0, 160);
  }
  r.gestes = gestes;
  r.tabs = tabs;
  r.secondes = Math.round((Date.now() - t0) / 100) / 10;
  await ctx.close();
  return r;
}

async function main() {
  if (!CHROME) throw new Error("Indiquez le navigateur : CHROME=chemin/vers/chrome.exe");
  const p = await preparer();
  const nav = await chromium.launch({ executablePath: CHROME, headless: true });
  const res = [];
  for (const mode of ["souris", "clavier"]) {
    const oui = await nouvelInvite(p, `OUI${mode[0].toUpperCase()}`);
    res.push(await parcours(nav, "P1 dire oui", oui, [/^Je serai là$/, /^Confirmer ma réponse$/], /Ma carte d'entrée|Montrez|carte d'entrée/i, mode));
    const non = await nouvelInvite(p, `NON${mode[0].toUpperCase()}`);
    res.push(await parcours(nav, "P2 ne pas venir", non, [/^Je ne pourrai pas venir$/, /^Envoyer ma réponse$/], /Merci|Votre réponse|bien reçu/i, mode));
  }
  await nav.close();
  // L'efficacité se juge AU SERVEUR : la réponse est-elle enregistrée ?
  const invs = await lire(`/api/evenements/${p.ev}/invites`, p.jeton);
  for (const r of res) {
    const code = `${r.parcours.startsWith("P1") ? "OUI" : "NON"}${r.mode[0].toUpperCase()}`;
    r.enregistre = invs.find((i) => i.code === code)?.rsvp_reponse || "(rien)";
  }
  let ko = 0;
  for (const r of res) {
    const attendu = r.parcours.startsWith("P1") ? "present" : "absent";
    const ok = r.abouti && r.enregistre === attendu;
    if (!ok) ko++;
    console.log(`${ok ? "OK " : "KO "} ${r.parcours.padEnd(16)} ${r.mode.padEnd(8)} ${r.gestes} gestes${r.mode === "clavier" ? ` (${r.tabs} Tab)` : ""}, ${r.secondes} s, serveur : ${r.enregistre}${r.erreur ? " — " + r.erreur : ""}`);
  }
  process.exit(ko ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
