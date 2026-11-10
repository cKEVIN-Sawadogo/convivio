// Petites règles pures des composants, testées sans navigateur
// (tests/ui-composants.test.mjs).

// « Fatou Diallo » -> « FD » ; « Famille Ouédraogo » -> « FO » ;
// « Awa » -> « A ». On travaille par graphèmes, pour qu'un prénom qui
// commence par un caractère composé (É écrit en deux points de code) ou par
// une écriture non latine reste entier.
export function initiales(nom) {
  const mots = String(nom || "").trim().split(/\s+/).filter(Boolean);
  const premier = (m) => {
    const seg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter() : null;
    const g = seg ? seg.segment(m)[Symbol.iterator]().next().value?.segment : [...m][0];
    return (g || "").toLocaleUpperCase();
  };
  if (!mots.length) return "?";
  if (mots.length === 1) return premier(mots[0]);
  return premier(mots[0]) + premier(mots[mots.length - 1]);
}

// La couleur d'avatar (1 à 7) se déduit du nom : une empreinte simple et
// stable (djb2). Ainsi, une même personne a la même pastille sur tous les
// écrans et tous les appareils.
export const NB_COULEURS_AVATAR = 7;
export function couleurAvatar(nom) {
  let h = 5381;
  for (const c of String(nom || "").trim().toLocaleLowerCase()) h = ((h * 33) ^ c.codePointAt(0)) >>> 0;
  return (h % NB_COULEURS_AVATAR) + 1;
}
