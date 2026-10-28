// LA GÉOMÉTRIE DE L'ÉDITEUR — millimètres, boîtes, accrochage.
//
// Pourquoi ce module est PUR
// ---------------------------
// Pas un import de React, pas un accès au DOM, aucune fonction qui regarde
// l'écran. Tout ce qui décide d'un déplacement est ici, et se teste dans Node
// en quelques millisecondes. Ce qui reste dans le composant, ce sont les
// événements de pointeur — la partie qu'on ne peut pas tester sans navigateur,
// et qu'on veut donc la plus mince possible.
//
// LE SYSTÈME DE COORDONNÉES, ET LE PIÈGE QU'IL CONTIENT
// ------------------------------------------------------
// Le document est en millimètres, origine en haut à gauche du FORMAT ROGNÉ.
// Le service de rendu construit son canevas en `format.largeur × hauteur`
// (`rendu/document-vers-fabric.mjs`) — **le fond perdu n'y est pas**. L'image
// d'aperçu couvre donc exactement le format rogné, et la correspondance est
// directe : `gauche% = x / format.largeur × 100`.
//
// Si un jour le rendu incluait le fond perdu, TOUTES les boîtes de l'éditeur
// se décaleraient de trois millimètres sans qu'aucun test ne bouge — parce
// qu'elles resteraient cohérentes entre elles. C'est le genre de dérive qui ne
// se voit qu'à l'impression. D'où `verifierCadrage`, plus bas.
//
// Ce que ce module ne fait PAS
// -----------------------------
// Il ne juge pas de la validité d'un document. Le serveur reste seul juge :
// registre A refusé, registre B signalé. Ici on aide la main à viser — on ne
// décide pas de ce qui a le droit d'exister.

/** Pas de la grille : le document est écrit au dixième de millimètre.
 *
 *  Sans arrondi, un glisser produit `x: 23.847291374` et le document se
 *  remplit de bruit flottant — illisible en base, et deux déplacements qui se
 *  compensent ne rendent pas la valeur de départ. */
export const PAS_MM = 0.1;

/** Ce qu'un doigt considère comme « au même endroit », en millimètres de
 *  carte. Volontairement généreux : sur un téléphone, une carte de 105 mm
 *  s'affiche sur ~340 px, donc 1 mm ≈ 3 px. Une tolérance de 1 mm serait
 *  inatteignable au doigt. */
export const TOLERANCE_ACCROCHE_MM = 1.5;

/** Un objet ne descend pas sous cette taille par une poignée.
 *
 *  ZÉRO EST LÉGAL, et c'est important : les filets des structures sont des
 *  `forme` de hauteur 0 (voir « croix », le trait sous le jour de la
 *  semaine). On ne peut donc pas poser un plancher positif sans rendre ces
 *  objets inéditables. Mais un objet réduit à néant PAR ACCIDENT disparaît
 *  sans qu'on sache où il est passé : la poignée s'arrête donc ici, et il
 *  faut le champ numérique pour aller jusqu'à zéro délibérément. */
export const MIN_POIGNEE_MM = 1.0;

export const POIGNEES = ["no", "n", "ne", "e", "se", "s", "so", "o"];

export function arrondi(mm, pas = PAS_MM) {
  return Math.round(mm / pas) * pas;
}

/** Corrige le bruit flottant de `Math.round(x/0.1)*0.1` (23.700000000000003). */
export function propre(mm) {
  return Math.round(mm * 1000) / 1000;
}

// --- Boîtes -----------------------------------------------------------------

/** `{x, y, largeur, hauteur}` → `{x1, y1, x2, y2}`. */
export function bords(o) {
  return { x1: o.x, y1: o.y, x2: o.x + o.largeur, y2: o.y + o.hauteur };
}

/** Le style CSS d'une boîte, en POURCENTAGES du format rogné.
 *
 *  En pourcentages et non en pixels : l'éditeur doit tenir de 320 px à 1400 px
 *  de large, et à chaque redimensionnement de fenêtre. Un calcul en pixels
 *  imposerait de tout recalculer à chaque `resize` — et de se souvenir de le
 *  faire. Les pourcentages n'ont rien à se rappeler.
 */
export function styleDe(o, format) {
  return {
    left: `${(o.x / format.largeur) * 100}%`,
    top: `${(o.y / format.hauteur) * 100}%`,
    width: `${(o.largeur / format.largeur) * 100}%`,
    height: `${(o.hauteur / format.hauteur) * 100}%`,
  };
}

/** Deux rectangles se recouvrent-ils ? Contact bord à bord = non. */
export function chevauche(a, b) {
  const p = bords(a), q = bords(b);
  return p.x1 < q.x2 && q.x1 < p.x2 && p.y1 < q.y2 && q.y1 < p.y2;
}

