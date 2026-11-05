// Les opérations du studio sur la carte — pures, donc testées sans React.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ajouterTexte, dupliquer, supprimer, deplacerCalque, plancherPolice,
  champsInconnus, insererChamp, MAX_OBJETS_PAR_FACE, DECALAGE_COPIE_MM,
} from "../src/studio/operations.js";

const PALETTE = {
  polices: [
    { jeton: "great_vibes", corps_min_pt: 29.8 },
    { jeton: "inter", corps_min_pt: 6 },
    { jeton: "cormorant", corps_min_pt: 23.8 },
  ],
  limites: { corps_pt_min: 4 },
};

const texte = (police, couleur, x = 10) => ({
  t: "texte", contenu: "a", police, corps: 30, couleur, x, y: 10, largeur: 40, hauteur: 10,
  align: "centre", ajustement: "retrecir", depend_de: [],
});
const DOC = {
  v: 1, format: { largeur: 105, hauteur: 148, fond_perdu: 3, marge: 6 },
  fond: { couleur: "#fff" }, acces: { face: "recto" },
  faces: {
    recto: { objets: [texte("great_vibes", "#B08D57"), texte("cormorant", "#222"),
                      texte("cormorant", "#222", 50)] },
    verso: { objets: [] },
  },
};
const fige = JSON.stringify(DOC);
const apres = () => assert.equal(JSON.stringify(DOC), fige, "le document d'entrée a été modifié");

test("un texte ajouté ressemble aux textes de la carte, et se pose au-dessus", () => {
  const { doc, index } = ajouterTexte(DOC, "recto", PALETTE, "Bonjour");
  const o = doc.faces.recto.objets[index];
  assert.equal(index, 3);
  assert.equal(o.contenu, "Bonjour");
  assert.equal(o.police, "cormorant");          // la plus fréquente, pas la calligraphie
  assert.equal(o.couleur, "#222");
  // Jamais sous le plancher d'impression de sa police (registre B).
  assert.ok(o.corps >= 23.8 && o.corps_min === 23.8);
  assert.ok(o.x >= 6 && o.x + o.largeur <= 105 - 6 + 1e-9);
  assert.equal(o.ajustement, "retrecir");
  apres();
});

test("au verso, le texte suit la carte entière, pas la seule face vide", () => {
  const { doc, index } = ajouterTexte(DOC, "verso", PALETTE);
  assert.equal(doc.faces.verso.objets[index].police, "cormorant");
  apres();
});

test("sur une carte sans aucun texte : une police de labeur, une encre sombre", () => {
  const nu = JSON.parse(fige);
  nu.faces.recto.objets = [];
  const { doc, index } = ajouterTexte(nu, "verso", PALETTE);
  const o = doc.faces.verso.objets[index];
  assert.equal(o.police, "inter");
  assert.equal(o.corps, 14);
  assert.match(o.couleur, /^#[0-9A-Fa-f]{6}$/);
});

test("la limite d'éléments par face est tenue", () => {
  const plein = JSON.parse(fige);
  plein.faces.verso.objets = Array.from({ length: MAX_OBJETS_PAR_FACE }, () => texte("inter", "#000"));
  const r = ajouterTexte(plein, "verso", PALETTE);
  assert.equal(r.index, null);
  assert.equal(r.doc, plein);
  assert.equal(dupliquer(plein, "verso", 0).index, 0);
});

test("dupliquer pose la copie juste au-dessus, décalée pour qu'on la voie", () => {
  const { doc, index } = dupliquer(DOC, "recto", 1);
  assert.equal(index, 2);
  const [a, b] = [doc.faces.recto.objets[1], doc.faces.recto.objets[2]];
  assert.equal(b.x, a.x + DECALAGE_COPIE_MM);
  assert.equal(b.y, a.y + DECALAGE_COPIE_MM);
  assert.notEqual(a, b);
  assert.equal(doc.faces.recto.objets.length, 4);
  apres();
});

test("une copie qui sortirait de la carte part de l'autre côté", () => {
  const coin = JSON.parse(fige);
  Object.assign(coin.faces.recto.objets[0], { x: 64, y: 137, largeur: 40, hauteur: 10 });
  const { doc, index } = dupliquer(coin, "recto", 0);
  assert.equal(doc.faces.recto.objets[index].x, 61);
  assert.equal(doc.faces.recto.objets[index].y, 134);
});

test("supprimer retire l'objet et vide la sélection", () => {
  const { doc, index } = supprimer(DOC, "recto", 0);
  assert.equal(index, null);
  assert.equal(doc.faces.recto.objets.length, 2);
  assert.equal(doc.faces.recto.objets[0].police, "cormorant");
  apres();
});

test("changer d'étage : la sélection suit l'objet", () => {
  const m = deplacerCalque(DOC, "recto", 0, "monter");
  assert.equal(m.index, 1);
  assert.equal(m.doc.faces.recto.objets[1].police, "great_vibes");
  assert.equal(deplacerCalque(DOC, "recto", 0, "dessus").index, 2);
  assert.equal(deplacerCalque(DOC, "recto", 2, "dessous").index, 0);
  // Aux bornes, rien ne bouge — et c'est le MÊME document, pas une copie.
  assert.equal(deplacerCalque(DOC, "recto", 2, "monter").doc, DOC);
  assert.equal(deplacerCalque(DOC, "recto", 0, "descendre").doc, DOC);
  apres();
});

test("plancher : celui de la police, sinon celui du format", () => {
  assert.equal(plancherPolice(PALETTE, "great_vibes"), 29.8);
  assert.equal(plancherPolice(PALETTE, "inconnue"), 4);
});

test("les champs inconnus sont ceux que le serveur refusera", () => {
  assert.deepEqual(champsInconnus("{{prenom}} {{ nom }} {{surnom}} {{surnom}}", ["prenom", "nom"]),
                   ["surnom"]);
});

test("insérer un champ au curseur, ou à la place de la sélection", () => {
  assert.deepEqual(insererChamp("Cher , bienvenue", 5, 5, "prenom"),
                   { contenu: "Cher {{prenom}}, bienvenue", curseur: 15 });
  assert.deepEqual(insererChamp("Cher XXX", 5, 8, "prenom").contenu, "Cher {{prenom}}");
  assert.deepEqual(insererChamp("abc", undefined, undefined, "nom").contenu, "abc{{nom}}");
});
