// LA CRÉATION DE LA REFONTE — logique pure (ADR-007 phase 3), testée dans
// tests/creation.test.mjs. Les vues (Etape*.jsx) n'en sont que l'affichage.
import PALETTES_BRUTES from "./palettes.json" with { type: "json" };
import { FOURCHETTES, dateDepuis, prenomsDepuis } from "../../organisateur/creation/etapes.js";
import { regleValide } from "../../scan/porte.js";

export { FOURCHETTES, dateDepuis, prenomsDepuis };

export const ETAPES = ["fete", "carte", "invites", "envoi"];
export const ETAPES_FIN = ["paiement", "confirmation"];
export const UNIVERS = ["mariage", "anniversaire", "bapteme", "gala"];
export const AUTRES = ["fiancailles", "dot", "diplome", "prenatal", "retraite", "reunion", "association", "hommage", "autre"];
export const LANGUES_CARTE = ["fr", "en", "es", "pt", "ar", "zh"];
export const PALETTES = Object.fromEntries(Object.entries(PALETTES_BRUTES).filter(([k]) => !k.startsWith("_")));

// Les moments proposés (clé de texte « m.* », cochée d'office ou non).
export const MOMENTS_PROPOSES = {
  mariage: [["civile", true], ["religieuse", true], ["coutumiere", false], ["vin", true], ["diner", true]],
  anniversaire: [["soiree", true]],
  bapteme: [["ceremonie", true], ["repas", true]],
  gala: [["accueil", true], ["soiree", true]],
  autre: [["ceremonie", true], ["soiree", true]],
};
export const momentsProposes = (univers) => MOMENTS_PROPOSES[univers] || MOMENTS_PROPOSES.autre;

/** Le genre choisi à l'étape 1 -> ce que la création envoie au serveur. */
export function typeEtGenre(univers, autre) {
  if (UNIVERS.includes(univers)) return { type: univers, genre: "" };
  return { type: "anniversaire", genre: AUTRES.includes(autre) ? autre : "autre" };
}

/** Deux prénoms à l'honneur (mariage, fiançailles, dot) ou un intitulé. */
export const deuxNoms = (univers, autre) => univers === "mariage" || (univers === "autre" && ["fiancailles", "dot"].includes(autre));

/** Le pré-remplissage depuis l'essai de l'accueil. (`?modele=` venait de la
 *  galerie des modèles, partie avec le studio — ADR-010 ; un ancien lien qui
 *  le porte encore est simplement ignoré.) */
export function depuisAdresse(params) {
  const fete = params.get("fete") || "";
  const univers = UNIVERS.includes(fete) ? fete : AUTRES.includes(fete) ? "autre" : "mariage";
  return {
    univers, autre: AUTRES.includes(fete) ? fete : "",
    noms: params.get("prenoms") || "",
    date: dateDepuis(params.get("date") || "") || "",
    formule: params.get("formule") || "",
  };
}

/** Les erreurs de l'étape 1 : { champ: clé de texte }. */
export function erreursEtape1(f, aujourdhui) {
  const e = {};
  if (deuxNoms(f.univers, f.autre)) {
    if (!prenomsDepuis(f.noms).nom_marie) e.noms = "c1.err.prenoms";
  } else if (!(f.noms || "").trim()) e.noms = "c1.err.intitule";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date || "")) e.date = "c1.err.date";
  else if (aujourdhui && f.date < aujourdhui) e.date = "c1.err.passee";
  if (!f.moments.some((m) => m.coche)) e.moments = "c1.err.moments";
  return e;
}

/** Le corps de création (POST /api/evenements) depuis l'étape 1. */
export function corpsFete(f, langue, fuseau) {
  const { type, genre } = typeEtGenre(f.univers, f.autre);
  const base = { type, genre, date_ceremonie: f.date, ville: (f.ville || "").trim(), langue, fuseau,
    invites_prevus: (FOURCHETTES.find((q) => q.cle === f.combien) || {}).valeur || 0,
    // ADR-009 : la règle de la porte ; « avertir » par défaut (porte.js).
    porte_sans_oui: regleValide(f.porte) };
  if (deuxNoms(f.univers, f.autre)) {
    const { nom_marie, nom_mariee } = prenomsDepuis(f.noms);
    return { ...base, nom_marie, nom_mariee, titre: "" };
  }
  return { ...base, titre: f.noms.trim(), nom_marie: "", nom_mariee: "" };
}

/** Le canal par lequel l'invitation partira : courriel (Convivio l'envoie),
 *  WhatsApp (d'un toucher, depuis le téléphone de l'organisateur), ou rien. */
export function canal(inv) {
  if ((inv.courriel || "").trim()) return "courriel";
  if ((inv.telephone || "").trim()) return "whatsapp";
  return "";
}

export function compterCanaux(invites) {
  const c = { courriel: 0, whatsapp: 0, aucun: 0 };
  for (const i of invites) c[canal(i) || "aucun"] += 1;
  return c;
}

/** Places : l'invité et ses accompagnants autorisés. */
export const placesDe = (i) => 1 + (i.accompagnants_max || 0);

/** La clé au bon nombre : `base` ou `base.un`, selon la règle de LA langue
 *  (2026-12-02 : « 1 invités dans 1 groupes », vu à l'essai en production).
 *  En français, 0 et 1 prennent le singulier (« 0 invité ») ; en anglais,
 *  seul 1 (« 0 guests »). Intl.PluralRules connaît la règle de chaque langue. */
export function cleNombre(base, n, langue) {
  let un = n === 1;
  try { un = new Intl.PluralRules(langue || "fr").select(n) === "one"; } catch { /* langue inconnue : 1 seul */ }
  return un ? `${base}.un` : base;
}

const ORDRE = ["essentiel", "signature", "prestige"];

/** La formule la plus petite qui couvre la liste ET ce que la carte exige
 * (`requis` : langues, plusieurs jours — backend/droits.py) ; null si aucune. */
export function formuleConseillee(nb, quotas, requis = "essentiel") {
  for (const f of ORDRE.slice(Math.max(0, ORDRE.indexOf(requis)))) {
    if (quotas[f] != null && nb <= quotas[f]) return f;
  }
  return null;
}

/** La formule peut-elle porter cette carte ? (le serveur refuse sinon, 409). */
export const formuleSuffit = (f, requis = "essentiel") => ORDRE.indexOf(f) >= ORDRE.indexOf(requis);

/** Ce que le bouton de l'étape 4 doit faire : envoyer (déjà couvert) ou payer. */
export function actionEnvoi(ev, nb, formule) {
  const couvert = nb <= (ev.quota_invites || 0);
  if (couvert) return "envoyer";
  return formule ? "payer" : "aucune";
}
