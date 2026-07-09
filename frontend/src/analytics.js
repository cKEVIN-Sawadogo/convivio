// N2 — Instrumentation produit (Phase 0 de l'ADR-003).
//
// Événements métier envoyés à Umami (auto-hébergé, sans cookie, sans PII).
// Le script Umami est injecté par main.jsx seulement s'il est configuré au
// build : ici on ne fait qu'appeler window.umami s'il existe. Jamais bloquant.
//
// Funnel d'activation (objectif < 15 min, mesuré par l'horodatage Umami) :
//   evenement_cree → invites_importes → premier_envoi_invitation
// Usage galerie : photo_deposee (+ pages vues /galerie/:id natives Umami)
// Usage jour J  : pointage_arrivee (mode en_ligne / hors_ligne)

export function track(evenement, donnees) {
  try {
    window.umami?.track(evenement, donnees);
  } catch {
    /* l'analytics ne doit jamais casser l'app */
  }
}
