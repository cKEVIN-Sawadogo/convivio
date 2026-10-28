// La géométrie de l'éditeur, éprouvée dans Node — sans navigateur.
//
//   node --test src/studio/geometrie.test.mjs
//
// Tout ce qui décide d'un déplacement vit dans un module pur, précisément
// pour être testable ici. Ce qui reste dans le composant, ce sont les
// événements de pointeur : la partie qu'aucun test unitaire n'atteint, et
// qu'on veut donc la plus mince possible.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PAS_MM, MIN_POIGNEE_MM, arrondi, propre, bords, styleDe, chevauche,
  pixelsEnMm, lignes, accrocher, deplacer, redimensionner, verifierCadrage,
} from "./geometrie.js";

const A6 = { largeur: 105, hauteur: 148, fond_perdu: 3, marge: 6 };
const boite = (x, y, l, h) => ({ t: "texte", x, y, largeur: l, hauteur: h });

// --- Le pas -----------------------------------------------------------------

test("le document reste au dixième de millimètre", () => {
  // Sans arrondi, un glisser écrit `x: 23.847291374` et le document se
  // remplit de bruit flottant. Deux déplacements qui se compensent doivent
  // rendre la valeur de départ.
  assert.equal(arrondi(23.847291374), 23.8);
  assert.equal(propre(arrondi(23.7)), 23.7);
  const o = boite(10, 10, 20, 10);
  const droite = deplacer(o, 5.04, 0, A6, null).objet;
  const retour = deplacer(droite, -5.04, 0, A6, null).objet;
  assert.equal(retour.x, 10);
});

test("aucune coordonnée ne sort avec du bruit flottant", () => {
  let o = boite(0, 0, 10, 10);
  for (let i = 0; i < 40; i++) o = deplacer(o, 0.7, 1.3, A6, null).objet;
  for (const v of [o.x, o.y]) {
    assert.equal(String(v).replace("-", "").split(".")[1]?.length ?? 0 <= 3, true,
      `${v} porte plus de trois décimales`);
  }
});

// --- Correspondance avec l'image d'aperçu -----------------------------------

test("les boîtes se posent en pourcentages du format ROGNÉ", () => {
  // Le canevas du service de rendu vaut format.largeur × hauteur : le fond
  // perdu n'y est PAS. Un objet à x=0 est donc au bord gauche de l'image.
  const s = styleDe(boite(0, 0, 105, 148), A6);
  assert.equal(s.left, "0%");
  assert.equal(s.width, "100%");
  assert.equal(s.height, "100%");
  const m = styleDe(boite(52.5, 74, 0, 0), A6);
  assert.equal(m.left, "50%");
  assert.equal(m.top, "50%");
});

test("le cadrage se vérifie sur la PROPORTION, pas sur la cohérence interne", () => {
  // Rien ne signalerait que le rendu s'est mis à inclure le fond perdu : les
  // boîtes resteraient cohérentes entre elles et se décaleraient ensemble.
  // Le décalage n'apparaîtrait qu'à l'impression.
  assert.equal(verifierCadrage(630, 888, A6), null, "un rendu correct ne doit rien signaler");

  const avecFondPerdu = verifierCadrage(666, 924, A6);
  assert.ok(avecFondPerdu, "un rendu incluant le fond perdu doit être signalé");
  assert.equal(avecFondPerdu.fond_perdu_probable, true);
});

test("un aperçu absent ne déclenche pas de fausse alerte", () => {
  assert.equal(verifierCadrage(0, 0, A6), null);
  assert.equal(verifierCadrage(undefined, undefined, A6), null);
});

// --- Conversion écran → carte -----------------------------------------------

test("un déplacement de pointeur se convertit à la taille AFFICHÉE", () => {
  // Divisé par la taille affichée et non par une échelle mémorisée : c'est la
  // seule valeur qui reste juste après un zoom, une rotation, ou l'ouverture
  // d'un clavier virtuel.
  const grand = pixelsEnMm(100, 0, { width: 1050, height: 1480 }, A6);
  assert.equal(Math.round(grand.dx), 10);
  const petit = pixelsEnMm(100, 0, { width: 350, height: 493 }, A6);
  assert.equal(Math.round(petit.dx), 30);
});

