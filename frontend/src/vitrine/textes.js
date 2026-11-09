// Les textes de l'accueil, en français, anglais et espagnol — les langues
// prioritaires du marché (ADR-006 §2.2). Les autres langues de l'interface
// (portugais, arabe, chinois) affichent l'anglais en attendant leur
// traduction relue : un texte de vente mal traduit coûte plus qu'il ne
// rapporte. Même règle que les pages légales.
//
// Une phrase qui décrit une fonction cite sa promesse (vitrine/promesses.js)
// dans un commentaire `// promesse : …` : la bascule ne se fait pas tant
// qu'une promesse citée n'est pas livrée.
const FR = {
  nav_univers: "Les univers",
  nav_comment: "Comment ça marche",
  nav_artisans: "Les Artisans de la fête",
  nav_tarifs: "Tarifs",
  nav_connexion: "Se connecter",
  nav_creer: "Créer ma carte",
  nav_menu: "Ouvrir le menu",
  nav_fermer: "Fermer le menu",

  hero_surtitre: "Invitations · réponses · accueil · souvenirs",
  hero_titre_1: "L'hôte des",
  hero_titre_2: "grandes fêtes.",
  hero_texte: "Mariage, anniversaire, baptême ou gala : composez une carte qui vous ressemble, suivez chaque réponse en direct, et accueillez vos invités à la porte avec un simple QR code.",
  hero_essayer: "Essayer avec vos prénoms",
  hero_demo: "Recevoir une invitation de démonstration", // promesse : invitation_demo
  hero_note: "Sans compte, sans carte bancaire.",
  hero_votre_fete: "Votre fête",
  hero_et_plus: "Et plus",

  univ_mariage: "Mariage",
  univ_anniversaire: "Anniversaire",
  univ_bapteme: "Baptême",
  univ_gala: "Gala & entreprise",

  essai_surtitre: "Goûtez avant de décider",
  essai_titre_1: "Écrivez vos prénoms,",
  essai_titre_2: "votre carte s'allume.",
  essai_texte: "Essayez maintenant, sans rien créer. Si elle vous plaît, gardez-la : votre fête est prête à recevoir ses invités.",
  essai_noms: "Vos prénoms",
  essai_noms_defaut: "Awa & Kofi",
  essai_date: "La date",
  essai_date_defaut: "Samedi 14 juin 2027",
  essai_fete: "La fête",
  essai_garder: "Garder ma carte",
  essai_apercu: "Aperçu de votre carte",

  carte_mariage: "Ensemble, avec leurs familles",
  carte_anniversaire: "Venez fêter",
  carte_bapteme: "Venez partager notre joie",
  carte_gala: "Vous êtes attendu",

  univers_surtitre: "Une lanterne pour chaque fête",
  univers_titre_1: "Quatre univers,",
  univers_titre_2: "une seule hospitalité.",
  univers_mariage_texte: "Faire-part, plan de table, carton d'honneur, scan à l'entrée et mur de souvenirs.",
  univers_anniversaire_texte: "Une carte à l'image de la personne fêtée, les réponses en direct, les souvenirs au même endroit.",
  univers_bapteme_texte: "Une invitation douce, l'église et le repas, et les photos partagées avec la famille, même de loin.",
  univers_gala_texte: "Invitations nominatives, contrôle d'accès par QR, placement des invités.",

  temps_surtitre: "De la première carte au dernier souvenir",
  temps_titre_1: "Quatre temps,",
  temps_titre_2: "aucun casse-tête.",
  temps_1_titre: "Composez",
  temps_1_texte: "Choisissez un modèle de votre univers, ajoutez vos photos et vos mots. Chaque invité reçoit sa propre carte, à son nom.",
  temps_2_titre: "Invitez",
  temps_2_texte: "Envoyez par WhatsApp, courriel ou SMS. Les réponses, menus et allergies arrivent en direct dans votre tableau de bord.", // promesses : envoi_courriel, envoi_sms
  temps_3_titre: "Accueillez",
  temps_3_texte: "Le jour J, un proche scanne les QR codes à l'entrée avec son téléphone. Chacun trouve sa table, personne n'entre sans invitation.", // promesse : table_au_scan
  temps_4_titre: "Revivez",
  temps_4_texte: "Les invités déposent leurs photos sur le mur de souvenirs, votre photographe y livre les siennes, et un an après, on vous les rappelle.",

  jourj_surtitre: "Le jour J",
  jourj_titre_1: "À la porte,",
  jourj_titre_2: "tout le monde est attendu.",
  jourj_texte: "Un QR code signé par invité, impossible à copier d'une fête à l'autre. Le scan fonctionne même quand le réseau de la salle tombe, et chaque entrée est comptée une seule fois.",
  jourj_echelle: "Pensé pour les fêtes de 200 à 1 000 invités.",
  jourj_porte: "Entrée principale",
  jourj_bienvenue: "Bienvenue — première entrée",
  jourj_table: "Table 7 · 2 personnes",
  jourj_ecran: "Écran de scan à l'entrée : invitée reconnue",

  artisans_surtitre: "Les Artisans de la fête",
  artisans_titre_1: "Les bonnes personnes,",
  artisans_titre_2: "vérifiées.",
  artisans_texte: "Photographes, traiteurs, DJ, salles et décorateurs. Leurs avis viennent uniquement de vraies fêtes organisées sur Convivio.", // promesses : artisans_annuaire, artisans_avis_verifies
  artisans_metiers: ["Photographes", "Traiteurs", "DJ", "Salles", "Décorateurs"],
  artisans_devenir: "Devenir artisan",

  tarifs_surtitre: "Tarifs",
  tarifs_titre_1: "Créez gratuitement.",
  tarifs_titre_2: "Payez une fois, à l'envoi.",
  tarifs_texte: "Pas d'abonnement pour une fête : un seul paiement quand vos invitations partent.",
  tarifs_invites: "jusqu'à {n} invités",
  tarifs_illimite: "invités sans limite",
  tarifs_gratuit: "Gratuit",
  plan_gratuit: "Découverte",
  plan_essentiel: "Essentiel",
  plan_prestige: "Prestige",

  // Invitation de démonstration (/demo). promesse : invitation_demo
  demo_bandeau: "Invitation de démonstration — exactement ce que recevront vos invités.",
  demo_rien_envoye: "Répondez, choisissez votre menu, ouvrez la cagnotte : rien de ce que vous saisissez ne quitte votre écran.",
  demo_creer: "Créer la mienne",
  demo_retour: "Retour à l'accueil",
  demo_cagnotte: "C'est une démonstration : aucun paiement. Pour une vraie fête, votre invité serait conduit vers le paiement sécurisé, et le montant affiché ci-dessus est exactement celui qu'il paierait.",
  demo_indisponible: "L'invitation de démonstration ne répond pas pour le moment. Réessayez dans un instant.",
  fin_titre_1: "Votre fête commence",
  fin_titre_2: "par une lanterne.",
  fin_bouton: "Allumer ma carte",

  pied_ligne: "Convivio · l'hôte des grandes fêtes · Canada, États-Unis, Europe",
  pied_confidentialite: "Confidentialité",
  pied_conditions: "Conditions",
};

