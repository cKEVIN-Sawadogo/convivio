// LE PLAN DE TABLE — logique pure (ADR-006, lot 6·c), testée dans
// tests/organisateur.test.mjs. Les PLACES de chaque invité viennent du
// serveur (backend/plan_table.py, champ `places`) : on ne les recalcule pas
// ici, pour qu'il n'y ait qu'une seule règle.

export const nomInvite = (i) => [i.prenom, i.nom].filter(Boolean).join(" ") || "—";

// « À placer » : les confirmés sans table, rangés par groupe (les plus grands
// groupes d'abord, « sans groupe » en dernier). Les invités sans réponse
// sont à part : on peut les placer, mais ils ne pressent pas. Ceux qui ont
// décliné n'apparaissent pas.
export function aPlacer(nonPlaces) {
  const confirmes = nonPlaces.filter((i) => i.rsvp_reponse === "present");
  const enAttente = nonPlaces.filter((i) => !i.rsvp_reponse);
  const parGroupe = new Map();
  for (const i of confirmes) {
    const g = (i.cote || "").trim();
    if (!parGroupe.has(g)) parGroupe.set(g, []);
    parGroupe.get(g).push(i);
  }
  const groupes = [...parGroupe.entries()]
    .map(([groupe, invites]) => ({ groupe, invites, places: invites.reduce((n, i) => n + i.places, 0) }))
    .sort((a, b) => (a.groupe === "") - (b.groupe === "") || b.places - a.places || a.groupe.localeCompare(b.groupe));
  return {
    groupes,
    enAttente,
    personnes: confirmes.reduce((n, i) => n + i.places, 0),
  };
}

export function etatTable(t) {
  if (t.occupation > t.capacite) return "deborde";
  if (t.occupation === 0) return "vide";
  if (t.capacite - t.occupation <= 1) return "complete";
  return "libre";
}

// Les espaces de la salle, dans l'ordre où leurs tables apparaissent.
export function espaces(tables) {
  return [...new Set(tables.map((t) => t.espace || ""))];
}

// Ce qu'on dit au traiteur pour un convive : ses choix (menu) et, à part,
// ses réponses libres (allergies, régime) — celles-là sont mises en avant.
export function resumeConvive(inv, questions) {
  const choix = [];
  const notes = [];
  for (const q of questions || []) {
    const r = String(inv.extra?.[q.id] ?? "").trim();
    if (!r) continue;
    (q.type === "choix" ? choix : notes).push(r);
  }
  return { choix: choix.join(" · "), notes: notes.join(" · ") };
}

export function totaux(tables, nonPlaces) {
  const places = tables.reduce((n, t) => n + t.invites.filter((i) => i.rsvp_reponse === "present")
    .reduce((m, i) => m + i.places, 0), 0);
  const attendus = places + nonPlaces.filter((i) => i.rsvp_reponse === "present").reduce((m, i) => m + i.places, 0);
  return { places, attendus, tables: tables.length, capacite: tables.reduce((n, t) => n + t.capacite, 0) };
}
