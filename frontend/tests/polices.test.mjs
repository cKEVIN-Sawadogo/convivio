// Le chargeur de polices du studio — sans navigateur.
//
// Le mesureur factice imite ce que fait un vrai contexte 2D : si la famille
// demandée est installée, la largeur dépend d'ELLE ; sinon, du repli déclaré
// derrière elle. C'est exactement la propriété que `appliquee` exploite.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appliquee, creerChargeur, policesDe, cssPolice, echantillon }
  from "../src/studio/polices.js";

const CORMORANT = { jeton: "cormorant_bold", famille: "Cormorant", graisse: "bold",
                    style: "normal", scripts: ["latin"], url: "/api/studio/polices/Cormorant-Bold.ttf" };
const NASKH = { jeton: "noto_naskh_ar", famille: "Noto Naskh Arabic", graisse: "normal",
                style: "normal", scripts: ["arabe"], url: "/api/studio/polices/NotoNaskhArabic-Regular.ttf" };

function navigateur({ casse = new Set(), muette = new Set() } = {}) {
  const installees = new Set();
  const chargements = [];
  class FontFace {
    constructor(famille, source, desc) { Object.assign(this, { famille, source, desc }); }
    async load() {
      chargements.push(this.source);
      if ([...casse].some((f) => this.source.includes(f))) throw new Error("404");
      return this;
    }
  }
  const fonts = { add: (f) => { if (!muette.has(f.famille)) installees.add(f.famille); } };
  const mesurer = (css, texte) => {
    const fam = /"([^"]+)"/.exec(css)?.[1];
    const repli = css.endsWith("monospace") ? "monospace" : "serif";
    const qui = fam && installees.has(fam) ? fam : repli;
    return texte.length * (10 + qui.length);
  };
  return { env: { base: "https://exemple.test", FontFace, fonts, mesurer }, chargements };
}

test("la chaîne CSS est celle que fabric demandera", () => {
  assert.equal(cssPolice(CORMORANT, 40), 'bold 40px "Cormorant"');
  assert.equal(cssPolice({ ...CORMORANT, graisse: "normal", style: "italic" }, 12, "serif"),
               'italic 12px "Cormorant", serif');
});

test("une police arabe se vérifie sur de l'arabe", () => {
  assert.notEqual(echantillon(NASKH), echantillon(CORMORANT));
});

test("chargée et appliquée : aucun échec, et l'URL vient du registre", async () => {
  const { env, chargements } = navigateur();
  const r = await creerChargeur(env)([CORMORANT, NASKH]);
  assert.deepEqual(r.echecs, []);
  assert.deepEqual(chargements, [
    'url("https://exemple.test/api/studio/polices/Cormorant-Bold.ttf")',
    'url("https://exemple.test/api/studio/polices/NotoNaskhArabic-Regular.ttf")']);
});

test("un fichier injoignable est un échec nommé — et se réessaie au rendu suivant", async () => {
  const casse = new Set(["Cormorant"]);
  const { env, chargements } = navigateur({ casse });
  const charger = creerChargeur(env);
  const r = await charger([CORMORANT]);
  assert.equal(r.echecs.length, 1);
  assert.equal(r.echecs[0].jeton, "cormorant_bold");
  casse.clear();
  assert.deepEqual((await charger([CORMORANT])).echecs, []);
  assert.equal(chargements.length, 2);
});

test("chargée mais NON appliquée : c'est un échec, pas un détail", async () => {
  // Le cas silencieux : le fichier se lit, mais le navigateur dessine avec
  // une autre fonte. Sans cette vérification, le studio afficherait une
  // carte dont chaque retour à la ligne est faux.
  const { env } = navigateur({ muette: new Set(["Cormorant"]) });
  const r = await creerChargeur(env)([CORMORANT]);
  assert.deepEqual(r.echecs.map((e) => e.raison), ["chargée mais non appliquée"]);
});

test("une police déjà chargée ne se recharge pas — et ne compte pas comme nouvelle", async () => {
  const { env, chargements } = navigateur();
  const charger = creerChargeur(env);
  assert.equal((await charger([CORMORANT])).nouvelles, 1);
  assert.equal((await charger([CORMORANT, NASKH])).nouvelles, 1);
  assert.equal((await charger([CORMORANT, NASKH])).nouvelles, 0);
  assert.equal(chargements.length, 2);
});

test("appliquee : environnement où les replis se confondent", () => {
  const plat = (css, t) => (/"Cormorant"/.test(css) ? 7 : 5) * t.length;
  assert.equal(appliquee(CORMORANT, plat), true);
  assert.equal(appliquee(CORMORANT, (css, t) => 5 * t.length), false);
});

test("seules les polices des textes de la carte sont demandées", () => {
  const doc = { faces: {
    recto: { objets: [{ t: "texte", police: "cormorant_bold" }, { t: "forme" }] },
    verso: { objets: [{ t: "texte", police: "cormorant_bold" }, { t: "texte", police: "fantome" }] },
  } };
  const r = policesDe([doc], [CORMORANT, NASKH]);
  assert.deepEqual(r.polices.map((p) => p.jeton), ["cormorant_bold"]);
  assert.deepEqual(r.inconnues, ["fantome"]);
});

test("un échec SYNCHRONE du constructeur se réessaie aussi", async () => {
  const { env } = navigateur();
  let leve = true;
  const Vrai = env.FontFace;
  env.FontFace = class extends Vrai {
    constructor(...a) { if (leve) throw new Error("descripteur refusé"); super(...a); }
  };
  const charger = creerChargeur(env);
  assert.equal((await charger([CORMORANT])).echecs.length, 1);
  leve = false;
  assert.deepEqual((await charger([CORMORANT])).echecs, []);
});
