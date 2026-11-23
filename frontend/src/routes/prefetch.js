// Source unique de vérité du routage paresseux (code-splitting) + préchargement.
//
// Pourquoi ce module ?
//  - Maintenabilité : ajouter une page = une ligne dans `importeurs` + une ligne
//    dans `ROUTES` (pour le préchargement au survol). Rien d'autre à toucher.
//  - Performance : deux stratégies complémentaires rendent la navigation instantanée.
//      1) Warm-up à l'inactivité : tous les chunks se chargent en tâche de fond.
//      2) Préchargement au survol/focus d'un lien : filet de sécurité si l'utilisateur
//         clique avant la fin du warm-up, ou si on ajoute beaucoup d'écrans plus tard.
//
// Les imports dynamiques sont mis en cache par le navigateur : une fois un chunk
// préchargé, React.lazy le résout instantanément (aucun aller-retour réseau).

// 1) La table des modules de page. UNE entrée par écran.
export const importeurs = {
  // Refonte (ADR-007).
  Connexion: () => import("../public/Connexion"),
  ConnexionLien: () => import("../public/ConnexionLien"),
  ForgotPassword: () => import("../public/MotDePasse").then((m) => ({ default: m.MotDePasseOublie })),
  ResetPassword: () => import("../public/MotDePasse").then((m) => ({ default: m.Reinitialiser })),
  // La création en quatre étapes (lot 6·e) remplace pages/EventCreate.jsx.
  // La création de la refonte (ADR-007 phase 3).
  Creation: () => import("../orga/creation/Creation"),
  // L'espace de l'invité de la refonte (ADR-007 phase 4).
  EspaceInvite: () => import("../invite/EspaceInvite"),
  // L'espace de la fête de la refonte (ADR-007 phase 5).
  FeteRefonte: () => import("../orga/fete/EspaceFete"),
  // Le jour J de la refonte (ADR-007 phase 6).
  Rejoindre: () => import("../jourj/Rejoindre"),
  ScanOrganisateur: () => import("../jourj/ScanOrganisateur"),
  MurSalle: () => import("../orga/MurSalle"),
  // Rejoindre une fête en co-organisateur (lot V2 de la vitrine).
  RejoindreFete: () => import("../orga/RejoindreFete"),
  // Les artisans de la refonte (ADR-007 phase 9).
  ArtisansPublic: () => import("../public/artisans/Artisans"),
  EspaceArtisan: () => import("../artisan/Espace"),
  // Le back-office de la refonte (ADR-007 phase 10).
  AdminRefonte: () => import("../admin/Artisans"),
  AdminSignalements: () => import("../admin/Signalements"),
  AdminSupport: () => import("../admin/Support"),
  AdminJournal: () => import("../admin/Journal"),
  // L'espace de la fête (ADR-006, lot 6·a) remplace pages/EventDetail.jsx.
  PaiementRetour: () => import("../public/Passages").then((m) => ({ default: m.PaiementRetour })),
  EventPublic: () => import("../public/EntreeFete"),
  // Le compte de la refonte (ADR-007 phase 5).
  Compte: () => import("../orga/Compte"),
  // L'accueil de la refonte (ADR-007, phase 2). L'ancien vitrine/Accueil.jsx
  // ne sert plus et partira avec le nettoyage de fin de phase.
  Accueil: () => import("../public/Accueil"),
  MesFetes: () => import("../orga/MesFetes"),
  UniversGala: () => import("../public/univers/Gala"),
  UniversBapteme: () => import("../public/univers/Bapteme"),
  UniversAnniversaire: () => import("../public/univers/Anniversaire"),
  UniversMariage: () => import("../public/univers/Mariage"),
  AutresFetes: () => import("../public/AutresFetes"),
  Legal: () => import("../public/Legal"),
  Aide: () => import("../public/Aide"),
  LeFil: () => import("../public/LeFil"),
  CommentCaMarche: () => import("../public/CommentCaMarche"),
  Tarifs: () => import("../public/Tarifs"),
  // L'invitation de démonstration (lot 4·c) : la vraie page invité, en mémoire.
  // La démonstration de la refonte : les vraies pages de l'invité (phase 4).
  Demo: () => import("../invite/Demo"),
  ScannerAcces: () => import("../jourj/AccesPin"),
  Livraison: () => import("../public/Passages").then((m) => ({ default: m.Livraison })),
  ATonTour: () => import("../public/Passages").then((m) => ({ default: m.ATonTour })),
};

// 1 bis) Les pages qu'on NE précharge PAS à l'inactivité.
//
// Le préchargement à l'inactivité tourne pour TOUT visiteur, y compris
// l'invité qui ouvre son RSVP. Ces pages restent préchargées au SURVOL d'un
// lien, c'est-à-dire seulement chez qui s'apprête à les ouvrir. (Le studio
// plein écran et fabric y figuraient jusqu'à l'ADR-010.)
export const importeursALaDemande = {
  // La console d'administration (ADR-006 §2.4) : un seul compte s'en sert,
  // personne d'autre n'a à télécharger son code.
  Console: () => import("../console/Console"),
};

