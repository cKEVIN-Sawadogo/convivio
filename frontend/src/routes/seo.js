// LE RÉFÉRENCEMENT DES PAGES (ADR-010, chantier hors des lots, 2026-11-19).
//
// Une seule liste des pages PUBLIQUES : ce qu'elles s'appellent dans un
// onglet et dans Google (textes/seo.js, six langues). Tout le reste est
// privé : titre « Convivio », et `noindex` — en plus de l'en-tête
// X-Robots-Tag que pose Caddy, pour le cas où une page privée serait servie
// sans lui (développement, autre hôte).
//
// tests/seo.test.mjs tient ensemble cette liste, public/sitemap.xml et les
// routes d'App.jsx : une page publique ajoutée sans titre, ou une page
// privée glissée dans le plan du site, fait tomber le test.

export const PUBLIQUES = {
  "/": "accueil",
  "/fetes/mariage": "mariage",
  "/fetes/bapteme": "bapteme",
  "/fetes/anniversaire": "anniversaire",
  "/fetes/gala": "gala",
  "/fetes/autres": "autres",
  "/comment-ca-marche": "comment",
  "/tarifs": "tarifs",
  "/demo": "demo",
  "/le-fil": "fil",
  "/artisans": "artisans",
  "/devenir-artisan": "devenirArtisan",
  "/aide": "aide",
  "/confidentialite": "confidentialite",
  "/conditions": "conditions",
};

/** { cle, indexer } pour une adresse. Une fiche d'artisan est publique. */
export function seoDe(chemin) {
  const c = (chemin || "/").replace(/\/+$/, "") || "/";
  if (PUBLIQUES[c]) return { cle: PUBLIQUES[c], indexer: true };
  if (/^\/artisans\/[^/]+$/.test(c)) return { cle: "artisans", indexer: true };
  return { cle: "prive", indexer: false };
}

/** Pose le titre, la description et la consigne aux robots. */
export function appliquerSeo(doc, { titre, description, indexer }) {
  if (!doc) return;
  doc.title = titre;
  const meta = (nom) => {
    let m = doc.head.querySelector(`meta[name="${nom}"]`);
    if (!m) { m = doc.createElement("meta"); m.setAttribute("name", nom); doc.head.appendChild(m); }
    return m;
  };
  if (description && description.trim()) meta("description").setAttribute("content", description);
  else doc.head.querySelector('meta[name="description"]')?.remove();
  meta("robots").setAttribute("content", indexer ? "index, follow" : "noindex, nofollow");
}