test("un rectangle vide ne fait pas diviser par zéro", () => {
  assert.deepEqual(pixelsEnMm(50, 50, { width: 0, height: 0 }, A6), { dx: 0, dy: 0 });
  assert.deepEqual(pixelsEnMm(50, 50, null, A6), { dx: 0, dy: 0 });
});

// --- Accrochage -------------------------------------------------------------

test("on s'accroche à la marge, et le repère est rendu pour être dessiné", () => {
  const o = boite(6.6, 20, 30, 10);
  const { objet, reperes } = deplacer(o, 0, 0, A6, lignes([o], A6, 0));
  assert.equal(objet.x, 6, "la marge est à 6 mm");
  assert.equal(reperes.x, 6, "un accrochage invisible ressemble à un bug");
});

test("un bloc se centre — c'est le geste le plus fréquent d'un faire-part", () => {
  // N'accrocher que par le coin haut-gauche rendrait le centrage inatteignable.
  const o = boite(37, 20, 30, 10);   // centre à 52, l'axe est à 52,5
  const { objet } = deplacer(o, 0, 0, A6, lignes([o], A6, 0));
  assert.equal(objet.x + objet.largeur / 2, 52.5);
});

test("on s'aligne sur un VOISIN, pas seulement sur la carte", () => {
  // Une composition tient parce que trois textes partagent la même gauche.
  const voisin = boite(20, 10, 30, 8);
  const mobile = boite(20.9, 40, 30, 8);
  const { objet } = deplacer(mobile, 0, 0, A6, lignes([voisin, mobile], A6, 1));
  assert.equal(objet.x, 20);
});

test("un objet ne s'accroche pas à lui-même", () => {
  // LE SYMPTÔME N'EST PAS CELUI QU'ON CROIT. Un objet collé à ses propres
  // lignes produit un déplacement NUL : comparer sa position à l'arrivée ne
  // montre rien. Ce qu'on ressent à la main, c'est qu'un petit glisser est
  // annulé — le bloc refuse de quitter sa place tant qu'on ne dépasse pas la
  // tolérance. C'est donc ça qu'il faut mesurer.
  //
  // Position choisie loin de toute ligne de la carte (0, 6, 52,5, 99, 105) :
  // sinon on mesurerait un accrochage légitime au lieu du défaut cherché.
  const o = boite(20, 40, 10, 8);
  const { objet } = deplacer(o, 0.5, 0, A6, lignes([o], A6, 0));
  assert.equal(objet.x, 20.5, "le glisser a été annulé : l'objet s'accroche à lui-même");
});

test("au-delà de la tolérance, la main reste libre", () => {
  const o = boite(30, 40, 20, 8);
  const { objet, reperes } = deplacer(o, 0, 0, A6, lignes([o], A6, 0));
  assert.equal(objet.x, 30);
  assert.equal(reperes.x, null);
});

test("Alt désobéit à l'accrochage", () => {
  // Il faut toujours pouvoir désobéir à une aide.
  const o = boite(6.4, 20, 30, 10);
  const { objet } = deplacer(o, 0, 0, A6, lignes([o], A6, 0), false);
  assert.equal(objet.x, 6.4);
});

// --- Débordement ------------------------------------------------------------

test("un objet a le DROIT de déborder — le fond perdu existe pour ça", () => {
  // Interdire le débordement rendrait inexprimable la moitié des compositions
  // qui tiennent : tous les aplats pleine page sont posés hors format.
  const o = boite(0, 0, 105, 148);
  const { objet } = deplacer(o, -3, -3, A6, null);
  assert.equal(objet.x, -3);
  assert.equal(objet.y, -3);
});

test("mais il ne part pas se perdre à cinq mètres", () => {
  const o = boite(50, 50, 10, 10);
  const { objet } = deplacer(o, 99999, 99999, A6, null);
  assert.ok(objet.x <= 105 + 148, `x = ${objet.x}`);
  assert.ok(objet.y <= 148 + 148, `y = ${objet.y}`);
});

// --- Redimensionnement ------------------------------------------------------

