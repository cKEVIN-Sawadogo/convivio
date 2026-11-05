// LA PARITÉ DES SIX LANGUES — EXCELLENCE.md §2 : « une clé absente dans une
// langue = un test rouge ».
//
// La charte citait ce test ; il n'existait pas dans `npm test` (constaté le
// 2026-11-05) : seul un script lancé à la main, `_keychk.mjs`, comparait les
// clés. Une clé oubliée retombait sans bruit sur le français, au milieu d'une
// interface arabe ou chinoise. Le voici dans la suite, et il regarde aussi
// les VARIABLES : « {n} invités » traduit sans « {n} » afficherait une phrase
// sans son nombre.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fr } from "../src/i18n/locales/fr.js";
import { en } from "../src/i18n/locales/en.js";
import { es } from "../src/i18n/locales/es.js";
import { pt } from "../src/i18n/locales/pt.js";
import { ar } from "../src/i18n/locales/ar.js";
import { zh } from "../src/i18n/locales/zh.js";

const LANGUES = { en, es, pt, ar, zh };
const variables = (s) => [...new Set(String(s).match(/\{[a-z_]+\}/gi) || [])].sort();

for (const [code, dico] of Object.entries(LANGUES)) {
  test(`${code} : exactement les clés du français`, () => {
    const manquantes = Object.keys(fr).filter((k) => !(k in dico));
    const enTrop = Object.keys(dico).filter((k) => !(k in fr));
    assert.deepEqual(manquantes, [], `${code} : clés manquantes`);
    assert.deepEqual(enTrop, [], `${code} : clés inconnues du français`);
  });

  test(`${code} : aucune traduction vide, mêmes variables que le français`, () => {
    for (const [cle, texte] of Object.entries(dico)) {
      assert.ok(String(texte).trim(), `${code} : « ${cle} » est vide`);
      assert.deepEqual(variables(texte), variables(fr[cle]), `${code} : variables de « ${cle} »`);
    }
  });
}
