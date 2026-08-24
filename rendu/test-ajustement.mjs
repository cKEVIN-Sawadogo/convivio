/**
 * Tests du seul endroit où le rendu peut déborder : l'ajustement du texte.
 *
 * POURQUOI CES TESTS TOURNENT DANS DOCKER ET NULLE PART AILLEURS
 * -------------------------------------------------------------
 * Ils mesurent du texte composé, ce qui exige les polices installées dans le
 * système. Sur une machine où Cormorant est absente, node-canvas retombe en
 * silence sur une fonte de remplacement, les largeurs changent, et le test
 * passe ou échoue pour une raison qui n'a rien à voir avec le code. L'image
 * Docker est le seul environnement où la mesure veut dire quelque chose —
 * c'est la même règle que pour le rendu lui-même (RUNBOOK_STUDIO §1).
 *
 *     docker build -f rendu/Dockerfile -t convivio-rendu .
 *     docker run --rm convivio-rendu npm test
 *
 * Ce que ces tests protègent : un invité dont le nom ne contient aucun espace
 * ni trait d'union. Une Textbox ne coupe que sur les espaces ; sans espace,
 * elle ne coupe pas, et le mot sort de sa boîte par la droite — il passe sous
 * l'ornement voisin, ou franchit le filet du cadre. La hauteur, elle, reste
 * parfaite : toutes les vérifications d'avant le 2026-08-08 la regardaient.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Textbox } from 'fabric/node';

import { ajusterTexte } from './document-vers-fabric.mjs';

const LARGEUR = 200;

/** La règle nominale : on mesure toujours contre la largeur VOULUE. */
const regle = (o = {}) => ({
  mode: 'retour', hauteurMax: 0, largeurMax: LARGEUR, corpsMin: 8, ...o,
});

/** Largeur réelle de l'encre — pas la largeur déclarée de la boîte. */
function largeurEncre(t) {
  let max = 0;
  for (let i = 0; i < t.textLines.length; i++) {
    max = Math.max(max, t.getLineWidth(i));
  }
  return max;
}

/** Le texte tient-il, boîte comprise ? `t.width` fait partie du verdict. */
function tient(t) {
  return t.width <= LARGEUR + 0.5 && largeurEncre(t) <= LARGEUR + 0.5;
}

function boite(texte, options = {}) {
  const t = new Textbox(texte, {
    width: LARGEUR, fontSize: 24, fontFamily: 'Inter',
    originX: 'left', originY: 'top', ...options,
  });
  t.initDimensions?.();
  return t;
}

// --- Ce que fabric fait vraiment, et qui n'est pas ce qu'on croit ------------

test('fabric ÉLARGIT la boîte plutôt que de laisser déborder un mot', () => {
  // Le test qui documente la découverte du 2026-08-08, et sans lequel la
  // correction serait incompréhensible dans six mois.
  //
  // On attendait un texte qui sort d'une boîte fixe. C'est l'inverse :
  // `Textbox.initDimensions` finit par
  //     if (this.dynamicMinWidth > this.width) this._set("width", this.dynamicMinWidth);
  // La boîte grandit. Délibérément — dans un éditeur, la poignée suit.
  //
  // Conséquences, dans l'ordre de gravité :
  //   — la largeur du document, posée en mm par rapport à un cadre et à un
  //     QR, n'est plus respectée ;
  //   — un texte CENTRÉ se centre dans la boîte élargie : il déborde des
  //     DEUX côtés à parts égales ;
  //   — et toute vérification qui compare l'encre à `objet.width` ne voit
  //     jamais rien, puisque `width` a déjà cédé. C'est précisément ce qui
  //     rendait la première version de la correction inopérante.
  //
  // Si ce test échoue un jour, c'est que fabric a changé de politique : la
  // correction devient inutile, ou insuffisante. Dans les deux cas, il faut
  // relire `ajusterTexte` avant de le supprimer.
  const t = boite('OuedraogoZoungranaCompaoreKabore');
  assert.ok(t.width > LARGEUR,
    `fabric n'élargit plus la boîte (width ${t.width}) : relire ajusterTexte`);
});

