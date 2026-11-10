// Les valeurs pas encore décidées (valeurs/valeurs.json ; REFONTE.md §12 ;
// ADR-007). Une valeur vide s'affiche comme son EMPLACEMENT entre crochets :
// le site ne remplit jamais un prix, une durée ou un texte juridique de
// lui-même.
import VALEURS from "../../valeurs/valeurs.json" with { type: "json" };

export { VALEURS };

export function valeur(chemin) {
  let v = VALEURS;
  for (const m of chemin.split(".")) {
    if (v == null || typeof v !== "object" || !(m in v)) return null;
    v = v[m];
  }
  return v ?? null;
}

/** La valeur si elle est décidée, sinon « [ETIQUETTE] ». */
export function ouEmplacement(chemin, etiquette) {
  const v = valeur(chemin);
  return v == null || v === "" ? `[${etiquette}]` : v;
}

// Décision 13 : 15 minutes tant que la durée n'est pas décidée (même règle et
// même borne que backend/valeurs.py, vérifié par tests/valeurs.test.mjs).
export const LIEN_CONNEXION_MINUTES_DEFAUT = 15;
export function minutesLienConnexion() {
  const v = Number(valeur("durees.lien_connexion_minutes"));
  return Number.isInteger(v) && v >= 1 && v <= 24 * 60 ? v : LIEN_CONNEXION_MINUTES_DEFAUT;
}
