// LES SECTIONS DE L'ESPACE DE LA FÊTE (ADR-006, lot 6·a).
//
// La maquette validée (toile « Convivio — le site », page Organisateur)
// remplace les treize onglets de l'ancienne page par un menu latéral : une
// section par geste de l'organisateur. Ce fichier est la source unique de ce
// menu, de ses adresses (/evenements/:id/<section>) et de ce que « À faire »
// ouvre — pur, sans React, pour qu'un test vérifie qu'aucune des fonctions
// de l'ancienne page ne s'est perdue en route (tests/organisateur.test.mjs).
//
// `panneaux` nomme les composants affichés dans la section, dans l'ordre :
// c'est ce que le test compare aux onglets d'autrefois.

export const SECTIONS = [
  { cle: "tableau", chemin: "", texte: "fete.nav.tableau", panneaux: ["TableauDeBord"] },
  { cle: "invites", chemin: "invites", texte: "fete.nav.invites", panneaux: ["ListeInvites", "CotesPanel"] },
  { cle: "carte", chemin: "carte", texte: "fete.nav.carte", panneaux: ["InvitationsTab"] },
  { cle: "plan", chemin: "plan", texte: "fete.nav.plan", panneaux: ["PlanDeTable"] },
  { cle: "messages", chemin: "messages", texte: "fete.nav.messages", panneaux: ["MessagesFete", "QuestionsRsvp"] },
  { cle: "cagnotte", chemin: "cagnotte", texte: "fete.nav.cagnotte", panneaux: ["CagnotteOrga", "DonsPanel"] },
  { cle: "souvenirs", chemin: "souvenirs", texte: "fete.nav.souvenirs", panneaux: ["GaleriePanel", "BenedictionsPanel", "LivraisonPanel"] },
  { cle: "jourj", chemin: "jour-j", texte: "fete.nav.jourj", panneaux: ["AccesPorte", "TrousseauPanel", "OngletStats"] },
  { cle: "reglages", chemin: "reglages", texte: "fete.nav.reglages", panneaux: ["OngletInfos", "OngletPaiement", "SupprimerFete"] },
];

export function sectionDe(chemin) {
  return SECTIONS.find((s) => s.chemin === (chemin || "")) || null;
}

export function adresse(id, cle) {
  const s = SECTIONS.find((x) => x.cle === cle);
  if (!s) throw new Error(`section inconnue : ${cle}`);
  return s.chemin ? `/evenements/${id}/${s.chemin}` : `/evenements/${id}`;
}

// « À faire » : chaque tâche que calcule le serveur (backend/tableau_bord.py)
// ouvre une section. `infos` est calculée ici, à partir de l'événement : la
// date et le lieu s'impriment sur chaque carte.
export const A_FAIRE = {
  message: "messages",
  infos: "reglages",
  cartes: "carte",
  placer: "plan",
  sans_contact: "invites",
  relancer: "messages",
  porte: "jourj",
};

export function tachesAFaire(ev, resume) {
  const taches = [];
  if (ev && (!ev.date_ceremonie || !ev.lieu_ceremonie)) taches.push({ cle: "infos", n: 0 });
  for (const t of resume?.a_faire || []) if (A_FAIRE[t.cle]) taches.push(t);
  return taches;
}

// Le titre d'une fête, partout le même : le titre choisi, sinon les prénoms.
export function titreFete(ev) {
  return (ev?.titre || [ev?.nom_marie, ev?.nom_mariee].filter(Boolean).join(" & ")).trim();
}