test('fabric majore la hauteur de chaque ligne de 1,13', () => {
  // LE NOMBRE QUI MANQUAIT CÔTÉ PYTHON, et dont l'absence a coûté un patronyme.
  //
  // `carte_document.FABRIC_MULT_LIGNE` vaut 1,13 et sert à vérifier qu'une
  // boîte est assez haute pour ses lignes. Il est copié d'ici — de
  // `Text._fontSizeMult` — et une constante copiée dérive.
  //
  // Si fabric change ce facteur, ce test le dit AVANT que les cartes ne
  // coupent. C'est la seule chose qui relie les deux fichiers.
  const t = boite('Awa\nOuédraogo', { fontSize: 40, lineHeight: 1 });
  const attendu = 40 * 1.13 * 2;
  assert.ok(Math.abs(t.height - attendu) < 1,
    `hauteur ${t.height.toFixed(1)} pour ${attendu.toFixed(1)} attendus : le `
    + 'facteur de fabric a changé, mettre à jour FABRIC_MULT_LIGNE');
});

test('le rapport dit ce que l\'ajustement a dû faire', () => {
  // Avant le 2026-08-08, cette fonction corrigeait en silence. Elle marquait
  // la coupe d'un « … » — mais personne n'était prévenu, et un « … » sur une
  // carte ressemble à une intention typographique.
  const intact = boite('Awa Traoré');
  assert.equal(ajusterTexte(intact, regle({ hauteurMax: 400 })), null,
    'un texte qu\'on ne touche pas ne doit rien rapporter');

  const coupe = boite('Awa Traoré et toute sa famille vous prient de bien '
    + 'vouloir honorer de votre présence la célébration de leur union.');
  const r = ajusterTexte(coupe, regle({ mode: 'couper', hauteurMax: 60 }));
  assert.ok(r && r.coupe, 'une coupe doit être rapportée');
  assert.ok(r.avant.length > r.apres.length, 'le rapport doit dire quoi');
});

// --- Le mot insécable --------------------------------------------------------

test('un mot sans espace plus large que sa boîte y rentre quand même', () => {
  // Un nom composé saisi d'une traite. Rien ne le coupe : ni espace, ni
  // trait d'union. C'est le cas qui sortait de la carte.
  const t = boite('OuedraogoZoungranaCompaoreKabore');
  assert.ok(!tient(t), 'le cas de test ne déborde pas : il ne teste rien');

  ajusterTexte(t, regle());

  assert.ok(tient(t),
    `boîte ${t.width.toFixed(1)}, encre ${largeurEncre(t).toFixed(1)}, `
    + `voulu ${LARGEUR}`);
  assert.ok(t.textLines.length > 1, 'le mot devait être coupé en plusieurs lignes');
});

test('un texte qui tient n\'est ni resserré ni coupé', () => {
  // Le corollaire, sans lequel la correction serait pire que le défaut :
  // elle ne doit toucher que ce qui déborde.
  const t = boite('Awa Traoré');
  const avant = { cs: t.charSpacing, txt: t.text, w: t.width };

  ajusterTexte(t, regle({ mode: 'retrecir', hauteurMax: 400 }));

  assert.equal(t.charSpacing, avant.cs);
  assert.ok(!t.splitByGrapheme);
  assert.equal(t.text, avant.txt);
  assert.equal(t.width, avant.w);
});

test('un libellé en capitales espacées garde son espacement', () => {
  // Le défaut que la première version de la correction introduisait : elle
  // posait charSpacing = -20 au lieu de RETRANCHER 20 du déclaré. Un libellé
  // « CÉRÉMONIE » composé large se serait resserré d'un coup — l'effet
  // typographique voulu détruit par une correction de débordement.
  const t = boite('CÉRÉMONIE', { charSpacing: 300 });
  assert.ok(tient(t), 'ce libellé doit tenir');

  ajusterTexte(t, regle());

  assert.equal(t.charSpacing, 300);
});

test('un libellé espacé qui déborde se resserre sans perdre son intention', () => {
  const t = boite('CÉRÉMONIE ET RÉCEPTION', { charSpacing: 400 });
  assert.ok(!tient(t), 'le cas de test ne déborde pas');

  ajusterTexte(t, regle());

  assert.ok(tient(t), `boîte ${t.width.toFixed(1)} pour ${LARGEUR} voulu`);
  assert.ok(t.charSpacing > 0,
    `l'espacement est passé à ${t.charSpacing} : l'intention est perdue`);
  assert.ok(!t.splitByGrapheme,
    'le resserrage suffisait : la coupe par caractère est un dernier recours');
});

