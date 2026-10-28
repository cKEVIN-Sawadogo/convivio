// Ce qu'un QR de Convivio contient, vu par le scanner.
//
// Deux formats circulent, et les deux doivent ouvrir la porte :
//
//   · « CV1.<code>.<signature> » — émis depuis le 2026-10-28. Court, donc des
//     modules deux fois plus gros sur le carton : il se lit plus loin, et dans
//     la pénombre (voir `backend/qr_signing.py`).
//   · `{"d":{"c":…,"n":…,"p":…},"s":…}` — l'ancien JSON, que portent les cartons
//     déjà envoyés. On ne casse jamais une invitation déjà dans une boîte aux
//     lettres.
//
// Le scanner n'extrait QUE le code. Il ne vérifie pas la signature : il n'a pas
// la clé, et ne doit pas l'avoir — c'est le serveur qui atteste, en ligne. Hors
// ligne, l'admission se fait sur la liste des codes mise en cache, comme avant.
//
// Ce module est PUR (aucun accès au DOM ni au stockage) : il se teste dans Node,
// `node --test src/scan/charge.test.mjs`.

export const PREFIXE = "CV1.";
const LONGUEUR_SIGNATURE = 16;

/**
 * Le code tel que la LISTE le connaît, ou `null`.
 *
 * Le code est imprimé en capitales sous le QR ; les codes automatiques sont en
 * minuscules. Un agent qui tape ce qu'il lit — « A3F91C0D » — ne trouvait
 * personne : le repli du QR illisible était mort pour tous les codes
 * automatiques (corrigé le 2026-10-28, côté serveur aussi).
 *
 * Exact d'abord ; sinon sans la casse, mais seulement si UN seul code
 * correspond. Deux codes importés qui ne diffèrent que par la casse ne sont
 * pas départagés au hasard.
 */
export function codeConnu(liste, code) {
  if (!liste || !code) return null;
  if (liste.has(code)) return code;
  // ASCII seulement, comme le serveur : hors ligne et en ligne doivent
  // trouver les mêmes invités. Un code accentué se trouve par l'exact.
  if (!/^[\x00-\x7F]*$/.test(code)) return null;
  const bas = code.toLowerCase();
  let trouve = null;
  for (const k of liste.keys()) {
    if (String(k).toLowerCase() === bas) {
      if (trouve !== null) return null;   // ambigu
      trouve = k;
    }
  }
  return trouve;
}

/** Le code de l'invité contenu dans un QR, ou le texte tel quel s'il a été tapé. */
export function codeDepuisQr(qr) {
  const texte = (qr || "").trim();

  if (texte.startsWith(PREFIXE)) {
    // On coupe au DERNIER point : un code importé peut contenir des points, la
    // signature jamais.
    const corps = texte.slice(PREFIXE.length);
    const i = corps.lastIndexOf(".");
    if (i > 0 && corps.length - i - 1 === LONGUEUR_SIGNATURE) return corps.slice(0, i);
    // Mal formé : on rend le texte entier. Il ne correspondra à aucun code
    // hors ligne, et en ligne le serveur le refusera comme QR — jamais comme
    // un code tapé.
    return texte;
  }

  try {
    const p = JSON.parse(texte);
    if (p && p.d && p.d.c) return p.d.c;
  } catch { /* pas du JSON : un code tapé */ }
  return texte;
}
