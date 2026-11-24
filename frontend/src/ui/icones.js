// LES ICÔNES DE LA REFONTE (REFONTE.md §4) : traits fins, 24×24, sans
// remplissage. Les tracés sont repris tels quels des maquettes ; ce fichier
// en est la seule copie (ui/Icone.jsx les dessine).
//
// Chaque icône est une liste d'éléments [balise, attributs]. On garde des
// données plutôt que du JSX pour que les tests puissent les lire sans
// compilation.
//
// Les maquettes contenaient des variantes presque identiques : deux maisons,
// trois cartes bancaires, deux cadenas, deux yeux, deux étoiles, trois QR. On
// n'en garde qu'une de chaque, et l'écart (un demi-pixel) est sans effet à
// l'œil.
const p = (d) => ["path", { d }];
const c = (cx, cy, r) => ["circle", { cx, cy, r }];
const r = (x, y, width, height, rx) => ["rect", rx == null ? { x, y, width, height } : { x, y, width, height, rx }];

export const ICONES = {
  valider: [p("M5 12.5l4.5 4.5L19 7.5")],
  suivant: [p("M9 5l7 7-7 7")],
  precedent: [p("M15 5l-7 7 7 7")],
  "chevron-bas": [p("M6 9l6 6 6-6")],
  fermer: [p("M7 7l10 10M17 7L7 17")],
  ajouter: [p("M12 5v14M5 12h14")],
  menu: [p("M4 7h16M4 12h16M4 17h16")],
  options: [c(5, 12, 1.3), c(12, 12, 1.3), c(19, 12, 1.3)],
  chercher: [c(11, 11, 6.5), p("M20 20l-4.2-4.2")],

  maison: [p("M4 11l8-7 8 7v9h-5v-6h-6v6H4z")],
  photo: [r(4, 5, 16, 14, 2), c(9, 10, 1.6), p("M20 16l-5-5-8 8")],
  appareil: [p("M4 7h3l2-3h6l2 3h3v12H4z"), c(12, 13, 3.5)],
  discussion: [p("M4 5h16v11H10l-5 4v-4H4z"), p("M8 10h8M8 13h5")],
  commentaire: [p("M5 5h14v10H9l-4 4z")],
  invites: [c(9, 8, 3.5), p("M2.5 19c1.2-3.4 3.6-5 6.5-5s5.3 1.6 6.5 5"), p("M15.5 4.8a3.5 3.5 0 0 1 0 6.4M17.5 14.3c2 .6 3.3 2.2 4 4.7")],
  groupe: [c(9, 9, 3), c(17, 10, 2.4), p("M3 19c0-3 2.7-5 6-5s6 2 6 5M15 19c0-2 1.3-3.6 3-3.6S21 17 21 19")],
  moi: [c(12, 8, 4), p("M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6")],

  agenda: [p("M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z")],
  horloge: [c(12, 12, 8.5), p("M12 7.5V12l3 2")],
  reglages: [c(12, 12, 3), p("M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1")],
  courriel: [r(3, 5, 18, 14, 2), p("M4 7l8 6 8-6")],
  envoyer: [p("M4 12l16-8-6 16-2.5-6.5z")],
  document: [p("M6 3h8l4 4v14H6z"), p("M14 3v4h4M9 13h6M9 17h6")],
  facture: [p("M6 3h9l3 3v15H6z"), p("M9 11h6M9 15h6M9 7h3")],
  carte: [r(5, 3, 14, 18, 2), p("M9 8h6M9 12h6M9 16h3")],
  badge: [r(3, 5, 18, 14, 2), c(9, 12, 2.5), p("M14 10h4M14 14h3")],

  coeur: [p("M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z")],
  etoile: [p("M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z")],
  oeil: [p("M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"), c(12, 12, 2.8)],
  cadenas: [r(5, 11, 14, 9, 2), p("M8 11V8a4 4 0 0 1 8 0v3")],
  bouclier: [p("M12 3l7 3v6c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6z"), p("M9 12l2 2 4-4")],
  cloche: [p("M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20h4")],
  video: [r(3, 6, 13, 12, 2), p("M16 10l5-3v10l-5-3")],
  ecran: [r(3, 4, 18, 12, 1.5), p("M8 20h8M12 16v4")],
  voiture: [p("M5 16V11l2-5h10l2 5v5M5 16h14M5 16v2M19 16v2"), c(8, 13.5, 1), c(16, 13.5, 1)],
  qr: [r(4, 4, 6, 6, 1), r(14, 4, 6, 6, 1), r(4, 14, 6, 6, 1), p("M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2")],
  tables: [c(7, 8, 3), c(17, 8, 3), c(7, 17, 3), c(17, 17, 3)],
  crayon: [p("M4 20h4L19 9l-4-4L4 16z")],
  telecharger: [p("M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14")],
  partager: [p("M12 4v11M7.5 8.5L12 4l4.5 4.5M5 14v5h14v-5")],
  cadeau: [p("M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2-3-6-3-6 0M12 7c2-3 6-3 6 0")],
  lampe: [p("M8 2h8l-1 6H9zM9 8h6v4l-1 10h-4L9 12z")],
  "carte-bancaire": [r(3, 6, 18, 13, 2), p("M3 10h18M16 15h2")],
  trombone: [p("M20 12l-8 8a5 5 0 0 1-7-7l8-8a3.5 3.5 0 0 1 5 5l-8 8a2 2 0 0 1-3-3l7-7")],
  "hors-ligne": [p("M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.7M14.5 10.4A10 10 0 0 1 19 13M2 9.5a15 15 0 0 1 4.5-2.8M11 5.1A15 15 0 0 1 22 9.5"), c(12, 20, 0.8)],
  epingle: [p("M12 21s-6-6.1-6-11a6 6 0 0 1 12 0c0 4.9-6 11-6 11z"), c(12, 10, 2.2)],
  lieu: [p("M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"), c(12, 9.5, 2.5)],
  drapeau: [p("M5 21V4h11l-2 4 2 4H5")],
  // Le menu des messages (ADR-013) : répondre (la flèche qui revient), copier.
  repondre: [p("M10 8L5 13l5 5"), p("M5 13h9a5 5 0 0 1 5 5v1")],
  copier: [r(8, 8, 12, 12, 2), p("M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2")],
  sondage: [p("M5 20V10M12 20V4M19 20v-7")],
  graphique: [p("M4 19V5M4 19h16"), p("M8 15l3-4 3 2 4-6")],
  whatsapp: [p("M4 20l1.4-4A8 8 0 1 1 8 18.6z")],
  telephone: [p("M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z")],
};

// Les icônes que les maquettes dessinent PLEINES (le cœur « j'aime » actif).
export const PLEINES = new Set(["coeur"]);
