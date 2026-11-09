// La date d'une fête, telle qu'un invité la lit : « samedi 10 avril 2027 ».
//
// Jusqu'au 2026-11-09 la page invité affichait l'ISO brut (« 2027-04-10 »),
// vu en construisant l'invitation de démonstration (ADR-006, lot 4·c).
//
// Le piège évité ici : `new Date("2027-04-10")` est minuit UTC ; formaté dans
// le fuseau de l'invité, il devient le 9 avril à Toronto. On construit donc
// la date en UTC et on la formate en UTC : le jour imprimé est le jour saisi,
// où que soit le téléphone. Une date illisible est rendue telle quelle
// (jamais « Invalid Date » sous les yeux d'un invité).
export function formaterDateFete(iso, langue = "fr") {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "").trim());
  if (!m) return iso || "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCMonth() !== +m[2] - 1) return iso;
  try {
    return new Intl.DateTimeFormat(langue, {
      weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
    }).format(d);
  } catch {
    return iso;
  }
}
