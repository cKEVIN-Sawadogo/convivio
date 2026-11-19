// LA SOURCE DE L'INVITATION DE DÉMONSTRATION (refonte, phase 4).
//
// La démo n'est pas une copie des pages de l'invité : ce sont LES pages de
// l'invité (invite/EspaceInvite.jsx), à qui l'on passe cette source au lieu
// de l'API (invite/source.js). Une copie dériverait, et la vitrine montrerait
// un jour une page que nos invités ne voient plus.
//
// Ce qu'elle garantit (tests/invite.test.mjs) :
//  - elle LIT le contenu du serveur (backend/demo.py) et le vrai décompte ;
//  - elle n'ÉCRIT jamais : la réponse reste en mémoire et disparaît avec
//    l'onglet ; aucune route d'écriture n'est importée ;
//  - la cagnotte ne mène à aucun paiement ;
//  - elle offre chaque méthode de la vraie source (même liste de clés).

export function creerSourceDemo(paquet, { decompte, qrUrl }) {
  const ev = paquet.evenement;
  const questions = paquet.questions || [];
  const menu = questions.find((q) => q.id === "menu" && q.type === "choix");
  let reponse = null;     // la seule mémoire de la démo
  let benediction = "";

  const info = async () => ({
    evenement: {
      ...ev,
      // Les hôtes de la démo (backend/demo.py : « Awa & Kofi »).
      nom_marie: "Awa", nom_mariee: "Kofi",
      texte_intro: ev.mot_hotes || "", ville: "", date_limite: "",
      langues: [paquet.langue],
      // Les allergies ont leur champ propre (avec accord) : pas de doublon.
      questions_rsvp: questions.filter((q) => q.id !== "allergies"),
    },
    invite: {
      ...paquet.invite, langue: paquet.langue, benediction,
      ...(reponse ? { rsvp_reponse: reponse.reponse, rsvp_nb: reponse.nb, rsvp_extra: reponse.extra,
        // Comme le vrai serveur : la place est promise, révélée le jour J.
        table: null, table_scellee: reponse.reponse === "present" } : {}),
    },
    // La carte (ADR-010, lot 3) : calculée par le serveur, comme en vrai.
    carte: paquet.carte,
    refonte: {
      moments: [], moments_choisis: [],
      accompagnants: reponse?.accompagnants || [], menus: reponse?.menus || [],
      menu_choix: menu?.options || [], menu_id: menu ? "menu" : "",
      allergies: reponse?.allergies || "", allergies_accord: Boolean(reponse?.allergies),
      absent_direct: Boolean(reponse?.absent_direct), absent_photos: Boolean(reponse?.absent_photos),
      message: reponse?.message || "",
    },
  });

  return {
    demo: true,
    apercu: false,
    info,
    repondre: async (_id, _code, corps) => {
      if (corps.allergies && !corps.allergies_accord) {
        throw Object.assign(new Error("Pour enregistrer une allergie, il faut votre accord."), { statut: 400 });
      }
      const nb = corps.reponse === "present" ? Math.min(corps.nb || 0, paquet.invite.accompagnants_max || 0) : 0;
      reponse = { ...corps, nb, extra: corps.extra || {} };
      return { ok: true };
    },
    benir: async (_id, _code, texte) => { benediction = texte; return { ok: true }; },
    qrUrl: () => qrUrl,
    cagnotte: async () => paquet.cagnotte,
    decompte: (_id, montant) => decompte(montant),
    contribuer: async () => ({ demo: true }),
  };
}
