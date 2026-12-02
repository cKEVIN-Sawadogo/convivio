// POURQUOI LA CAMÉRA NE DÉMARRE PAS — en mots de l'accueil (2026-12-02).
//
// Défaut trouvé à l'essai de bout en bout en production : caméra refusée,
// l'écran du scanner affichait le message BRUT du navigateur, en anglais
// (« Permission denied »), au milieu d'une interface française, sans dire
// quoi faire. L'agent d'accueil, à 19 h dans un hall bondé, n'a pas à
// traduire une exception.
//
// On classe l'erreur par son NOM (DOMException de getUserMedia) d'abord,
// puis par son message (html5-qrcode renvoie parfois une simple chaîne). La
// classification est pure : testée sans navigateur (tests/camera.test.mjs).

/** @returns {"refusee"|"absente"|"occupee"|"autre"} */
export function raisonCamera(err) {
  const nom = (err && typeof err === "object" && err.name) || "";
  const texte = `${nom} ${err && typeof err === "object" ? err.message || "" : String(err ?? "")}`;
  if (/NotAllowed|PermissionDenied|Permission denied|SecurityError/i.test(texte)) return "refusee";
  if (/NotFound|DevicesNotFound|Requested device not found|Overconstrained|no camera/i.test(texte)) return "absente";
  if (/NotReadable|TrackStart|Could not start|in use|AbortError/i.test(texte)) return "occupee";
  return "autre";
}

/** La clé du message pour l'écran : jamais le texte brut du navigateur. */
export const messageCamera = (err) => `jj.camera.${raisonCamera(err)}`;
