// ÉCRIRE DIRECTEMENT SUR LA CARTE — les règles pures (ADR-005, P1·a).
//
// Double-clic (ou Entrée) sur un texte : une zone d'écriture se pose SUR sa
// boîte, dans sa police, à son corps, avec son interligne, son interlettrage,
// son alignement et son sens. On écrit là où le texte vivra.
//
// CE QUE LA ZONE N'EST PAS : un second moteur. Elle ne compose rien ; elle
// imite assez bien pour qu'on écrive, et le moteur reprend la main dès qu'on
// quitte la boîte. Pendant l'écriture, le texte est retiré du rendu
// (`masquerPourEcriture`) : sinon on verrait deux fois la même ligne,
// l'une écrite, l'autre personnalisée (« {{prenom}} » au-dessus de « Awa »).
//
// POURQUOI LES CORRESPONDANCES SONT TESTÉES CONTRE LE VRAI MODULE. Chaque
// grandeur ci-dessous a son pendant dans `rendu/document-vers-fabric.mjs`
// (`objetTexte`). `tests/ecriture.test.mjs` passe le même objet dans les deux
// et compare : si le moteur change sa façon de convertir un corps ou un
// interlettrage, ce test tombe au lieu que le texte saute à l'écran.
import { policePour, registreDepuisPalette } from "./personnaliser.js";

const MM_PAR_POINT = 25.4 / 72;
const ALIGN = { gauche: "left", centre: "center", droite: "right" };

/**
 * fabric multiplie la hauteur de chaque ligne par `_fontSizeMult` (1,13 en
 * 7.4.0). CSS ne connaît que `line-height` : pour que les lignes de la zone
 * tombent sur celles de la carte, on y reporte le même facteur. Le test lit
 * la valeur dans la bibliothèque installée.
 */
export const FACTEUR_LIGNE_FABRIC = 1.13;

/**
 * La ligne de base, chez fabric : `_fontSizeFraction` (0,222 en 7.4.0) de la
 * hauteur de ligne est laissé SOUS la ligne de base. Chaque ligne a donc sa
 * base à `corps × 1,13 × (1 − 0,222)` sous son haut — quel que soit
 * l'interligne, et quelle que soit la police.
 *
 * CSS fait autrement : il centre la police dans sa ligne (demi-interlignage),
 * selon les métriques ascendante et descendante de la police. Même
 * interligne, mêmes retours à la ligne, mais un écart CONSTANT entre les
 * deux — vu dans Chromium le 2026-11-05 : la zone écrivait 8 px trop bas sur
 * un Cormorant de 16 pt à 200 ppp. `decalageBase` le compense.
 */
export const FRACTION_BASE_FABRIC = 0.222;

// Les fontes génériques derrière la police : elles ne servent que si la
// police du registre n'est pas encore chargée (secours serveur). Le sens de
// l'écriture compte plus que la chasse exacte à ce moment-là.
const GENERIQUE = "serif";

/**
 * Le style CSS de la zone d'écriture pour un objet texte.
 *
 * `pxParMm` : l'échelle de la carte À L'ÉCRAN (largeur affichée ÷ largeur du
 * format) — pas celle du canevas, qui peut être doublée par la densité de
 * l'écran. `fond` : une couleur quand le rendu local est indisponible — la
 * carte affichée est alors l'image du serveur, où l'ancien texte est encore
 * peint ; sans fond, on écrirait par-dessus.
 *
 * Les nombres sont rendus SANS unité : le composant les passe à React, qui
 * ajoute « px » à `fontSize` et `letterSpacing` et laisse `lineHeight` sans
 * unité (un multiple du corps, comme dans fabric).
 */
export function styleEcriture(objet, { palette, langue = "fr", rtl = false, pxParMm, fond = null, metriques = null }) {
  // La police que le MOTEUR emploiera : celle que la langue impose quand la
  // police déclarée n'a pas ses glyphes (`personnaliser.policePour`, tenu
  // par vecteurs). Écrire de l'arabe en Cormorant montrerait la fonte de
  // secours du navigateur, pas Amiri.
  const jeton = policePour(objet.police, langue, registreDepuisPalette(palette));
  const p = (palette.polices || []).find((x) => x.jeton === jeton) || {};
  const pxParPt = MM_PAR_POINT * pxParMm;
  const fontSize = objet.corps * pxParPt;
  const lineHeight = (objet.interligne ?? 1.2) * FACTEUR_LIGNE_FABRIC;
  return {
    fontFamily: p.famille ? `"${p.famille}", ${GENERIQUE}` : GENERIQUE,
    fontWeight: p.graisse || "normal",
    fontStyle: p.style || "normal",
    fontSize,
    lineHeight,
    // Sans métriques (police pas encore chargée, navigateur sans
    // OffscreenCanvas), pas de correction : quelques pixels d'écart
    // vertical, pas de faux pas.
    decalage: metriques ? decalageBase(fontSize, lineHeight, metriques) : 0,
    // fabric : `charSpacing = interlettre × 1000 / corps` millièmes d'em,
    // soit `interlettre` points. En CSS : des pixels.
    letterSpacing: (objet.interlettre ?? 0) * pxParPt,
    // CSS ajoute l'interlettrage APRÈS la dernière lettre de chaque ligne ;
    // fabric non. Un texte aligné à droite glissait ainsi d'un espacement
    // vers la gauche (centré : d'un demi), et coupait ses lignes un peu plus
    // tôt. La zone s'élargit d'autant du côté où la ligne finit (vu dans
    // Chromium le 2026-11-05).
    finDeLigne: (objet.interlettre ?? 0) * pxParPt,
    textAlign: ALIGN[objet.align ?? "centre"],
    direction: rtl ? "rtl" : "ltr",
    color: objet.couleur,
    background: fond || "transparent",
  };
}