// 2) Association chemin → page, pour le préchargement au survol d'un lien.
//    L'ordre compte : on prend la première expression qui correspond.
const ROUTES = [
  [/^\/connexion\/lien/, "ConnexionLien"],
  [/^\/connexion/, "Connexion"],
  [/^\/inscription/, "Connexion"],
  [/^\/mot-de-passe-oublie/, "ForgotPassword"],
  [/^\/reinitialiser/, "ResetPassword"],
  [/^\/paiement\/retour/, "PaiementRetour"],
  [/^\/i\//, "EspaceInvite"],
  [/^\/f\/[^/]+\/scan/, "ScanOrganisateur"],
  [/^\/f\/[^/]+\/mur/, "MurSalle"],
  [/^\/f\//, "FeteRefonte"],
  [/^\/cle\//, "Rejoindre"],
  [/^\/rejoindre\//, "RejoindreFete"],
  [/^\/(artisans|devenir-artisan)/, "ArtisansPublic"],
  [/^\/artisan\//, "EspaceArtisan"],
  [/^\/admin\//, "AdminRefonte"],
  [/^\/e\//, "EventPublic"],
  [/^\/demo/, "Demo"],
  [/^\/scan\//, "ScannerAcces"],
  [/^\/creer\//, "Creation"],
  [/^\/compte/, "Compte"],
  [/^\/console/, "Console"],
  [/^\/$/, "Accueil"],
  [/^\/mes-fetes/, "MesFetes"],
  [/^\/fetes\/gala/, "UniversGala"],
  [/^\/fetes\/bapteme/, "UniversBapteme"],
  [/^\/fetes\/anniversaire/, "UniversAnniversaire"],
  [/^\/fetes\/mariage/, "UniversMariage"],
  [/^\/fetes\/autres/, "AutresFetes"],
  [/^\/confidentialite/, "Legal"],
  [/^\/aide/, "Aide"],
  [/^\/le-fil/, "LeFil"],
  [/^\/comment-ca-marche/, "CommentCaMarche"],
  [/^\/tarifs/, "Tarifs"],
];

const _dejaCharges = new Set();

function _precharger(cle) {
  const importer = importeurs[cle] || importeursALaDemande[cle];
  if (!cle || _dejaCharges.has(cle) || !importer) return;
  _dejaCharges.add(cle);
  importer().catch(() => _dejaCharges.delete(cle)); // réessai possible si échec réseau
}

/** Précharge TOUS les chunks de route dès que le thread principal est libre. */
const PUBLIQUES_A_PRECHARGER = ["Accueil", "UniversMariage", "UniversBapteme", "UniversAnniversaire", "UniversGala",
  "AutresFetes", "CommentCaMarche", "Tarifs", "LeFil", "Aide", "Demo", "Connexion"];

export function prechargerToutesLesRoutes() {
  // Vitesse (2026-11-23, outils/mesure-vitesse.mjs) : ce préchargement de
  // TOUS les écrans (le scanner et ses 368 Ko compris) partait pendant le
  // chargement de la première page, et lui disputait la 4G lente. On attend
  // que la page soit ENTIÈREMENT chargée, et on s'abstient sur une connexion
  // lente ou en mode « économie de données » : le préchargement au survol et
  // au focus (plus bas) reste là pour le lien qu'on va réellement suivre.
  const c = navigator.connection;
  if (c && (c.saveData || /(^|-)2g$|^3g$/.test(c.effectiveType || ""))) return;
  // Seulement les pages PUBLIQUES : un visiteur de la vitrine ne va pas à
  // la console ni au scanner ; leurs morceaux se chargent au survol, ou à
  // l'arrivée (même jour : ~50 écrans occupaient le réseau).
  const lancer = () => PUBLIQUES_A_PRECHARGER.forEach(_precharger);
  const auRepos = () => ("requestIdleCallback" in window ? window.requestIdleCallback(lancer, { timeout: 4000 }) : setTimeout(lancer, 1500));
  if (document.readyState === "complete") auRepos();
  else window.addEventListener("load", auRepos, { once: true });
}

/** Précharge le chunk correspondant à un chemin (ex. au survol d'un lien). */
export function prechargerChemin(chemin) {
  if (!chemin) return;
  const found = ROUTES.find(([re]) => re.test(chemin));
  if (found) _precharger(found[1]);
}

/**
 * Installe UN seul écouteur délégué (survol + focus clavier) sur le document :
 * dès qu'on survole un lien interne, son chunk est préchargé. Retourne une
 * fonction de désinstallation.
 */
export function installerPrefetchAuSurvol() {
  const surEvenement = (e) => {
    const lien = e.target?.closest?.("a[href]");
    if (!lien) return;
    try {
      const url = new URL(lien.href, window.location.origin);
      if (url.origin === window.location.origin) prechargerChemin(url.pathname);
    } catch { /* href non analysable : on ignore */ }
  };
  document.addEventListener("pointerover", surEvenement, { passive: true });
  document.addEventListener("focusin", surEvenement, { passive: true });
  return () => {
    document.removeEventListener("pointerover", surEvenement);
    document.removeEventListener("focusin", surEvenement);
  };
}
