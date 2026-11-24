// LE TÉLÉPHONE DE L'ORGANISATEUR ET LES NOTIFICATIONS (ADR-011, 2026-11-24).
//
// Ce qui se décide ici, sans React (tests/notifications.test.mjs) : ce que
// ce navigateur sait faire, et dans quel état on est. Le service worker
// (public/sw.js) affiche les notifications ; le serveur (notifications.py)
// les envoie.
//
// L'iPhone : Safari ne reçoit de notifications QUE si Convivio a été ajouté
// à l'écran d'accueil (iOS 16.4 et plus) et ouvert depuis l'icône. Avant, il
// n'a même pas l'API : on ne dit pas « impossible », on montre comment faire.

/** Ce que ce navigateur permet. `nav`/`fen` : injectables pour les tests. */
export function capacites(nav = globalThis.navigator, fen = globalThis.window) {
  const ua = String(nav?.userAgent || "");
  // iPadOS se présente comme un Mac : on le reconnaît à l'écran tactile.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav?.maxTouchPoints || 0) > 1);
  const installe = Boolean(fen?.matchMedia?.("(display-mode: standalone)")?.matches || nav?.standalone);
  const api = Boolean(nav && "serviceWorker" in nav && fen && "PushManager" in fen && "Notification" in fen);
  return { ios, installe, api };
}

/** L'état à montrer : indisponible | ios-a-installer | non-supporte | refuse | inactif | actif. */
export function etat({ serveurActif, ios, installe, api, permission, abonne }) {
  if (!serveurActif) return "indisponible";
  if (ios && !installe) return "ios-a-installer";
  if (!api) return "non-supporte";
  if (permission === "denied") return "refuse";
  return abonne && permission === "granted" ? "actif" : "inactif";
}

/** La clé publique du serveur (base64url) → octets, pour pushManager.subscribe. */
export function cleEnOctets(b64url) {
  const b64 = String(b64url).replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (String(b64url).length % 4)) % 4);
  const brut = atob(b64);
  return Uint8Array.from(brut, (c) => c.charCodeAt(0));
}

/** True si l'abonnement existant a été fait avec CETTE clé (sinon, la clé du
 *  serveur a changé : il faut se réabonner, l'ancien ne recevra plus rien). */
export function memeCle(abonnement, octets) {
  const k = abonnement?.options?.applicationServerKey;
  if (!k) return true;
  const a = new Uint8Array(k);
  return a.length === octets.length && a.every((x, i) => x === octets[i]);
}
