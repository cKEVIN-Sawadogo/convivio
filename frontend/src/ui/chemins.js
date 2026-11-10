// LES ADRESSES DU NOUVEAU SITE (docs/refonte-plan.md §4), en un seul endroit.
// Les pages écrivent `chemins.fete(id, "invites")`, jamais une adresse à la
// main : le jour où une adresse change, elle change ici.
//
// Le lien personnel d'un invité est `/i/<id de la fête>-<code>` (décision 2).
// On coupe au PREMIER tiret : l'id d'une fête est un uuid hexadécimal sans
// tiret (models._uuid), et le code, choisi à l'import, peut lui-même en
// contenir. Les cartes et les QR
// déjà imprimés gardent ainsi leur sens : rien n'est réimprimé.

export function jetonInvite(evenementId, code) {
  return `${evenementId}-${encodeURIComponent(code)}`;
}

/** « 3f9a…c2-AB-7F » -> { evenementId: "3f9a…c2", code: "AB-7F" } ; null si le jeton est mal formé. */
export function lireJeton(jeton) {
  const s = String(jeton || "");
  const i = s.indexOf("-");
  if (i <= 0) return null;
  const id = s.slice(0, i);
  if (!/^[0-9a-f]{1,32}$/.test(id)) return null;
  let code;
  try { code = decodeURIComponent(s.slice(i + 1)); } catch { return null; }
  if (!code || code.length > 40) return null;
  return { evenementId: id, code };
}

const avec = (base, section) => (section ? `${base}/${section}` : base);

export const chemins = {
  accueil: () => "/",
  univers: (u) => `/fetes/${u}`,
  modeles: () => "/modeles",
  tarifs: () => "/tarifs",
  comment: () => "/comment-ca-marche",
  leFil: () => "/le-fil",
  artisans: () => "/artisans",
  artisan: (slug) => `/artisans/${slug}`,
  devenirArtisan: () => "/devenir-artisan",
  aide: () => "/aide",
  connexion: (onglet) => (onglet ? `/connexion?onglet=${onglet}` : "/connexion"),
  confidentialite: (onglet) => (onglet ? `/confidentialite?onglet=${onglet}` : "/confidentialite"),

  mesFetes: () => "/mes-fetes",
  compte: () => "/compte",
  creer: () => "/creer/fete",
  creation: (id, etape) => `/creer/${id}/${etape}`,
  fete: (id, section) => avec(`/f/${id}`, section),
  mur: (id) => `/f/${id}/mur`,

  invite: (jeton, section) => avec(`/i/${jeton}`, section),
  espace: (id) => `/espaces/${id}`,

  accueilRejoindre: (code) => `/accueil/${code}`,
  accueilScan: (id) => `/accueil/${id}/scan`,
  accueilRecherche: (id) => `/accueil/${id}/recherche`,

  artisanEspace: (section) => `/artisan/${section}`,
  admin: (section) => `/admin/${section}`,
};