test('le resserrage cherche le plus grand espacement qui tienne', () => {
  // La correction du deuxième passage dans Docker. La version d'avant
  // retranchait 20, 40, 60 millièmes de cadratin puis renonçait — presque
  // rien sur un libellé à +400, qui tombait donc dans la coupe par caractère
  // alors qu'un resserrage suffisait.
  //
  // On vérifie que la dichotomie ne se contente pas du premier essai qui
  // passe : elle doit rendre un espacement PROCHE du plafond, pas le
  // plancher. Sinon « CÉRÉMONIE » sortirait resserré à zéro alors que +200
  // tenait.
  const t = boite('CÉRÉMONIE ET RÉCEPTION', { charSpacing: 400 });
  ajusterTexte(t, regle());

  const u = boite('CÉRÉMONIE ET RÉCEPTION', { charSpacing: t.charSpacing + 12 });
  assert.ok(u.width > LARGEUR + 0.5,
    `+${t.charSpacing} tenait, mais +${t.charSpacing + 12} aussi : `
    + 'la recherche s\'est arrêtée trop tôt');
});

test('un texte de labeur ne se resserre pas jusqu\'à souder ses lettres', () => {
  // Le plancher est relatif à ZÉRO, pas à la valeur déclarée : on peut
  // toujours reprendre l'approche qu'on a ajoutée, on ne peut pas beaucoup
  // creuser en dessous. Au-delà, couper le mot est plus honnête que l'abîmer.
  const t = boite('Ouedraogo Zoungrana', { charSpacing: 0 });
  ajusterTexte(t, regle());
  assert.ok(t.charSpacing >= -40,
    `interlettrage ${t.charSpacing} : les lettres se touchent`);
});

// --- La hauteur, qui marchait déjà, et le cas qu'elle ratait -----------------

test('un texte trop haut est coupé et la coupe se voit', () => {
  const t = boite('Awa Traoré et toute sa famille vous prient de bien vouloir '
    + 'honorer de votre présence la célébration de leur union.');
  ajusterTexte(t, regle({ mode: 'couper', hauteurMax: 60 }));

  assert.ok(t.height <= 60, `hauteur ${t.height} > 60`);
  assert.ok(t.text.endsWith('…'), 'un texte tronqué en silence est un mensonge');
  assert.ok(tient(t), 'couper ne doit pas relâcher la largeur');
});

test('une ligne unique plus haute que sa boîte est rabattue, pas laissée dehors', () => {
  // `couper` retire des lignes par le bas — mais il en garde toujours une.
  // Sur un titre d'une seule ligne composé plus grand que sa boîte, la
  // boucle ne retirait rien et le texte débordait vers le bas, en silence.
  const t = boite('Awa', { fontSize: 120 });
  assert.ok(t.height > 40, 'le cas de test ne déborde pas');

  ajusterTexte(t, regle({ mode: 'couper', hauteurMax: 40 }));

  assert.ok(t.height <= 40.5, `hauteur ${t.height} > 40`);
});

test('rétrécir s\'arrête au corps minimal puis coupe', () => {
  // Le plancher typographique l'emporte sur la mise en page : plutôt couper
  // que composer sous le corps où la police cesse d'être lisible.
  const t = boite('Awa Traoré et toute sa famille vous prient de bien vouloir '
    + 'honorer de votre présence la célébration de leur union, le samedi '
    + 'douze septembre deux mille vingt-six.');
  ajusterTexte(t, regle({ mode: 'retrecir', hauteurMax: 40, corpsMin: 12 }));

  assert.ok(t.fontSize >= 12, `corps ${t.fontSize} sous le plancher de 12`);
  assert.ok(t.height <= 40.5, `hauteur ${t.height} > 40`);
  assert.ok(tient(t), 'rétrécir ne doit pas relâcher la largeur');
});

// --- L'arabe, qui se mesure autrement ---------------------------------------

test('un mot arabe insécable rentre aussi dans sa boîte', () => {
  // La coupe par graphème est la solution de dernier recours. En arabe, elle
  // sépare des lettres qui se lient — le test vérifie la CONTENANCE, pas
  // l'élégance : mieux vaut une liaison rompue qu'un mot qui traverse la
  // carte. Un modèle arabe qui déclenche ce repli est un modèle à corriger.
  const t = boite('عبدالرحمنالعبدالرحمنالعبدالرحمن',
    { fontFamily: 'Noto Naskh Arabic', direction: 'rtl', textAlign: 'right' });
  ajusterTexte(t, regle());
  assert.ok(tient(t), `boîte ${t.width.toFixed(1)} pour ${LARGEUR} voulu`);
});
