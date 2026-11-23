// LES DICTIONNAIRES CHARGÉS, ET LE REPLI D'UNE CLÉ (2026-11-23).
//
// Un paquet par langue, généré par outils/paquets-langues.mjs (anciens
// dictionnaires + textes de la refonte, fusionnés langue par langue). Les six
// langues pesaient ~700 Ko dans le fichier principal, téléchargés par chaque
// visiteur. Le français est inclus d'office (langue par défaut, repli
// ultime) ; les autres arrivent à la demande, avec l'anglais, leur repli.
// Module en JavaScript simple (et non dans index.jsx) : la règle de repli se
// teste pour de vrai (tests/textes.test.mjs), pas en relisant le source.
import fr from "./paquets/fr.js";

const DICTS = { fr };
const CHARGEURS = {
  en: () => import("./paquets/en.js"),
  es: () => import("./paquets/es.js"),
  pt: () => import("./paquets/pt.js"),
  ar: () => import("./paquets/ar.js"),
  zh: () => import("./paquets/zh.js"),
};
export const CODES = new Set(["fr", ...Object.keys(CHARGEURS)]);

/** Charge le paquet d'une langue — et l'anglais, son repli (sauf pour le
 *  français). Sans effet si c'est déjà fait ; une panne réseau laisse le repli. */
export async function chargerLangue(code) {
  const voulues = [code, ...(code !== "fr" ? ["en"] : [])].filter((l) => !DICTS[l] && CHARGEURS[l]);
  await Promise.all(voulues.map((l) => CHARGEURS[l]().then((m) => { DICTS[l] = m.default; }).catch(() => {})));
}

export const langueChargee = (code) => !!DICTS[code] && (code === "fr" || !!DICTS.en);

export const dictionnaire = (langue) => DICTS[langue] || DICTS.fr;

// Le repli d'une clé absente : la langue demandée, puis l'anglais (sauf pour
// le français), puis le français, puis la clé elle-même. Les anciens
// dictionnaires sont complets (tests/parite.test.mjs) ; seules les clés de la
// refonte peuvent manquer hors du français et de l'anglais (décision 14).
export function texteDe(langue, cle) {
  const d = dictionnaire(langue);
  if (d[cle] != null) return d[cle];
  if (langue !== "fr" && DICTS.en && DICTS.en[cle] != null) return DICTS.en[cle];
  return DICTS.fr[cle] != null ? DICTS.fr[cle] : cle;
}
