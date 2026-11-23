// La vitrine (ADR-006, lot 4) : des textes complets dans chaque langue
// prioritaire, et un registre des promesses tenu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TEXTES, textesPour, remplir } from "../src/vitrine/textes.js";
import { PROMESSES, promessesRestantes } from "../src/vitrine/promesses.js";

const racine = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));

test("fr, en et es ont exactement les mêmes clés, toutes remplies", () => {
  const cles = Object.keys(TEXTES.fr).sort();
  for (const langue of ["en", "es"]) {
    assert.deepEqual(Object.keys(TEXTES[langue]).sort(), cles, `clés différentes en ${langue}`);
    for (const [cle, v] of Object.entries(TEXTES[langue])) {
      const vide = Array.isArray(v) ? v.length === 0 : !String(v).trim();
      assert.ok(!vide, `${langue}.${cle} est vide`);
    }
  }
});

test("une langue sans traduction relue affiche l'anglais", () => {
  assert.equal(textesPour("ar"), TEXTES.en);
  assert.equal(textesPour("fr"), TEXTES.fr);
});

test("remplir : les variables connues, les autres laissées visibles", () => {
  assert.equal(remplir("jusqu'à {n} invités", { n: 150 }), "jusqu'à 150 invités");
  assert.equal(remplir("{x}", {}), "{x}");
});

// Les textes FRANÇAIS des pages publiques (ceux que les pages affichent).
const PAGES = ["accueil", "comment", "tarifs", "autres", "univers", "artisans", "lefil", "aide", "seo"];
async function textesPublics() {
  const tous = {};
  for (const f of PAGES) {
    const m = (await import(`../src/textes/${f}.js`)).default;
    for (const [k, v] of Object.entries(m.fr || {})) if (typeof v === "string") tous[k] = v;
  }
  return tous;
}

test("chaque promesse livrée cite une preuve qui existe ; une promesse à construire, son lot", () => {
  for (const [cle, p] of Object.entries(PROMESSES)) {
    assert.ok(["livree", "a_construire"].includes(p.statut), `${cle} : statut inconnu`);
    assert.ok(p.cherche instanceof RegExp, `${cle} : sans expression pour la reconnaître`);
    if (p.statut === "livree") {
      assert.ok(p.preuve, `${cle} : livrée sans preuve`);
      const fichier = p.preuve.split(/[ ,(]/)[0];
      assert.ok(existsSync(racine(fichier)), `${cle} : preuve introuvable (${fichier})`);
    } else {
      assert.ok(p.lot, `${cle} : à construire sans lot`);
    }
  }
});

test("chaque promesse du registre est encore annoncée par une page", async () => {
  // Une promesse que plus rien n'annonce encombre la liste : on la retire.
  const textes = Object.values(await textesPublics());
  for (const [cle, p] of Object.entries(PROMESSES)) {
    assert.ok(textes.some((t) => p.cherche.test(t)), `${cle} : plus aucune page ne l'annonce`);
  }
});

test("les promesses retirées ou reformulées ne reviennent pas (lot V1)", async () => {
  const t = await textesPublics();
  for (const [k, v] of Object.entries(t)) {
    // Les modèles n'existent plus (ADR-010) : ce sont les ambiances.
    assert.ok(!/un modèle de votre univers|essayer les modèles|les modèles changent/i.test(v), `${k} : « modèle »`);
    // Le SMS ne part pas seul (il part du téléphone de l'organisateur).
    assert.ok(!/(SMS|WhatsApp)[^.]*\. Les relances partent seules/.test(v), `${k} : relances SMS automatiques`);
    // Retirées au lot V2 (2026-11-23) : elles ne reviennent qu'en repassant
    // par le registre (vitrine/promesses.js) et par Christian.
    assert.ok(!/sondage/i.test(v), `${k} : sondages`);
    assert.ok(!/une vidéo|et vidéos|les vidéos|photos et vidéos/i.test(v), `${k} : vidéos des absents`);
    assert.ok(!/accès pour inviter|invite \d+ proches/i.test(v), `${k} : parrains qui invitent`);
    assert.ok(!/leurs avis|laisser un avis/i.test(v), `${k} : avis d'artisans`);
    // Lot V3 retiré (2026-11-23) : ni direct, ni traduction, ni impression
    // postée, ni accompagnement personnel.
    assert.ok(!/direct vidéo|un direct|le direct|(cérémonie|fête) en direct|suivre à distance/i.test(v), `${k} : direct vidéo`);
    assert.ok(!/se traduisent|traduction des messages/i.test(v), `${k} : messages traduits`);
    assert.ok(!/imprimées et postées|impression livrée|cartes postées/i.test(v), `${k} : impression postée`);
    assert.ok(!/accompagnement/i.test(v), `${k} : accompagnement personnel`);
    // Paiement (2026-11-23) : la cagnotte accepte PLUSIEURS devises (cinq),
    // et il n'existe pas de liste de cadeaux — seulement la cagnotte.
    assert.ok(!/chaque devise|every currency/i.test(v), `${k} : « chaque devise »`);
    assert.ok(!/liste de (mariage|cadeaux)/i.test(v), `${k} : liste de cadeaux`);
    // Les rôles fins ne sont pas construits (seul le co-organisateur l'est).
    assert.ok(!/hôtesses, partenaires|voit et modifie seulement/i.test(v), `${k} : rôles fins d'équipe`);
    // Les emplacements de valeurs non décidées ne se montrent jamais.
    assert.ok(!/À DÉFINIR|\[DÉLAI\]/.test(v), `${k} : emplacement visible`);
  }
});

test("liste de contrôle de la bascule : ce que la vitrine annonce sans l'avoir (informatif)", async () => {
  const textes = await textesPublics();
  const restantes = promessesRestantes();
  for (const { cle, lot } of restantes) {
    const phrases = Object.keys(textes).filter((k) => PROMESSES[cle].cherche.test(textes[k]));
    console.log(`# à livrer avant la bascule : ${cle} (${lot}) — ${phrases.join(", ")}`);
  }
  // La bascule (rideau levé) exige que cette liste soit vide.
  assert.ok(Array.isArray(restantes));
});
