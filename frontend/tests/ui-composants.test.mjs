// LES COMPOSANTS DE LA REFONTE dans un vrai DOM (jsdom) : leurs règles
// d'accessibilité (REFONTE.md §4) et leurs gestes au clavier.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./ui/banc.mjs";
import { initiales, couleurAvatar, NB_COULEURS_AVATAR } from "../src/ui/outils.js";

let B;
// L'accent aigu « combinant » (U+0301), construit par programme : tapé tel
// quel, il serait invisible dans le fichier (CLAUDE.md, pièges).
const ACCENT = String.fromCodePoint(0x301);
before(async () => { B = await charger(); });

const h = (...a) => B.React.createElement(...a);
// Le rendu se fait dans le DOM, pas avec le rendu serveur : le routeur
// avertit sinon à chaque appel (useLayoutEffect), et ce bruit cacherait les
// vrais avertissements.
const html = (el) => { const m = monter(el); const s = m.hote.innerHTML; m.demonter(); return s; };
function monter(el) {
  const hote = document.createElement("div");
  document.body.appendChild(hote);
  const racine = B.ReactDOM.createRoot(hote);
  B.act(() => racine.render(h(B.MemoryRouter, null, el)));
  return { hote, rendre: (e) => B.act(() => racine.render(h(B.MemoryRouter, null, e))), demonter: () => { B.act(() => racine.unmount()); hote.remove(); } };
}
const touche = (cible, key, opts = {}) => B.act(() => {
  cible.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, ...opts }));
});

test("initiales : prénom et nom, mot seul, accents composés, vide", () => {
  assert.equal(initiales("Fatou Diallo"), "FD");
  assert.equal(initiales("Famille de la Ouédraogo"), "FO");
  assert.equal(initiales("awa"), "A");
  assert.equal(initiales("E" + ACCENT + "lodie Roy"), "E" + ACCENT + "R", "un É écrit en deux points de code reste entier");
  assert.equal(initiales("   "), "?");
});

test("couleurAvatar : stable, dans la palette, et elle varie selon le nom", () => {
  assert.equal(couleurAvatar("Fatou Diallo"), couleurAvatar("  fatou diallo "));
  const vues = new Set(["Awa", "Kofi", "Fatou", "Kwame", "Chloé", "Seydou", "Inès", "Marc", "Julie", "Nadia", "Samuel", "Yaw"].map(couleurAvatar));
  for (const c of vues) assert.ok(c >= 1 && c <= NB_COULEURS_AVATAR);
  assert.ok(vues.size >= 4, "toutes les pastilles de la même couleur");
});

test("Bouton : un vrai bouton, ou un lien quand il mène quelque part", () => {
  const { UI } = B;
  assert.match(html(h(UI.Bouton, null, "Envoyer")), /^<button type="button" class="cv-bouton cv-bouton--or">Envoyer<\/button>$/);
  assert.match(html(h(UI.Bouton, { vers: "/tarifs", variante: "contour" }, "Tarifs")), /^<a class="cv-bouton cv-bouton--contour" href="\/tarifs"[^>]*>Tarifs<\/a>$/);
  assert.match(html(h(UI.Bouton, { type: "submit" }, "Ok")), /type="submit"/);
});

test("Champ : le label nomme la saisie ; l'erreur est reliée et marque le champ invalide", () => {
  const { UI } = B;
  const m = monter(h(UI.Champ, { label: "Date de la fête", erreur: "Cette date est déjà passée.", aide: "jj/mm/aaaa" }));
  const saisie = m.hote.querySelector("input");
  const label = m.hote.querySelector("label");
  assert.equal(label.htmlFor, saisie.id);
  assert.equal(saisie.getAttribute("aria-invalid"), "true");
  const decrit = document.getElementById(saisie.getAttribute("aria-describedby"));
  assert.equal(decrit.textContent, "Cette date est déjà passée.");
  m.rendre(h(UI.Champ, { label: "Date de la fête", aide: "jj/mm/aaaa" }));
  assert.equal(saisie.getAttribute("aria-invalid"), null, "plus d'erreur, plus d'invalidité");
  assert.equal(document.getElementById(saisie.getAttribute("aria-describedby")).textContent, "jj/mm/aaaa");
  m.demonter();
});

