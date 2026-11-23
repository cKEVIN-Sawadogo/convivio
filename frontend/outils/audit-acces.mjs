// L'AUDIT DES PARCOURS : ce qu'axe-core ne voit pas (accessibilité, 2026-11-23).
//
// axe (audit-visuel.mjs) lit une page IMMOBILE. Ici, on la PARCOURT, comme
// une personne au clavier, à 375 et 1280 px :
//   K1 clavier — chaque Tab : le focus est VISIBLE (contour ou ombre), il
//      n'est jamais CACHÉ (sous une barre collée, hors de l'écran), aucun
//      PIÈGE (le même élément ne revient pas en boucle), et le lien
//      d'évitement est le PREMIER atteint (WCAG 2.4.1, 2.4.7, 2.4.11, 2.1.2) ;
//   K2 titres — un seul h1, aucun niveau sauté (1.3.1, 2.4.6) ;
//   K3 mouvement — avec « réduire les animations » demandé par l'appareil,
//      plus aucune animation ne tourne (2.3.3) ;
//   K4 espacement — interlignes, lettres et mots élargis comme le permet
//      WCAG 1.4.12 : aucun texte coupé, aucun défilement de côté ;
//   K5 titre — chaque page a un <title> qui dit où l'on est (2.4.2) ;
//   K6 contraste du focus — le contour se voit sur son fond : 3:1 au moins
//      (1.4.11 ; un contour présent mais invisible en sombre ne sert à rien).
// En CLAIR et en SOMBRE (prefers-color-scheme), depuis le 2026-11-23.
//
//   CHROME=… SITE=http://localhost:4173 API=http://127.0.0.1:5000 \
//     node outils/audit-acces.mjs [sortie.json]
// Contre un serveur de développement et une base jetable, comme audit-visuel.
import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
import { preparer, pages } from "./audit-visuel.mjs";

const SITE = process.env.SITE || "http://localhost:4173";
const CHROME = process.env.CHROME;
const LARGEURS = [375, 1280];
const THEMES = ["light", "dark"];
const MAX_TAB = 60;

// Exécuté DANS la page : l'élément qui a le focus est-il visible et dégagé ?
function etatFocus() {
  const el = document.activeElement;
  if (!el || el === document.body) return { vide: true };
  const decrire = (e) => `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}${e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).slice(0, 2).join(".") : ""} « ${(e.getAttribute("aria-label") || e.textContent || e.value || "").trim().slice(0, 30)} »`;
  const visible = (e) => {
    const s = getComputedStyle(e);
    return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== "none");
  };
  // Le contour peut être porté par l'élément, ou par un parent :focus-within
  // (une case dont l'input est masqué, un champ de recherche composé).
  let porteur = null;
  for (let e = el, i = 0; e && i < 4; e = e.parentElement, i++) if (visible(e)) { porteur = e; break; }
  // Un interrupteur : l'input est masqué, le contour est sur la piste voisine.
  if (!porteur && el.nextElementSibling && visible(el.nextElementSibling)) porteur = el.nextElementSibling;
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const dans = r.width > 0 && r.height > 0 && cx > 0 && cx < innerWidth && cy > 0 && cy < innerHeight;
  let cache = false;
  if (dans) {
    // Le centre de l'élément ; s'il sort de l'écran, l'élément n'est que
    // partiellement visible : on le dit tel quel (horsEcran), sans deviner.
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const sous = x > 0 && x < innerWidth && y > 0 && y < innerHeight ? document.elementFromPoint(x, y) : null;
    cache = !!sous && !el.contains(sous) && !sous.contains(el);
    // Une case ou un interrupteur : l'input est invisible exprès, sous son
    // dessin, dans la MÊME étiquette — ce n'est pas un focus caché.
    if (cache && el.closest("label") && el.closest("label").contains(sous)) cache = false;
    if (cache) cache = decrire(sous);
  }
  // K6 : le contraste du contour sur le fond derrière lui (1.4.11).
  const rgb = (c) => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(",").map((x) => parseFloat(x)); return v.length > 3 && v[3] === 0 ? null : v.slice(0, 3); };
  const lum = (v) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(v[0]) + 0.7152 * f(v[1]) + 0.0722 * f(v[2]); };
  let contraste = null;
  if (porteur) {
    const sp = getComputedStyle(porteur);
    const trait = sp.outlineStyle !== "none" && parseFloat(sp.outlineWidth) > 0 ? rgb(sp.outlineColor) : null;
    let fond = null;
    // Le fond derrière le contour : celui du PARENT du porteur (le contour
    // est dessiné à l'extérieur, outline-offset), en remontant.
    for (let e = porteur.parentElement; e && !fond; e = e.parentElement) fond = rgb(getComputedStyle(e).backgroundColor);
    fond = fond || [255, 255, 255];
    if (trait) { const a = lum(trait), b = lum(fond); contraste = Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 10) / 10; }
  }
  return { id: decrire(el), evitement: el.classList.contains("cv-evitement"), visible: !!porteur, horsEcran: !dans, cache, contraste,
    dansModale: !!el.closest('[aria-modal="true"]'), dansMain: !!el.closest("main") };
}