// --- Conversion écran → carte -----------------------------------------------

/** Un déplacement de pointeur, en millimètres de carte.
 *
 *  `rect` est le `getBoundingClientRect()` de l'image d'aperçu. On divise par
 *  la taille AFFICHÉE, pas par une échelle mémorisée : c'est la seule valeur
 *  qui reste juste après un zoom du navigateur, une rotation de téléphone ou
 *  l'ouverture du clavier virtuel.
 */
export function pixelsEnMm(dx, dy, rect, format) {
  if (!rect || !rect.width || !rect.height) return { dx: 0, dy: 0 };
  return {
    dx: (dx / rect.width) * format.largeur,
    dy: (dy / rect.height) * format.hauteur,
  };
}

// --- Accrochage -------------------------------------------------------------

/**
 * Les lignes sur lesquelles un objet s'aligne : les marges, les axes de la
 * carte, et les bords et centres des VOISINS.
 *
 * Les voisins comptent autant que les marges. Une composition tient parce que
 * trois textes partagent la même gauche ; à un dixième de millimètre près,
 * l'œil voit un défaut sans savoir le nommer. L'accrochage est ce qui rend
 * cet alignement atteignable à la main.
 *
 * `sauf` : l'index de l'objet qu'on déplace. Sans lui, il s'accrocherait à
 * lui-même et ne bougerait plus.
 */
export function lignes(objets, format, sauf) {
  const m = format.marge ?? 0;
  const verticales = [0, m, format.largeur / 2, format.largeur - m, format.largeur];
  const horizontales = [0, m, format.hauteur / 2, format.hauteur - m, format.hauteur];
  objets.forEach((o, i) => {
    if (i === sauf) return;
    const b = bords(o);
    verticales.push(b.x1, (b.x1 + b.x2) / 2, b.x2);
    horizontales.push(b.y1, (b.y1 + b.y2) / 2, b.y2);
  });
  return { verticales, horizontales };
}

/**
 * Accroche UNE valeur à la plus proche des cibles, si elle est à portée.
 * Renvoie `{ valeur, ligne }` — `ligne` vaut `null` quand rien n'a accroché,
 * et sert à dessiner le repère à l'écran. Un accrochage qu'on ne voit pas
 * ressemble à un bug : le bloc « colle » et on ne sait pas à quoi.
 */
export function accrocher(valeur, cibles, tolerance = TOLERANCE_ACCROCHE_MM) {
  let meilleure = null, ecart = tolerance;
  for (const c of cibles) {
    const d = Math.abs(valeur - c);
    if (d <= ecart) { ecart = d; meilleure = c; }
  }
  return meilleure === null
    ? { valeur, ligne: null }
    : { valeur: meilleure, ligne: meilleure };
}

// --- Les gestes -------------------------------------------------------------

/**
 * Déplace un objet. Renvoie `{ objet, reperes }`.
 *
 * L'accrochage porte sur les TROIS lignes de l'objet — bord gauche, centre,
 * bord droit — et la meilleure gagne. N'accrocher que par le coin haut-gauche
 * rendrait impossible de centrer un bloc, qui est le geste le plus fréquent
 * sur un faire-part.
 *
 * `accroche: false` (touche Alt maintenue) rend la main libre : il faut
 * toujours pouvoir désobéir à une aide.
 */
export function deplacer(o, dxMm, dyMm, format, cibles, accroche = true) {
  let x = o.x + dxMm, y = o.y + dyMm;
  const reperes = { x: null, y: null };

  if (accroche && cibles) {
    const essais = (v, l, t) => [
      { depuis: v, vers: accrocher(v, t) },
      { depuis: v + l / 2, vers: accrocher(v + l / 2, t) },
      { depuis: v + l, vers: accrocher(v + l, t) },
    ].filter((e) => e.vers.ligne !== null)
      .sort((a, b) => Math.abs(a.vers.valeur - a.depuis) - Math.abs(b.vers.valeur - b.depuis))[0];

    const ex = essais(x, o.largeur, cibles.verticales);
    if (ex) { x += ex.vers.valeur - ex.depuis; reperes.x = ex.vers.ligne; }
    const ey = essais(y, o.hauteur, cibles.horizontales);
    if (ey) { y += ey.vers.valeur - ey.depuis; reperes.y = ey.vers.ligne; }
  }

  // ON NE BORNE PAS À L'INTÉRIEUR DE LA CARTE, et c'est délibéré : le fond
  // perdu existe précisément pour qu'un aplat déborde et soit rogné. Interdire
  // le débordement rendrait inexprimable la moitié des compositions qui
  // tiennent (voir les fonds pleine page). On borne large, pour qu'un objet
  // ne parte pas se perdre à cinq mètres sur un geste malheureux.
  const marge = Math.max(format.largeur, format.hauteur);
  x = Math.min(Math.max(x, -marge), format.largeur + marge);
  y = Math.min(Math.max(y, -marge), format.hauteur + marge);

  return {
    objet: { ...o, x: propre(arrondi(x)), y: propre(arrondi(y)) },
    reperes,
  };
}

