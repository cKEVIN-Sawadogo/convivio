// LA PERSONNALISATION DU SPÉCIMEN — le double de `carte_rendu.personnaliser`.
//
// Python est la référence : c'est lui qui personnalise chaque carte générée.
// Ce fichier ne sert qu'à dessiner dans le studio la même carte que l'aperçu
// serveur. Il est tenu identique par des vecteurs communs, produits par la
// fonction Python réelle (`backend/vecteurs_personnaliser.py`) et rejoués ici
// par `tests/personnaliser.test.mjs`. Toute modification commence côté
// Python, se régénère, puis se reporte ici — jamais l'inverse.
//
// Les VALEURS ne sont pas calculées ici : elles arrivent du serveur
// (`etat.personnalisation.valeurs`), parce que les dates se CONSTRUISENT par
// langue et qu'une seconde implémentation de `carte_dates` dériverait.

const MARQUEUR = /\{\{\s*([a-z_]+)\s*\}\}/g;

// Les blancs au sens de `str.strip()` de Python, pas de `String.trim()`.
// Les deux diffèrent : Python retire \x1c-\x1f et \x85, JavaScript retire
// U+FEFF. Une ligne faite d'une espace insécable disparaît des deux côtés ;
// un « U+FEFF » isolé reste côté Python, il doit rester ici.
const BLANCS_PY = /^[\t\n\v\f\r\x1c-\x1f \x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]*$/;
const SCRIPTS = { ar: "arabe", zh: "chinois" };

const copie = (o) => JSON.parse(JSON.stringify(o));

export function resoudreTexte(contenu, valeurs) {
  const sorties = [];
  for (const ligne of contenu.split("\n")) {
    const marqueurs = [...ligne.matchAll(MARQUEUR)].map((m) => m[1]);
    if (marqueurs.length && !marqueurs.some((m) => valeurs[m])) continue;
    sorties.push(ligne.replace(MARQUEUR, (_, m) => valeurs[m] ?? ""));
  }
  return sorties.join("\n");
}

export function policePour(jeton, langue, registre) {
  const repli = registre.replis?.[langue];
  if (!repli) return jeton;
  const entree = registre.polices?.[jeton] || {};
  if ((entree.scripts || []).includes(SCRIPTS[langue])) return jeton;
  return entree.graisse === "bold" ? repli.titre : repli.texte;
}

export function plancherApresRepli(objet, registre) {
  const mesure = registre.polices?.[objet.police]?.corps_min_pt;
  return Math.min(objet.corps_min ?? objet.corps,
                  mesure ? mesure : registre.corps_pt_min);
}

/**
 * `registre` : `{ polices: {jeton: {scripts, graisse, corps_min_pt}}, replis,
 * corps_pt_min }` — voir `registreDepuisPalette`.
 */
export function personnaliser(doc, face, valeurs, langue, registre) {
  const sortie = copie({ v: doc.v, format: doc.format, fond: doc.fond,
                         acces: doc.acces, faces: { [face]: doc.faces[face] } });
  const gardes = [];
  for (const objet of sortie.faces[face].objets) {
    const depend = objet.depend_de || [];
    if (depend.length && !depend.some((m) => valeurs[m])) continue;
    if (objet.t === "texte") {
      objet.contenu = resoudreTexte(objet.contenu, valeurs);
      const avant = objet.police;
      objet.police = policePour(avant, langue, registre);
      if (objet.police !== avant) objet.corps_min = plancherApresRepli(objet, registre);
      if (BLANCS_PY.test(objet.contenu)) continue;
    }
    gardes.push(objet);
  }
  sortie.faces[face].objets = gardes;
  return sortie;
}

/** La forme du registre attendue ci-dessus, tirée de la palette du serveur. */
export function registreDepuisPalette(palette) {
  return {
    polices: Object.fromEntries((palette.polices || []).map((p) => [p.jeton, {
      scripts: p.scripts || [], graisse: p.graisse, corps_min_pt: p.corps_min_pt ?? null,
    }])),
    replis: palette.replis || {},
    corps_pt_min: palette.limites?.corps_pt_min,
  };
}