test("Groupe : un fieldset avec sa légende", () => {
  assert.match(html(h(B.UI.Groupe, { legende: "Les moments" }, "x")), /^<fieldset class="cv-groupe"><legend>Les moments<\/legend>x<\/fieldset>$/);
});

test("Interrupteur : une case à cocher annoncée comme interrupteur, qui rend sa valeur", () => {
  const { UI } = B;
  let valeur = null;
  const m = monter(h(UI.Interrupteur, { libelle: "Paiement mobile", actif: false, onChange: (v) => { valeur = v; } }));
  const c = m.hote.querySelector("input");
  assert.equal(c.type, "checkbox");
  assert.equal(c.getAttribute("role"), "switch");
  assert.ok(m.hote.querySelector("label").contains(c), "le libellé nomme l'interrupteur");
  B.act(() => c.click());
  assert.equal(valeur, true);
  m.demonter();
});

test("Onglets : un seul onglet tabulable, les flèches, Début et Fin changent l'onglet", () => {
  const { UI } = B;
  const onglets = [{ cle: "tout", libelle: "Tout" }, { cle: "avant", libelle: "Avant" }, { cle: "soiree", libelle: "Soirée", compte: 4 }];
  let actif = "tout";
  const rendu = () => h(UI.Onglets, { onglets, actif, libelle: "Moments", onChange: (c) => { actif = c; m.rendre(rendu()); } });
  const m = monter(rendu());
  const liste = m.hote.querySelector('[role="tablist"]');
  assert.equal(liste.getAttribute("aria-label"), "Moments");
  const tabs = () => [...m.hote.querySelectorAll('[role="tab"]')];
  assert.deepEqual(tabs().map((t) => t.tabIndex), [0, -1, -1]);
  touche(tabs()[0], "ArrowRight");
  assert.equal(actif, "avant");
  assert.equal(document.activeElement, tabs()[1], "le focus suit le choix");
  assert.deepEqual(tabs().map((t) => t.getAttribute("aria-selected")), ["false", "true", "false"]);
  touche(tabs()[1], "End");
  assert.equal(actif, "soiree");
  touche(tabs()[2], "ArrowRight");
  assert.equal(actif, "tout", "on boucle");
  touche(tabs()[0], "ArrowLeft");
  assert.equal(actif, "soiree");
  touche(tabs()[2], "Home");
  assert.equal(actif, "tout");
  assert.match(tabs()[2].textContent, /Soirée · 4/);
  m.demonter();
});

test("Avatar et Photo décoratifs sont cachés ; une photo décrite est une image nommée", () => {
  const { UI } = B;
  assert.match(html(h(UI.Avatar, { nom: "Fatou Diallo" })), /aria-hidden="true"[^>]*>FD</);
  assert.match(html(h(UI.Photo, {})), /aria-hidden="true"/);
  const p = html(h(UI.Photo, { libelle: "Awa et Kofi à la sortie de l'église", src: "/x.jpg" }));
  assert.match(p, /role="img" aria-label="Awa et Kofi à la sortie de l'église"/);
  assert.match(p, /<img src="\/x.jpg" alt=""/, "l'image elle-même n'est pas lue deux fois");
});

test("Icone : décorative par défaut, nommée quand on lui donne un titre ; inconnue = erreur", () => {
  const { UI } = B;
  assert.match(html(h(UI.Icone, { nom: "coeur" })), /aria-hidden="true"/);
  assert.match(html(h(UI.Icone, { nom: "coeur", titre: "J'aime" })), /role="img" aria-label="J'aime"/);
  assert.throws(() => html(h(UI.Icone, { nom: "licorne" })), /Icône inconnue/);
});

