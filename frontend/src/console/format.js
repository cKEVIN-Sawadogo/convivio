// Mise en forme de la console — fonctions pures, testées seules
// (tests/console-format.test.mjs). Rien ici ne touche au DOM.

// « il y a 3 min », « hier, 14:05 », « 12 oct., 09:30 ».
// `maintenant` est un paramètre pour que les tests ne dépendent pas de l'heure.
export function quandRelatif(iso, maintenant = new Date()) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const secondes = Math.round((maintenant - d) / 1000);
  if (secondes < 45) return "à l'instant";
  const minutes = Math.round(secondes / 60);
  if (minutes < 60) return `il y a ${minutes} min`;
  const heure = d.toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" });
  const jour = (x) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  if (jour(d) === jour(maintenant)) return `aujourd'hui, ${heure}`;
  const hier = new Date(maintenant);
  hier.setDate(hier.getDate() - 1);
  if (jour(d) === jour(hier)) return `hier, ${heure}`;
  const date = d.toLocaleDateString("fr-CA", { day: "numeric", month: "short" });
  return `${date}, ${heure}`;
}

// Deux initiales pour l'avatar : « Awa Traoré » → « AT » ; « awa@x.com » → « AW ».
export function initiales(nom, email) {
  const base = (nom || "").trim();
  if (base) {
    const mots = base.split(/\s+/).filter(Boolean);
    const lettres = mots.length > 1 ? mots[0][0] + mots[mots.length - 1][0] : mots[0].slice(0, 2);
    return lettres.toUpperCase();
  }
  return (email || "?").replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?";
}

// Hauteurs de barres en pourcentage, sur l'échelle COMMUNE aux deux séries :
// comparer connexions et inscriptions sur deux échelles différentes ferait
// paraître égales des quantités qui ne le sont pas.
export function echelleCommune(...series) {
  const max = Math.max(1, ...series.flat().map((p) => p.n || 0));
  return series.map((serie) => serie.map((p) => ({ ...p, pct: Math.round(((p.n || 0) / max) * 100) })));
}

// Ton du badge d'action : la console doit faire SAUTER aux yeux ce qui
// demande une décision, et laisser le reste discret.
const TONS = {
  connexion: "ok",
  inscription: "info",
  connexion_echec: "alerte",
  connexion_refusee: "danger",
  compte_suspendu: "danger",
  compte_banni: "danger",
  compte_reactive: "ok",
};
export function tonAction(action) {
  return TONS[action] || "neutre";
}

export const STATUTS = {
  actif: { libelle: "Actif", ton: "ok" },
  suspendu: { libelle: "Suspendu", ton: "alerte" },
  banni: { libelle: "Banni", ton: "danger" },
};

// Un motif est exigé pour suspendre ou bannir — même règle que le serveur
// (console.py). Le serveur reste juge ; ceci évite un aller-retour inutile.
export function motifValable(statut, motif) {
  if (statut === "actif") return true;
  const m = (motif || "").trim();
  return m.length >= 5 && m.length <= 500;
}

// --- Cagnottes (lot 2·b) -------------------------------------------------------

// « 1 234,50 $ CA » — le format du lecteur (fr-CA), la devise de la fête.
export function montant(n, devise = "CAD") {
  const v = Number(n) || 0;
  try {
    return new Intl.NumberFormat("fr-CA", { style: "currency", currency: devise }).format(v);
  } catch {
    return `${v.toFixed(2)} ${devise}`;
  }
}

export const ETATS_CAGNOTTE = {
  en_attente: { libelle: "À approuver", ton: "alerte" },
  bloquee: { libelle: "Versements bloqués", ton: "danger" },
  ouverte: { libelle: "Ouverte", ton: "ok" },
  fermee: { libelle: "Fermée", ton: "neutre" },
};

// Les signaux calculés par le serveur (console.py, _signaux), en clair.
export const SIGNAUX = {
  compte_recent: "Compte de moins de 7 jours",
  compte_non_actif: "Compte suspendu ou banni",
  donateur_dominant: "Un seul donateur pèse plus de la moitié",
};

export const MOYENS = { interac: "Interac", virement: "Virement bancaire", autre: "Autre" };

// Mêmes règles que le serveur (console.noter_versement) : il reste juge, ceci
// évite seulement d'envoyer une saisie que l'on sait refusée.
export function versementValable({ montant: m, reference, note }, reste) {
  const v = Number(m);
  if (!Number.isFinite(v) || v === 0) return false;
  if ((reference || "").trim().length < 3) return false;
  if (v > 0) return v <= reste + 0.005;
  return (note || "").trim().length >= 5;
}
