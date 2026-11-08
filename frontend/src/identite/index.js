// L'identité Convivio, lue depuis sa source unique (jetons.json).
//
// Fonctions PURES : rien ici ne touche au DOM, tout est testé à part
// (tests/identite.test.mjs). Le contraste se calcule selon WCAG 2.1 : un
// couple texte/fond sous 4,5 : 1 n'est pas lisible par tout le monde, et
// l'accessibilité est une obligation légale sur nos marchés (ADR-006 §2.2).
import JETONS from "./jetons.json" with { type: "json" };

export { JETONS };

export const NUIT = JETONS.nuit;
export const JOUR = JETONS.jour;
export const ETATS = JETONS.etats;
export const UNIVERS = JETONS.univers;

// Piles de polices : chaque face a une vraie solution de repli, et l'arabe et
// le chinois passent avant les polices système pour ces écritures.
export const POLICE_TITRES = `"${JETONS.polices.titres}", "Iowan Old Style", Georgia, "${JETONS.polices.arabe}", serif`;
export const POLICE_TEXTE = `"${JETONS.polices.texte}", "Segoe UI", Roboto, "${JETONS.polices.arabe}", "${JETONS.polices.chinois}", system-ui, sans-serif`;

/** Valeur d'un jeton désigné par son chemin (« jour.encre »). */
export function jeton(chemin) {
  const v = chemin.split(".").reduce((o, k) => (o == null ? undefined : o[k]), JETONS);
  if (typeof v !== "string") throw new Error(`jeton inconnu : ${chemin}`);
  return v;
}

function canal(c) {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** Luminance relative WCAG d'une couleur « #rrggbb ». */
export function luminance(hex) {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

/** Rapport de contraste WCAG entre deux couleurs (1 à 21). */
export function contraste(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

// Le monogramme : un C ouvert comme une porte entrebâillée, et dans
// l'ouverture la lumière de l'invité qui arrive (choisi par Christian le
// 2026-11-08). Les tracés sont ici, une seule fois, pour le composant React,
// le favicon et la page d'attente (recopiés là où React n'existe pas, et
// vérifiés par test).
export const MONOGRAMME = {
  viewBox: "0 0 64 64",
  arc: "M45.5 18.5A19 19 0 1 0 45.5 45.5",
  arcInterieur: "M41 23.5A13 13 0 1 0 41 40.5",
  lumiere: { cx: 48.5, cy: 32, rx: 4.6, ry: 5.8 },
};
