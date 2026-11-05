// UN OBJET RECOUVRE-T-IL LE QR ? — le double de `carte_document.couvre`.
//
// Le serveur juge l'ENCRE, pas la boîte : un cadre sans remplissage, un
// ornement-cadre, une image transparente ne recouvrent rien, même si leur
// boîte englobe la zone. L'éditeur jugeait les boîtes (`chevauche`) et
// sonnait donc l'alarme du registre A sur le cas le plus normal du métier —
// le cadre de la carte (constaté le 2026-11-01). Une alarme qui sonne à tort
// apprend à l'ignorer.
//
// Python est la référence. Ce fichier est tenu identique par
// `backend/vecteurs_couvre.py` (rejoués par `tests/couvre.test.mjs`) ; toute
// modification commence côté Python.
//
// `zone` : `{x, y, largeur, hauteur}` tel que publié par le serveur
// (`etat.zone_interdite`). `zonesLibres` : `{id: {x, y, largeur, hauteur}}`
// en proportions, publié par la palette (`ornements_moteur[id].zone_libre`).

const rect = (o) => [o.x, o.y, o.x + o.largeur, o.y + o.hauteur];
const chevauche = (a, b) => !(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1]);
const contient = (e, i) => e[0] <= i[0] && e[1] <= i[1] && e[2] >= i[2] && e[3] >= i[3];

export function couvre(o, zone, zonesLibres = {}, epaisseurMin = 0.25) {
  const z = rect(zone);
  const boite = rect(o);
  if (!chevauche(boite, z)) return false;

  if (o.t === "image" && (o.opacite ?? 1) === 0) return false;

  if (o.t === "ornement") {
    const libre = zonesLibres[o.id];
    if (libre && libre.largeur > 0 && libre.hauteur > 0) {
      // Le miroir DÉPLACE la zone libre : un angle dont le vide est au
      // bas-droit l'a, reflété, au bas-gauche.
      const fx = o.miroir_x ? 1 - (libre.x + libre.largeur) : libre.x;
      const fy = o.miroir_y ? 1 - (libre.y + libre.hauteur) : libre.y;
      const lx = boite[0] + fx * o.largeur;
      const ly = boite[1] + fy * o.hauteur;
      return !contient([lx, ly, lx + libre.largeur * o.largeur, ly + libre.hauteur * o.hauteur], z);
    }
    return true;
  }

  if (o.t === "forme" && o.remplissage == null) {
    const e = o.epaisseur ?? epaisseurMin;
    const interieur = [boite[0] + e, boite[1] + e, boite[2] - e, boite[3] - e];
    if (interieur[0] < interieur[2] && interieur[1] < interieur[3]) return !contient(interieur, z);
  }
  return true;
}

/** Le prédicat que l'éditeur emploie, lié aux données de la palette. */
export function couvreLeQr(zone, palette) {
  if (!zone) return () => false;
  const libres = Object.fromEntries(Object.entries(palette?.ornements_moteur || {})
    .map(([id, o]) => [id, o.zone_libre]));
  const min = palette?.limites?.epaisseur_mm_min ?? 0.25;
  return (o) => couvre(o, zone, libres, min);
}
