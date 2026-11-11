// Le plan de table de la refonte — logique pure (tests/suivi.test.mjs).
// S'ajoute à organisateur/plan.js (lot 6·c), qui reste la source des
// regroupements et des totaux.

/**
 * Les personnes d'une invitation, une ligne par place : l'invité, puis ses
 * accompagnants (leur prénom s'il a été donné, sinon « + 1 »), chacun avec
 * son menu (phase 4). L'allergie est celle du FOYER : elle ne s'affiche
 * qu'une fois, sur la ligne de l'invité.
 */
export function convives(i, questions = []) {
  const nom = [i.prenom, i.nom].filter(Boolean).join(" ") || "—";
  const menuFoyer = (questions.find((q) => q.type === "choix" && (q.id === "menu" || /menu/i.test(q.label || ""))) || {}).id;
  const menus = Array.isArray(i.menus) ? i.menus : [];
  const lignes = [];
  for (let k = 0; k < (i.places || 1); k += 1) {
    lignes.push({
      cle: `${i.id}-${k}`,
      nom: k === 0 ? nom : (i.accompagnants || [])[k - 1] || `+ ${k}`,
      menu: menus[k] || (k === 0 && menuFoyer ? String(i.extra?.[menuFoyer] || "") : ""),
      allergies: k === 0 ? i.allergies || "" : "",
      invite: i,
    });
  }
  return lignes;
}

/** Le numéro affiché dans le rond : celui du nom (« Table 7 »), sinon le rang. */
export function numero(table, rang) {
  const m = /(\d+)\s*$/.exec(table.nom || "");
  return m ? m[1] : String(rang + 1);
}
