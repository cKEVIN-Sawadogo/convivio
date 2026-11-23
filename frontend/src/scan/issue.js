// CE QUE L'ÉCRAN DU SCANNER MONTRE, EN LIGNE COMME HORS LIGNE (ADR-009).
//
// Une fonction pure par chemin, pour que les deux donnent la même chose à
// l'agent : le serveur a répondu (`enLigne`), ou le scanner décide seul avec
// sa liste et la règle gardées (`horsLigne`, via scan/porte.js). Testé dans
// tests/scan-issue.test.mjs.
//
// Les issues :
//   admettre — vert, on passe au nombre de présents ;
//   alerte   — ambre : la règle dit « avertir » ; l'agent lit pourquoi et
//              touche « Laisser entrer » ;
//   regle    — rouge, avec le NOM : la règle de la fête refuse ; « Faire
//              entrer quand même » si ce porteur peut forcer, sinon « Appelez
//              l'organisateur » ;
//   deja     — ambre : déjà entré à ce moment (usage unique) ;
//   invalide — rouge : QR faux, d'une autre fête, invité inconnu.
import { ADMETTRE, AVERTIR, DEJA_ENTRE, decider } from "./porte.js";

const nomDe = (inv, repli) => (inv ? `${inv.prenom || ""} ${inv.nom || ""}`.trim() : "") || repli;

/** La réponse du serveur à « vérifier » → l'issue affichée. */
export function issueEnLigne(r, codeLu) {
  const code = (r.invite && r.invite.code) || codeLu;
  const base = {
    code, nom: nomDe(r.invite, code), table: r.table || null, marque: !!r.marque, max: (r.accompagnants || 0) + 1,
    raison: r.raison, forcable: !!r.forcable, momentsInvite: r.moments_invite || [],
    dejaHeure: r.deja_heure || "", moment: r.moment || "",
  };
  if (r.raison === DEJA_ENTRE) return { ...base, etat: "deja" };
  // Un serveur d'avant l'ADR-009 n'envoie pas `verdict` : `autorise` suffit.
  if (r.autorise) return { ...base, etat: r.verdict === AVERTIR ? "alerte" : "admettre" };
  if (r.invite) return { ...base, etat: "regle" };
  return { ...base, etat: "invalide", detail: r.raison };
}

/**
 * Hors ligne : la même décision, avec ce que le scanner a gardé.
 * `info`  : l'entrée de la liste (/codes) — reponse, moments, nb, nom, table ;
 * `porte` : /porte — regle, moments (noms), peut_forcer ;
 * `deja`  : une entrée existe déjà (sur ce téléphone, ou relevée au serveur).
 */
export function issueHorsLigne(info, code, porte, moment, deja) {
  const d = decider(info.reponse || "", info.moments || [], moment || "", porte?.regle, !!deja);
  const noms = Object.fromEntries((porte?.moments || []).map((m) => [m.id, m.nom]));
  const base = {
    code, nom: info.nom || code, table: info.table || null, marque: !!info.marque, max: (info.nb || 0) + 1,
    raison: d.raison, forcable: d.forcable && !!porte?.peut_forcer,
    momentsInvite: (info.moments || []).map((id) => noms[id]).filter(Boolean),
    dejaHeure: typeof deja === "string" ? deja : "", moment: moment || "",
  };
  if (d.raison === DEJA_ENTRE) return { ...base, etat: "deja" };
  if (d.verdict === ADMETTRE) return { ...base, etat: "admettre" };
  if (d.verdict === AVERTIR) return { ...base, etat: "alerte" };
  return { ...base, etat: "regle" };
}
