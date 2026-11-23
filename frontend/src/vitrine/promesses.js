// LE REGISTRE DES PROMESSES DE LA VITRINE (ADR-006 §8, refait au lot V1 du
// 2026-11-23 — docs/PROMESSES_VITRINE.md).
//
// La règle (décision de Christian, 2026-11-09) : la vitrine peut décrire le
// produit complet, mais LA BASCULE (le rideau levé) N'A LIEU QUE QUAND CHAQUE
// PROMESSE EST LIVRÉE — une publicité qui promet ce que le produit ne fait
// pas est trompeuse, au Canada comme en Europe.
//
// Pourquoi refait : l'ancien registre pointait sur `vitrine/textes.js`, que
// plus aucune page n'affiche (les pages lisent `textes/*.js`), et il était
// figé au 2026-11-09 — il disait « à construire » des fonctions livrées
// depuis, et ignorait une quinzaine de phrases (sondages, covoiturage,
// traduction, vidéos…).
//
// Chaque promesse porte `cherche` : l'expression qui la reconnaît dans les
// textes FRANÇAIS des pages publiques. tests/vitrine.test.mjs vérifie que :
//   · une promesse livrée cite une preuve qui existe ;
//   · une promesse à construire dit quel lot la livre ;
//   · chaque promesse est encore annoncée (sinon on la retire d'ici) ;
// et il LISTE les phrases qui annoncent une fonction pas encore livrée : la
// liste de contrôle de la bascule, qui doit être vide avant de lever le rideau.
//
// RETIRÉES de la vitrine (décision de Christian, 2026-11-23, lot V2) : les
// sondages, les vidéos des absents (coût de stockage ; à revoir en option
// Prestige), les parrains qui invitent leurs proches, les avis d'artisans
// (rien à noter tant que l'annuaire n'a pas servi à de vraies fêtes).
// tests/vitrine.test.mjs empêche qu'elles reviennent sans repasser ici.
export const PROMESSES = {
  // --- Livrées -----------------------------------------------------------
  reponses_menus_allergies: { statut: "livree", preuve: "backend/reponse_invite.py", cherche: /allergie/i },
  plan_de_table: { statut: "livree", preuve: "backend/plan_table.py", cherche: /plan de (table|salle)/i },
  scan_qr_signe: { statut: "livree", preuve: "backend/qr_signing.py", cherche: /QR code signé|impossible à copier|impossibles? à transférer/i },
  scan_hors_ligne: { statut: "livree", preuve: "frontend/src/scan/porte.js", cherche: /réseau (de la salle )?tombe|sans réseau/i },
  table_au_scan: { statut: "livree", preuve: "backend/porte_base.py", cherche: /trouve sa table|où s'asseoir|le nom, la table|nom et la table/i },
  invites_de_marque: { statut: "livree", preuve: "backend/migrations/versions/0060_invite_de_marque.py", cherche: /invités de marque|Signalés au scan/i },
  plusieurs_portes: { statut: "livree", preuve: "backend/porte_base.py", cherche: /Plusieurs portes/i },
  import_liste: { statut: "livree", preuve: "backend/imports.py", cherche: /Excel|Importez votre liste/i },
  envoi_courriel: { statut: "livree", preuve: "backend/envoi_courriel.py", cherche: /par courriel/i },
  // Le SMS et WhatsApp partent du téléphone de l'organisateur, d'un toucher
  // (choix délibéré, messages_fete.py) : la vitrine ne dit plus qu'ils
  // partent seuls (lot V1).
  envoi_sms: { statut: "livree", preuve: "backend/messages_fete.py", cherche: /SMS/ },
  partage_whatsapp: { statut: "livree", preuve: "backend/messages_fete.py", cherche: /WhatsApp/ },
  relances_automatiques: { statut: "livree", preuve: "backend/rappels_auto.py", cherche: /relances (par courriel )?partent seules/i },
  rappel_une_heure: { statut: "livree", preuve: "backend/rappels_auto.py", cherche: /une heure avant chaque étape/i },
  programme_par_invite: { statut: "livree", preuve: "backend/moments.py", cherche: /que ses moments|qui est convié à quoi/i },
  plusieurs_ceremonies: { statut: "livree", preuve: "backend/moments.py", cherche: /plusieurs cérémonies|toutes vos cérémonies/i },
  carte_au_nom: { statut: "livree", preuve: "frontend/src/invite/Invitation.jsx", cherche: /à son nom|au nom de chaque invité/i },
  cartes_multilingues: { statut: "livree", preuve: "backend/card_i18n.py", cherche: /deux langues|plusieurs langues|toutes les langues|six langues/i },
  mur_souvenirs: { statut: "livree", preuve: "backend/mur_souvenirs.py", cherche: /mur de souvenirs/i },
  photographe_livre: { statut: "livree", preuve: "backend/livraison_pro.py", cherche: /photographe y livre/i },
  rappel_un_an: { statut: "livree", preuve: "backend/relance_j365.py", cherche: /un an après/i },
  cagnotte: { statut: "livree", preuve: "backend/dons.py", cherche: /cagnotte/i },
  mur_de_salle: { statut: "livree", preuve: "frontend/src/orga/MurSalle.jsx", cherche: /mur (affiché )?(dans|sur l'écran de) la salle/i },
  liste_traiteur: { statut: "livree", preuve: "backend/tableau_bord.py", cherche: /traiteur reçoit|liste au traiteur|pour le traiteur/i },
  salons: { statut: "livree", preuve: "backend/salons.py", cherche: /salons/i },
  moderation: { statut: "livree", preuve: "backend/moderation_provider.py", cherche: /validées avant de paraître/i },
  album_complet: { statut: "livree", preuve: "backend/app.py (souvenirs.zip)", cherche: /album complet/i },
  export_presences: { statut: "livree", preuve: "backend/registre_admission.py", cherche: /à exporter vers/i },
  vos_donnees: { statut: "livree", preuve: "backend/purge_rgpd.py", cherche: /tout télécharger ou de tout effacer/i },
  invitation_demo: { statut: "livree", preuve: "backend/demo.py", cherche: /invitation de démonstration/i },
  artisans_annuaire: { statut: "livree", preuve: "backend/artisans.py", cherche: /annuaire/i },
  dot_ordre_passage: { statut: "livree", preuve: "backend/ordre_passage.py", cherche: /ordre de passage/i },
  mode_surprise: { statut: "livree", preuve: "backend/surprise.py", cherche: /ne voit rien passer|Surprise ou pas/i },
  hebergement_covoiturage: { statut: "livree", preuve: "backend/hebergement.py", cherche: /covoiturage|hébergement/i },
  // Les rôles fins (hôtesses, partenaires) ne sont plus promis : le
  // co-organisateur et l'équipe d'accueil (PIN) le sont (lot V2).
  roles_equipe: { statut: "livree", preuve: "backend/coorganisation.py", cherche: /co-organisateurs/i },
  // Aucune taxe : vendeur non inscrit à la TPS et à la TVQ (2026-11-23).
  facture_entreprise: { statut: "livree", preuve: "backend/facture.py", cherche: /une facture|raison sociale|votre fondation/i },

  // --- À construire (docs/PROMESSES_VITRINE.md §2) ------------------------


  direct_a_distance: { statut: "a_construire", lot: "V3", cherche: /direct vidéo|un direct|le direct|cérémonie en direct|suivre à distance/i },
  traduction_messages: { statut: "a_construire", lot: "V3", cherche: /se traduisent/i },
  envoi_papier_poste: { statut: "a_construire", lot: "V3", cherche: /imprimées et postées|impression livrée/i },
  // Un service, pas du code : à confirmer par Christian.
  accompagnement_personnel: { statut: "a_construire", lot: "décision de Christian (service humain)", cherche: /accompagnement/i },
};

export function promessesRestantes() {
  return Object.entries(PROMESSES)
    .filter(([, p]) => p.statut !== "livree")
    .map(([cle, p]) => ({ cle, lot: p.lot }));
}