test("une poignée ne touche que les bords qu'elle nomme", () => {
  // Une poignée qui bouge un bord qu'on ne tire pas donne l'impression que
  // l'objet glisse.
  const o = boite(20, 30, 40, 20);
  const { objet } = redimensionner(o, "e", 10, 10, A6, null);
  assert.equal(objet.x, 20, "la gauche a bougé");
  assert.equal(objet.y, 30, "le haut a bougé");
  assert.equal(objet.largeur, 50);
  assert.equal(objet.hauteur, 20, "le bas a bougé");
});

test("la poignée nord-ouest déplace l'origine et réduit la taille", () => {
  const o = boite(20, 30, 40, 20);
  const { objet } = redimensionner(o, "no", 5, 5, A6, null);
  assert.equal(objet.x, 25);
  assert.equal(objet.y, 35);
  assert.equal(objet.largeur, 35);
  assert.equal(objet.hauteur, 15);
});

test("un bord tiré ne traverse jamais son opposé", () => {
  // Une largeur négative n'existe pas dans le document, et un objet retourné
  // ne se rattrape pas à la main.
  const o = boite(20, 30, 40, 20);
  for (const p of ["e", "o", "n", "s", "no", "se"]) {
    const { objet } = redimensionner(o, p, -500, -500, A6, null);
    assert.ok(objet.largeur >= MIN_POIGNEE_MM, `${p} : largeur ${objet.largeur}`);
    assert.ok(objet.hauteur >= MIN_POIGNEE_MM, `${p} : hauteur ${objet.hauteur}`);
  }
});

test("un filet de hauteur zéro reste éditable", () => {
  // Les structures du socle posent leurs filets comme des `forme` de hauteur
  // 0 (voir « croix »). Un plancher positif les rendrait inéditables.
  const filet = { t: "forme", forme: "rect", x: 30, y: 50.4, largeur: 45, hauteur: 0 };
  const { objet } = deplacer(filet, 0, 2, A6, null);
  assert.equal(objet.hauteur, 0, "le déplacement a changé la hauteur");
  assert.equal(objet.y, 52.4);
});

// --- Zone interdite ---------------------------------------------------------

test("le chevauchement se mesure, le contact bord à bord ne compte pas", () => {
  // La zone interdite vient du SERVEUR (`etat.zone_interdite`) : elle n'est
  // pas recalculée ici, parce que `rect_acces` empile trois couches et qu'une
  // copie dériverait en dessinant l'obstacle plus petit qu'il n'est.
  const zone = { x: 38.388, y: 107.388, largeur: 28.224, hauteur: 28.224 };
  assert.equal(chevauche(boite(40, 110, 10, 10), zone), true);
  assert.equal(chevauche(boite(0, 0, 30, 30), zone), false);
  assert.equal(chevauche(boite(10.164, 107.388, 28.224, 10), zone), false,
    "bord à bord n'est pas un recouvrement");
});

// --- Formes des sorties -----------------------------------------------------

test("les gestes ne perdent aucun champ de l'objet", () => {
  // `deplacer` recopie l'objet : perdre `ajustement` ou `corps_min` au premier
  // glisser ferait déborder les noms longs sans que personne ne l'ait décidé.
  const o = { t: "texte", x: 10, y: 10, largeur: 20, hauteur: 10,
              contenu: "{{prenom}}", police: "serif", corps: 30,
              ajustement: "retrecir", corps_min: 22, align: "centre" };
  for (const r of [deplacer(o, 1, 1, A6, null).objet,
                   redimensionner(o, "se", 1, 1, A6, null).objet]) {
    assert.equal(r.ajustement, "retrecir");
    assert.equal(r.corps_min, 22);
    assert.equal(r.contenu, "{{prenom}}");
    assert.equal(r.align, "centre");
  }
});

test("bords() et PAS_MM tiennent leur contrat", () => {
  assert.deepEqual(bords(boite(10, 20, 30, 40)), { x1: 10, y1: 20, x2: 40, y2: 60 });
  assert.equal(PAS_MM, 0.1);
});

test("accrocher() rend la valeur intacte quand rien n'est à portée", () => {
  assert.deepEqual(accrocher(50, [10, 90]), { valeur: 50, ligne: null });
  assert.deepEqual(accrocher(10.5, [10, 90]), { valeur: 10, ligne: 10 });
});
