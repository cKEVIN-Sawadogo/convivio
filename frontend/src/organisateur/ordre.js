// L'ORDRE DE PASSAGE DES GROUPES (dot, délégations — lot V2 de la vitrine,
// 2026-11-23 ; serveur : backend/ordre_passage.py). Logique pure, testée
// dans tests/ordre.test.mjs.

/**
 * La liste à montrer à l'organisateur : l'ordre enregistré, réduit aux
 * groupes qui ont encore des invités, puis les groupes nouveaux à la fin
 * (dans l'ordre alphabétique). La casse ne fait pas un autre groupe.
 */
export function fusion(ordre, existants) {
  const bas = (g) => g.trim().toLowerCase();
  const ici = new Map(existants.map((g) => [bas(g), g]));
  const gardes = (ordre || []).filter((g) => ici.has(bas(g))).map((g) => ici.get(bas(g)));
  const deja = new Set(gardes.map(bas));
  return [...gardes, ...existants.filter((g) => !deja.has(bas(g)))];
}

/** Monte (delta = -1) ou descend (+1) le groupe d'indice i ; hors bornes : inchangé. */
export function deplacer(liste, i, delta) {
  const j = i + delta;
  if (i < 0 || i >= liste.length || j < 0 || j >= liste.length) return liste;
  const x = [...liste];
  [x[i], x[j]] = [x[j], x[i]];
  return x;
}