const EN = {
  nav_univers: "Celebrations",
  nav_comment: "How it works",
  nav_artisans: "Party artisans",
  nav_tarifs: "Pricing",
  nav_connexion: "Sign in",
  nav_creer: "Create my card",
  nav_menu: "Open the menu",
  nav_fermer: "Close the menu",

  hero_surtitre: "Invitations · replies · welcome · memories",
  hero_titre_1: "The host of",
  hero_titre_2: "grand celebrations.",
  hero_texte: "Wedding, birthday, christening or gala: design a card that looks like you, follow every reply live, and welcome your guests at the door with a simple QR code.",
  hero_essayer: "Try it with your names",
  hero_demo: "Receive a sample invitation",
  hero_note: "No account, no credit card.",
  hero_votre_fete: "Your celebration",
  hero_et_plus: "And more",

  univ_mariage: "Wedding",
  univ_anniversaire: "Birthday",
  univ_bapteme: "Christening",
  univ_gala: "Gala & corporate",

  essai_surtitre: "Taste before you decide",
  essai_titre_1: "Write your names,",
  essai_titre_2: "your card lights up.",
  essai_texte: "Try it now, without creating anything. If you like it, keep it: your celebration is ready for its guests.",
  essai_noms: "Your names",
  essai_noms_defaut: "Awa & Kofi",
  essai_date: "The date",
  essai_date_defaut: "Saturday, June 14, 2027",
  essai_fete: "The celebration",
  essai_garder: "Keep my card",
  essai_apercu: "Preview of your card",

  carte_mariage: "Together with their families",
  carte_anniversaire: "Come and celebrate",
  carte_bapteme: "Come and share our joy",
  carte_gala: "You are expected",

  univers_surtitre: "A lantern for every celebration",
  univers_titre_1: "Four worlds,",
  univers_titre_2: "one hospitality.",
  univers_mariage_texte: "Invitations, seating plan, place cards, door check-in and a memory wall.",
  univers_anniversaire_texte: "A card that looks like the guest of honour, live replies, every memory in one place.",
  univers_bapteme_texte: "A gentle invitation, the service and the meal, and photos shared with family, even far away.",
  univers_gala_texte: "Named invitations, QR access control, guest seating.",

  temps_surtitre: "From the first card to the last memory",
  temps_titre_1: "Four steps,",
  temps_titre_2: "no headache.",
  temps_1_titre: "Design",
  temps_1_texte: "Pick a template for your celebration, add your photos and words. Every guest receives their own card, with their name.",
  temps_2_titre: "Invite",
  temps_2_texte: "Send by WhatsApp, email or SMS. Replies, menus and allergies arrive live on your dashboard.",
  temps_3_titre: "Welcome",
  temps_3_texte: "On the day, someone close scans the QR codes at the door with their phone. Everyone finds their table, nobody gets in without an invitation.",
  temps_4_titre: "Relive",
  temps_4_texte: "Guests post their photos on the memory wall, your photographer delivers theirs there, and a year later, we remind you.",

  jourj_surtitre: "The big day",
  jourj_titre_1: "At the door,",
  jourj_titre_2: "everyone is expected.",
  jourj_texte: "One signed QR code per guest, impossible to copy from one celebration to another. Scanning works even when the venue's network drops, and each entry is counted only once.",
  jourj_echelle: "Built for celebrations of 200 to 1,000 guests.",
  jourj_porte: "Main entrance",
  jourj_bienvenue: "Welcome — first entry",
  jourj_table: "Table 7 · 2 guests",
  jourj_ecran: "Door scanning screen: guest recognised",

  artisans_surtitre: "Party artisans",
  artisans_titre_1: "The right people,",
  artisans_titre_2: "verified.",
  artisans_texte: "Photographers, caterers, DJs, venues and decorators. Their reviews come only from real celebrations held on Convivio.",
  artisans_metiers: ["Photographers", "Caterers", "DJs", "Venues", "Decorators"],
  artisans_devenir: "Become an artisan",

  tarifs_surtitre: "Pricing",
  tarifs_titre_1: "Create for free.",
  tarifs_titre_2: "Pay once, when you send.",
  tarifs_texte: "No subscription for a celebration: a single payment when your invitations go out.",
  tarifs_invites: "up to {n} guests",
  tarifs_illimite: "unlimited guests",
  tarifs_gratuit: "Free",
  plan_gratuit: "Discovery",
  plan_essentiel: "Essential",
  plan_prestige: "Prestige",

  demo_bandeau: "Sample invitation — exactly what your guests will receive.",
  demo_rien_envoye: "Reply, choose your meal, open the gift fund: nothing you type ever leaves your screen.",
  demo_creer: "Create mine",
  demo_retour: "Back to home",
  demo_cagnotte: "This is a demo: no payment is made. For a real celebration, your guest would be taken to secure checkout, and the amount shown above is exactly what they would pay.",
  demo_indisponible: "The sample invitation is not responding right now. Please try again in a moment.",
  fin_titre_1: "Your celebration begins",
  fin_titre_2: "with a lantern.",
  fin_bouton: "Light up my card",

  pied_ligne: "Convivio · the host of grand celebrations · Canada, United States, Europe",
  pied_confidentialite: "Privacy",
  pied_conditions: "Terms",
};

