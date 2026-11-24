// L'AUDIT VISUEL : responsivité et accessibilité, dans un vrai navigateur.
//
// Ce que les tests jsdom ne peuvent pas voir : la page RENDUE. Pour chaque
// page clé et chaque largeur (320 → 1920 px), cet outil relève :
//   · le défilement horizontal de la page (le défaut n° 1 sur téléphone) ;
//   · les éléments qui dépassent du bord droit de l'écran ;
//   · les zones à toucher plus petites que 24 px (WCAG 2.2, 2.5.8, niveau AA)
//     et, pour information, que 44 px (le confort recommandé) ;
//   · avec axe-core, les violations WCAG A/AA (contraste, titres, étiquettes,
//     textes alternatifs…), à 375 et 1440 px.
//
// Il n'installe aucun navigateur : il pilote un Chromium ou un Chrome déjà
// présent (variable CHROME). Rien de tout cela n'entre dans l'image de
// production : `playwright-core` et `axe-core` sont des outils de
// développement.
//
//   CHROME="C:/…/chrome.exe" SITE=http://localhost:4173 API=http://localhost:5000 \
//     node outils/audit-visuel.mjs [sortie.json]
//
// Le site doit tourner contre un serveur de développement : l'outil crée par
// l'API un organisateur, une fête et un invité pour atteindre les pages
// privées (base jetable, jamais la production).
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const SITE = process.env.SITE || "http://localhost:4173";
const API = process.env.API || "http://localhost:5000";
const CHROME = process.env.CHROME;
// 560, 900 : les points de rupture (jetons.css). 640 : un écran de 1280 px
// zoomé à 200 % (WCAG 1.4.4) ; 320 couvre la refusion à 400 % (1.4.10).
const LARGEURS = [320, 375, 414, 560, 640, 768, 900, 1024, 1440, 1920];
const AXE_A = new Set([375, 1440]);