test("Progression : une image dont le texte dit toute la répartition ; un segment vide n'est pas dessiné", () => {
  const { UI } = B;
  const s = html(h(UI.Progression, { libelle: "186 acceptées, 48 sans réponse, 0 déclinée", segments: [
    { cle: "oui", valeur: 186, couleur: "--reponse-oui", libelle: "Acceptées" },
    { cle: "att", valeur: 48, couleur: "--reponse-attente", libelle: "Sans réponse" },
    { cle: "non", valeur: 0, couleur: "--reponse-non", libelle: "Déclinées" }] }));
  assert.match(s, /role="img" aria-label="186 acceptées, 48 sans réponse, 0 déclinée"/);
  assert.equal((s.match(/flex:/g) || []).length, 2);
});

test("FeuilleBas : focus dedans, Tab y reste, Échap ferme et rend le focus", () => {
  const { UI } = B;
  const declencheur = document.createElement("button");
  document.body.appendChild(declencheur);
  declencheur.focus();
  let ouverte = true;
  const rendu = () => h(UI.FeuilleBas, { ouverte, titre: "Pourquoi signaler ?", onFermer: () => { ouverte = false; m.rendre(rendu()); } },
    h(UI.ActionFeuille, { icone: "drapeau" }, "Contenu blessant"), h(UI.ActionFeuille, { icone: "oeil" }, "Je n'apparais pas à mon avantage"));
  const m = monter(rendu());
  const dialogue = document.querySelector('[role="dialog"]');
  assert.equal(dialogue.getAttribute("aria-modal"), "true");
  assert.equal(document.getElementById(dialogue.getAttribute("aria-labelledby")).textContent, "Pourquoi signaler ?");
  const actions = [...dialogue.querySelectorAll("button")];
  assert.equal(document.activeElement, actions[0], "le focus entre dans la feuille");
  actions[1].focus();
  touche(actions[1], "Tab");
  assert.equal(document.activeElement, actions[0], "Tab boucle dans la feuille");
  touche(actions[0], "Tab", { shiftKey: true });
  assert.equal(document.activeElement, actions[1], "Maj+Tab aussi");
  touche(document.activeElement, "Escape");
  assert.equal(document.querySelector('[role="dialog"]'), null, "Échap ferme");
  assert.equal(document.activeElement, declencheur, "le focus revient au déclencheur");
  m.demonter();
  declencheur.remove();
});

test("AlerteFormulaire : un lien par erreur vers son champ, et le focus pour l'annoncer", () => {
  const { UI } = B;
  const m = monter(h(UI.AlerteFormulaire, {
    titre: (n) => `${n} champs à corriger avant de continuer`,
    erreurs: { "c-date": { libelle: "La date de la fête" }, "c-mail": { libelle: "Le courriel de Kofi" }, "c-nom": null },
  }));
  const alerte = m.hote.querySelector('[role="alert"]');
  assert.equal(document.activeElement, alerte);
  assert.match(alerte.textContent, /^2 champs à corriger/);
  assert.deepEqual([...alerte.querySelectorAll("a")].map((a) => a.getAttribute("href")), ["#c-date", "#c-mail"]);
  m.demonter();
});

test("Logo : le nom est donné une fois aux lecteurs d'écran ; trait inconnu = erreur", () => {
  const { UI } = B;
  const s = html(h(UI.Logo, { trait: "prune", anneau: true, flamme: "bapteme" }));
  assert.match(s, /role="img" aria-label="Convivio"/);
  assert.match(s, /<span aria-hidden="true"[^>]*>Convivio<\/span>/);
  assert.match(s, /var\(--flamme-bapteme-2\)/);
  assert.throws(() => html(h(UI.Logo, { trait: "fuchsia" })), /Trait de logo inconnu/);
});
