// LA RÈGLE DE LA PORTE, HORS LIGNE (ADR-009). Registre A.
//
// Réécriture de `backend/porte.py`, tenue IDENTIQUE par les vecteurs communs
// (`backend/vecteurs_porte.py` → `backend/tests/vecteurs_porte.json`,
// vérifiés par `tests/porte.test.mjs`). Toute modification commence côté
// Python ; on régénère ; ce fichier suit jusqu'à ce que `npm test` repasse.
//
// Pourquoi deux écritures : hors ligne, le scanner décide sans le serveur.
// Une porte qui dirait « entrez » hors ligne et « refusé » en ligne pour la
// même personne serait la pire des portes.

export const AVERTIR = "avertir";
export const REFUSER = "refuser";
export const ADMETTRE = "admettre";
export const REGLES = [AVERTIR, REFUSER];
export const DEFAUT = AVERTIR;

export const OK = "ok";
export const SANS_REPONSE = "sans_reponse";
export const A_DECLINE = "a_decline";
export const HORS_MOMENT = "hors_moment";
// « deja_scanne » : le mot que les écrans reconnaissent depuis l'origine.
export const DEJA_ENTRE = "deja_scanne";
export const SANS_MOMENT = "";
const AVANCE_MIN = 60;

export const regleValide = (v) => (REGLES.includes(v) ? v : DEFAUT);

/** Les identifiants des moments où cet invité peut entrer (porte.moments_de_l_invite). */
export function momentsDeLInvite(moments, groupe, reponse, choisis) {
  const siens = (moments || [])
    .filter((m) => !(m.groupes || []).length || (m.groupes || []).includes(groupe || ""))
    .map((m) => m.id);
  if (reponse === "present" && (choisis || []).length) {
    const ensemble = new Set(choisis);
    const retenus = siens.filter((id) => ensemble.has(id));
    return retenus.length ? retenus : siens;
  }
  return siens;
}

/** Le verdict : { verdict, raison, forcable } (porte.decider). */
export function decider(reponse, momentsInvite, moment, regle, dejaEntre) {
  const r = regleValide(regle);
  if (dejaEntre) return { verdict: REFUSER, raison: DEJA_ENTRE, forcable: false };
  if (reponse !== "present") {
    return { verdict: r, raison: reponse === "absent" ? A_DECLINE : SANS_REPONSE, forcable: r === REFUSER };
  }
  if (moment && !(momentsInvite || []).includes(moment)) {
    return { verdict: r, raison: HORS_MOMENT, forcable: r === REFUSER };
  }
  return { verdict: ADMETTRE, raison: OK, forcable: false };
}

const debut = (m, dateFete) => [m.date || dateFete || "", m.heure || "00:00"];

function moinsAvance(date, heure) {
  const [h, mn] = String(heure).split(":").map((x) => parseInt(x, 10));
  const total = Math.max(0, ((Number.isNaN(h) ? 0 : h) * 60 + (Number.isNaN(mn) ? 0 : mn)) - AVANCE_MIN);
  const pad = (n) => String(n).padStart(2, "0");
  return `${date} ${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

/** Le moment dont l'agent tient probablement l'entrée (porte.moment_courant). */
export function momentCourant(moments, dateFete, maintenantLocal) {
  if (!(moments || []).length) return SANS_MOMENT;
  // Même tri que Python : (date, heure, ordre), comparaisons de chaînes.
  const cle = (m) => [...debut(m, dateFete), m.ordre || 0];
  const comparer = (a, b) => {
    const x = cle(a), y = cle(b);
    for (let i = 0; i < 3; i += 1) {
      if (x[i] < y[i]) return -1;
      if (x[i] > y[i]) return 1;
    }
    return 0;
  };
  const tries = [...moments].sort(comparer);
  let choisi = tries[0];
  for (const m of tries) {
    const [d, h] = debut(m, dateFete);
    if (moinsAvance(d, h) <= maintenantLocal) choisi = m;
  }
  return choisi.id;
}

/** La clé d'une entrée dans le registre local du scanner. Une fête sans
 *  moment garde la clé d'avant (le code seul) : les entrées déjà gardées
 *  sur le téléphone avant la mise à jour restent reconnues. */
export const cleEntree = (code, moment) => (moment ? `${code}|${moment}` : code);