const ES = {
  nav_univers: "Celebraciones",
  nav_comment: "Cómo funciona",
  nav_artisans: "Artesanos de la fiesta",
  nav_tarifs: "Precios",
  nav_connexion: "Iniciar sesión",
  nav_creer: "Crear mi tarjeta",
  nav_menu: "Abrir el menú",
  nav_fermer: "Cerrar el menú",

  hero_surtitre: "Invitaciones · respuestas · recepción · recuerdos",
  hero_titre_1: "El anfitrión de",
  hero_titre_2: "las grandes fiestas.",
  hero_texte: "Boda, cumpleaños, bautizo o gala: diseña una tarjeta que se parezca a ti, sigue cada respuesta en directo y recibe a tus invitados en la puerta con un simple código QR.",
  hero_essayer: "Probar con sus nombres",
  hero_demo: "Recibir una invitación de muestra",
  hero_note: "Sin cuenta, sin tarjeta bancaria.",
  hero_votre_fete: "Tu fiesta",
  hero_et_plus: "Y más",

  univ_mariage: "Boda",
  univ_anniversaire: "Cumpleaños",
  univ_bapteme: "Bautizo",
  univ_gala: "Gala y empresa",

  essai_surtitre: "Pruébalo antes de decidir",
  essai_titre_1: "Escribe sus nombres,",
  essai_titre_2: "tu tarjeta se ilumina.",
  essai_texte: "Pruébalo ahora, sin crear nada. Si te gusta, guárdala: tu fiesta está lista para recibir a sus invitados.",
  essai_noms: "Sus nombres",
  essai_noms_defaut: "Awa y Kofi",
  essai_date: "La fecha",
  essai_date_defaut: "Sábado 14 de junio de 2027",
  essai_fete: "La fiesta",
  essai_garder: "Guardar mi tarjeta",
  essai_apercu: "Vista previa de tu tarjeta",

  carte_mariage: "Junto con sus familias",
  carte_anniversaire: "Ven a celebrar",
  carte_bapteme: "Ven a compartir nuestra alegría",
  carte_gala: "Le esperamos",

  univers_surtitre: "Una linterna para cada fiesta",
  univers_titre_1: "Cuatro mundos,",
  univers_titre_2: "una sola hospitalidad.",
  univers_mariage_texte: "Invitaciones, plan de mesas, tarjetas de honor, control en la entrada y muro de recuerdos.",
  univers_anniversaire_texte: "Una tarjeta a imagen del homenajeado, respuestas en directo, todos los recuerdos en un solo lugar.",
  univers_bapteme_texte: "Una invitación tierna, la ceremonia y la comida, y fotos compartidas con la familia, incluso a distancia.",
  univers_gala_texte: "Invitaciones nominativas, control de acceso por QR, ubicación de los invitados.",

  temps_surtitre: "De la primera tarjeta al último recuerdo",
  temps_titre_1: "Cuatro pasos,",
  temps_titre_2: "ningún dolor de cabeza.",
  temps_1_titre: "Diseña",
  temps_1_texte: "Elige un modelo de tu mundo, añade tus fotos y tus palabras. Cada invitado recibe su propia tarjeta, con su nombre.",
  temps_2_titre: "Invita",
  temps_2_texte: "Envía por WhatsApp, correo o SMS. Las respuestas, menús y alergias llegan en directo a tu panel.",
  temps_3_titre: "Recibe",
  temps_3_texte: "El gran día, alguien cercano escanea los códigos QR en la entrada con su teléfono. Cada uno encuentra su mesa, nadie entra sin invitación.",
  temps_4_titre: "Revive",
  temps_4_texte: "Los invitados suben sus fotos al muro de recuerdos, tu fotógrafo entrega las suyas allí y, un año después, te lo recordamos.",

  jourj_surtitre: "El gran día",
  jourj_titre_1: "En la puerta,",
  jourj_titre_2: "todos son esperados.",
  jourj_texte: "Un código QR firmado por invitado, imposible de copiar de una fiesta a otra. El escaneo funciona aunque falle la red del salón, y cada entrada se cuenta una sola vez.",
  jourj_echelle: "Pensado para fiestas de 200 a 1.000 invitados.",
  jourj_porte: "Entrada principal",
  jourj_bienvenue: "Bienvenida — primera entrada",
  jourj_table: "Mesa 7 · 2 personas",
  jourj_ecran: "Pantalla de escaneo en la entrada: invitada reconocida",

  artisans_surtitre: "Artesanos de la fiesta",
  artisans_titre_1: "Las personas indicadas,",
  artisans_titre_2: "verificadas.",
  artisans_texte: "Fotógrafos, catering, DJ, salones y decoradores. Sus reseñas provienen solo de fiestas reales organizadas en Convivio.",
  artisans_metiers: ["Fotógrafos", "Catering", "DJ", "Salones", "Decoradores"],
  artisans_devenir: "Ser artesano",

  tarifs_surtitre: "Precios",
  tarifs_titre_1: "Crea gratis.",
  tarifs_titre_2: "Paga una vez, al enviar.",
  tarifs_texte: "Sin suscripción para una fiesta: un solo pago cuando salen tus invitaciones.",
  tarifs_invites: "hasta {n} invitados",
  tarifs_illimite: "invitados sin límite",
  tarifs_gratuit: "Gratis",
  plan_gratuit: "Descubrimiento",
  plan_essentiel: "Esencial",
  plan_prestige: "Prestigio",

  demo_bandeau: "Invitación de muestra — exactamente lo que recibirán tus invitados.",
  demo_rien_envoye: "Responde, elige tu menú, abre el fondo de regalos: nada de lo que escribes sale de tu pantalla.",
  demo_creer: "Crear la mía",
  demo_retour: "Volver al inicio",
  demo_cagnotte: "Es una demostración: no se realiza ningún pago. En una fiesta real, tu invitado iría al pago seguro, y el importe que ves arriba es exactamente el que pagaría.",
  demo_indisponible: "La invitación de muestra no responde en este momento. Inténtalo de nuevo en un instante.",
  fin_titre_1: "Tu fiesta empieza",
  fin_titre_2: "con una linterna.",
  fin_bouton: "Iluminar mi tarjeta",

  pied_ligne: "Convivio · el anfitrión de las grandes fiestas · Canadá, Estados Unidos, Europa",
  pied_confidentialite: "Privacidad",
  pied_conditions: "Condiciones",
};

export const TEXTES = { fr: FR, en: EN, es: ES };

/** Les textes de la langue demandée ; l'anglais pour une langue non traduite. */
export function textesPour(langue) {
  return TEXTES[langue] || TEXTES.en;
}

/** Remplace `{n}` et consorts. */
export function remplir(modele, valeurs = {}) {
  return modele.replace(/\{(\w+)\}/g, (_, k) => (k in valeurs ? String(valeurs[k]) : `{${k}}`));
}
