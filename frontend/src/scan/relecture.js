// UN QR QUI RESTE DEVANT LA CAMÉRA EST UNE SEULE PRÉSENTATION (2026-12-03).
//
// Symptôme : QR lu, « Combien de personnes ? », l'agent touche « 2 » :
// « Bienvenue » s'affichait puis devenait aussitôt « Déjà entré ou entrée »
// (en orange) si l'invité tenait encore son téléphone devant la caméra. À la
// porte, l'agent aurait cru à un doublon. Vu en filmant la vidéo de
// présentation, avec une caméra simulée qui filmait le vrai QR.
// Cause : la caméra lit 24 images par seconde et appelait `traiter` à chaque
// lecture ; le seul garde était un anti-rebond de 1,2 s compté depuis la
// PREMIÈRE lecture. L'agent ayant mis plus d'1,2 s à choisir « 2 », la
// lecture suivante du même QR repartait au serveur, qui répondait « déjà ».
//
// Règle : le même texte de QR est ignoré tant qu'il reste dans le champ, et
// jusqu'à DELAI_RELECTURE après sa dernière apparition. Chaque lecture
// ignorée prolonge l'attente ; un AUTRE QR passe aussitôt.
export const DELAI_RELECTURE = 2500;

/** Le rappel à donner à la caméra : filtre les relectures, puis appelle `traiter`. */
export function lecteurCamera(traiter, horloge = () => Date.now()) {
  let dernier = null;
  return (txt) => {
    const maintenant = horloge();
    const relecture = dernier && dernier.txt === txt && maintenant - dernier.t < DELAI_RELECTURE;
    dernier = { txt, t: maintenant };
    if (!relecture) traiter(txt);
  };
}