function titres() {
  const h = [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === "fixed");
  const niveaux = h.map((e) => +e.tagName[1]);
  const sauts = [];
  for (let i = 1; i < niveaux.length; i++) if (niveaux[i] > niveaux[i - 1] + 1) sauts.push(`h${niveaux[i - 1]}→h${niveaux[i]} « ${h[i].textContent.trim().slice(0, 30)} »`);
  return { h1: niveaux.filter((n) => n === 1).length, sauts, titre: document.title };
}

function espacement() {
  const st = document.createElement("style");
  st.textContent = "* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }";
  document.head.appendChild(st);
  return new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const coupes = [];
    for (const e of document.querySelectorAll("body *")) {
      const s = getComputedStyle(e);
      if (!e.offsetParent || !/(hidden|clip)/.test(s.overflow + s.overflowY + s.overflowX)) continue;
      // Masqués exprès pour l'écran, lus par les lecteurs d'écran.
      if (e.closest(".cv-invisible") || (parseFloat(s.width) <= 1 && parseFloat(s.height) <= 1)) continue;
      // Une ellipse voulue (text-overflow) garde le texte entier en title : voir plus bas.
      if (s.textOverflow === "ellipsis" && e.title) continue;
      if (!e.textContent.trim() || e.children.length > 3) continue;
      if (e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2) coupes.push(`${e.tagName.toLowerCase()}.${String(e.className).split(/\s+/)[0]} « ${e.textContent.trim().slice(0, 25)} »`);
    }
    ok({ defile: document.documentElement.scrollWidth > innerWidth + 1, coupes: [...new Set(coupes)].slice(0, 6) });
  })));
}

