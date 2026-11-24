// Client API minimal : ajoute le jeton, gère les erreurs JSON.
// En Docker, l'API est servie sur la même origine (nginx relaie /api) -> base vide.
// En dev (npm run dev), VITE_API_URL pointe vers http://localhost:5000.
// On utilise ?? pour qu'une valeur vide ("") reste vide et ne retombe pas sur le défaut.
const BASE = import.meta.env.VITE_API_URL ?? "http://localhost:5000";

let _token = localStorage.getItem("jeton") || null;

export function setToken(t) {
  _token = t;
  if (t) localStorage.setItem("jeton", t);
  else localStorage.removeItem("jeton");
  _viderCache(); // un changement de compte ne doit jamais réutiliser le cache précédent
}
export function getToken() {
  return _token;
}

// --- Cache mémoire des lectures (stale-while-revalidate) ---
// Navigation « instantanée » : un GET déjà vu récemment est rendu depuis le cache
// (O(1)), puis rafraîchi en silence. Toute écriture (POST/PATCH/DELETE) vide le
// cache pour éviter d'afficher des données périmées.
const _cache = new Map(); // path -> { data, ts }
const CACHE_TTL = 20000;  // 20 s

function _viderCache() { _cache.clear(); }

async function _fetchJson(method, path, body) {
  // Un FormData (fichier joint, phase 9) part tel quel : le navigateur pose
  // lui-même l'en-tête multipart et sa frontière.
  const multipart = typeof FormData !== "undefined" && body instanceof FormData;
  const headers = multipart ? {} : { "Content-Type": "application/json" };
  if (_token) headers["Authorization"] = `Bearer ${_token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Compte suspendu ou banni (console, ADR-006 §2.4) : le serveur refuse
    // désormais chaque requête. Rester connecté afficherait des erreurs en
    // cascade ; on ferme la session et on renvoie à la connexion, qui dira
    // pourquoi. `localStorage` peut lever (navigation privée) : on n'en dépend pas.
    if (res.status === 403 && data.code === "compte_non_actif") {
      setToken(null);
      try { localStorage.removeItem("compte"); } catch { /* sans importance */ }
      if (typeof window !== "undefined" && window.location.pathname !== "/connexion") {
        window.location.assign("/connexion");
      }
    }
    // Le statut voyage avec l'erreur : décider sur « 404 » plutôt que sur le
    // libellé, qui peut être reformulé sans que personne pense aux appelants.
    // `code` et `champ` (refonte) : la page relie l'erreur au bon champ et
    // choisit son écran d'état sans lire le libellé.
    throw Object.assign(new Error(data.erreur || `Erreur ${res.status}`),
      { statut: res.status, code: data.code, champ: data.champ, donnees: data });
  }
  return data;
}

async function req(method, path, body) {
  if (method !== "GET") {
    // Une mutation peut changer n'importe quelle vue → on invalide tout le cache.
    const data = await _fetchJson(method, path, body);
    _viderCache();
    return data;
  }
  const hit = _cache.get(path);
  if (hit && Date.now() - hit.ts < CACHE_TTL) {
    // Rafraîchissement silencieux pour la prochaine visite (ne bloque pas le rendu).
    _fetchJson("GET", path).then((d) => _cache.set(path, { data: d, ts: Date.now() }))
      .catch(() => {});
    return hit.data;
  }
  const data = await _fetchJson("GET", path);
  _cache.set(path, { data, ts: Date.now() });
  return data;
}

// Permet d'invalider explicitement le cache (ex. après déconnexion).
export function viderCacheApi() { _viderCache(); }

export const api = {
  // Auth
  inscription: (p) => req("POST", "/api/auth/inscription", p),
  connexion: (p) => req("POST", "/api/auth/connexion", p),
  motDePasseOublie: (email) => req("POST", "/api/auth/mot-de-passe-oublie", { email }),
  reinitialiser: (token, mot_de_passe) => req("POST", "/api/auth/reinitialiser", { token, mot_de_passe }),
  // Connexion par lien (refonte, ADR-007 1·c).
  demanderLien: (p) => req("POST", "/api/auth/lien", p),
  verifierLien: (jeton) => req("POST", "/api/auth/lien/verifier", { jeton }),
  // Les boutons « Continuer avec… » configurés sur le serveur (2026-11-13).
  fournisseurs: () => req("GET", "/api/auth/fournisseurs"),
  // Refonte, phase 3.
  mesFetes: () => req("GET", "/api/mes-fetes"),
  lireMoments: (id) => req("GET", `/api/evenements/${id}/moments`),
  remplacerMoments: (id, moments) => req("PUT", `/api/evenements/${id}/moments`, { moments }),
  envoyerCourriels: (id) => req("POST", `/api/evenements/${id}/envoi/courriels`),
  // Les artisans (refonte, phase 9).
  artisans: ({ metier = "", ville = "" } = {}) => req("GET", `/api/artisans?${new URLSearchParams({ metier, ville })}`),
  artisan: (slug) => req("GET", `/api/artisans/${encodeURIComponent(slug)}`),
  artisanMoi: () => req("GET", "/api/artisan/moi"),
  artisanCreer: (p) => req("POST", "/api/artisan/moi", p),
  artisanModifier: (p) => req("PATCH", "/api/artisan/moi", p),
  artisanSoumettre: (formData) => req("POST", "/api/artisan/moi/verification", formData),
  artisanSupprimerPieces: () => req("DELETE", "/api/artisan/moi/pieces"),
  demandeCreer: (slug, evenement_id, besoin) => req("POST", `/api/artisans/${encodeURIComponent(slug)}/demande`, { evenement_id, besoin }),
  demandesFete: (id) => req("GET", `/api/evenements/${id}/artisans`),
  demandesArtisan: () => req("GET", "/api/artisan/demandes"),
  demandeEcrire: (id, texte) => req("POST", `/api/demandes/${id}/messages`, { texte }),
  demandeRepondre: (id, disponible, texte) => req("POST", `/api/artisan/demandes/${id}/reponse`, { disponible, texte }),
  demandeClore: (id) => req("POST", `/api/demandes/${id}/clore`),
  // Le back-office (refonte, phase 10).
  adminArtisans: (etat) => req("GET", `/api/admin/artisans?etat=${encodeURIComponent(etat)}`),
  adminArtisan: (id) => req("GET", `/api/admin/artisans/${id}`),
  adminSupport: (q) => req("GET", `/api/admin/support?q=${encodeURIComponent(q)}`),
  adminSupportFiche: (id) => req("GET", `/api/admin/support/comptes/${id}`),
  adminSupportLien: (id) => req("POST", `/api/admin/support/comptes/${id}/lien`),
  adminSupportDeconnexion: (id) => req("POST", `/api/admin/support/comptes/${id}/deconnexion`),
  adminSignalements: (etat) => req("GET", `/api/admin/signalements?etat=${encodeURIComponent(etat)}`),
  adminSignalement: (id) => req("GET", `/api/admin/signalements/${id}`),
  adminSignalementDecider: (id, decision) => req("POST", `/api/admin/signalements/${id}/decision`, { decision }),
  filDemanderAide: (id, pid) => req("POST", `/api/evenements/${id}/fil/publications/${pid}/aide`),
  adminArtisanDecider: (id, decision, motif) => req("POST", `/api/admin/artisans/${id}/decision`, { decision, motif }),
  relancerParCourriel: (id, ids) => req("POST", `/api/evenements/${id}/relances/courriel`, { ids }),
  // Le fil, côté hôtes (refonte, phase 7·a).
  filModeration: (id) => req("GET", `/api/evenements/${id}/fil/moderation`),
  filDecider: (id, pid, decision, confiance = false) => req("POST", `/api/evenements/${id}/fil/publications/${pid}/decision`, { decision, confiance }),
  filAnnoncer: (id, texte) => req("POST", `/api/evenements/${id}/fil/annonces`, { texte }),
  filMur: (id) => req("GET", `/api/evenements/${id}/fil/mur`),
  souvenirs: (id) => req("GET", `/api/evenements/${id}/souvenirs`),
  souvenirDecider: (id, mid, decision) => req("POST", `/api/evenements/${id}/souvenirs/${mid}/decision`, { decision }),
  salons: (id) => req("GET", `/api/evenements/${id}/salons`),
  salon: (id, cle) => req("GET", `/api/evenements/${id}/salons/${encodeURIComponent(cle)}`),
  salonEcrire: (id, cle, texte, repondA) => req("POST", `/api/evenements/${id}/salons/${encodeURIComponent(cle)}`, { texte, ...(repondA ? { repond_a: repondA } : {}) }),
  salonRetirer: (id, mid) => req("DELETE", `/api/evenements/${id}/salons/messages/${mid}`),
  // Événements
  listerEvenements: () => req("GET", "/api/evenements"),
  creerEvenement: (p) => req("POST", "/api/evenements", p),
  voirEvenement: (id) => req("GET", `/api/evenements/${id}`),
  modifierEvenement: (id, p) => req("PATCH", `/api/evenements/${id}`, p),
  supprimerEvenement: (id) => req("DELETE", `/api/evenements/${id}`),
  // Invités
  listerInvites: (id) => req("GET", `/api/evenements/${id}/invites`),
  ajouterInvite: (id, p) => req("POST", `/api/evenements/${id}/invites`, p),
  // « Voir comme » (ADR-010, D6) : la réponse exacte que recevrait cet invité,
  // ou un invité d'exemple tant que la liste est vide.
  apercuInvite: (id, code) => req("GET", `/api/evenements/${id}/apercu-invite${code ? `?code=${encodeURIComponent(code)}` : ""}`),
  // La génération des invitations et le studio de cartes (ADR-004) sont
  // partis le 2026-11-19 (ADR-010) avec leurs routes.
  // Stats & paiement
  statistiques: (id) => req("GET", `/api/evenements/${id}/statistiques`),
  // ADR-006, lot 6·a : la première page de l'espace de la fête (backend/tableau_bord.py).
  tableauDeBord: (id) => req("GET", `/api/evenements/${id}/tableau-de-bord`),
  payer: (id, p) => req("POST", `/api/evenements/${id}/payer`, p),
  // Ce que la carte paiera (la différence si la fête monte de formule).
  devis: (id, plan) => req("GET", `/api/evenements/${id}/devis?plan=${encodeURIComponent(plan)}`),
  statutPaiement: (ref) => reqPublic("GET", `/api/paiement/statut/${encodeURIComponent(ref)}`),
};

// URL de base (pour construire les liens images)
export const API_BASE = BASE;

// Récupère une image protégée (avec jeton) et renvoie une URL objet affichable.
export async function fetchImageObjectURL(path) {
  const headers = {};
  if (_token) headers["Authorization"] = `Bearer ${_token}`;
  const res = await fetch(`${BASE}${path}`, { headers });
  if (!res.ok) throw new Error(`Image indisponible (${res.status})`);
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

// Formulaire de contact — PUBLIC, donc `reqPublic` : pas de jeton, et surtout
// pas d'invalidation du cache applicatif (un visiteur non connecté n'en a pas).
export function envoyerContact(message) {
  return reqPublic("POST", "/api/contact", message);
}

// La grille tarifaire telle que le serveur la FACTURE. Publique, sans jeton :
// on décide d'un prix avant d'avoir un compte. Voir src/tarifs.js, qui est le
// seul appelant — les pages ne parlent pas à cette route directement.
export function lireTarifs() {
  return reqPublic("GET", "/api/tarifs");
}

// --- Envois multipart (photo, import de fichier) ---
async function postForm(path, formData) {
  const headers = {};
  if (_token) headers["Authorization"] = `Bearer ${_token}`;
  const res = await fetch(`${BASE}${path}`, { method: "POST", headers, body: formData });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.erreur || `Erreur ${res.status}`);
  return data;
}

// « Ma propre carte » (ADR-010, D7) : importer, confirmer, cadrer.
export function deposerCarteImportee(eventId, face, fichier, page) {
  const fd = new FormData();
  fd.append("fichier", fichier);
  if (page) fd.append("page", String(page));
  return postForm(`/api/evenements/${eventId}/carte-importee/${face}`, fd);
}
export const carteImportee = {
  lire: (id) => req("GET", `/api/evenements/${id}/carte-importee`),
  retirer: (id, face) => req("DELETE", `/api/evenements/${id}/carte-importee/${face}`),
  confirmer: (id) => req("POST", `/api/evenements/${id}/carte-importee/confirmer`, {}),
  cadrage: (id, cadrage) => req("PUT", `/api/evenements/${id}/carte-importee/cadrage`, { cadrage }),
  // L'assistant de lecture (Tesseract, sur le serveur) : il propose, rien n'est rempli.
  lireTexte: (id) => req("POST", `/api/evenements/${id}/carte-importee/lire`, {}),
};

export function televerserPhoto(eventId, file) {
  const fd = new FormData();
  fd.append("photo", file);
  return postForm(`/api/evenements/${eventId}/photo`, fd);
}

export function importerApercu(eventId, file) {
  const fd = new FormData();
  fd.append("fichier", file);
  return postForm(`/api/evenements/${eventId}/invites/importer`, fd);
}

export function importerConfirmer(eventId, invites) {
  return req("POST", `/api/evenements/${eventId}/invites/importer/confirmer`, { invites });
}

// --- Carnet de reprise (« Ceux qui sont venus ») ---
// Troisième source d'import, à côté d'Excel et du PDF : un événement
// précédent du même compte, qualifié par qui a franchi la porte.
export function carnetSources(eventId) {
  return req("GET", `/api/evenements/${eventId}/carnet/sources`);
}

export function carnetApercu(eventId, sourceId, filtre = "venus") {
  // « Je choisis » est un affinage d'interface : le serveur renvoie tout le
  // monde, et c'est l'organisateur qui décoche dans l'écran de confirmation.
  // Le serveur ne décide jamais qui inviter.
  const cote_serveur = filtre === "tous_choix" ? "tous" : filtre;
  return req("POST", `/api/evenements/${eventId}/carnet/${sourceId}/apercu`,
    { filtre: cote_serveur });
}

// --- Scanner jour J (organisateur connecté) ---
// ADR-009 : `moment` = l'entrée où se tient l'agent ('' : le serveur prend
// celui de l'heure). `forcer` = passage forcé demandé ; `hors_ligne` =
// arrivée déjà faite hors ligne, que le serveur consigne sans la refuser.
export function verifierQr(eventId, qr, moment = "") {
  return req("POST", `/api/evenements/${eventId}/verifier-qr`, { qr, moment });
}
// `qr` (facultatif) : la chaîne d'origine du scan. Le serveur en DÉDUIT le
// mode d'admission — seul un payload correctement signé vaut « scanné »
// (SCAN-01). On ne déclare jamais le mode, on le prouve.
export function confirmerArrivee(eventId, code, heure, presents = 1, qr, porte = {}) {
  return req("POST", `/api/evenements/${eventId}/confirmer-arrivee`, { code, heure, presents, qr, ...porte });
}
// La règle, les moments et les entrées ; la liste hors ligne (ADR-009).
export function porteOrganisateur(eventId) {
  return req("GET", `/api/evenements/${eventId}/porte`);
}
export function porteCodesOrganisateur(eventId) {
  return req("GET", `/api/evenements/${eventId}/porte/codes`);
}

// --- Scanner délégué (accès par PIN, sans compte) ---
// SEC-03 : le jeton de scanner passe par l'en-tête X-Scanner-Token, jamais
// dans l'URL (une URL finit dans les logs serveur et l'historique navigateur).
async function reqPublic(method, path, body, scannerToken) {
  const headers = { "Content-Type": "application/json" };
  if (scannerToken) headers["X-Scanner-Token"] = scannerToken;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  // `statut` : le serveur a RÉPONDU (refus de la porte, 409 ou 403). Le
  // scanner ne doit jamais prendre une réponse pour une panne de réseau et
  // basculer hors ligne — il ferait entrer celui que le serveur refuse.
  if (!res.ok) throw Object.assign(new Error(data.erreur || `Erreur ${res.status}`), { statut: res.status, donnees: data });
  return data;
}
// --- Le trousseau : confier la porte sans donner un code partagé ---
export function listerCles(eventId) {
  return req("GET", `/api/evenements/${eventId}/cles`);
}

export function creerCle(eventId, nom) {
  return req("POST", `/api/evenements/${eventId}/cles`, { nom });
}

// « Peut laisser passer » : le droit de forcer un passage (ADR-009).
export function modifierCle(eventId, cleId, peutForcer) {
  return req("PATCH", `/api/evenements/${eventId}/cles/${cleId}`, { peut_forcer: peutForcer });
}

export function reprendreCle(eventId, cleId) {
  return req("POST", `/api/evenements/${eventId}/cles/${cleId}/reprendre`);
}

// L'agent n'a pas de compte : appel public. Ce qui protège, c'est la
// signature du QR, ses 5 minutes de validité, et la liaison à l'appareil.
export function reclamerCle(eventId, invitation, empreinte) {
  return reqPublic("POST", `/api/cle/${eventId}/reclamer`, { invitation, empreinte });
}

// Identifiant d'appareil, stable et local. Jamais envoyé en clair au serveur :
// il y est haché (voir trousseau.empreinte_appareil).
export function empreinteAppareil() {
  const CLE = "convivio_appareil";
  let v = localStorage.getItem(CLE);
  if (!v) {
    v = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2))
      + "-" + Date.now();
    localStorage.setItem(CLE, v);
  }
  return v;
}

export function scanOuvrir(eventId, pin) {
  return reqPublic("POST", `/api/scan/${eventId}/ouvrir`, { pin });
}
export function scanCodes(eventId, token) {
  return reqPublic("GET", `/api/scan/${eventId}/codes`, undefined, token);
}
export function scanPorte(eventId, token) {
  return reqPublic("GET", `/api/scan/${eventId}/porte`, undefined, token);
}
export function scanVerifier(eventId, qr, token, moment = "") {
  return reqPublic("POST", `/api/scan/${eventId}/verifier`, { qr, moment }, token);
}
export function scanConfirmer(eventId, code, heure, token, presents = 1, qr, porte = {}) {
  return reqPublic("POST", `/api/scan/${eventId}/confirmer`, { code, heure, presents, qr, ...porte }, token);
}

// `listerThemes` et `paletteAuto` vivaient ici : le catalogue des thèmes et la
// palette déduite de la photo, pour DesignPanel. Retirées le 2026-08-24 avec la
// configuration historique.
export function listerTypes() {
  return req("GET", "/api/types");
}

// Un fichier de l'espace de la fête (CSV, PDF), téléchargé avec le jeton :
// un simple lien ne porterait pas l'en-tête d'authentification.
export async function telechargerFichier(chemin, nom) {
  const headers = {};
  if (_token) headers["Authorization"] = `Bearer ${_token}`;
  const res = await fetch(`${BASE}${chemin}`, { headers });
  if (!res.ok) throw new Error("Téléchargement impossible");
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url; a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

// Une image protégée (le QR d'une clé d'accueil) : chargée avec le jeton,
// rendue en adresse locale ; l'appelant la libère (URL.revokeObjectURL).
export async function imageAuthentifiee(chemin) {
  const headers = {};
  if (_token) headers["Authorization"] = `Bearer ${_token}`;
  const res = await fetch(`${BASE}${chemin}`, { headers });
  if (!res.ok) throw new Error("Image indisponible");
  return URL.createObjectURL(await res.blob());
}
// Les co-organisateurs (lot V2 de la vitrine ; backend/coorganisation.py).
export const apiCoorganisation = {
  lister: (id) => req("GET", `/api/evenements/${id}/coorganisateurs`),
  inviter: (id, courriel) => req("POST", `/api/evenements/${id}/coorganisateurs`, { courriel }),
  retirer: (id, cid) => req("DELETE", `/api/evenements/${id}/coorganisateurs/${cid}`),
  accepter: (jeton) => req("POST", "/api/coorganisation/accepter", { jeton }),
};

// Les notifications du téléphone (ADR-011 ; orga/notifications).
export const apiPush = {
  cle: () => reqPublic("GET", "/api/push/cle"),
  abonner: (abonnement) => req("POST", "/api/push/abonnements", abonnement),
  desabonner: (endpoint) => req("DELETE", "/api/push/abonnements", { endpoint }),
  essai: () => req("POST", "/api/push/essai"),
};

export const apiCompte = {
  modifier: (champs) => req("PATCH", "/api/compte", champs),
  demanderSuppression: () => req("POST", "/api/compte/suppression"),
  supprimer: (confirmation) => req("DELETE", "/api/compte", confirmation),
  // La facture de chaque paiement réussi (lot V1, backend/facture.py).
  factures: () => req("GET", "/api/compte/factures"),
};

// --- Export CSV (téléchargement authentifié) ---
export async function exporterInvitesCsv(eventId) {
  const headers = {};
  if (_token) headers["Authorization"] = `Bearer ${_token}`;
  const res = await fetch(`${BASE}/api/evenements/${eventId}/export-invites.csv`, { headers });
  if (!res.ok) throw new Error("Export impossible");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `invites_${eventId}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

export async function telechargerRapportPdf(eventId) {
  const headers = {};
  if (_token) headers["Authorization"] = `Bearer ${_token}`;
  const res = await fetch(`${BASE}/api/evenements/${eventId}/rapport.pdf`, { headers });
  if (!res.ok) throw new Error("Rapport indisponible");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `rapport_${eventId}.pdf`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

// --- Page publique de l'événement (vitrine partageable) ---
export function publicEvenement(eventId) {
  return req("GET", `/api/public/evenement/${eventId}`);
}
// Taper son code (audit H1) : le serveur rend le lien SIGNÉ, ou 404 / 429.
export function entrerParCode(eventId, code) {
  return reqPublic("POST", `/api/public/evenement/${encodeURIComponent(eventId)}/entrer`, { code });
}


// Mur de Souvenirs P2 : livre photo souvenir (organisateur).
export function livreStatut(eventId) {
  return req("GET", `/api/evenements/${eventId}/livre`);
}
export function livreCheckout(eventId, droitImage, adresse) {
  // droit_image : attestation obligatoire du droit à l'image (impression).
  // adresse : destination COMPLÈTE, exigée avant tout débit. Le serveur
  // demande un devis d'expédition réel pour ce pays et refuse proprement
  // (409) s'il n'est pas desservi — plutôt que d'encaisser puis d'échouer.
  return req("POST", `/api/evenements/${eventId}/livre/checkout`,
    { droit_image: droitImage, adresse });
}

// --- RSVP public (l'invité répond via son lien) ---
export function rsvpInfo(eventId, code) {
  return req("GET", `/api/rsvp/${eventId}/${code}`);
}
// --- La parole des absents ---
// Le « non » ne ferme pas la page : il ouvre une porte.
export function rsvpBenir(eventId, code, texte) {
  return reqPublic("POST", `/api/rsvp/${eventId}/${code}/benediction`, { texte });
}

// Côté organisateur : ce qui a été écarté (filtre automatique ou
// signalements), et le rétablissement. Servait l'ancienne galerie ; rendu au
// mur de Souvenirs au retrait 2 (sans lui, un faux positif était définitif).
export function signalementsListe(eventId) {
  return req("GET", `/api/evenements/${eventId}/signalements`);
}

export function signalementRetablir(eventId, mediaId) {
  return req("POST", `/api/evenements/${eventId}/signalements/${mediaId}/retablir`);
}

export function listerBenedictions(eventId) {
  return req("GET", `/api/evenements/${eventId}/benedictions`);
}

export function masquerBenediction(eventId, inviteId, masquee) {
  return req("POST", `/api/evenements/${eventId}/benedictions/${inviteId}/masquer`,
    { masquee });
}


// --- « À ton tour » : le cadeau des mariés ---
export function listerDons(eventId) {
  return req("GET", `/api/evenements/${eventId}/dons`);
}

export function creerDon(eventId, pour) {
  return req("POST", `/api/evenements/${eventId}/dons`, { pour });
}

// Public : le filleul n'a pas encore de compte, c'est tout l'intérêt.
export function voirDon(jeton) {
  return reqPublic("GET", `/api/don/${encodeURIComponent(jeton)}`);
}

// --- Livraison professionnelle (« on livre à une salle ») ---
export function listerLivraisons(eventId) {
  return req("GET", `/api/evenements/${eventId}/livraisons`);
}

export function creerLivraison(eventId, nom) {
  return req("POST", `/api/evenements/${eventId}/livraisons`, { nom });
}

export function fermerLivraison(eventId, livraisonId) {
  return req("POST", `/api/evenements/${eventId}/livraisons/${livraisonId}/fermer`);
}

export function listerDiffusion(eventId) {
  return req("GET", `/api/evenements/${eventId}/diffusion`);
}

// Public : le professionnel n'a pas de compte, c'est tout l'intérêt.
export function voirLivraison(jeton) {
  return reqPublic("GET", `/api/livraison/${encodeURIComponent(jeton)}`);
}

export function deposerLivraison(jeton, file) {
  const fd = new FormData();
  fd.append("photo", file);
  return postForm(`/api/livraison/${encodeURIComponent(jeton)}/photo`, fd);
}

export function rsvpRepondre(eventId, code, payload) {
  return req("POST", `/api/rsvp/${eventId}/${code}`, payload);
}

// --- Suppression d'invité ---
export function supprimerInvite(eventId, inviteId) {
  return req("DELETE", `/api/evenements/${eventId}/invites/${inviteId}`);
}

// --- Suivi des invités (ADR-006, lot 6·b) ---
export function modifierInvite(eventId, inviteId, champs) {
  return req("PATCH", `/api/evenements/${eventId}/invites/${inviteId}`, champs);
}
export function changerGroupe(eventId, ids, cote) {
  return req("POST", `/api/evenements/${eventId}/invites/groupe`, { ids, cote });
}
export function noterReponse(eventId, inviteId, reponse, nb = 0) {
  return req("POST", `/api/evenements/${eventId}/invites/${inviteId}/reponse`, { reponse, nb });
}
// Par où la carte est partie. Appelée au clic sur WhatsApp, SMS…, sans
// attendre : une note de suivi perdue ne doit jamais bloquer un envoi.
export function noterEnvoi(eventId, inviteId, canal) {
  return req("POST", `/api/evenements/${eventId}/invites/${inviteId}/envoi`, { canal }).catch(() => null);
}

// --- Messages de la fête (ADR-006, lot 6·d) ---
export const apiMessages = {
  lister: (id) => req("GET", `/api/evenements/${id}/messages`),
  creer: (id, titre) => req("POST", `/api/evenements/${id}/messages`, { titre }),
  modifier: (id, mid, champs) => req("PATCH", `/api/evenements/${id}/messages/${mid}`, champs),
  supprimer: (id, mid) => req("DELETE", `/api/evenements/${id}/messages/${mid}`),
  destinataires: (id, mid) => req("GET", `/api/evenements/${id}/messages/${mid}/destinataires`),
  // Comme noterEnvoi : une note perdue ne bloque jamais l'envoi lui-même.
  envoi: (id, mid, invite_id, canal) =>
    req("POST", `/api/evenements/${id}/messages/${mid}/envoi`, { invite_id, canal }).catch(() => null),
  apercu: (id, texte, cible) => req("POST", `/api/evenements/${id}/messages/apercu`, { texte, cible }),
  courriels: (id, mid) => req("POST", `/api/evenements/${id}/messages/${mid}/courriels`),
};

// --- Relances (invités sans réponse) ---
export function listerRelances(eventId) {
  return req("GET", `/api/evenements/${eventId}/relances`);
}

// --- Plan de table ---
export function listerTables(eventId) {
  return req("GET", `/api/evenements/${eventId}/tables`);
}
export function creerTable(eventId, p) {
  return req("POST", `/api/evenements/${eventId}/tables`, p);
}
export function modifierTable(eventId, tableId, p) {
  return req("PATCH", `/api/evenements/${eventId}/tables/${tableId}`, p);
}
export function supprimerTable(eventId, tableId) {
  return req("DELETE", `/api/evenements/${eventId}/tables/${tableId}`);
}
export function affecterTable(eventId, inviteId, tableId) {
  return req("POST", `/api/evenements/${eventId}/invites/${inviteId}/table`, { table_id: tableId });
}
// Lot 6·c : « 24 tables de 10 » d'un geste, et le placement par groupe.
export function creerTablesLot(eventId, p) {
  return req("POST", `/api/evenements/${eventId}/tables/lot`, p);
}
export function placerAuto(eventId) {
  return req("POST", `/api/evenements/${eventId}/tables/placer-auto`);
}

// --- Compte (droits RGPD / loi 25) ---
export async function exporterMesDonnees() {
  const headers = {};
  if (_token) headers["Authorization"] = `Bearer ${_token}`;
  const res = await fetch(`${BASE}/api/compte/export`, { headers });
  if (!res.ok) throw new Error("Export impossible");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "convivio-mes-donnees.json";
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}
export function supprimerMonCompte(mot_de_passe) {
  return req("DELETE", "/api/compte", { mot_de_passe });
}
export function changerEmail(email, mot_de_passe) {
  return req("PATCH", "/api/compte/email", { email, mot_de_passe });
}
export function voirCompte() {
  return req("GET", "/api/compte");
}
export function souscrireAbonnement(periode) {
  return req("POST", "/api/abonnement/souscrire", { periode });
}

// --- L'invitation de démonstration (ADR-006 lot 4·c ; backend/demo.py) ---
// Trois LECTURES. La démo n'a aucune route d'écriture : les réponses du
// visiteur restent dans son navigateur (invite/sourceDemo.js).
export function demoPaquet(langue) {
  return reqPublic("GET", `/api/demo?langue=${encodeURIComponent(langue || "")}`);
}
export function demoDecompte(langue, montant) {
  return reqPublic("GET", `/api/demo/decompte?langue=${encodeURIComponent(langue || "")}&montant=${encodeURIComponent(montant)}`);
}
export function demoQrUrl() {
  return `${BASE}/api/demo/qr.png`;
}

// --- Cagnotte ---
export function cagnottePublique(eventId) {
  return req("GET", `/api/cagnotte/${eventId}`);
}
// Le décompte AVANT de payer : ce que le donateur paie, ce que les mariés
// reçoivent. Simple estimation — la valeur qui fait foi est recalculée côté
// serveur à la contribution, par la même fonction. Elles ne peuvent pas diverger.
export function cagnotteDecompte(eventId, montant) {
  return reqPublic("GET", `/api/cagnotte/${eventId}/decompte?montant=${encodeURIComponent(montant)}`);
}

export function cagnotteContribuer(eventId, p) {
  return req("POST", `/api/cagnotte/${eventId}/contribuer`, p);
}
export function cagnotteSuivi(eventId) {
  return req("GET", `/api/evenements/${eventId}/cagnotte`);
}

// Console de contrôle (ADR-006 §2.4) — réservée au rôle admin, le serveur
// décide (404 pour les autres). PAS de cache : une console qui montre une
// connexion vieille de 20 secondes comme la dernière ment à celui qui la lit.
function _qs(params) {
  const p = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => { if (v !== "" && v != null) p.set(k, v); });
  const s = p.toString();
  return s ? `?${s}` : "";
}
export const apiConsole = {
  resume: () => _fetchJson("GET", "/api/console/resume"),
  journal: (params) => _fetchJson("GET", `/api/console/journal${_qs(params)}`),
  comptes: (params) => _fetchJson("GET", `/api/console/comptes${_qs(params)}`),
  changerStatut: (id, statut, motif) =>
    _fetchJson("POST", `/api/console/comptes/${encodeURIComponent(id)}/statut`, { statut, motif }),
  // Cagnottes (lot 2·b)
  cagnottes: (params) => _fetchJson("GET", `/api/console/cagnottes${_qs(params)}`),
  deciderCagnotte: (compteId, decision, motif) =>
    _fetchJson("POST", `/api/console/comptes/${encodeURIComponent(compteId)}/cagnotte`, { decision, motif }),
  noterVersement: (evenementId, v) =>
    _fetchJson("POST", `/api/console/evenements/${encodeURIComponent(evenementId)}/versements`, v),
  bloquerVersements: (evenementId, bloque, motif) =>
    _fetchJson("POST", `/api/console/evenements/${encodeURIComponent(evenementId)}/blocage`, { bloque, motif }),
  // Le pilote mesuré (ADR-010, backend/pilote.py)
  pilote: () => _fetchJson("GET", "/api/console/pilote"),
  chercherPilote: (q) => _fetchJson("GET", `/api/console/pilote/chercher${_qs({ q })}`),
  changerPilote: (evenementId, pilote) =>
    _fetchJson("POST", `/api/console/evenements/${encodeURIComponent(evenementId)}/pilote`, { pilote }),
};
