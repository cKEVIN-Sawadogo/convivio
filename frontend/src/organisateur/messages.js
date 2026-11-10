// LES MESSAGES DE LA FÊTE — logique pure (ADR-006, lot 6·d), testée dans
// tests/organisateur.test.mjs. Le texte est RENDU par le serveur
// (backend/messages_fete.py) : le navigateur ne remplace aucun champ, il ne
// fait qu'en insérer. Un test vérifie que les deux listes de champs sont les
// mêmes.

export const CHAMPS = ["prenom", "lien", "date_limite", "date", "lieu"];

export const REPONSES = ["tous", "pas_envoyee", "sans_reponse", "presents", "absents", "arrives"];

// Insère « {champ} » à la position du curseur ; renvoie le texte et la
// nouvelle position, pour que le curseur reste juste après le champ.
export function inserer(texte, debut, fin, champ) {
  const jeton = `{${champ}}`;
  const a = Math.max(0, Math.min(debut ?? texte.length, texte.length));
  const b = Math.max(a, Math.min(fin ?? a, texte.length));
  return { texte: texte.slice(0, a) + jeton + texte.slice(b), curseur: a + jeton.length };
}

// « À envoyer » (il reste des destinataires) puis « Envoyés » (tout est
// parti). Un message sans destinataire reste à envoyer : c'est la cible qui
// est à revoir, pas le message qui est fini.
export function regrouper(messages) {
  const fini = (m) => m.destinataires > 0 && m.envoyes >= m.destinataires;
  return { aEnvoyer: messages.filter((m) => !fini(m)), envoyes: messages.filter(fini) };
}

// `aujourdhui` vient du serveur (la date LÀ OÙ A LIEU LA FÊTE) : jamais
// l'horloge du navigateur, sinon la liste et le tableau de bord se
// contredisent (défaut du 2026-11-09).
export function rappelArrive(m, aujourdhui) {
  return !!aujourdhui && !!m.rappel_le && m.rappel_le <= aujourdhui && m.envoyes < m.destinataires;
}
