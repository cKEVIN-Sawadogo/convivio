// LES OPÉRATIONS SUR LA CARTE — des fonctions pures (ADR-005, P1).
//
// Ajouter, dupliquer, supprimer, changer d'étage. Pures : un document entre,
// un document NEUF sort, l'entrée n'est jamais touchée — la pile
// d'annulation garde des références aux états précédents, et une mutation en
// place les réécrirait tous d'un coup. `useEditionCarte` les enchaîne avec
// l'annulation ; ici, on ne fait que la géométrie et les règles.
//
// RIEN ICI NE DOIT FABRIQUER UN DOCUMENT QUE LE SERVEUR REFUSERAIT. Le
// gabarit d'un texte neuf vit dans `texte-neuf.json`, et
// `backend/tests/test_studio_gabarits.py` le passe dans le VRAI validateur :
// un champ manquant ou une valeur hors bornes y tombe, pas au moment où
// l'organisateur enregistre.
import GABARIT_TEXTE from "./texte-neuf.json" with { type: "json" };

export const MAX_OBJETS_PAR_FACE = 120;   // carte_document.MAX_OBJETS_PAR_FACE
export const DECALAGE_COPIE_MM = 3;

const copie = (o) => JSON.parse(JSON.stringify(o));
const arrondi = (v) => Math.round(v * 10) / 10;

/** Le corps sous lequel une police perd ses déliés à l'impression. */
export function plancherPolice(palette, jeton) {
  const p = (palette.polices || []).find((x) => x.jeton === jeton);
  return p?.corps_min_pt || palette.limites?.corps_pt_min || 4;
}

// La valeur la plus fréquente — l'« usage » de la carte. Un texte ajouté
// doit ressembler à ceux qui y sont déjà : la police du corps de texte, pas
// celle des prénoms en calligraphie (qui n'apparaît qu'une fois).
function plusFrequent(valeurs) {
  const n = new Map();
  for (const v of valeurs) n.set(v, (n.get(v) || 0) + 1);
  let meilleur = null;
  for (const [v, k] of n) if (meilleur === null || k > n.get(meilleur)) meilleur = v;
  return meilleur;
}

/** Ajoute un texte AU-DESSUS de la pile de `face`. Renvoie `{ doc, index }`. */
export function ajouterTexte(doc, face, palette, contenu) {
  const n = copie(doc);
  const objets = n.faces[face].objets;
  if (objets.length >= MAX_OBJETS_PAR_FACE) return { doc, index: null };
  const textes = Object.values(n.faces).flatMap((f) => f.objets).filter((o) => o.t === "texte");
  const jetons = new Set((palette.polices || []).map((p) => p.jeton));
  const police = [plusFrequent(textes.map((o) => o.police)), "inter",
                  (palette.polices || [])[0]?.jeton].find((j) => j && jetons.has(j));
  const f = n.format;
  const m = f.marge ?? 6;
  const plancher = plancherPolice(palette, police);
  const corps = Math.max(GABARIT_TEXTE.corps, plancher);
  const hauteur = arrondi(Math.max(8, corps * 0.3528 * 1.6));
  objets.push({
    ...copie(GABARIT_TEXTE),
    contenu: contenu || GABARIT_TEXTE.contenu,
    // Il peut rétrécir pour loger un nom long — jusqu'au plancher de sa
    // police, pas en dessous (registre B).
    police, corps, corps_min: plancher,
    couleur: plusFrequent(textes.map((o) => o.couleur)) || "#2B2118",
    x: m, y: arrondi((f.hauteur - hauteur) / 2),
    largeur: arrondi(f.largeur - 2 * m), hauteur,
  });
  return { doc: n, index: objets.length - 1 };
}

/** Copie l'objet juste au-dessus de lui, décalée pour qu'on la VOIE. */
export function dupliquer(doc, face, index) {
  const objets = doc.faces[face].objets;
  if (index === null || !objets[index] || objets.length >= MAX_OBJETS_PAR_FACE) {
    return { doc, index };
  }
  const n = copie(doc);
  const o = copie(objets[index]);
  // Décalée vers le bas-droite, sauf si elle sortait de la carte : une copie
  // posée exactement sur l'original est invisible, et on la croirait ratée.
  const f = n.format;
  const dx = o.x + o.largeur + DECALAGE_COPIE_MM <= f.largeur ? DECALAGE_COPIE_MM : -DECALAGE_COPIE_MM;
  const dy = o.y + o.hauteur + DECALAGE_COPIE_MM <= f.hauteur ? DECALAGE_COPIE_MM : -DECALAGE_COPIE_MM;
  o.x = arrondi(o.x + dx);
  o.y = arrondi(o.y + dy);
  n.faces[face].objets.splice(index + 1, 0, o);
  return { doc: n, index: index + 1 };
}

export function supprimer(doc, face, index) {
  if (index === null || !doc.faces[face].objets[index]) return { doc, index };
  const n = copie(doc);
  n.faces[face].objets.splice(index, 1);
  return { doc: n, index: null };
}

/**
 * Change l'objet d'étage. L'ordre du tableau EST l'ordre d'empilement : le
 * dernier est dessus. `sens` : « monter », « descendre », « dessus », « dessous ».
 */
export function deplacerCalque(doc, face, index, sens) {
  const objets = doc.faces[face].objets;
  if (index === null || !objets[index]) return { doc, index };
  const cible = { monter: index + 1, descendre: index - 1,
                  dessus: objets.length - 1, dessous: 0 }[sens];
  if (cible === undefined || cible < 0 || cible >= objets.length || cible === index) {
    return { doc, index };
  }
  const n = copie(doc);
  const [o] = n.faces[face].objets.splice(index, 1);
  n.faces[face].objets.splice(cible, 0, o);
  return { doc: n, index: cible };
}

const MARQUEUR = /\{\{\s*([a-z_]+)\s*\}\}/g;

/** Les champs inconnus d'un contenu — ceux que le serveur refusera. */
export function champsInconnus(contenu, marqueurs) {
  const connus = new Set(marqueurs);
  return [...new Set([...contenu.matchAll(MARQUEUR)].map((m) => m[1]))]
    .filter((m) => !connus.has(m));
}

/** Insère `{{champ}}` à la position du curseur. Renvoie `{ contenu, curseur }`. */
export function insererChamp(contenu, debut, fin, champ) {
  const morceau = `{{${champ}}}`;
  const a = Math.max(0, Math.min(debut ?? contenu.length, contenu.length));
  const b = Math.max(a, Math.min(fin ?? a, contenu.length));
  return { contenu: contenu.slice(0, a) + morceau + contenu.slice(b), curseur: a + morceau.length };
}
