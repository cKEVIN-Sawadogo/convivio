// Le rendu navigateur, branché sur le VRAI module partagé du serveur.
//
// fabric est remplacé par une doublure (sous Node il exige `canvas`, que le
// front n'installe pas). Ce qu'on vérifie n'est donc pas le dessin — c'est le
// travail de la comparaison navigateur / serveur — mais le BRANCHEMENT : que
// le navigateur appelle le moteur avec ce que le serveur lui donnerait.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as partage from "../../rendu/document-vers-fabric.mjs";
import { rendreCarte, pppPour, ressourcesDepuisPalette, clesImages, PPP_MIN, PPP_MAX }
  from "../src/studio/moteur.js";

const VECTEURS = JSON.parse(readFileSync(
  new URL("../../backend/tests/vecteurs_personnaliser.json", import.meta.url), "utf8"));

class Objet { constructor(p = {}) { Object.assign(this, p); } set(p) { Object.assign(this, p); return this; } }
class FabricImage extends Objet {}
class Group extends Objet { constructor(o, p) { super(p); this.genre = "emplacement"; } }
class Line extends Objet { constructor(pts, p) { super(p); } }
class Rect extends Objet {}
const canevasCrees = [];
class StaticCanvas {
  constructor(el, options) { this.el = el; this.options = options; this.objets = [];
                             this.dispose = () => { this.libere = true; }; canevasCrees.push(this); }
  add(o) { this.objets.push(o); }
  renderAll() { this.rendu = true; }
}
const FABRIC = {
  StaticCanvas, FabricImage, Group, Line, Rect,
  util: {
    enlivenObjects: async (d) => d.map((x) => (x.type === "Image"
      ? new FabricImage({ ...x, width: 200, height: 100 }) : new Objet(x))),
    groupSVGElements: (o) => new Objet({ genre: "ornement", width: 100, height: 50 }),
  },
  loadSVGFromString: async () => ({ objects: [new Objet()], options: {} }),
};

const PALETTE = {
  polices: [{ jeton: "cormorant", famille: "Cormorant", graisse: "normal", style: "normal",
              scripts: ["latin"], url: "/u" },
            { jeton: "noto_naskh_ar", famille: "Noto Naskh Arabic", graisse: "normal",
              style: "normal", scripts: ["arabe"], url: "/u" }],
  ornements_moteur: { cadre_coins: { svg: "<svg/>", mise_a_l_echelle: "remplir" } },
};
const RESSOURCES = ressourcesDepuisPalette(PALETTE);

const DOC = {
  v: 1, format: { largeur: 105, hauteur: 148, fond_perdu: 3, marge: 6 },
  fond: { couleur: "#FBF7F0" },
  acces: { face: "recto", ancrage: "centre", x: 52.5, y: 121.5, taille: 21 },
  faces: { recto: { objets: [
    { t: "forme", forme: "rect", x: 0, y: 0, largeur: 105, hauteur: 40,
      remplissage: "#2B2118", trait: null, depend_de: [] },
    { t: "texte", contenu: "{{prenom}}\nTable {{table}}", police: "cormorant", corps: 14,
      x: 10, y: 50, largeur: 85, hauteur: 20, couleur: "#000", depend_de: [] },
    { t: "texte", contenu: "Réception", police: "cormorant", corps: 14,
      x: 10, y: 80, largeur: 85, hauteur: 20, couleur: "#000", depend_de: ["lieu_reception"] },
    { t: "image", cle: "ev1/carte/" + "a".repeat(32) + ".jpg", x: 10, y: 100, largeur: 40,
      hauteur: 20, cadrage: "couvrir", zoom: 1, decalage_x: 50, decalage_y: 50, opacite: 1 },
  ] } },
};

function espion() {
  const appels = {};
  return {
    appels,
    moteur: {
      versFabric: (...a) => { appels.versFabric = a; return partage.versFabric(...a); },
      peuplerScene: async (...a) => { appels.peuplerScene = a; return [{ action: "retrecir" }]; },
    },
  };
}

const entree = (moteur, plus = {}) => ({
  fabric: FABRIC, moteur, creerCanevas: () => ({ id: "hors-ecran" }), document: DOC,
  face: "recto", ressources: RESSOURCES, registre: VECTEURS.registre,
  personnalisation: { langue: "fr", rtl: false, valeurs: { prenom: "Awa", table: "" } },
  images: { [DOC.faces.recto.objets[3].cle]: "blob:photo" }, largeurPx: 620, ...plus,
});

