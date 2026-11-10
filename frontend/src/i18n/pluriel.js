// LE SINGULIER (ADR-006, lot 6·a).
//
// Défaut vu à l'écran le 2026-11-09 : « 1 ont laissé un mot », « 1 invités
// à placer ». Le dictionnaire n'avait qu'une forme par phrase.
//
// Règle : une clé peut avoir une variante `<clé>.un`. Quand la variable `n`
// vaut un nombre que la langue dit au singulier (Intl.PluralRules → "one"),
// c'est elle qu'on prend. On ne s'occupe que de « one » : c'est la seule
// forme qui manquait, et chaque langue sait elle-même ce qu'est un singulier
// (en français, 0 et 1 ; en anglais, 1 seul ; en chinois, jamais).
export function cleSelonNombre(dico, cle, vars, langue) {
  const n = vars?.n;
  if (typeof n !== "number" || dico?.[`${cle}.un`] == null) return cle;
  let forme = "other";
  try { forme = new Intl.PluralRules(langue).select(n); } catch { /* langue inconnue */ }
  return forme === "one" ? `${cle}.un` : cle;
}
