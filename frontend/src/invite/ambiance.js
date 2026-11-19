// L'AMBIANCE DE LA PAGE INVITÉ (ADR-010, D4). Pur, testé dans
// tests/page-invite.test.mjs.
//
// Le serveur envoie la fiche (`carte.ambiance` de /api/rsvp, lue dans
// ambiances/ambiances.json). Ici, on la traduit en jetons du site pour TOUT
// l'espace de l'invité — un seul monde par page (préférence de Christian) :
//   · une ambiance claire bascule l'espace en « ivoire », une sombre en
//     « nuit » : les composants (champs, surfaces, filets) gardent les jetons
//     pensés pour ce fond ;
//   · puis les couleurs et les polices de la fiche remplacent celles du site.
// Le contraste de chaque fiche est mesuré côté serveur (test_ambiances.py).

const lin = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export function luminance(hexa) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hexa.slice(i, i + 2), 16));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

// Les polices déjà chargées par index.html ; les autres le sont à la demande.
const CHARGEES = new Set(["Cormorant Garamond", "Outfit"]);
// Les replis : l'arabe et le chinois ne sont dans aucune police latine.
const REPLIS = '"Noto Naskh Arabic", "Noto Sans SC"';

/** { sombre, style } : `style` se pose sur l'enveloppe de l'espace invité. */
export function stylesAmbiance(a) {
  if (!a || !a.fond) return { sombre: true, style: {} };
  const sombre = luminance(a.fond) < 0.4;
  return {
    sombre,
    style: {
      background: a.fond,
      "--fond": a.fond,
      "--texte": a.encre,
      "--texte-doux": `color-mix(in srgb, ${a.encre} 74%, ${a.fond})`,
      "--or": a.accent, "--or-clair": a.accent, "--or-fonce": a.accent,
      "--accent-texte": a.accent, "--lien": a.accent, "--lien-survol": a.accent,
      "--pg-papier": a.papier, "--pg-pli": a.pli, "--pg-accent": a.accent, "--pg-fond": a.fond, "--pg-encre": a.encre,
      "--police-titres": `"${a.titre}", "Cormorant Garamond", ${REPLIS}, Georgia, serif`,
      "--police-texte": `"${a.texte}", "Outfit", ${REPLIS}, system-ui, sans-serif`,
    },
  };
}

/** L'adresse Google Fonts d'une famille qui n'est pas déjà chargée, sinon "". */
export function adressePolice(famille) {
  if (!famille || CHARGEES.has(famille)) return "";
  return `https://fonts.googleapis.com/css2?family=${encodeURIComponent(famille).replace(/%20/g, "+")}:ital,wght@0,400;1,400&display=swap`;
}

/** Charge la police une seule fois (une balise <link> par famille). */
export function chargerPolice(famille, doc = typeof document !== "undefined" ? document : null) {
  const href = adressePolice(famille);
  if (!href || !doc || doc.querySelector(`link[data-police="${famille}"]`)) return;
  const l = doc.createElement("link");
  l.rel = "stylesheet"; l.href = href; l.dataset.police = famille;
  doc.head.appendChild(l);
}

/** L'ouverture se joue à la PREMIÈRE visite seulement (par invité, sur cet appareil). */
export const cleOuverture = (jeton) => `convivio.ouverte.${jeton}`;
export function dejaOuverte(jeton, stockage) {
  try { return !!stockage?.getItem(cleOuverture(jeton)); } catch { return false; }
}
export function noterOuverte(jeton, stockage) {
  try { stockage?.setItem(cleOuverture(jeton), "1"); } catch { /* navigation privée : elle se rejouera */ }
}

/** Les initiales du cachet : « A&M », ou une lettre pour une fête à un nom. */
export function initiales(a, b, titre) {
  const i = (x) => (x || "").trim().charAt(0).toUpperCase();
  if (i(a) && i(b)) return `${i(a)}&${i(b)}`;
  return i(a) || i(titre) || "✦";
}
