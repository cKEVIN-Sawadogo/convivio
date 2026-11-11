// LES JETONS DE LA REFONTE (ADR-007 ; REFONTE.md §4) : une seule source de
// couleurs, des contrastes AA mesurés, et rien en dur dans les composants.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { contraste } from "../src/identite/index.js";
import { ICONES, PLEINES } from "../src/ui/icones.js";
import { NB_COULEURS_AVATAR } from "../src/ui/outils.js";

const UI = fileURLToPath(new URL("../src/ui/", import.meta.url));
const lire = (f) => readFileSync(UI + f, "utf8");
// Les dossiers de la NOUVELLE couche visible : la règle « jetons seulement »
// les couvre tous, au fur et à mesure qu'ils naissent (ADR-007).
const SRC = fileURLToPath(new URL("../src/", import.meta.url));
const DOSSIERS_REFONTE = ["ui", "public", "etats", "orga", "invite", "fil", "jourj", "artisan", "admin"];
function fichiersRefonte() {
  const sortie = [];
  const parcourir = (rel) => {
    for (const n of readdirSync(SRC + rel)) {
      const r = `${rel}/${n}`;
      if (statSync(SRC + r).isDirectory()) parcourir(r);
      else if (/\.(css|jsx?|mjs)$/.test(n) && r !== "ui/jetons.css" && r !== "etats/Apercu.jsx") sortie.push(r);
    }
  };
  for (const d of DOSSIERS_REFONTE) if (existsSync(SRC + d)) parcourir(d);
  return sortie;
}
const lireSrc = (r) => readFileSync(SRC + r, "utf8");
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

const JETONS_CSS = lire("jetons.css");
// Les jetons HEXADÉCIMAUX, tels que déclarés (y compris plusieurs par ligne).
const JETONS = Object.fromEntries(
  [...sansCommentaires(JETONS_CSS).matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2].toLowerCase()]));
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",");
const TRIPLETS = new Set(Object.values(JETONS).map(rgb));

test("jetons.css déclare les couleurs de REFONTE.md §4", () => {
  const attendus = {
    "--nuit-0": "#0d0a12", "--nuit-1": "#17111f", "--nuit-2": "#241933", "--prune": "#1c1424",
    "--prune-artisan": "#14121c", "--prune-admin": "#0f1115", "--or": "#e9c77b", "--or-clair": "#f5e2b0",
    "--or-fonce": "#8a6416", "--or-fonce-survol": "#5e430c", "--ivoire": "#faf6ef", "--sable": "#f3ecdf",
    "--ivoire-admin": "#f4f2ee", "--gris-doux": "#5a4d63", "--succes": "#3fc48b", "--succes-bouton": "#2f6b4a",
    "--attention": "#f0a35e", "--erreur": "#ef6b62", "--erreur-texte": "#b42318", "--bapteme": "#8fbbe8",
    "--bapteme-fonce": "#2f5f8f", "--gala": "#d8d2e6", "--gala-nuit": "#14121c", "--gala-fonce": "#4b4366",
    "--anniversaire": "#f08a6e", "--anniversaire-texte": "#a8432b",
  };
  for (const [nom, val] of Object.entries(attendus)) assert.equal(JETONS[nom], val, nom);
});

test("chaque contraste déclaré dans jetons.css atteint son minimum (WCAG 2.1)", () => {
  const exiges = [...JETONS_CSS.matchAll(/@contraste (--[a-z0-9-]+) sur (--[a-z0-9-]+) ([\d.]+)/g)];
  assert.ok(exiges.length >= 20, "les contrastes exigés ont disparu");
  const echecs = exiges.map(([, t, f, min]) => {
    assert.ok(JETONS[t] && JETONS[f], `jeton inconnu : ${t} ou ${f}`);
    const r = contraste(JETONS[t], JETONS[f]);
    return r < Number(min) ? `${t} sur ${f} : ${r.toFixed(2)} < ${min}` : null;
  }).filter(Boolean);
  assert.deepEqual(echecs, []);
});

