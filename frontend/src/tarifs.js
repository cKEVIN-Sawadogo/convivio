// LA GRILLE TARIFAIRE, LUE AU SERVEUR — jamais recopiée.
//
// Ce que ce fichier remplace
// ---------------------------
// Les prix vivaient à trois endroits : `config.TARIFS_PAR_DEVISE` côté serveur
// (la vérité, celle qui débite la carte), deux nombres écrits en dur dans la
// page d'accueil, et deux tables dans la page d'événement. Les quotas, eux,
// étaient recopiés en toutes lettres dans les traductions des six langues :
// « jusqu'à 25 invités », « jusqu'à 150 invités ».
//
// Une grille recopiée ne reste pas synchronisée. Elle dérive au premier
// ajustement — et le jour où elle dérive, c'est une page PUBLIQUE qui annonce
// un prix que le serveur ne pratique pas. Ce n'est plus un défaut d'affichage,
// c'est un litige.
//
// Désormais un seul chemin : `/api/tarifs` → ce module → les pages.
import { lireTarifs as _lireTarifs } from "./api/client";

/**
 * LE REPLI — le seul endroit du dépôt où un prix reste écrit en dur.
 *
 * Il sert quand l'appel échoue. Une section « Nos tarifs » sans prix serait
 * pire que tout : le visiteur en conclut que le produit est cassé, ou que le
 * prix se cache.
 *
 * Il est donc surveillé : `backend/tests/test_tarifs.py` lit CE fichier et
 * compare ces nombres à `config.TARIFS_PAR_DEVISE`. Le jour où les deux
 * divergent, le test tombe — au lieu de laisser la page mentir en silence.
 * Si tu modifies un prix ici sans le modifier là-bas, tu le sauras.
 */
export const REPLI = {
  devise_defaut: "CAD",
  devises: ["CAD", "XAF", "XOF"],
  plans: [
    { id: "essentiel", quota: 150, prix: { CAD: 49, XAF: 20000, XOF: 20000 } },
    { id: "signature", quota: 350, prix: { CAD: 89, XAF: 35000, XOF: 35000 } },
    { id: "prestige", quota: 100000, prix: { CAD: 149, XAF: 55000, XOF: 55000 } },
  ],
};

// Un seul appel par session, partagé par toutes les pages : la grille ne
// change pas entre deux clics, et la page d'accueil n'a pas à la redemander
// quand on remonte dessus.
let _promesse = null;

export function grilleTarifaire() {
  if (!_promesse) {
    _promesse = _lireTarifs().catch(() => REPLI);
  }
  return _promesse;
}

/** Pour les tests et le rechargement à chaud. */
export function oublierGrille() {
  _promesse = null;
}

// --- La devise du visiteur ------------------------------------------------
//
// LE FUSEAU HORAIRE, PAS LA LANGUE. C'est le point qui compte ici : Convivio
// s'adresse à la diaspora francophone. Quelqu'un qui lit en français peut être
// à Chicoutimi ou à Ouagadougou, et lui annoncer des dollars canadiens quand
// il paiera en francs CFA est exactement l'erreur qu'on répare.
//
// Le fuseau, lui, dit où l'on est. Il n'est ni un consentement ni une donnée
// transmise : il est lu dans le navigateur, il ne quitte jamais la page.

// Les huit pays de la zone UEMOA. La base IANA range la plupart de ces
// fuseaux comme des alias d'Africa/Abidjan ; selon le navigateur, l'un ou
// l'autre nom remonte. On accepte les deux formes.
const FUSEAUX_XOF = new Set([
  "Africa/Abidjan",     // Côte d'Ivoire — et canonique pour plusieurs alias
  "Africa/Ouagadougou", // Burkina Faso
  "Africa/Bamako",      // Mali
  "Africa/Dakar",       // Sénégal
  "Africa/Lome",        // Togo
  "Africa/Porto-Novo",  // Bénin
  "Africa/Niamey",      // Niger
  "Africa/Bissau",      // Guinée-Bissau
]);

const FUSEAUX_CAD = new Set([
  "America/Toronto", "America/Montreal", "America/Vancouver",
  "America/Edmonton", "America/Winnipeg", "America/Halifax",
  "America/St_Johns", "America/Regina", "America/Moncton",
  "America/Whitehorse", "America/Yellowknife", "America/Iqaluit",
]);

export function deviseDuVisiteur(grille) {
  const dispo = grille?.devises || REPLI.devises;
  let fuseau = "";
  try {
    fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    // Navigateur ancien, ou fuseau masqué par un durcisseur de vie privée.
    // On ne devine pas : on prend le défaut du serveur.
  }
  if (FUSEAUX_XOF.has(fuseau) && dispo.includes("XOF")) return "XOF";
  if (FUSEAUX_CAD.has(fuseau) && dispo.includes("CAD")) return "CAD";
  const defaut = grille?.devise_defaut || REPLI.devise_defaut;
  return dispo.includes(defaut) ? defaut : dispo[0];
}

// --- Le formatage ---------------------------------------------------------
//
// `Intl.NumberFormat` connaît déjà chaque devise mieux qu'une table écrite à
// la main : le franc CFA n'a pas de décimale, l'arabe pose la marque de
// direction, le portugais met le symbole devant. Aucune dépendance ajoutée.
//
// Les montants sont des entiers — pas de centimes à afficher, jamais.

/** `20000, "XOF", "fr"` → « 20 000 F CFA » ; `39, "CAD", "fr"` → « 39 $CA ». */
export function formaterPrix(montant, devise, langue = "fr") {
  try {
    return new Intl.NumberFormat(langue, {
      style: "currency", currency: devise,
      minimumFractionDigits: 0, maximumFractionDigits: 0,
    }).format(montant);
  } catch {
    // Devise inconnue d'un navigateur ancien : mieux vaut un nombre nu qu'un
    // écran vide à l'endroit exact où le visiteur décide.
    return `${montant} ${devise}`;
  }
}

/**
 * Le même prix, mais coupé en deux : `{ nombre, symbole }`.
 *
 * La page d'accueil pose le nombre en Playfair, très grand, et la devise à
 * côté en petit — un prix ne se lit pas comme une phrase. Découper à la main
 * (`split(" ")`) casserait dès l'arabe, qui pose une marque de direction, ou
 * le portugais, qui met le symbole DEVANT. `formatToParts` le fait bien.
 */
export function formaterPrixEnParts(montant, devise, langue = "fr") {
  try {
    const parts = new Intl.NumberFormat(langue, {
      style: "currency", currency: devise,
      minimumFractionDigits: 0, maximumFractionDigits: 0,
    }).formatToParts(montant);
    const estNombre = (p) => ["integer", "group", "decimal", "fraction",
      "minusSign", "plusSign"].includes(p.type);
    return {
      nombre: parts.filter(estNombre).map((p) => p.value).join(""),
      symbole: parts.filter((p) => p.type === "currency").map((p) => p.value).join("")
               || devise,
    };
  } catch {
    return { nombre: String(montant), symbole: devise };
  }
}

/** Le plan demandé, ou `undefined`. Évite un `.find()` répété partout. */
export function plan(grille, id) {
  return (grille?.plans || REPLI.plans).find((p) => p.id === id);
}
