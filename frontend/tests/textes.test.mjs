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

test("le repli : une langue sans traduction tombe sur l'anglais, le français garde le français", async () => {
  // Testé POUR DE VRAI depuis le 2026-11-23 (paquets par langue) : on charge
  // l'espagnol et on demande une clé que seul l'anglais traduit.
  const { chargerLangue, texteDe } = await import("../src/i18n/dictionnaires.js");
  const { paquet, paquetPublic } = await import("../outils/paquets-langues.mjs");
  const es = paquetPublic("es"), en = paquetPublic("en"), fr = paquetPublic("fr");
  const cle = Object.keys(en).find((k) => es[k] == null && fr[k] != null && en[k] !== fr[k]);
  assert.ok(cle, "une clé traduite en anglais mais pas en espagnol");
  assert.equal(texteDe("es", cle), fr[cle], "tant que l'anglais n'est pas chargé : le français");
  await chargerLangue("es");
  assert.equal(texteDe("es", cle), en[cle], "l'espagnol absent tombe sur l'anglais");
  assert.equal(texteDe("fr", cle), fr[cle], "le français garde le français");
  assert.equal(texteDe("es", "cle.qui.n.existe.pas"), "cle.qui.n.existe.pas");
  // Le paquet d'une langue est bien la fusion « ancien dictionnaire + refonte ».
  const { ANCIENS } = await import("../outils/paquets-langues.mjs");
  const { TEXTES } = await import("../src/textes/index.js");
  assert.deepEqual(paquet("pt"), { ...ANCIENS.pt, ...TEXTES.pt });
});

test("le fichier principal ne contient que le français : les autres langues sont à la demande", () => {
  const src = readFileSync(new URL("../src/i18n/dictionnaires.js", import.meta.url), "utf8");
  assert.match(src, /^import fr from "\.\/paquets\/fr\.js";$/m);
  for (const l of ["en", "es", "pt", "ar", "zh"]) {
    assert.doesNotMatch(src, new RegExp(`^import .* from "\\./paquets/${l}\\.js"`, "m"), `${l} importé d'office`);
    assert.match(src, new RegExp(`import\\("\\./paquets/${l}\\.js"\\)`), `${l} à la demande`);
  }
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


// AVANT DE LEVER LE RIDEAU (2026-12-01). Sept textes, dans le site et l'aide,
// promettaient encore ce que le recentrage a retiré : « le QR code au dos de
// la carte sert de billet d'entrée » (ADR-009 : l'invitation n'est plus un
// titre d'accès, le QR n'existe que sur la carte d'entrée, après un « oui ») et
// un fil « gardé pour toujours » (purge_rgpd.py efface les photos 13 mois
// après la fête). Une promesse fausse sur la vitrine coûte plus qu'une absence.
test("aucun texte ne promet un QR au dos de l'invitation, une conservation sans fin, ni un plancher de 200 invités", async () => {
  const { paquetPublic } = await import("../outils/paquets-langues.mjs");
  const INTERDITS = [
    [/QR[^.]{0,80}(au dos|on the back|al dorso|reverso|no verso)/i, "QR au dos de la carte"],
    [/(au dos|on the back|al dorso|reverso|no verso)[^.]{0,80}QR/i, "QR au dos de la carte"],
    [/pour toujours|forever|para siempre|para sempre/i, "conservation sans fin"],
    // 2026-12-02 : « Pensé pour les fêtes de 200 à 1 000 invités » écartait
    // la plupart des mariages (80 à 150 invités), alors que la formule
    // Essentiel vise « une fête intime ». Aucun plancher annoncé.
    [/\b200\s*(à|to|a|y|e|-|–)\s*1[\s.,]?000\b/i, "un plancher de 200 invités"],
  ];
  for (const l of ["fr", "en", "es", "pt", "ar", "zh"]) {
    for (const [k, v] of Object.entries(paquetPublic(l))) {
      if (typeof v !== "string") continue;
      for (const [motif, quoi] of INTERDITS) assert.doesNotMatch(v, motif, `${l} « ${k} » : ${quoi}`);
    }
  }
});

test("les textes de l'administration ne partent pas vers le public (2026-11-24)", async () => {
  const { paquetPublic, paquetAdmin, ADMIN } = await import("../outils/paquets-langues.mjs");
  for (const l of ["fr", "en", "es", "pt", "ar", "zh"]) {
    assert.deepEqual(Object.keys(paquetPublic(l)).filter((k) => ADMIN.test(k)), [], `${l} : administration dans le paquet public`);
  }
  assert.ok(Object.keys(paquetAdmin().fr).length > 50, "le paquet admin porte bien les textes d'administration");
});
