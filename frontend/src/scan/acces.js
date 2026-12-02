// L'ACCÈS DE L'AGENT RETIRÉ — à dire comme tel (2026-12-02).
//
// Défaut trouvé à l'essai en production : l'organisateur reprend une clé,
// l'agent présente l'invité suivant, et l'écran affiche « Invitation non
// valide — Accès scanner invalide », avec le conseil de chercher le nom.
// L'agent croit l'INVITÉ en cause et tourne en rond. Le serveur dit
// désormais pourquoi (`raison` d'un 403 du scanner, app.py `_refus_scanner`) :
//   cle_reprise — la clé a été reprise ou confiée à un autre téléphone ;
//   jeton       — accès absent, illisible ou expiré ;
//   formule     — le scan n'est pas compris dans la formule de la fête.

const RAISONS = new Set(["cle_reprise", "jeton", "formule"]);

/** La raison du retrait d'accès, ou null si l'erreur parle d'autre chose. */
export function accesRetire(err) {
  if (!err || err.statut !== 403) return null;
  const r = err.donnees?.raison;
  return RAISONS.has(r) ? r : null;
}

/** L'écran plein : l'accès de l'agent, jamais le nom d'un invité. */
export const resultatAcces = (raison, t) => ({
  etat: "erreur", acces: raison, titre: t("jj.acces.titre"), detail: t(`jj.acces.${raison}`),
});