test("l'or #e9c77b n'est jamais une couleur de texte sur fond clair", () => {
  assert.ok(contraste(JETONS["--or"], JETONS["--ivoire"]) < 3, "il est illisible sur l'ivoire");
  const ivoire = sansCommentaires(JETONS_CSS).split(/\[data-ambiance="nuit"\]/)[0];
  for (const role of ["--texte", "--texte-doux", "--lien", "--lien-survol", "--accent-texte", "--erreur-message"]) {
    const m = ivoire.match(new RegExp(`${role}\\s*:\\s*var\\((--[a-z0-9-]+)\\)`));
    assert.ok(m, `rôle ${role} absent de l'ambiance ivoire`);
    assert.notEqual(m[1], "--or", `${role} vaut l'or sur l'ivoire`);
    assert.notEqual(m[1], "--or-clair", `${role} vaut l'or clair sur l'ivoire`);
  }
});

test("aucune couleur en dur dans la nouvelle couche visible ailleurs que dans jetons.css", () => {
  const fautes = [];
  const fichiers = fichiersRefonte();
  assert.ok(fichiers.some((f) => f.startsWith("public/")) && fichiers.some((f) => f.startsWith("etats/")));
  for (const f of fichiers) {
    const s = sansCommentaires(lireSrc(f));
    for (const m of s.matchAll(/#[0-9a-f]{3,8}\b/gi)) {
      // Une référence de dégradé SVG (url(#fl-…)) n'est pas une couleur.
      if (/^#[0-9a-f]+$/i.test(m[0]) && !/url\(#$/.test(s.slice(m.index - 5, m.index + 1))) fautes.push(`${f}: ${m[0]}`);
    }
    for (const m of s.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g)) {
      // Une transparence est admise, mais seulement sur une couleur de la palette.
      if (!TRIPLETS.has(`${m[1]},${m[2]},${m[3]}`)) fautes.push(`${f}: rgb(${m[1]},${m[2]},${m[3]}) hors palette`);
    }
  }
  assert.deepEqual(fautes, []);
});

test("chaque variable utilisée par les composants est déclarée", () => {
  const declarees = new Set([...JETONS_CSS.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  // Variables locales posées par les composants eux-mêmes.
  for (const locale of ["--taille", "--avatar-fond", "--colonne", "--l1", "--l2", "--l3", "--halo", "--duree", "--m-fond", "--m-encre", "--m-filet"]) declarees.add(locale);
  const inconnues = new Set();
  for (const f of fichiersRefonte()) {
    // Un nom qui finit par « - » est complété à l'exécution (`--avatar-${n}`,
    // `--flamme-${univers}-${n}`) : les deux tests suivants couvrent ces familles.
    for (const m of lireSrc(f).matchAll(/var\((--[a-z0-9-]+)/g)) {
      if (!m[1].endsWith("-") && !declarees.has(m[1])) inconnues.add(`${f}: ${m[1]}`);
    }
  }
  assert.deepEqual([...inconnues], []);
});

test("une couleur d'avatar par valeur possible de couleurAvatar", () => {
  for (let i = 1; i <= NB_COULEURS_AVATAR; i++) assert.ok(JETONS[`--avatar-${i}`], `--avatar-${i}`);
  assert.equal(JETONS[`--avatar-${NB_COULEURS_AVATAR + 1}`], undefined);
});

test("le cœur de chaque flamme est la couleur de son univers, et chaque flamme a ses trois teintes", () => {
  for (const f of ["or", "anniversaire", "bapteme", "gala"]) for (const n of [1, 2, 3]) assert.ok(JETONS[`--flamme-${f}-${n}`], `--flamme-${f}-${n}`);
  assert.equal(JETONS["--flamme-or-2"], JETONS["--or"]);
  assert.equal(JETONS["--flamme-anniversaire-2"], JETONS["--anniversaire"]);
  assert.equal(JETONS["--flamme-bapteme-2"], JETONS["--bapteme"]);
  assert.equal(JETONS["--flamme-gala-2"], JETONS["--gala"]);
});

test("les icônes : seulement des tracés, cercles et rectangles, sur 24×24", () => {
  assert.ok(Object.keys(ICONES).length >= 50);
  for (const [nom, elements] of Object.entries(ICONES)) {
    assert.ok(elements.length, nom);
    for (const [balise, a] of elements) {
      assert.ok(["path", "circle", "rect"].includes(balise), `${nom} : ${balise}`);
      if (balise === "path") assert.match(a.d, /^[MmLlHhVvCcSsQqTtAaZz0-9 .,-]+$/, nom);
      for (const v of Object.values(a)) if (typeof v === "number") assert.ok(v >= 0 && v <= 24, `${nom} sort du cadre`);
    }
  }
  for (const nom of PLEINES) assert.ok(ICONES[nom], nom);
});