/**
 * De combien descendre (en pixels, négatif = monter) la zone pour que SES
 * lignes de base tombent sur celles de fabric.
 *
 * `metriques` : `{ ascendante, descendante }` de la police, en fraction du
 * corps (celles que CSS emploie pour centrer la police dans sa ligne).
 */
export function decalageBase(fontSize, lineHeight, { ascendante, descendante }) {
  const ligne = fontSize * lineHeight;
  const baseFabric = fontSize * FACTEUR_LIGNE_FABRIC * (1 - FRACTION_BASE_FABRIC);
  const baseCss = (ligne - (ascendante + descendante) * fontSize) / 2 + ascendante * fontSize;
  return baseFabric - baseCss;
}

// Les métriques d'une police CHARGÉE, mesurées une fois. Une police pas
// encore chargée n'est pas mise en cache : on mesurerait sa remplaçante.
const METRIQUES = new Map();

/** `{ ascendante, descendante }` en fraction du corps, ou null si on ne sait pas mesurer. */
export function metriquesPolice({ fontFamily, fontWeight, fontStyle }, env = globalThis) {
  const police = `${fontStyle} ${fontWeight} 100px ${fontFamily}`;
  if (METRIQUES.has(police)) return METRIQUES.get(police);
  // OffscreenCanvas et pas <canvas> : jsdom n'a ni l'un ni l'autre, mais
  // `<canvas>.getContext` y écrit une erreur « Not implemented » à chaque
  // appel, quand l'absence d'OffscreenCanvas se constate en silence.
  if (typeof env.OffscreenCanvas !== "function") return null;
  const ctx = new env.OffscreenCanvas(1, 1).getContext("2d");
  if (!ctx) return null;
  ctx.font = police;
  const m = ctx.measureText("Hg");
  if (!Number.isFinite(m.fontBoundingBoxAscent)) return null;
  const r = { ascendante: m.fontBoundingBoxAscent / 100, descendante: m.fontBoundingBoxDescent / 100 };
  if (env.document?.fonts?.check?.(police)) METRIQUES.set(police, r);
  return r;
}

/**
 * Le document à DESSINER pendant qu'on écrit dans `index` : le même, ce
 * texte vidé. Vidé, pas retiré — les indices de la pile ne bougent pas, et
 * les prises de la surface restent sur leurs objets.
 *
 * Rien à masquer → le MÊME document, pour que le rendu ne reparte pas.
 */
export function masquerPourEcriture(doc, face, index) {
  const o = index === null || index === undefined ? null : doc.faces?.[face]?.objets?.[index];
  if (!o || o.t !== "texte") return doc;
  const objets = doc.faces[face].objets.slice();
  objets[index] = { ...o, contenu: "" };
  return { ...doc, faces: { ...doc.faces, [face]: { ...doc.faces[face], objets } } };
}

/**
 * Ce qu'une touche fait dans la zone : « abandonner », « valider », ou rien
 * (la touche appartient au texte).
 *
 *   · Échap ABANDONNE la frappe (le texte revient à son état d'avant). Ce
 *     n'est pas une perte : l'abandon passe par la pile, « Rétablir » rend
 *     la frappe.
 *   · Ctrl/Cmd+Entrée valide. Entrée seule va à la ligne : une carte a des
 *     textes de plusieurs lignes, Entrée ne peut pas quitter la boîte.
 *   · PENDANT UNE COMPOSITION (pinyin, certains claviers arabes), Échap et
 *     Entrée appartiennent à l'outil de saisie : Échap y annule le mot en
 *     cours. L'intercepter jetterait toute la frappe.
 */
export function toucheEcriture(ev) {
  if (ev.isComposing || ev.keyCode === 229) return null;
  if (ev.key === "Escape") return "abandonner";
  if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) return "valider";
  return null;
}
