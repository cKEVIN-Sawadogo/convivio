// LE REGISTRE DES PROMESSES DE LA VITRINE (ADR-006 §8).
//
// Décision de Christian (2026-11-09) : la refonte code TOUTES les fonctions
// que la vitrine montre. La vitrine peut donc décrire le produit complet —
// à une condition, qui protège nos clients et nous-mêmes (une publicité qui
// promet ce que le produit ne fait pas est trompeuse, au Canada comme en
// Europe) : LA BASCULE (lot 9) N'A LIEU QUE QUAND CHAQUE PROMESSE EST LIVRÉE.
//
// Chaque phrase de la vitrine qui décrit une fonction porte une clé de ce
// registre. `statut` : « livree » (le code existe, une preuve le montre) ou
// « a_construire » (avec le lot qui la livrera). Le test
// tests/vitrine.test.mjs vérifie que chaque promesse livrée cite sa preuve,
// et liste celles qui restent : c'est la liste de contrôle de la bascule.
//
// ADR-010 (2026-11-19) : le studio et le moteur de rendu sont retirés. La
// carte au nom de chaque invité et les cartes multilingues étaient des IMAGES
// produites par ce moteur ; elles redeviennent « à construire » jusqu'à la
// page invité du lot 3 (formule d'accueil au prénom, langues de la carte).
// Le carton d'honneur imprimait cette image : sans elle, il ne peut plus rien
// produire, il n'est donc plus annoncé (sa suite est à décider).
export const PROMESSES = {
  carte_au_nom: { statut: "a_construire", lot: "ADR-010 lot 3" },
  cartes_multilingues: { statut: "a_construire", lot: "ADR-010 lot 3" },
  reponses_menus_allergies: { statut: "livree", preuve: "questions_rsvp (app.py)" },
  plan_de_table: { statut: "livree", preuve: "frontend/src/orga/fete/PlanDeTable.jsx, backend/plan_table.py" },
  carton_honneur: { statut: "a_construire", lot: "à décider (ADR-010)" },
  scan_qr_signe: { statut: "livree", preuve: "backend/qr_signing.py" },
  scan_hors_ligne: { statut: "livree", preuve: "frontend/src/scan/useScanneur.js (file hors ligne)" },
  import_liste: { statut: "livree", preuve: "backend/imports.py" },
  mur_souvenirs: { statut: "livree", preuve: "backend/mur_souvenirs.py" },
  photographe_livre: { statut: "livree", preuve: "backend/livraison_pro.py" },
  rappel_un_an: { statut: "livree", preuve: "backend/relance_j365.py" },
  cagnotte: { statut: "livree", preuve: "backend/dons.py, app.py /api/cagnotte" },
  partage_whatsapp: { statut: "livree", preuve: "app.py /relances (liens wa.me)" },
  apercu_carte_en_direct: { statut: "livree", preuve: "frontend/src/public/Accueil.jsx (essai)" },
  invitation_demo: { statut: "livree", preuve: "frontend/src/invite/Demo.jsx, backend/demo.py" },

  // « Essai avec le moteur réel » et « modèles à vos prénoms » supposaient le
  // moteur : la page invité et ses ambiances (lot 3) les remplacent.
  essai_moteur_reel: { statut: "a_construire", lot: "ADR-010 lot 3" },
  modeles_a_vos_prenoms: { statut: "a_construire", lot: "ADR-010 lot 3" },
  envoi_courriel: { statut: "a_construire", lot: "6" },
  envoi_sms: { statut: "a_construire", lot: "6" },
  envoi_papier_poste: { statut: "a_construire", lot: "6" },
  relances_automatiques: { statut: "a_construire", lot: "6" },
  programme_par_invite: { statut: "a_construire", lot: "6" },
  plusieurs_ceremonies: { statut: "a_construire", lot: "6" },
  mode_surprise: { statut: "a_construire", lot: "6" },
  parrains_invitent: { statut: "a_construire", lot: "6" },
  hebergement_covoiturage: { statut: "a_construire", lot: "6" },
  roles_equipe: { statut: "a_construire", lot: "7" },
  invites_de_marque: { statut: "a_construire", lot: "7" },
  table_au_scan: { statut: "a_construire", lot: "7" },
  direct_a_distance: { statut: "a_construire", lot: "7" },
  facture_entreprise: { statut: "a_construire", lot: "5" },
  artisans_annuaire: { statut: "a_construire", lot: "8" },
  artisans_avis_verifies: { statut: "a_construire", lot: "8" },
};

export function promessesRestantes() {
  return Object.entries(PROMESSES)
    .filter(([, p]) => p.statut !== "livree")
    .map(([cle, p]) => ({ cle, lot: p.lot }));
}