test("le document est PERSONNALISÉ avant d'atteindre le moteur", async () => {
  const { moteur, appels } = espion();
  await rendreCarte(entree(moteur));
  const [doc, face, ppp, images, polices, rtl, ornements] = appels.versFabric;
  const textes = doc.faces.recto.objets.filter((o) => o.t === "texte");
  // « Table » sans table disparaît ; « Réception » sans lieu aussi.
  assert.deepEqual(textes.map((o) => o.contenu), ["Awa"]);
  assert.equal(face, "recto");
  assert.equal(ppp, pppPour(620, DOC.format));
  assert.equal(images[DOC.faces.recto.objets[3].cle], "blob:photo");
  assert.deepEqual(polices.cormorant, { famille: "Cormorant", graisse: "normal",
                                        style: "normal", scripts: ["latin"] });
  assert.equal(rtl, false);
  assert.equal(ornements.cadre_coins, "<svg/>");
});

test("le document de l'éditeur n'est pas touché", async () => {
  const avant = JSON.stringify(DOC);
  await rendreCarte(entree(espion().moteur));
  assert.equal(JSON.stringify(DOC), avant);
});

test("la direction arabe est transmise", async () => {
  const { moteur, appels } = espion();
  await rendreCarte(entree(moteur, { personnalisation: { langue: "ar", rtl: true, valeurs: { prenom: "Awa" } } }));
  assert.equal(appels.versFabric[5], true);
  // …et la police latine a cédé au repli arabe, comme côté Python.
  assert.equal(appels.versFabric[0].faces.recto.objets[1].police, "noto_naskh_ar");
});

test("l'assemblage reçoit les classes fabric et la consigne des ornements", async () => {
  const { moteur, appels } = espion();
  const r = await rendreCarte(entree(moteur));
  const [canvas, , outils, metas] = appels.peuplerScene;
  assert.deepEqual(Object.keys(outils).sort(),
                   ["FabricImage", "Group", "Line", "Rect", "loadSVGFromString", "util"]);
  assert.equal(metas.cadre_coins.mise_a_l_echelle, "remplir");
  assert.equal(canvas.options.enableRetinaScaling, false);
  assert.equal(canvas.rendu, true);
  assert.deepEqual(r.ajustements, [{ action: "retrecir" }]);
  assert.equal(r.element.id, "hors-ecran");
});

test("avec le VRAI assemblage : formes, image, emplacement, dans l'ordre", async () => {
  const sansTexte = { ...DOC, faces: { recto: { objets: [
    DOC.faces.recto.objets[0], DOC.faces.recto.objets[3],
    { ...DOC.faces.recto.objets[3], cle: "" },
  ] } } };
  const r = await rendreCarte(entree(partage, { document: sansTexte }));
  const canvas = canevasCrees.at(-1);
  assert.deepEqual(canvas.objets.map((o) => o.genre || o.type), ["Rect", "Image", "emplacement"]);
  assert.equal(r.largeur, canvas.options.width);
});

test("une image non fournie : erreur du moteur, et le canevas n'est pas créé", async () => {
  const n = canevasCrees.length;
  await assert.rejects(rendreCarte(entree(partage, { images: {} })), partage.ConversionImpossible);
  assert.equal(canevasCrees.length, n);
});

test("un assemblage qui échoue libère son canevas", async () => {
  const moteur = { versFabric: partage.versFabric,
                   peuplerScene: async () => { throw new Error("svg illisible"); } };
  await assert.rejects(rendreCarte(entree(moteur)), /svg illisible/);
  assert.equal(canevasCrees.at(-1).libere, true);
});

test("la résolution est bornée", () => {
  assert.equal(pppPour(10, DOC.format), PPP_MIN);
  assert.equal(pppPour(100000, DOC.format), PPP_MAX);
  assert.equal(pppPour(620, DOC.format), 150);
});

test("les clés d'image à fournir : sans doublon, sans emplacement vide", () => {
  const d = { faces: { recto: { objets: [
    { t: "image", cle: "a" }, { t: "image", cle: "a" }, { t: "image", cle: "" }, { t: "forme" }] } } };
  assert.deepEqual(clesImages(d, "recto"), ["a"]);
});
