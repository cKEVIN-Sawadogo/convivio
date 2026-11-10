// LA CRÉATION EN QUATRE ÉTAPES — logique pure (ADR-006, lot 6·e), testée
// dans tests/organisateur.test.mjs.

export const ETAPES = ["fete", "carte", "invites", "envoi"];

export const TYPES_PRINCIPAUX = ["mariage", "anniversaire", "bapteme", "gala"];
export const TYPES_AUTRES = ["conference", "concert"];

// « Combien d'invités, à peu près ? » : la fourchette devient un nombre (le
// haut de la fourchette), qui sert à conseiller une formule à l'étape 4.
export const FOURCHETTES = [
  { cle: "moins_50", valeur: 50 },
  { cle: "50_200", valeur: 200 },
  { cle: "200_500", valeur: 500 },
  { cle: "plus_500", valeur: 1000 },
];
export function fourchetteDe(n) {
  if (!n) return "";
  return (FOURCHETTES.find((f) => n <= f.valeur) || FOURCHETTES[FOURCHETTES.length - 1]).cle;
}

export function adresseEtape(id, etape) {
  if (!id) return "/evenements/nouveau";
  return `/evenements/${id}/creer/${etape}`;
}

// Ce qu'il manque à l'étape 1 pour continuer. Clés de traduction, ou vide.
export function erreursFete(f, aujourdhui) {
  const e = {};
  if (f.type === "mariage") {
    if (!(f.nom_marie || "").trim()) e.nom_marie = "create.errFirstName";
    if (!(f.nom_mariee || "").trim()) e.nom_mariee = "create.errFirstName";
  } else if (!(f.titre || "").trim()) {
    e.titre = "create.errTitle";
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date_ceremonie || "")) e.date_ceremonie = "create.errDateInvalid";
  else if (aujourdhui && f.date_ceremonie < aujourdhui) e.date_ceremonie = "create.errDateFuture";
  return e;
}

// Où en est la création : la première étape qui reste à faire. Sert au
// tableau de bord (« Reprendre la création ») et au fil des étapes.
export function etapeSuivante(ev, invites) {
  if (!ev) return "fete";
  if (!invites || invites.length === 0) return "invites";
  if (!invites.some((i) => i.envoyee_par)) return "envoi";
  return null;   // les invitations sont parties : la création est finie
}

// LE PRÉ-REMPLISSAGE DEPUIS L'ESSAI DE L'ACCUEIL.
//
// « Garder ma carte » envoie ce que le visiteur a tapé, tel quel : « Awa &
// Kofi », « Samedi 14 juin 2027 ». On en tire ce qu'on peut, sans jamais
// inventer : une date illisible reste vide plutôt que fausse.
const SEPARATEURS = /\s+(?:&|et|and|y|e|·|\+)\s+|\s*&\s*|\s*·\s*/i;

export function prenomsDepuis(texte) {
  const morceaux = String(texte || "").split(SEPARATEURS).map((s) => s.trim()).filter(Boolean);
  return { nom_marie: morceaux[0] || "", nom_mariee: morceaux.slice(1).join(" ") || "" };
}

const plat = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function moisConnus() {
  const table = new Map();
  for (const lg of ["fr", "en", "es", "pt"]) {
    for (let m = 0; m < 12; m++) {
      const d = new Date(Date.UTC(2027, m, 1));
      for (const style of ["long", "short"]) {
        const nom = plat(new Intl.DateTimeFormat(lg, { month: style, timeZone: "UTC" }).format(d)).replace(/\.$/, "");
        if (nom && !/^\d/.test(nom)) table.set(nom, m + 1);
      }
    }
  }
  return table;
}

export function dateDepuis(texte) {
  const t = plat(texte).trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return valide(+m[1], +m[2], +m[3]);
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return valide(+m[3], +m[2], +m[1]);
  // « samedi 14 juin 2027 », « saturday, june 14, 2027 », « 14 de junio de 2027 »
  const annee = t.match(/\b(\d{4})\b/);
  const jour = t.replace(/\b\d{4}\b/, "").match(/\b(\d{1,2})(?:er|st|nd|rd|th|º)?\b/);
  if (!annee || !jour) return "";
  const mois = moisConnus();
  const mot = t.split(/[^a-z]+/).find((w) => mois.has(w));
  return mot ? valide(+annee[1], mois.get(mot), +jour[1]) : "";
}

function valide(a, m, j) {
  const d = new Date(Date.UTC(a, m - 1, j));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== j) return "";
  return d.toISOString().slice(0, 10);
}

export function preRemplissage(params) {
  const type = [...TYPES_PRINCIPAUX, ...TYPES_AUTRES].includes(params.get("fete")) ? params.get("fete") : "mariage";
  const prenoms = params.get("prenoms") || "";
  const base = { type, date_ceremonie: dateDepuis(params.get("date") || "") };
  return type === "mariage" ? { ...base, ...prenomsDepuis(prenoms) } : { ...base, titre: prenoms.trim() };
}

// « Comment elles partent » (étape 4) : un compte honnête, depuis la liste.
export function canauxEnvoi(invites) {
  const n = { message: 0, papier: 0, a_completer: 0 };
  for (const i of invites) {
    if (i.envoyee_par === "papier") n.papier += 1;
    else if ((i.telephone || "").trim()) n.message += 1;
    else n.a_completer += 1;
  }
  return n;
}