async function appel(methode, chemin, corps, jeton) {
  const r = await fetch(`${API}${chemin}`, {
    method: methode,
    headers: { "Content-Type": "application/json", ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${methode} ${chemin} : ${r.status} ${JSON.stringify(d)}`);
  return d;
}

export async function preparer() {
  const email = `audit-${Date.now()}@exemple.test`;
  const ins = await appel("POST", "/api/auth/inscription", { email, mot_de_passe: "motdepasse-audit-123", prenom: "Awa" });
  const j = ins.jeton;
  const ev = await appel("POST", "/api/evenements", { type: "mariage", nom_marie: "Awa", nom_mariee: "Moussa-Ouédraogo",
    date_ceremonie: "2031-06-14", ville: "Ouagadougou", lieu_ceremonie: "Mairie de Ouaga 2000" }, j);
  await appel("PUT", `/api/evenements/${ev.id}/moments`, { moments: [
    { nom: "Cérémonie civile", heure: "10:00", lieu: "Mairie de Ouaga 2000" },
    { nom: "Dîner", heure: "19:30", lieu: "Salle des fêtes Laïco" }] }, j);
  await appel("POST", `/api/evenements/${ev.id}/invites`, { nom: "Ouédraogo-Kaboré", prenom: "Marie-Christine", code: "AUDIT1",
    cote: "Famille de la mariée" }, j);
  await appel("POST", `/api/evenements/${ev.id}/invites`, { nom: "Sawadogo", prenom: "Issa", code: "AUDIT2", cote: "Famille du marié" }, j);
  // Les écrans des lots V1 et V2, REMPLIS (2026-11-23) : ordre de passage,
  // hébergements, covoiturage, surprise, co-organisateur. Un écran vide ne
  // dit rien de sa responsivité.
  await appel("PATCH", `/api/evenements/${ev.id}`, {
    ordre_passage: ["Famille du marié", "Famille de la mariée"], covoiturage: true, surprise: true,
    hebergements: [{ nom: "Hôtel Laïco Ouaga 2000 — aile des congrès", adresse: "Avenue Pascal Zagré, Ouaga 2000, Ouagadougou",
      lien: "https://hotel.exemple/reserver?code=AWAMOUSSA2031", code: "AWAMOUSSA2031", note: "Tarif garanti jusqu'au 1er mai 2031" }],
  }, j);
  await appel("POST", `/api/evenements/${ev.id}/coorganisateurs`, { courriel: "famille-du-marie-tres-longue-adresse@exemple.test" }, j);
  // Le lien SIGNÉ de l'invité (audit de sécurité H1) : un lien nu mène
  // aujourd'hui à « lien à renouveler », pas à la page à mesurer.
  const invs = await appel("GET", `/api/evenements/${ev.id}/invites`, null, j);
  const lien = invs.find((i) => i.code === "AUDIT1").jeton;
  return { jeton: j, compte: ins.compte, ev: ev.id, lien };
}

export function pages(p) {
  const invite = `/i/${p.lien}`;
  return [
    ["accueil", "/"], ["mariage", "/fetes/mariage"], ["bapteme", "/fetes/bapteme"],
    ["anniversaire", "/fetes/anniversaire"], ["gala", "/fetes/gala"], ["autres", "/fetes/autres"],
    ["comment", "/comment-ca-marche"], ["tarifs", "/tarifs"], ["fil", "/le-fil"], ["artisans", "/artisans"],
    ["aide", "/aide"], ["confidentialite", "/confidentialite"], ["conditions", "/conditions"],
    ["connexion", "/connexion"], ["demo", "/demo"],
    ["invite-ouverture", invite, { ouverture: true }], ["invite-carte", invite], ["invite-programme", `${invite}/programme`],
    // Le fil et « Moi » de l'invité (2026-11-24) : la carte « Être prévenu » (ADR-012) y vit.
    ["invite-fil", `${invite}/fil`], ["invite-moi", `${invite}/moi`],
    ["creation-fete", `/creer/${p.ev}/fete`, { connecte: true }], ["creation-carte", `/creer/${p.ev}/carte`, { connecte: true }],
    ["creation-invites", `/creer/${p.ev}/invites`, { connecte: true }],
    ["fete-tableau", `/f/${p.ev}`, { connecte: true }], ["fete-invites", `/f/${p.ev}/invites`, { connecte: true }],
    ["fete-reglages", `/f/${p.ev}/reglages`, { connecte: true }], ["mes-fetes", "/mes-fetes", { connecte: true }],
    ["scanner", `/f/${p.ev}/scan`, { connecte: true }],
    ["compte", "/compte", { connecte: true }], ["rejoindre", "/rejoindre/lien-invalide", { connecte: true }],
  ];
}

// Ce qui se mesure DANS la page (exécuté par le navigateur).
function mesurer() {
  const L = window.innerWidth;
  const sel = (e) => {
    let s = e.tagName.toLowerCase();
    if (e.id) s += `#${e.id}`;
    const c = (e.getAttribute("class") || "").trim().split(/\s+/).filter(Boolean).slice(0, 2);
    if (c.length) s += `.${c.join(".")}`;
    return s;
  };
  const dansDefilement = (e) => {
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o === "auto" || o === "scroll" || o === "hidden") return true;
    }
    return false;
  };
  const visible = (e) => {
    const r = e.getBoundingClientRect(), st = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && st.visibility !== "hidden" && st.display !== "none" && +st.opacity !== 0;
  };
  const debordent = [];
  for (const e of document.body.querySelectorAll("*")) {
    if (!visible(e) || dansDefilement(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.right > L + 1 && r.left < L) debordent.push(`${sel(e)} (${Math.round(r.right - L)} px)`);
  }
  const petits24 = [], petits44 = [];
  for (const e of document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, [role=button]")) {
    // Une case DANS son étiquette se touche par toute l'étiquette : c'est la
    // zone qui compte (WCAG 2.5.8). Une case visuellement masquée aussi.
    const etiquette = e.matches("input") ? e.closest("label") : null;
    if (!visible(e) && !etiquette) continue;
    const r = (etiquette || e).getBoundingClientRect();
    // Un champ masqué à dessein (1 px, `cv-invisible`) n'est pas une cible : son étiquette l'est.
    if (r.width * r.height <= 1) continue;
    // Un lien DANS une phrase est exempté par WCAG 2.5.8 (« inline ») ; on le compte à part.
    const enLigne = e.tagName === "A" && getComputedStyle(e).display === "inline";
    const libelle = `${sel(e)} « ${(e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 30)} » ${Math.round(r.width)}×${Math.round(r.height)}`;
    if (!enLigne && (r.width < 24 || r.height < 24)) petits24.push(libelle);
    else if (!enLigne && (r.width < 44 || r.height < 44)) petits44.push(libelle);
  }
  return {
    defilementHorizontal: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    largeurContenu: document.documentElement.scrollWidth,
    debordent: [...new Set(debordent)].slice(0, 8), nbDebordent: debordent.length,
    cibles24: petits24.slice(0, 8), nbCibles24: petits24.length, nbCibles44: petits44.length,
  };
}

async function main() {
  if (!CHROME) throw new Error("Indiquez le navigateur : CHROME=chemin/vers/chrome.exe");
  const p = await preparer();
  const navigateur = await chromium.launch({ executablePath: CHROME, headless: true });
  const resultats = [];
  for (const [nom, chemin, opt = {}] of pages(p)) {
    for (const largeur of LARGEURS) {
      const ctx = await navigateur.newContext({ viewport: { width: largeur, height: 900 }, deviceScaleFactor: 1, locale: "fr-FR" });
      const page = await ctx.newPage();
      await page.addInitScript(({ jeton, compte, ouvrir, cle }) => {
        try {
          localStorage.setItem("convivio.langue", "fr");
          if (jeton) { localStorage.setItem("jeton", jeton); localStorage.setItem("compte", JSON.stringify(compte)); }
          // La carte invité : l'ouverture ne se joue qu'une fois ; on mesure les deux.
          if (!ouvrir) localStorage.setItem(cle, "1");
        } catch { /* rien */ }
      }, { jeton: opt.connecte ? p.jeton : null, compte: p.compte, ouvrir: !!opt.ouverture, cle: `convivio.ouverte.${p.lien}` });
      const ligne = { page: nom, chemin, largeur };
      try {
        await page.goto(`${SITE}${chemin}`, { waitUntil: "networkidle", timeout: 30000 });
        await page.waitForTimeout(400);
        Object.assign(ligne, await page.evaluate(mesurer));
        if (AXE_A.has(largeur)) {
          await page.addScriptTag({ content: AXE });
          const axe = await page.evaluate(async () => {
            const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
            return r.violations.map((v) => ({ id: v.id, impact: v.impact, aide: v.help, n: v.nodes.length,
              exemples: v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")}${n.any?.[0]?.message ? ` — ${n.any[0].message}` : ""}`) }));
          });
          ligne.axe = axe;
        }
      } catch (e) {
        ligne.erreur = String(e.message || e).slice(0, 200);
      }
      resultats.push(ligne);
      await ctx.close();
    }
    process.stdout.write(".");
  }
  // LES VARIANTES (2026-11-22) : l'arabe (droite à gauche), le thème sombre du
  // système, et l'ordre de lecture (titres, zones) que les règles WCAG d'axe
  // ne couvrent pas — règles « best-practice » ciblées.
  const LECTURE = ["heading-order", "page-has-heading-one", "landmark-one-main", "region", "landmark-unique"];
  const variantes = [];
  const ar = new Set(["accueil", "tarifs", "demo", "invite-ouverture", "invite-carte", "invite-programme", "connexion"]);
  for (const [nom, chemin, opt = {}] of pages(p)) {
    for (const v of [
      ...(ar.has(nom) ? [{ variante: "arabe", largeur: 375, langue: "ar" }, { variante: "arabe", largeur: 1440, langue: "ar" }] : []),
      { variante: "sombre", largeur: 375, sombre: true },
      { variante: "lecture", largeur: 1440, regles: LECTURE },
    ]) {
      const ctx = await navigateur.newContext({ viewport: { width: v.largeur, height: 900 }, colorScheme: v.sombre ? "dark" : "light", locale: v.langue === "ar" ? "ar" : "fr-FR" });
      const page = await ctx.newPage();
      await page.addInitScript(({ jeton, compte, ouvrir, cle, langue }) => {
        try {
          localStorage.setItem("convivio.langue", langue);
          sessionStorage.setItem("convivio.langue-choisie", "1");
          if (jeton) { localStorage.setItem("jeton", jeton); localStorage.setItem("compte", JSON.stringify(compte)); }
          if (!ouvrir) localStorage.setItem(cle, "1");
        } catch { /* rien */ }
      }, { jeton: opt.connecte ? p.jeton : null, compte: p.compte, ouvrir: !!opt.ouverture, cle: `convivio.ouverte.${p.lien}`, langue: v.langue || "fr" });
      const ligne = { page: nom, chemin, largeur: v.largeur, variante: v.variante };
      try {
        await page.goto(`${SITE}${chemin}`, { waitUntil: "networkidle", timeout: 30000 });
        await page.waitForTimeout(400);
        Object.assign(ligne, await page.evaluate(mesurer));
        ligne.dir = await page.evaluate(() => document.documentElement.dir || getComputedStyle(document.body).direction);
        await page.addScriptTag({ content: AXE });
        ligne.axe = await page.evaluate(async (regles) => {
          const options = regles ? { runOnly: { type: "rule", values: regles } }
            : { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } };
          const r = await window.axe.run(document, options);
          return r.violations.map((x) => ({ id: x.id, impact: x.impact, aide: x.help, n: x.nodes.length,
            exemples: x.nodes.slice(0, 3).map((n) => `${n.target.join(" ")}${n.any?.[0]?.message ? ` — ${n.any[0].message}` : ""}`) }));
        }, v.regles || null);
      } catch (e) {
        ligne.erreur = String(e.message || e).slice(0, 200);
      }
      variantes.push(ligne);
      await ctx.close();
    }
    process.stdout.write("+");
  }
  resultats.push(...variantes);
  await navigateur.close();
  const sortie = process.argv[2] || "audit-visuel.json";
  writeFileSync(sortie, JSON.stringify(resultats, null, 2));
  console.log(`\n${resultats.length} mesures → ${sortie}`);
}

// Lancé directement : l'audit. Importé (audit-acces.mjs) : seulement la
// préparation de la fête d'audit et la liste des pages, partagées.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
