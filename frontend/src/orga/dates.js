// Les dates de l'espace organisateur, en toutes lettres et dans la langue de
// l'interface. Une date ISO (« 2027-06-12 ») est lue comme une date
// CALENDAIRE : pas de fuseau, sinon le 12 juin devient le 11 à Montréal.

export function dateLongue(iso, langue = "fr", options = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  try {
    return new Intl.DateTimeFormat(langue, { ...options, timeZone: "UTC" }).format(d);
  } catch {
    return iso;
  }
}

export const dateCourte = (iso, langue = "fr") => dateLongue(iso, langue, { day: "numeric", month: "long", year: "numeric" });
