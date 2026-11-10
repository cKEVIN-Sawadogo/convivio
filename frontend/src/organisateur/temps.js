// Le temps, dit comme on le dit (« il y a 12 min », « hier ») — pur, testé.
//
// Intl.RelativeTimeFormat fait la grammaire de chaque langue ; on ne choisit
// que l'unité. `numeric: "auto"` donne « hier » plutôt que « il y a 1 jour ».

const UNITES = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

export function ilYa(iso, langue = "fr", maintenant = Date.now()) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const secondes = Math.round((t - maintenant) / 1000);
  const rtf = new Intl.RelativeTimeFormat(langue, { numeric: "auto" });
  for (const [unite, duree] of UNITES) {
    if (Math.abs(secondes) >= duree) return rtf.format(Math.round(secondes / duree), unite);
  }
  return rtf.format(0, "minute");
}

// « Lundi 12 avril 2027 » : la date du jour en tête du tableau de bord.
export function aujourdhui(langue = "fr", maintenant = new Date()) {
  try {
    const s = new Intl.DateTimeFormat(langue, {
      weekday: "long", day: "numeric", month: "long", year: "numeric",
    }).format(maintenant);
    return s.charAt(0).toUpperCase() + s.slice(1);
  } catch {
    return "";
  }
}
