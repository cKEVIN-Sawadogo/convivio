// Outils purs de l'espace de l'invité (sans React) : testés par
// tests/invite.test.mjs.

/** « 15:00 » -> « 15 h » en français, « 3 pm » en anglais. */
export function heureLisible(h, langue) {
  const m = /^(\d{2}):(\d{2})$/.exec(h || "");
  if (!m) return "";
  const d = new Date(Date.UTC(2000, 0, 1, +m[1], +m[2]));
  if (langue === "fr") return `${+m[1]} h${m[2] !== "00" ? ` ${m[2]}` : ""}`;
  return new Intl.DateTimeFormat(langue, { hour: "numeric", minute: m[2] === "00" ? undefined : "2-digit", timeZone: "UTC" }).format(d);
}

// « Sam. 12 juin 2027 » : la maquette commence par une capitale.
export const capitale = (x) => (x ? x.charAt(0).toLocaleUpperCase() + x.slice(1) : x);
/** En français, le premier du mois s'écrit « 1er » (« le 1er mai »). */
export const premierDuMois = (x, langue) => (langue === "fr" && x ? x.replace(/(^|\s)1(?= )/, (_, avant) => `${avant}1er`) : x);

/** Un lien d'itinéraire (OpenStreetMap : pas de traceur publicitaire). */
export const itineraire = (lieu) => `https://www.openstreetmap.org/search?query=${encodeURIComponent(lieu || "")}`;

// Un montant rond s'écrit sans centimes (« 50 $ ») ; le décompte, `exact`, les garde.
export function argent(montant, devise, langue, exact = false) {
  const sansCentimes = devise === "XOF" || devise === "XAF" || (!exact && Number.isInteger(montant));
  try {
    return new Intl.NumberFormat(langue, { style: "currency", currency: devise, minimumFractionDigits: sansCentimes ? 0 : 2, maximumFractionDigits: sansCentimes ? 0 : 2 }).format(montant);
  } catch {
    return `${montant} ${devise}`;
  }
}

/** « d'Awa » plutôt que « de Awa » : l'élision devant une voyelle ou un h. */
export const commenceParVoyelle = (x) => /^[aeiouyhàâäéèêëîïôöùûü]/i.test(String(x || "").trim());

/** Un rendez-vous de calendrier (.ics) fabriqué sur place : rien ne part ailleurs. */
export function lienCalendrier(ev, moment, titre) {
  const d = (moment?.date || ev.date || "").replace(/-/g, "");
  if (!d) return null;
  const h = (moment?.heure || ev.heure || "").replace(":", "");
  const debut = h ? `DTSTART:${d}T${h}00` : `DTSTART;VALUE=DATE:${d}`;
  const echapper = (x) => String(x || "").replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Convivio//FR", "BEGIN:VEVENT",
    `UID:${ev.id || d}-${h}@conviviotech.com`, debut, `SUMMARY:${echapper(titre)}`,
    `LOCATION:${echapper(moment?.lieu || ev.lieu_ceremonie || ev.ville)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
}

/** Les moments de l'invité ; à défaut (fête d'avant les moments), cérémonie et réception. */
export function sesMoments(ev, r) {
  if ((r.moments || []).length) return r.moments;
  const l = [];
  if (ev.lieu_ceremonie || ev.heure) l.push({ id: "c", nom: "", heure: ev.heure, lieu: ev.lieu_ceremonie });
  if (ev.lieu_reception || ev.heure_reception) l.push({ id: "r", nom: "", heure: ev.heure_reception, lieu: ev.lieu_reception });
  return l;
}