async function main() {
  if (!CHROME) throw new Error("Indiquez le navigateur : CHROME=chemin/vers/chrome.exe");
  const p = await preparer();
  const nav = await chromium.launch({ executablePath: CHROME, headless: true });
  const res = [];
  // PAGES=accueil,scanner : ne mesurer que ces pages (contrôle rapide après
  // une correction, ou preuve par mutation).
  const filtre = (process.env.PAGES || "").split(",").map((x) => x.trim()).filter(Boolean);
  for (const [nom, chemin, opt = {}] of pages(p).filter(([n]) => !filtre.length || filtre.includes(n))) {
    for (const theme of THEMES) for (const largeur of LARGEURS) {
      const ctx = await nav.newContext({ viewport: { width: largeur, height: 900 }, locale: "fr-FR", reducedMotion: "reduce", colorScheme: theme });
      const page = await ctx.newPage();
      await page.addInitScript(({ jeton, compte, ouvrir, cle }) => {
        try {
          localStorage.setItem("convivio.langue", "fr");
          if (jeton) { localStorage.setItem("jeton", jeton); localStorage.setItem("compte", JSON.stringify(compte)); }
          if (!ouvrir) localStorage.setItem(cle, "1");
        } catch { /* rien */ }
      }, { jeton: opt.connecte ? p.jeton : null, compte: p.compte, ouvrir: !!opt.ouverture, cle: `convivio.ouverte.${p.lien}` });
      const r = { page: nom, largeur, theme, chemin };
      try {
        await page.goto(SITE + chemin, { waitUntil: "networkidle", timeout: 30000 });
        await page.waitForTimeout(400);
        // K3 : les animations qui tournent encore, « réduire » demandé.
        r.animations = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running"
          && (a.effect?.getComputedTiming?.().duration || 0) > 0).map((a) => (a.effect?.target?.className || a.animationName || "?").toString().slice(0, 40)));
        Object.assign(r, await page.evaluate(titres));
        // K1 : le parcours au clavier.
        const vus = [], fautes = { invisible: [], cache: [], horsEcran: [], contraste: [] };
        let premier = null, piege = false;
        // Le point de départ de Tab : `blur()` ne le remet PAS en haut (Chrome
        // repart de l'élément quitté). Un repère non tabulable en tête de page,
        // focalisé : le premier Tab part du début, comme à l'arrivée sur la page.
        await page.evaluate(() => {
          const d = document.createElement("span"); d.id = "__debut_audit"; d.tabIndex = -1;
          document.body.prepend(d); window.scrollTo({ top: 0, behavior: "instant" }); d.focus();
        });
        const modale = await page.evaluate(() => !!document.querySelector('[aria-modal="true"]'));
        const evitementExiste = await page.evaluate(() => !!document.querySelector(".cv-evitement"));
        for (let i = 0; i < MAX_TAB; i++) {
          await page.keyboard.press("Tab");
          await page.waitForTimeout(60);
          const f = await page.evaluate(etatFocus);
          if (f.vide) break;
          if (premier === null) premier = f;
          const segments = /^input#.*« \d{4}-\d{2}-\d{2} »$|type=date/.test(f.id) ? 5 : 3;
          if (vus.length >= segments && vus.slice(-segments).every((x) => x === f.id)) { piege = f.id; break; }
          if (vus.length && vus[vus.length - 1] === f.id) continue;      // segment d'un même champ
          if (vus.includes(f.id) && vus.indexOf(f.id) === 0) break;      // retour au début : tour complet
          if (modale && !f.dansModale) fautes.fuite = (fautes.fuite || []).concat(f.id);
          vus.push(f.id);
          if (!f.visible) fautes.invisible.push(f.id);
          if (f.cache) fautes.cache.push(`${f.id} sous ${f.cache}`);
          if (f.horsEcran) fautes.horsEcran.push(f.id);
          if (f.contraste !== null && f.contraste < 3) fautes.contraste.push(`${f.id} (${f.contraste}:1)`);
        }
        // Le premier élément atteint : dans la boîte de dialogue s'il y en a une ;
        // sinon le lien d'évitement s'il existe ; sinon (pas de blocs répétés
        // avant le contenu), un élément du contenu principal.
        const premierOk = modale ? !!premier?.dansModale : evitementExiste ? !!premier?.evitement : !!premier?.dansMain;
        r.clavier = { atteints: vus.length, premierOk, modale, premier: premier?.id || "", piege, fuite: [...new Set(fautes.fuite || [])],
          contrasteFocus: [...new Set(fautes.contraste)], invisible: [...new Set(fautes.invisible)], cache: [...new Set(fautes.cache)], horsEcran: [...new Set(fautes.horsEcran)] };
        // K4 : l'espacement du texte (en dernier : il modifie la page).
        r.espacement = await page.evaluate(espacement);
      } catch (e) {
        r.erreur = String(e.message || e).slice(0, 200);
      }
      res.push(r);
      process.stdout.write(r.erreur ? "E" : ".");
      await ctx.close();
    }
  }
  await nav.close();
  const sortie = process.argv[2] || "audit-acces.json";
  writeFileSync(sortie, JSON.stringify(res, null, 2));
  console.log(`\n${res.length} mesures → ${sortie}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