/**
 * Redimensionne par une poignée. Renvoie `{ objet }`.
 *
 * Chaque poignée ne touche que les bords qu'elle nomme : « ne » déplace le
 * haut et la droite, et laisse la gauche et le bas où ils sont. C'est ce
 * qu'attend la main — une poignée qui bouge un bord qu'on ne tire pas donne
 * l'impression que l'objet glisse.
 */
export function redimensionner(o, poignee, dxMm, dyMm, format, cibles, accroche = true) {
  const b = bords(o);
  let { x1, y1, x2, y2 } = b;

  if (poignee.includes("o")) x1 += dxMm;
  if (poignee.includes("e")) x2 += dxMm;
  if (poignee.includes("n")) y1 += dyMm;
  if (poignee.includes("s")) y2 += dyMm;

  const reperes = { x: null, y: null };
  if (accroche && cibles) {
    if (poignee.includes("o")) { const a = accrocher(x1, cibles.verticales); x1 = a.valeur; reperes.x = a.ligne; }
    if (poignee.includes("e")) { const a = accrocher(x2, cibles.verticales); x2 = a.valeur; reperes.x = a.ligne ?? reperes.x; }
    if (poignee.includes("n")) { const a = accrocher(y1, cibles.horizontales); y1 = a.valeur; reperes.y = a.ligne; }
    if (poignee.includes("s")) { const a = accrocher(y2, cibles.horizontales); y2 = a.valeur; reperes.y = a.ligne ?? reperes.y; }
  }

  // Le bord tiré ne traverse pas son opposé : sinon l'objet se retourne, et
  // une largeur négative n'existe pas dans le document.
  if (x2 - x1 < MIN_POIGNEE_MM) {
    if (poignee.includes("o")) x1 = x2 - MIN_POIGNEE_MM; else x2 = x1 + MIN_POIGNEE_MM;
  }
  if (y2 - y1 < MIN_POIGNEE_MM) {
    if (poignee.includes("n")) y1 = y2 - MIN_POIGNEE_MM; else y2 = y1 + MIN_POIGNEE_MM;
  }

  return {
    objet: {
      ...o,
      x: propre(arrondi(x1)), y: propre(arrondi(y1)),
      largeur: propre(arrondi(x2 - x1)), hauteur: propre(arrondi(y2 - y1)),
    },
    reperes,
  };
}

// --- Le garde-fou du cadrage ------------------------------------------------

/**
 * L'image d'aperçu couvre-t-elle bien le format ROGNÉ, et non le format avec
 * fond perdu ?
 *
 * POURQUOI CETTE FONCTION EXISTE. Si le service de rendu se mettait un jour à
 * inclure le fond perdu dans son canevas, toutes les boîtes de l'éditeur se
 * décaleraient ensemble. Rien ne casserait : elles resteraient cohérentes
 * entre elles, l'organisateur placerait ses blocs sur une image mensongère, et
 * le décalage n'apparaîtrait qu'à l'impression. C'est exactement la forme de
 * panne que ce projet a déjà rencontrée deux fois — un contrôle qui vérifie la
 * cohérence interne au lieu de la correspondance au monde.
 *
 * On compare donc la PROPORTION de l'image reçue à celle du format rogné. Si
 * le rendu incluait 3 mm de fond perdu sur un 105 × 148, la proportion
 * passerait de 0,7095 à 0,7208 : un écart de 1,6 %, largement au-dessus du
 * bruit d'arrondi au pixel.
 */
export function verifierCadrage(largeurPx, hauteurPx, format, tolerance = 0.005) {
  if (!largeurPx || !hauteurPx) return null;
  const attendue = format.largeur / format.hauteur;
  const recue = largeurPx / hauteurPx;
  const ecart = Math.abs(recue - attendue) / attendue;
  if (ecart <= tolerance) return null;
  const avecFondPerdu = (format.largeur + 2 * (format.fond_perdu ?? 0))
                      / (format.hauteur + 2 * (format.fond_perdu ?? 0));
  return {
    ecart,
    attendue,
    recue,
    fond_perdu_probable: Math.abs(recue - avecFondPerdu) / avecFondPerdu <= tolerance,
  };
}
