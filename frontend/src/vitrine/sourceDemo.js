// LA SOURCE DE DONNÉES DE L'INVITATION DE DÉMONSTRATION (ADR-006, lot 4·c).
//
// La page de démonstration n'est pas une copie de la page invité : c'est LA
// page invité (pages/EventPublic.jsx), à qui l'on passe cette source au lieu
// de l'API. Une copie dériverait — elle montrerait un jour une page que nos
// invités ne voient plus, et la vitrine mentirait sans que personne le voie.
//
// Ce que cette source garantit :
//  - elle LIT le contenu du serveur (backend/demo.py : même contenu pour la
//    page et la carte, et le vrai décompte de frais) ;
//  - elle n'ÉCRIT jamais : la réponse du visiteur reste ici, en mémoire, et
//    disparaît à la fermeture de l'onglet. Aucune route d'écriture n'est même
//    importée (tests/vitrine.test.mjs le vérifie) ;
//  - la cagnotte ne mène à aucun paiement : `cagnotteContribuer` répond
//    « démonstration », et la page le dit au visiteur.
//
// Elle doit offrir CHAQUE méthode que la page appelle (`source.xxx`) ; le
// test le vérifie en lisant la page, pour qu'une méthode ajoutée à la page
// sans être ajoutée ici casse le test plutôt que la démo.

export function creerSourceDemo(paquet, { decompte, carteUrl }) {
  // La seule mémoire de la démo : ce que le visiteur a répondu.
  let reponse = null;

  return {
    demo: true,
    publicEvenement: async () => paquet.evenement,
    rsvpInfo: async () => ({
      invite: { ...paquet.invite, ...(reponse || {}) },
      evenement: { questions_rsvp: paquet.questions },
    }),
    rsvpRepondre: async (_id, _code, { reponse: r, nb, extra }) => {
      // Comme le vrai serveur : la table n'est révélée qu'à qui vient.
      const table = r === "present" ? paquet.table : null;
      reponse = { rsvp_reponse: r, rsvp_nb: nb || 0, rsvp_extra: extra || {}, table };
      return { table };
    },
    cagnottePublique: async () => paquet.cagnotte,
    cagnotteDecompte: (_id, montant) => decompte(montant),
    cagnotteContribuer: async () => ({ demo: true }),
    galerieListe: async () => ({ photos: [] }),
    galerieImageUrl: () => "",
    publicInviteApercuUrl: () => carteUrl,
  };
}
