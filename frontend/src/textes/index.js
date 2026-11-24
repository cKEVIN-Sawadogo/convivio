// LES TEXTES DE LA REFONTE (ADR-007, décision 14).
//
// Chaque module de ce dossier exporte { fr: {...}, en: {...}, es?, pt?, ar?, zh? }.
// On les fusionne ici, puis i18n/index.jsx les ajoute aux dictionnaires
// existants.
//
// Le français est la source. L'anglais est exigé, car nos marchés sont le
// Canada, les États-Unis et l'Europe. Pour une clé qui manque, les autres
// langues tombent sur l'anglais, puis sur le français. Les clés de la refonte
// ne doivent jamais écraser une clé des anciens dictionnaires
// (tests/textes.test.mjs).
import communs from "./communs.js";
import etats from "./etats.js";
import connexion from "./connexion.js";
import accueil from "./accueil.js";
import creation from "./creation.js";
import invite from "./invite.js";
import suivi from "./suivi.js";
import jourj from "./jourj.js";
import fil from "./fil.js";
import souvenirs from "./souvenirs.js";
import artisans from "./artisans.js";
import orga from "./orga.js";
import univers from "./univers.js";
import autres from "./autres.js";
import legal from "./legal.js";
import aide from "./aide.js";
import lefil from "./lefil.js";
import comment from "./comment.js";
import tarifs from "./tarifs.js";
import admin from "./admin.js";
import porte from "./porte.js";
import page from "./page.js";
import seo from "./seo.js";
import notifications from "./notifications.js";
import menu from "./menu.js";

export const MODULES = { menu, notifications, porte, page, seo, admin, artisans, souvenirs, fil, jourj, suivi, invite, creation, orga, univers, autres, legal, aide, lefil, comment, communs, etats, connexion, accueil, tarifs };

export const LANGUES_TEXTES = ["fr", "en", "es", "pt", "ar", "zh"];

export function fusionner(modules = MODULES) {
  const sortie = Object.fromEntries(LANGUES_TEXTES.map((l) => [l, {}]));
  for (const m of Object.values(modules)) {
    for (const l of LANGUES_TEXTES) Object.assign(sortie[l], m[l] || {});
  }
  return sortie;
}

export const TEXTES = fusionner();
