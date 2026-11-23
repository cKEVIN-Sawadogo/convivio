// UNE PAGE HTML PAR PAGE PUBLIQUE, DÈS L'ARRIVÉE (référencement, 2026-11-23).
//
// Le site est une application qui se construit dans le navigateur : avant
// ce script, TOUTES les adresses recevaient le même index.html — même titre
// (« Invitations & contrôle d'accès »), même description (qui parlait encore
// de conférences et de concerts). Google exécute le JavaScript, mais en
// différé ; Bing en partie ; les aperçus WhatsApp, LinkedIn, Facebook jamais.
//
// Après `vite build`, ce script écrit dist/<page>/index.html pour chaque page
// PUBLIQUE (routes/seo.js), avec dans <head> : son titre et sa description
// (textes/seo.js, en français — la langue par défaut du site), son adresse
// canonique, son aperçu de partage (Open Graph, Twitter), et des données
// structurées (schema.org : l'organisation et le site sur l'accueil, le fil
// d'Ariane ailleurs). nginx sert déjà `$uri/` avant index.html : rien à
// changer côté serveur. Le corps reste l'application : rien ne change pour
// le visiteur. Les pages privées gardent index.html et leur `noindex`.
//
//   node outils/pages-seo.mjs [dist]      (lancé par `npm run build`)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { PUBLIQUES } from "../src/routes/seo.js";
import SEO from "../src/textes/seo.js";

const DIST = process.argv[2] || "dist";
export const SITE = (process.env.SITE_URL || "https://conviviotech.com").replace(/\/+$/, "");
const fr = SEO.fr;

const echapper = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Dans un <script type="application/ld+json"> : rien qui puisse fermer la balise.
const json = (o) => JSON.stringify(o).replace(/</g, "\\u003c");

export function donnees(chemin, cle) {
  const url = SITE + (chemin === "/" ? "/" : chemin);
  const titre = fr[`seo.${cle}.titre`] || "Convivio";
  const description = fr[`seo.${cle}.description`] || "";
  const blocs = [];
  if (chemin === "/") {
    blocs.push({ "@context": "https://schema.org", "@type": "Organization", name: "Convivio", url: SITE + "/",
      email: "contact@conviviotech.com" });
    blocs.push({ "@context": "https://schema.org", "@type": "WebSite", name: "Convivio", url: SITE + "/", inLanguage: "fr" });
  } else {
    blocs.push({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Convivio", item: SITE + "/" },
      { "@type": "ListItem", position: 2, name: titre.replace(/\s+—\s+Convivio$/, ""), item: url },
    ] });
  }
  return { url, titre, description, blocs };
}

export function tete(gabarit, { url, titre, description, blocs }) {
  let h = gabarit;
  h = h.replace(/<title>[\s\S]*?<\/title>/, `<title>${echapper(titre)}</title>`);
  h = h.replace(/<meta name="description"[^>]*>/, description ? `<meta name="description" content="${echapper(description)}" />` : "");
  h = h.replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${echapper(titre)}" />`);
  h = h.replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${echapper(description)}" />`);
  h = h.replace(/<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${echapper(titre)}" />`);
  h = h.replace(/<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${echapper(description)}" />`);
  const ajout = [
    `<link rel="canonical" href="${echapper(url)}" />`,
    `<meta property="og:url" content="${echapper(url)}" />`,
    `<meta property="og:locale" content="fr_FR" />`,
    `<meta name="robots" content="index, follow" />`,
    ...blocs.map((b) => `<script type="application/ld+json">${json(b)}</script>`),
  ].join("\n    ");
  return h.replace("</head>", `    ${ajout}\n  </head>`);
}

function main() {
  const gabarit = readFileSync(join(DIST, "index.html"), "utf8");
  let n = 0;
  for (const [chemin, cle] of Object.entries(PUBLIQUES)) {
    const html = tete(gabarit, donnees(chemin, cle));
    // L'accueil à part : index.html reste le secours neutre des pages privées
    // (nginx.conf sert index-accueil.html pour « / »).
    if (chemin === "/") writeFileSync(join(DIST, "index-accueil.html"), html);
    else {
      mkdirSync(join(DIST, chemin), { recursive: true });
      writeFileSync(join(DIST, chemin, "index.html"), html);
    }
    n++;
  }
  console.log(`pages-seo : ${n} pages publiques écrites dans ${DIST}/`);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) main();
