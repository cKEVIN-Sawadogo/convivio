// LES TEXTES DE LA REFONTE (ADR-007, décision 14) et les petites règles du
// socle : lien d'invité, valeurs pas encore décidées, suite de connexion.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MODULES, TEXTES, LANGUES_TEXTES } from "../src/textes/index.js";
import { fr as ancienFr } from "../src/i18n/locales/fr.js";
import { jetonInvite, lireJeton, chemins } from "../src/ui/chemins.js";

test("chaque texte de la refonte existe en français ET en anglais", () => {
  for (const [nom, m] of Object.entries(MODULES)) {
    const fr = Object.keys(m.fr || {});
    const en = new Set(Object.keys(m.en || {}));
    assert.ok(fr.length, `${nom} : aucun texte français`);
    assert.deepEqual(fr.filter((k) => !en.has(k)), [], `${nom} : manque en anglais`);
    assert.deepEqual([...en].filter((k) => !(k in m.fr)), [], `${nom} : clé anglaise sans source française`);
  }
});

test("une clé de la refonte n'écrase jamais une clé des anciens dictionnaires, ni une autre de la refonte", () => {
  const vues = new Map();
  for (const [nom, m] of Object.entries(MODULES)) {
    for (const k of Object.keys(m.fr)) {
      assert.ok(!(k in ancienFr), `${nom} : « ${k} » existe déjà dans locales/fr.js`);
      assert.ok(!vues.has(k), `« ${k} » est déclarée dans ${vues.get(k)} et dans ${nom}`);
      vues.set(k, nom);
    }
  }
});

test("les variables {x} du français existent dans chaque traduction fournie", () => {
  for (const l of LANGUES_TEXTES.slice(1)) {
    for (const [k, v] of Object.entries(TEXTES[l])) {
      const attendues = (TEXTES.fr[k].match(/\{\w+\}/g) || []).sort();
      assert.deepEqual((v.match(/\{\w+\}/g) || []).sort(), attendues, `${l} « ${k} »`);
    }
  }
});

test("le repli : une langue sans traduction tombe sur l'anglais, le français garde le français", () => {
  // Le repli vit dans i18n/index.jsx (texteDe) : on vérifie sa règle à la source.
  const src = readFileSync(new URL("../src/i18n/index.jsx", import.meta.url), "utf8");
  assert.match(src, /if \(langue !== "fr" && DICTS\.en\[cle\] != null\) return DICTS\.en\[cle\];/);
  assert.match(src, /\.\.\.d, \.\.\.TEXTES\[l\]/);
});

test("lien d'invité : aller-retour, et les codes avec tirets, espaces ou accents", () => {
  const id = "0714db55b0c242b0819d7fa4eea956d9";
  for (const code of ["A7F3K2", "AB-7F-K2", "famille diallo", "Éloïse-2", "x/y?z"]) {
    const j = jetonInvite(id, code);
    assert.ok(!j.includes("/") && !j.includes("?") && !j.includes(" "), j);
    assert.deepEqual(lireJeton(j), { evenementId: id, code });
    assert.equal(chemins.invite(j, "reponse"), `/i/${j}/reponse`);
  }
});

test("lien d'invité mal formé : refusé sans lever", () => {
  for (const mauvais of ["", "sans-tiret-mais-id-invalide!", "-A7F3K2", "abc", "XYZ-A7F3", "0714db55-", "0714db55-%E0%A4%A", `0714db55-${"x".repeat(41)}`, undefined]) {
    assert.equal(lireJeton(mauvais), null, String(mauvais));
  }
});

test("valeurs : une valeur vide s'affiche comme son emplacement ; la durée du lien vaut 15 par défaut", async () => {
  const { valeur, ouEmplacement, minutesLienConnexion, VALEURS } = await import("../src/valeurs.js");
  assert.equal(valeur("durees.lien_connexion_minutes"), null);
  assert.equal(ouEmplacement("legal.fournisseur_traduction", "FOURNISSEUR"), "[FOURNISSEUR]");
  assert.equal(valeur("n.existe.pas"), null);
  assert.equal(minutesLienConnexion(), 15);
  // Rien d'inventé : une feuille remplie est soit une valeur reprise de la
  // politique en vigueur (listée ici, et annoncée dans legal._repris), soit
  // une valeur que Christian a remplie lui-même.
  const feuilles = [];
  const parcourir = (o, ch) => {
    for (const [k, v] of Object.entries(o)) {
      if (k.startsWith("_")) continue;
      if (v && typeof v === "object") parcourir(v, `${ch}${k}.`);
      else feuilles.push([`${ch}${k}`, v]);
    }
  };
  parcourir(VALEURS, "");
  assert.ok(feuilles.length >= 25);
  const REPRISES = ["legal.date_mise_a_jour", "legal.responsable_nom", "legal.responsable_courriel",
    "legal.hebergement_pays_ou_region", "legal.duree_contacts", "legal.duree_allergies", "legal.duree_album"];
  // Les valeurs que Christian a DÉCIDÉES (date et texte dans la conversation
  // du jour, consignées dans docs/PROMESSES_VITRINE.md) : rien d'autre.
  const DECIDEES = [
    "durees.verification_artisan_jours",   // 2026-11-23 : 3 jours
    "artisans.conditions_et_tarif",        // 2026-11-23 : gratuit un an, aucune commission
    // 2026-11-23, la facture : le vendeur en nom propre, non inscrit aux taxes.
    "legal.raison_sociale", "legal.adresse_postale", "legal.numeros_de_taxes", "prix.taxes",
  ];
  assert.deepEqual(feuilles.filter(([k, v]) => v !== null && !REPRISES.includes(k) && !DECIDEES.includes(k)).map(([k]) => k), []);
  assert.ok(VALEURS.legal._repris, "les valeurs reprises sont annoncées dans le fichier");
});

test("la suite d'une connexion ne peut être qu'une adresse interne", async () => {
  const src = readFileSync(new URL("../src/public/Connexion.jsx", import.meta.url), "utf8");
  const corps = src.match(/export function suiteSure\(suite\) \{([\s\S]*?)\n\}/)[1];
  const suiteSure = new Function("suite", corps);
  assert.equal(suiteSure("/f/abc/invites"), "/f/abc/invites");
  for (const m of ["https://pirate.example", "//pirate.example", "/\\pirate.example", "javascript:alert(1)", null]) {
    assert.equal(suiteSure(m), "", String(m));
  }
});
