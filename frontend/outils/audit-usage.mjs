// L'UTILISABILITÉ MESURÉE : les parcours qui comptent, dans un vrai navigateur
// (ISO 9241-11 : efficacité, efficience ; 2026-11-23).
//
// Pour chaque parcours : arrive-t-on au bout (efficacité) ? en combien de
// gestes et de secondes (efficience) ? Deux façons, et les deux doivent
// aboutir — à la souris (le doigt) ET au clavier seul (WCAG 2.1.1) :
//   P1 l'invité dit oui : son lien → « Je serai là » → « Confirmer ma
//      réponse » → sa carte d'entrée ;
//   P2 l'invité ne vient pas : son lien → « Je ne pourrai pas venir » →
//      « Envoyer ma réponse » → le merci ;
//   P3 l'organisateur crée sa fête (2026-11-23) : les prénoms, la date →
//      la carte → un invité ajouté → l'étape de l'envoi (« Payer et envoyer
//      les invitations »). Relu au serveur : la fête et son invité existent.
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

// Au clavier : Tab jusqu'au champ dont l'étiquette correspond, puis on tape.
async function nomAccessible(page) {
  return page.evaluate(() => {
    const e = document.activeElement;
    // La page elle-même n'a pas de nom (sinon tout son texte « correspond »).
    if (!e || e === document.body || e === document.documentElement) return "";
    const lab = e?.labels?.[0]?.textContent || e?.getAttribute?.("aria-label") || e?.textContent || "";
    return lab.trim();
  });
}
async function allerA(page, re) {
  // Déjà là (un champ qui prend le focus en s'ouvrant) : 0 Tab.
  if (re.test(await nomAccessible(page))) return 0;
  for (let i = 1; i <= MAX_TAB; i++) {
    await page.keyboard.press("Tab");
    if (re.test(await nomAccessible(page))) return i;
  }
  throw new Error(`« ${re} » jamais atteint au clavier (${MAX_TAB} Tab)`);
}

async function creation(nav, mode) {
  const email = `orga-${mode}-${Date.now()}@exemple.test`;
  const ins = await (await fetch(`${API}/api/auth/inscription`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, mot_de_passe: "motdepasse-audit-123" }) })).json();
  const ctx = await nav.newContext({ viewport: { width: 375, height: 800 }, locale: "fr-FR", reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.addInitScript(({ jeton, compte }) => { try { localStorage.setItem("convivio.langue", "fr");
    localStorage.setItem("jeton", jeton); localStorage.setItem("compte", JSON.stringify(compte)); } catch { /* rien */ } },
  { jeton: ins.jeton, compte: ins.compte });
  const r = { parcours: "P3 créer sa fête", mode };
  const t0 = Date.now();
  let gestes = 0, tabs = 0;
  const champ = async (re, valeur) => {
    if (mode === "clavier") { tabs += await allerA(page, re); await page.keyboard.type(valeur); }
    else await page.getByLabel(re).first().fill(valeur);
    gestes += 1;
  };
  const bouton = async (re) => {
    if (mode === "clavier") { tabs += await allerA(page, re); await page.keyboard.press("Enter"); }
    else await page.getByRole("button", { name: re }).first().click();
    gestes += 1;
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);
    // Garde-fou (2026-11-23) : après « Continuer », le focus est sur le TITRE
    // de la nouvelle étape (annoncé par un lecteur d'écran ; le Tab suivant
    // mène à ses champs). Le nombre de Tab, lui, dépend de la taille du
    // formulaire : il est relevé, pas jugé.
    if (/^\/Continuer/.test(String(re))) {
      const surTitre = await page.evaluate(() => document.activeElement?.tagName === "H1");
      if (!surTitre) r.titres = (r.titres || []).concat(`après ${re}`);
    }
    if (process.env.SUIVI) console.error(`  [${mode}] après « ${re} » : ${page.url().replace(SITE, "")} — focus sur « ${(await nomAccessible(page)).slice(0, 40)} »`);
  };
  try {
    await page.goto(`${SITE}/creer/fete`, { waitUntil: "networkidle" });
    await champ(/prénoms à l'honneur|intitulé/i, "Awa & Kofi");
    // La date : au clavier, on la tape chiffre à chiffre (jj mm aaaa en français).
    if (mode === "clavier") { tabs += await allerA(page, /^La date/); await page.keyboard.type("14062031"); gestes += 1; }
    else { await page.getByLabel(/^La date/).fill("2031-06-14"); gestes += 1; }
    await bouton(/Continuer : la carte/);
    await bouton(/Continuer : les invités/);
    await bouton(/Ajouter un invité/);
    await champ(/^Prénom/, "Mariam");
    await champ(/^Nom/, "Koné");
    await bouton(/Ajouter à la liste/);
    await bouton(/Continuer : l'envoi/);
    await page.getByText(/Payer et envoyer les invitations/).first().waitFor({ timeout: 8000 });
    r.abouti = true;
  } catch (e) {
    r.abouti = false;
    r.erreur = String(e.message || e).split("\n")[0].slice(0, 160);
  }
  r.gestes = gestes; r.tabs = tabs; r.secondes = Math.round((Date.now() - t0) / 100) / 10;
  // Relu au serveur : la fête existe, avec son invité.
  const fetes = await (await fetch(`${API}/api/mes-fetes`, { headers: { Authorization: `Bearer ${ins.jeton}` } })).json();
  const liste = [...(fetes.preparation || []), ...(fetes.passees || [])];
  const f = liste[0];
  r.enregistre = f ? `« ${f.titre} », ${f.date}, ${f.total} invité(s)` : "(rien)";
  r.attendu = liste.length === 1 && f.date === "2031-06-14" && f.total === 1 && /Awa/.test(f.titre || "") && !(r.titres || []).length;
  if ((r.titres || []).length) r.erreur = `focus pas sur le titre de l'étape ${r.titres.join(", ")}`;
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
  const orga = [await creation(nav, "souris"), await creation(nav, "clavier")];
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
  for (const r of orga) {
    const ok = r.abouti && r.attendu;
    if (!ok) ko++;
    console.log(`${ok ? "OK " : "KO "} ${r.parcours.padEnd(16)} ${r.mode.padEnd(8)} ${r.gestes} gestes${r.mode === "clavier" ? ` (${r.tabs} Tab)` : ""}, ${r.secondes} s, serveur : ${r.enregistre}${r.erreur ? " — " + r.erreur : ""}`);
  }
  process.exit(ko ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
