// LA LISTE DES INVITÉS — logique pure (ADR-006, lot 6·b), testée dans
// tests/organisateur.test.mjs. Le composant ListeInvites.jsx ne fait que
// l'afficher.

export const FILTRES = ["tous", "acceptees", "sans_reponse", "declinees", "sans_contact"];

const aContact = (i) => !!(i.telephone || "").trim();

const PREDICATS = {
  tous: () => true,
  acceptees: (i) => i.rsvp_reponse === "present",
  declinees: (i) => i.rsvp_reponse === "absent",
  sans_reponse: (i) => i.rsvp_reponse !== "present" && i.rsvp_reponse !== "absent",
  // Comme sur le tableau de bord (backend/tableau_bord.py) : celui qui a
  // décliné n'a plus besoin d'être joint.
  sans_contact: (i) => !aContact(i) && i.rsvp_reponse !== "absent",
};

export function compter(invites) {
  const n = {};
  for (const f of FILTRES) n[f] = invites.filter(PREDICATS[f]).length;
  return n;
}

// « Ouédraogo » se trouve en tapant « ouedraogo » : on cherche sans accents
// ni majuscules, sur le prénom, le nom, le code et le groupe.
const plat = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function filtrer(invites, filtre = "tous", recherche = "") {
  const p = PREDICATS[filtre] || PREDICATS.tous;
  const q = plat(recherche).trim();
  return invites.filter((i) => p(i) && (!q || plat(`${i.prenom} ${i.nom} ${i.code} ${i.cote}`).includes(q)));
}

export const nomComplet = (i) => [i.prenom, i.nom].filter(Boolean).join(" ") || i.code;

// Les places : confirmées si l'invité a répondu oui, sinon celles qu'on lui a
// réservées (lui + ses accompagnants autorisés).
export function places(i) {
  if (i.rsvp_reponse === "present") return 1 + (i.rsvp_nb || 0);
  if (i.rsvp_reponse === "absent") return 0;
  return 1 + (i.accompagnants_max || 0);
}

// L'état de la carte, pour la colonne « Carte ».
//
// Défaut vu à l'écran le 2026-11-09 : un invité qui avait RÉPONDU en ligne
// avant le suivi des ouvertures (lot 6·b) s'affichait « pas encore ouverte »
// à côté de « Vient ». Qui a répondu lui-même a forcément ouvert sa carte.
export function etatCarte(i) {
  if (i.ouverte_nb > 0) return { cle: "ouverte", n: i.ouverte_nb, le: i.ouverte_le };
  if (i.rsvp_reponse && i.reponse_par !== "organisateur") return { cle: "repondu" };
  if (i.envoyee_par === "papier") return { cle: "papier", le: i.envoyee_le };
  if (i.envoyee_par) return { cle: "envoyee", le: i.envoyee_le };
  return { cle: "pas_envoyee" };
}

export const peutRelancer = (i) => PREDICATS.sans_reponse(i) && aContact(i);

export function groupes(invites) {
  return [...new Set(invites.map((i) => (i.cote || "").trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
}

// Une couleur stable par groupe (les quatre teintes de la maquette), pour
// qu'un même groupe garde sa couleur d'une page à l'autre.
export const TEINTES_GROUPES = [
  { fond: "#f3ecdf", texte: "#5e430c" },
  { fond: "#fbeee6", texte: "#8a3b2a" },
  { fond: "#e9f0f8", texte: "#1d3a5c" },
  { fond: "#e5efe8", texte: "#1f4a32" },
];
export function teinteGroupe(nom) {
  let h = 0;
  for (const c of String(nom)) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return TEINTES_GROUPES[h % TEINTES_GROUPES.length];
}

const chiffres = (tel) => String(tel || "").replace(/[^0-9]/g, "");

export function lienWhatsApp(tel, message) {
  const n = chiffres(tel);
  return `https://wa.me/${n}?text=${encodeURIComponent(message)}`;
}

// « ?&body= » : iOS lit « &body », Android « ?body » ; cette forme passe sur les deux.
export function lienSms(tel, message) {
  const n = String(tel || "").replace(/[^0-9+]/g, "");
  return `sms:${n}?&body=${encodeURIComponent(message)}`;
}
