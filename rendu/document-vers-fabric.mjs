/**
 * Conversion du document (millimètres) en scène fabric (pixels).
 *
 * Pourquoi ce fichier est en JavaScript et pas en Python
 * ------------------------------------------------------
 * Il sera importé DEUX FOIS : par le service de rendu (Node) et par l'éditeur
 * (navigateur). C'est la seule façon d'avoir une conversion unique. La refaire
 * en Python pour le serveur rouvrirait précisément l'écart que l'essai du
 * 2026-08-05 vient de fermer — un retour à la ligne qui bascule entre ce que
 * l'organisateur valide et ce qu'il reçoit.
 *
 * Règle : ce module ne lit rien, n'écrit rien, n'appelle rien. Il transforme
 * une structure en une autre. Il doit rester testable sans navigateur ni
 * serveur.
 *
 * Voir docs/FORMAT_DOCUMENT_CARTE.md et docs/ADR-004-studio-de-cartes.md.
 */

const MM_PAR_POUCE = 25.4;
const MM_PAR_POINT = 25.4 / 72.0;

/** L'unique conversion du produit. Le pendant Python est `carte_document.mm_en_px`. */
export const mmEnPx = (mm, ppp) => (mm / MM_PAR_POUCE) * ppp;

/** Corps typographique (points) vers pixels, en passant par les millimètres. */
export const ptEnPx = (pt, ppp) => mmEnPx(pt * MM_PAR_POINT, ppp);

const ALIGN = { gauche: 'left', centre: 'center', droite: 'right' };

export class ConversionImpossible extends Error {}

/**
 * Les images ne sont PAS résolues ici.
 *
 * Le service de rendu n'a pas de réseau sortant (ADR-004 §2.1) : il ne peut
 * donc pas aller chercher une clé de stockage. C'est l'appelant Python qui
 * résout chaque clé et fournit les octets, déjà en base64. Le rendu ne va
 * jamais rien chercher nulle part — c'est ce qui rend le confinement réel et
 * pas décoratif.
 */
/**
 * L'ATTENTE — ce qu'un emplacement de photo VIDE devient à l'écran.
 *
 * `cle: ''` veut dire « une photo viendra ici, mais pas encore »
 * (STRUCTURES_ET_HABILLAGES §5.5, étape 2). Trois façons de le rendre, et deux
 * sont mauvaises :
 *
 *   · NE RIEN DESSINER laisse un trou dans la composition. Ça se lit comme une
 *     panne de rendu, et l'organisateur n'apprend jamais que l'emplacement
 *     existait — il croit avoir choisi un modèle raté.
 *   · UN APLAT UNI se lit comme un choix de design. On le laisse tel quel, et
 *     il part chez trois cents invités.
 *   · UNE HACHURE ne ressemble à rien de fini. C'est tout l'intérêt : elle dit
 *     « il manque quelque chose ici, et c'est prévu », sans qu'on ait à
 *     l'expliquer.
 *
 * Cette hachure ne peut apparaître QUE dans un aperçu : la génération refuse
 * une carte incomplète côté Python. Et si ce refus tombait un jour, elle
 * partirait sur les cartes — visible, donc réparable. Une photo par défaut,
 * elle, serait passée inaperçue jusqu'à la boîte aux lettres.
 */
function emplacementVide(o, ppp) {
  const l = mmEnPx(o.largeur, ppp);
  const h = mmEnPx(o.hauteur, ppp);
  // Le pas suit la résolution : à 150 ppp comme à 300, la hachure garde le
  // même aspect sur le papier. Un pas en pixels fixes deviendrait un aplat
  // à haute résolution et des rayures larges à basse.
  const pas = mmEnPx(3, ppp);
  return {
    type: '_emplacement_vide',
    left: mmEnPx(o.x, ppp),
    top: mmEnPx(o.y, ppp),
    width: l,
    height: h,
    angle: o.rotation ?? 0,
    _hachure: { pas, epaisseur: Math.max(1, mmEnPx(0.3, ppp)) },
    objectCaching: false,
  };
}

function objetImage(o, ppp, images) {
  // L'emplacement vide se traite AVANT la recherche de la source : il n'a
  // aucune clé, donc rien à chercher, et lever ici ferait échouer tout
  // l'aperçu d'une carte parfaitement enregistrable.
  if (!o.cle) return emplacementVide(o, ppp);

  const src = images[o.cle];
  if (!src) {
    throw new ConversionImpossible(
      `image non fournie pour la cle « ${o.cle} » : ` +
      `l appelant doit inliner les octets, le rendu ne va rien chercher`);
  }
  return {
    type: 'Image',
    src,
    left: mmEnPx(o.x, ppp),
    top: mmEnPx(o.y, ppp),
    // La mise à l'échelle réelle dépend des dimensions natives de l'image,
    // connues seulement une fois chargée : le service ajuste après coup
    // (voir `ajusterImage`). On transmet la boîte cible.
    _boite: {
      largeur: mmEnPx(o.largeur, ppp),
      hauteur: mmEnPx(o.hauteur, ppp),
      cadrage: o.cadrage ?? 'couvrir',
      zoom: o.zoom ?? 1,
      decalageX: o.decalage_x ?? 50,
      decalageY: o.decalage_y ?? 50,
    },
    opacity: o.opacite ?? 1,
    angle: o.rotation ?? 0,
    objectCaching: false,
  };
}

function objetTexte(o, ppp, polices, rtl) {
  // Le document désigne une police par un JETON (« cormorant_bold ») ; le
  // moteur de rendu, lui, a besoin du VRAI nom de famille plus la graisse et
  // le style (« Cormorant », bold, normal).
  //
  // Pourquoi ce détour : `registerFont` de node-canvas n'ajoute pas la police
  // à la carte des fontes de Pango (vérifié le 2026-08-06 — il lit le fichier,
  // en extrait le nom, puis échoue à le charger). Les polices sont donc
  // installées dans le système, et fontconfig les retrouve par leur vrai nom.
  // Un jeton par fichier ne peut pas fonctionner ainsi : « Cormorant Bold »
  // serait lu par Pango comme la famille « Cormorant Bold », qui n'existe pas.
  const p = polices[o.police];
  if (!p) {
    throw new ConversionImpossible(`police inconnue du registre : ${o.police}`);
  }
  return {
    type: 'Textbox',
    text: o.contenu,
    left: mmEnPx(o.x, ppp),
    top: mmEnPx(o.y, ppp),
    width: mmEnPx(o.largeur, ppp),
    fontFamily: p.famille,
    fontWeight: p.graisse,
    fontStyle: p.style,
    fontSize: ptEnPx(o.corps, ppp),
    lineHeight: o.interligne ?? 1.2,
    charSpacing: (o.interlettre ?? 0) * 1000 / (o.corps || 1),
    textAlign: ALIGN[o.align ?? 'centre'],
    // Direction DECLAREE, jamais devinee. Pango sait la deduire du contenu,
    // mais une ligne melant arabe et chiffres (« Table : 2 ») peut basculer
    // dans un sens ou dans l autre selon le premier caractere fort. On dit
    // ce qu on veut plutot que d esperer.
    direction: rtl ? 'rtl' : 'ltr',
    fill: o.couleur,
    angle: o.rotation ?? 0,
    splitByGrapheme: false,
    objectCaching: false,
    // La politique d'ajustement ne peut pas s'appliquer ici : elle exige de
    // MESURER le texte rendu, donc d'avoir la police chargée. Elle est portée
    // jusqu'au service, qui l'applique après enlivenObjects (`ajusterTexte`).
    _ajustement: {
      mode: o.ajustement,
      hauteurMax: mmEnPx(o.hauteur, ppp),
      // La largeur VOULUE, celle du document. Il faut la transporter à part :
      // au moment où `ajusterTexte` s'exécute, `objet.width` a pu être relevée
      // par fabric lui-même pour loger un mot trop long, et ne dit donc plus
      // ce que la mise en page demandait.
      largeurMax: mmEnPx(o.largeur, ppp),
      corpsMin: ptEnPx(o.corps_min ?? o.corps, ppp),
    },
  };
}

function objetForme(o, ppp) {
  const commun = {
    left: mmEnPx(o.x, ppp),
    top: mmEnPx(o.y, ppp),
    fill: o.remplissage ?? null,
    stroke: o.trait ?? null,
    strokeWidth: o.trait ? mmEnPx(o.epaisseur ?? 0.25, ppp) : 0,
    angle: o.rotation ?? 0,
    objectCaching: false,
    // Sans ceci, fabric centre le trait sur le contour : la moitié de
    // l'épaisseur déborde de la boîte déclarée, et le calcul de la zone
    // interdite du QR fait côté Python ne correspond plus au dessin.
    strokeUniform: true,
  };
  const l = mmEnPx(o.largeur, ppp);
  const h = mmEnPx(o.hauteur, ppp);

  if (o.forme === 'rect') {
    return { ...commun, type: 'Rect', width: l, height: h,
             rx: mmEnPx(o.rayon ?? 0, ppp), ry: mmEnPx(o.rayon ?? 0, ppp) };
  }
  if (o.forme === 'cercle') {
    return { ...commun, type: 'Ellipse', rx: l / 2, ry: h / 2 };
  }
  if (o.forme === 'ligne') {
    return { ...commun, type: 'Line', x1: 0, y1: 0, x2: l, y2: h, fill: null };
  }
  throw new ConversionImpossible(`forme inconnue : ${o.forme}`);
}

/**
 * Un ornement est un SVG de NOTRE bibliothèque, désigné par son identifiant.
 *
 * Jamais un SVG envoyé par le client : un SVG est un document exécutable
 * (script, références sortantes, entités qui explosent en mémoire). Le
 * contrôle du contenu se fait à l'entrée de la bibliothèque
 * (`backend/ornements.verifier_svg`), pas ici — un ornement validé une fois
 * n'a pas à l'être trois cents fois par événement.
 *
 * Le texte SVG est fourni par le service, qui l'a lu sur son disque. Ce
 * module ne lit toujours rien : même règle que pour les images.
 */
function objetOrnement(o, ppp, ornements) {
  const svg = ornements[o.id];
  if (!svg) {
    throw new ConversionImpossible(
      `ornement inconnu de la bibliotheque : ${o.id}`);
  }
  return {
    type: '_ornement',
    _id: o.id,
    _svg: svg,
    _boiteOrnement: {
      x: mmEnPx(o.x, ppp),
      y: mmEnPx(o.y, ppp),
      largeur: mmEnPx(o.largeur, ppp),
      hauteur: mmEnPx(o.hauteur, ppp),
      couleur: o.couleur,
      angle: o.rotation ?? 0,
    },
  };
}

/**
 * Transforme une face du document en scène fabric.
 *
 * @param {object} doc      document VALIDÉ par carte_document.valider()
 * @param {string} face     'recto' | 'verso'
 * @param {number} ppp      résolution de sortie
 * @param {object} images   { cle: 'data:image/jpeg;base64,...' }
 * @param {object} polices  registre : { jeton: {famille, graisse, style} }
 * @param {boolean} rtl     direction de base du texte (arabe)
 * @param {object} ornements { id: '<svg .../>' } — lus par le service, pas ici
 * @returns {{scene: object, largeur: number, hauteur: number}}
 */
export function versFabric(doc, face, ppp, images = {}, polices = {}, rtl = false,
                           ornements = {}) {
  const contenu = doc.faces?.[face];
  if (!contenu) throw new ConversionImpossible(`face absente : ${face}`);

  const objets = contenu.objets.map((o) => {
    let fabrique;
    switch (o.t) {
      case 'texte':    fabrique = objetTexte(o, ppp, polices, rtl); break;
      case 'image':    fabrique = objetImage(o, ppp, images); break;
      case 'forme':    fabrique = objetForme(o, ppp); break;
      case 'ornement': fabrique = objetOrnement(o, ppp, ornements); break;
      default:
        throw new ConversionImpossible(`type d objet inconnu : ${o.t}`);
    }
    // L'ORIGINE, déclarée ici et pour tout le monde.
    //
    // Le format dit que `x, y` est le coin HAUT-GAUCHE de la boîte
    // (docs/FORMAT_DOCUMENT_CARTE.md §4). Sans ces deux propriétés, fabric
    // applique sa propre convention et place les objets par leur CENTRE :
    // toute la carte se retrouve décalée d'une demi-largeur vers la gauche,
    // photo et cadre rognés, moitié droite vide. Constaté au premier rendu
    // reel, le 2026-08-06.
    //
    // On ne dépend jamais d'un défaut de bibliothèque pour de la géométrie :
    // un défaut peut changer d'une version à l'autre, et rien ne le dirait.
    if (fabrique.type === '_ornement') {
      fabrique._boiteOrnement.miroirX = !!o.miroir_x;
      fabrique._boiteOrnement.miroirY = !!o.miroir_y;
      return fabrique;
    }
    return { ...fabrique, originX: 'left', originY: 'top',
             flipX: !!o.miroir_x, flipY: !!o.miroir_y };
  });

  return {
    // L'ordre du tableau EST l'ordre d'empilement : pas de champ `z` à
    // maintenir, donc rien qui puisse se contredire.
    scene: { version: '7', background: doc.fond.couleur, objects: objets },
    largeur: Math.round(mmEnPx(doc.format.largeur, ppp)),
    hauteur: Math.round(mmEnPx(doc.format.hauteur, ppp)),
  };
}

/**
 * Applique la politique d'ajustement d'un texte, une fois la police chargée.
 *
 * Le problème que ça résout
 * -------------------------
 * « Awa » et « Marie-Christine Ouédraogo-Kaboré » n'occupent pas la même
 * place. Une carte est composée avec le premier et envoyée à trois cents
 * personnes dont certaines portent le second. Sans règle, une carte sur trente
 * déborde — et personne ne le voit avant l'impression.
 *
 * Pourquoi ici et pas à la conversion : il faut MESURER le texte rendu, ce qui
 * exige la police chargée. La conversion ne fait que transporter la consigne.
 *
 * @param {object} objet   Textbox fabric déjà instancié
 * @param {{mode: string, hauteurMax: number, corpsMin: number}} regle
 */
export function ajusterTexte(objet, regle) {
  const { mode, hauteurMax, largeurMax, corpsMin } = regle;

  // CE QUE L'AJUSTEMENT A DÛ FAIRE — ajouté le 2026-08-08.
  //
  // Jusqu'ici cette fonction corrigeait en silence. Elle marquait bien la
  // coupe d'un « … », pour qu'un texte tronqué ne soit pas un mensonge — mais
  // personne n'était PRÉVENU. Et un « … » sur une carte, personne ne le
  // remarque : ça ressemble à une intention typographique.
  //
  // Constaté sur la structure paysage : « Awa Ouédraogo » sortait « Awa… ».
  // Le patronyme de l'invité, disparu, sur les trois habillages, et tous les
  // contrôles au vert. Aucun test ne pouvait le voir : le document est valide,
  // la géométrie est bonne, les planchers sont tenus, l'image est produite.
  // Le seul endroit du système qui SAIT est ici.
  //
  // Une correction qui ne se signale pas est une correction qui finit par
  // passer pour normale.
  const rapport = { coupe: false, retreci: false, resserre: false,
                    graphemes: false, texte: objet.text, corps: objet.fontSize };

  // Le débordement HORIZONTAL, corrigé le 2026-08-08.
  //
  // Une Textbox revient à la ligne sur les espaces, donc un texte long tient
  // toujours en largeur — sauf s'il ne contient pas d'espace là où il
  // faudrait. « Ouédraogo-Zoungrana-Compaoré » se coupe sur ses traits
  // d'union ; un nom composé saisi sans séparateur, une adresse collée, un
  // pseudonyme d'une traite ne se coupent nulle part.
  //
  // CE QUE FAIT FABRIC ALORS, ET QUI N'EST PAS CE QU'ON CROIT
  // ---------------------------------------------------------
  // Le mot ne déborde pas de la boîte : **la boîte s'élargit pour l'accueillir**.
  // `Textbox.initDimensions` finit par
  //
  //     if (this.dynamicMinWidth > this.width) this._set("width", this.dynamicMinWidth);
  //
  // C'est délibéré de leur part — dans un éditeur, la poignée suit. Ici, c'est
  // exactement le contraire de ce qu'on veut : la largeur vient du document,
  // en millimètres, et elle a été posée par rapport à un cadre et à un QR.
  //
  // La conséquence est pire qu'un simple dépassement à droite. Un texte
  // centré se centre dans la boîte ÉLARGIE : il déborde des DEUX côtés, à
  // parts égales, et rien dans la composition ne le retient.
  //
  // Et c'est ce qui rendait la première version de cette correction
  // inopérante : elle comparait la largeur d'encre à `objet.width` — une
  // largeur qui avait déjà cédé. Elle ne voyait jamais rien. Le premier
  // passage des tests dans Docker l'a dit en trois échecs.
  //
  // On mesure donc contre la largeur VOULUE, et on la réimpose à chaque essai.
  if (largeurMax && !imposerLargeur(objet, largeurMax)) {
    // On resserre d'abord — l'interlettrage négatif est le premier réflexe
    // d'un typographe, et il reste invisible jusqu'à un certain point.
    // On RETRANCHE de l'interlettrage déclaré, on ne le remplace pas : un
    // libellé composé en capitales espacées (« C É R É M O N I E ») porte un
    // interlettrage positif voulu, et l'écraser à -20 détruirait l'effet au
    // lieu de le resserrer.
    //
    // Jusqu'où resserrer : un retrait FIXE ne veut rien dire.
    //
    // La première version retranchait 20, 40, puis 60 millièmes de cadratin et
    // abandonnait. C'est presque rien sur un libellé composé à +400 — il
    // restait à +340, toujours trop large, et on tombait sur la coupe par
    // caractère alors qu'un simple resserrage suffisait largement. Les tests
    // l'ont dit au deuxième passage dans Docker.
    //
    // La bonne règle est typographique, pas numérique : **on peut toujours
    // reprendre l'approche qu'on a ajoutée, on ne peut pas beaucoup creuser
    // en dessous de zéro.** Un libellé à +400 ramené à +150 reste un libellé
    // espacé ; un texte courant descendu à -100 devient un texte où les
    // lettres se touchent. Le plancher est donc relatif à zéro, jamais à la
    // valeur déclarée.
    //
    // -40 : c'est l'ordre de grandeur où une linéale de labeur commence à se
    // souder. En dessous, couper le mot est plus honnête que l'abîmer.
    const base = objet.charSpacing || 0;
    const plancher = Math.min(0, base) - 40;
    // Dichotomie, comme pour le corps : on cherche le PLUS GRAND interlettrage
    // qui tienne, pas le premier venu. La largeur croît avec l'interlettrage,
    // donc la recherche est valide.
    let bas = plancher, haut = base, meilleur = null;
    for (let i = 0; i < 10 && bas <= haut; i++) {
      const milieu = Math.round((bas + haut) / 2);
      objet.set({ charSpacing: milieu });
      if (imposerLargeur(objet, largeurMax)) { meilleur = milieu; bas = milieu + 1; }
      else { haut = milieu - 1; }
    }
    if (meilleur !== null) {
      objet.set({ charSpacing: meilleur });
      imposerLargeur(objet, largeurMax);
      rapport.resserre = true;
    } else {
      // Toujours pas : on coupe le mot lui-même. Textbox ne sait le faire
      // qu'en découpant par caractère — la césure n'est alors pas
      // typographique, mais une césure vaut mieux qu'un mot qui traverse la
      // carte. On rend son interlettrage au texte : le resserrage ne valait
      // que s'il ÉVITAIT ce repli.
      objet.set({ charSpacing: base, splitByGrapheme: true });
      imposerLargeur(objet, largeurMax);
      rapport.graphemes = true;
    }
  }

  // Toute la suite change la composition — le corps, puis le texte lui-même —
  // et chaque `initDimensions` redonne à fabric l'occasion d'élargir la boîte.
  // On mesure donc TOUJOURS largeur réimposée, sans quoi la hauteur se calcule
  // sur un texte réparti dans une boîte qui n'existe pas.
  const remesurer = () => {
    if (largeurMax) objet.set({ width: largeurMax });
    objet.initDimensions?.();
  };

  if (!hauteurMax || objet.height <= hauteurMax) return fin(objet, rapport);

  if (mode === 'retour') {
    // La boîte grandit vers le bas : c'est le comportement natif de Textbox,
    // il n'y a rien à faire. Déclaré explicitement pour que l'absence de code
    // soit un choix lisible et non un oubli.
    return fin(objet, rapport);
  }

  if (mode === 'retrecir') {
    // Dichotomie plutôt que décrément : une carte de 300 invités provoque 300
    // ajustements, et un pas de 1 px sur un titre de 96 px en ferait 80 par
    // carte. Le résultat est identique, au pixel près.
    let bas = corpsMin;
    let haut = objet.fontSize;
    if (haut <= bas) { objet.set({ fontSize: bas }); remesurer(); return fin(objet, rapport); }
    let meilleur = bas;
    for (let i = 0; i < 12 && bas <= haut; i++) {
      const milieu = (bas + haut) / 2;
      objet.set({ fontSize: milieu });
      remesurer();
      if (objet.height <= hauteurMax) { meilleur = milieu; bas = milieu + 0.5; }
      else { haut = milieu - 0.5; }
    }
    objet.set({ fontSize: meilleur });
    remesurer();
    if (objet.height <= hauteurMax) return fin(objet, rapport);
    // Même au corps minimal, ça ne tient pas : on coupe plutôt que de laisser
    // déborder sur le reste de la carte.
  }

  // `couper` — et le repli du cas précédent. On retire des lignes par le bas
  // et on marque la coupe : un texte tronqué en silence est un mensonge.
  const lignes = objet.textLines ? [...objet.textLines] : [];
  while (lignes.length > 1 && objet.height > hauteurMax) {
    lignes.pop();
    objet.set({ text: lignes.join('\n').replace(/\s*$/, '') + '…' });
    remesurer();
    rapport.coupe = true;
  }
  // Une seule ligne, trop haute : le corps est plus grand que la boîte. Rien
  // à retirer, on rabat sur la hauteur disponible plutôt que de déborder.
  if (objet.height > hauteurMax && objet.fontSize > 1) {
    objet.set({ fontSize: Math.max(1, objet.fontSize * hauteurMax / objet.height) });
    remesurer();
  }
  return fin(objet, rapport);
}

/**
 * Clôt le rapport : ce que l'ajustement a changé, ou `null` s'il n'a rien fait.
 *
 * On compare l'ÉTAT FINAL au départ plutôt que de se fier aux drapeaux : une
 * dichotomie peut poser puis reprendre un corps, et un rapport qui décrirait
 * les tentatives au lieu du résultat serait du bruit.
 */
function fin(objet, rapport) {
  rapport.retreci = objet.fontSize < rapport.corps - 0.01;
  if (!rapport.coupe && !rapport.retreci && !rapport.resserre
      && !rapport.graphemes) return null;
  return {
    coupe: rapport.coupe,
    retreci: rapport.retreci,
    resserre: rapport.resserre,
    graphemes: rapport.graphemes,
    avant: rapport.texte,
    apres: objet.text,
    corps_avant: Math.round(rapport.corps * 10) / 10,
    corps_apres: Math.round(objet.fontSize * 10) / 10,
  };
}

/**
 * Réimpose la largeur voulue et dit si le texte l'a acceptée.
 *
 * `objet.width` n'est PAS une contrainte pour fabric : c'est une valeur de
 * départ qu'il relève si un mot ne tient pas (voir le commentaire dans
 * `ajusterTexte`). On la repose donc avant chaque mesure, puis on regarde si
 * elle a tenu — si fabric l'a relevée, c'est qu'un mot déborde encore.
 *
 * Lire `objet.width` après `initDimensions` suffit : c'est là que fabric
 * décide. Inutile de reparcourir les lignes.
 *
 * @returns {boolean} vrai si le texte tient dans la largeur demandée
 */
function imposerLargeur(objet, largeurMax) {
  objet.set({ width: largeurMax });
  objet.initDimensions?.();
  // Une demi-unité de tolérance : les arrondis de mesure ne sont pas un
  // débordement, et les corriger déclencherait un resserrage inutile.
  return objet.width <= largeurMax + 0.5;
}

/**
 * Cadre une image chargée dans sa boîte cible.
 * Appelé par le service une fois les dimensions natives connues.
 */
export function ajusterImage(objetFabric, boite) {
  const { largeur, hauteur, cadrage, zoom, decalageX, decalageY } = boite;
  const nx = objetFabric.width;
  const ny = objetFabric.height;
  if (!nx || !ny) return;

  const k = cadrage === 'contenir'
    ? Math.min(largeur / nx, hauteur / ny)
    : Math.max(largeur / nx, hauteur / ny);

  objetFabric.set({ scaleX: k * zoom, scaleY: k * zoom });

  const debordeX = Math.max(0, nx * k * zoom - largeur);
  const debordeY = Math.max(0, ny * k * zoom - hauteur);
  objetFabric.set({
    left: objetFabric.left - debordeX * (decalageX / 100),
    top: objetFabric.top - debordeY * (decalageY / 100),
    clipPath: null,
  });
}

/**
 * Instancie un ornement : charge le SVG, le met a l'echelle, le recolore.
 *
 * Les outils fabric sont INJECTES, pas importes : ce module doit rester
 * importable par l'editeur navigateur, qui n'a pas `fabric/node`. Et les deux
 * fonctions ne vivent pas au meme endroit — `loadSVGFromString` est au niveau
 * superieur, `groupSVGElements` sous `util` (verifie le 2026-08-07, apres
 * l'avoir suppose de travers).
 *
 * Le recolorage est TOTAL : chaque forme recoit la couleur du document. C'est
 * possible parce qu'un ornement de la bibliotheque ne declare aucune couleur
 * (fill et stroke valent none ou currentColor, verifie a l'entree). Un
 * ornement ne peut donc pas faire entrer une couleur en fraude, et la palette
 * d'un modele ne ment jamais.
 *
 * Mise a l'echelle UNIFORME et centree : un ornement etire dans un seul axe
 * a des courbes ovalisees et des traits d'epaisseur inegale. Mieux vaut une
 * marge que des cercles ecrases.
 */
/**
 * Instancie l'attente d'un emplacement de photo vide.
 *
 * Même contrat que `instancierOrnement` : les CLASSES fabric arrivent par
 * l'appelant. Ce module ne les importe pas — il doit rester chargeable dans
 * un navigateur qui n'a pas `fabric/node`, et cette règle est ce qui garantit
 * qu'il reste testable sans serveur.
 *
 * Le dessin : un cadre pointillé, et des diagonales à 45°. Rien d'esthétique,
 * et c'est voulu — une attente qui ferait joli serait laissée en place.
 */
export function instancierEmplacementVide(outils, spec) {
  const { Rect, Line, Group } = outils;
  if (!Rect || !Line || !Group) {
    throw new ConversionImpossible(
      'classes fabric manquantes : le service doit fournir { Rect, Line, Group }');
  }
  const { width: L, height: H } = spec;
  const { pas, epaisseur } = spec._hachure;
  const encre = '#9AA0A6';

  const traits = [];
  // Diagonales à 45° : on balaie de -H à L pour que les coins soient couverts.
  for (let d = -H; d < L; d += pas) {
    const x1 = Math.max(d, 0);
    const y1 = Math.max(-d, 0);
    const x2 = Math.min(d + H, L);
    const y2 = Math.min(L - d, H);
    traits.push(new Line([x1, y1, x2, y2], {
      stroke: encre, strokeWidth: epaisseur, opacity: 0.35,
      selectable: false, evented: false,
    }));
  }
  // Le cadre par-dessus la hachure : il ferme la forme et dit où s'arrête
  // l'emplacement, ce que des diagonales seules ne disent pas.
  traits.push(new Rect({
    left: 0, top: 0, width: L, height: H,
    fill: 'transparent', stroke: encre, strokeWidth: epaisseur * 2,
    strokeDashArray: [pas / 2, pas / 2],
    selectable: false, evented: false,
  }));

  const groupe = new Group(traits, {
    originX: 'left', originY: 'top',
    left: spec.left, top: spec.top,
    angle: spec.angle || 0,
    selectable: false, evented: false, objectCaching: false,
  });
  // Le groupe est cadré sur son contenu, qui peut déborder d'un demi-trait :
  // on le force à la boîte du document, sinon un emplacement de 40 mm en
  // occuperait 40,3 et l'aperçu mentirait d'un tiers de millimètre.
  groupe.set({ width: L, height: H, left: spec.left, top: spec.top });
  return groupe;
}


export async function instancierOrnement(outils, boite, svg) {
  const { charger, grouper } = outils;
  if (typeof charger !== 'function' || typeof grouper !== 'function') {
    throw new ConversionImpossible(
      'outils SVG manquants : le service doit fournir ' +
      '{ charger: loadSVGFromString, grouper: util.groupSVGElements }');
  }

  const charge = await charger(svg);
  const objets = (charge?.objects || []).filter(Boolean);
  if (!objets.length) {
    // Le message dit ce qu'on a RECU, pas seulement ce qui manque : sans ca,
    // un changement de forme de retour dans fabric donnerait « undefined is
    // not a function » trente lignes plus loin.
    throw new ConversionImpossible(
      `ornement vide apres chargement (cles recues : ` +
      `${Object.keys(charge || {}).join(', ') || 'aucune'})`);
  }
  const groupe = grouper(objets, charge.options);

  // Un CADRE epouse sa boite ; une FIGURE garde ses proportions.
  // Letterboxe, un cadre laisse des marges inegales visibles et son interieur
  // ne descend plus la ou le modele l'attend. Etiree, une figure ovalise ses
  // cercles. Voir ornements/registre.json (_mise_a_l_echelle).
  const remplir = boite.remplir === true;
  const kx = remplir ? boite.largeur / groupe.width
                     : Math.min(boite.largeur / groupe.width,
                                boite.hauteur / groupe.height);
  const ky = remplir ? boite.hauteur / groupe.height : kx;
  groupe.set({
    originX: 'left', originY: 'top',
    scaleX: kx, scaleY: ky,
    left: boite.x + (boite.largeur - groupe.width * kx) / 2,
    top: boite.y + (boite.hauteur - groupe.height * ky) / 2,
    angle: boite.angle,
    flipX: !!boite.miroirX,
    flipY: !!boite.miroirY,
    objectCaching: false,
    // Sans ceci, reduire un ornement amincit ses traits jusqu a les faire
    // disparaitre a l impression. L epaisseur reste celle du dessin.
    strokeUniform: true,
  });

  const recolorer = (o) => {
    if (o.stroke) o.set({ stroke: boite.couleur });
    if (o.fill && o.fill !== 'none') o.set({ fill: boite.couleur });
    (o._objects || []).forEach(recolorer);
  };
  recolorer(groupe);
  return groupe;
}

/**
 * ASSEMBLE la scène sur un canevas — L'UNIQUE assemblage du produit.
 *
 * Jusqu'au 2026-10-29, cet enchaînement vivait dans `serveur.mjs` : ordre
 * des calques, ornements, emplacement vide, ajustement des images et des
 * textes. Le module de CONVERSION était partagé, l'ASSEMBLAGE ne l'était pas.
 * Le navigateur (ADR-005) aurait dû le réécrire, et deux assemblages finissent
 * toujours par diverger — un ornement posé au-dessus ici, en dessous là.
 *
 * Déplacé ici sans changement de logique : le serveur et le navigateur
 * appellent cette fonction, avec leurs propres classes fabric injectées
 * (`fabric/node` d'un côté, `fabric` de l'autre). Ce module continue de ne
 * rien importer, ne rien lire, ne rien appeler par lui-même.
 *
 * Renvoie les ajustements de texte — ce qu'il a fallu faire pour que ça
 * tienne. Le canevas n'est PAS rendu ici : chaque appelant décide quand.
 */
export async function peuplerScene(canvas, scene, outils, metasOrnements = {}) {
  const { FabricImage, Group, Line, Rect, util, loadSVGFromString } = outils || {};
  if (!FabricImage || !Group || !Line || !Rect || !util || !loadSVGFromString) {
    throw new ConversionImpossible(
      'classes fabric manquantes : fournir { FabricImage, Group, Line, Rect, ' +
      'util, loadSVGFromString }');
  }
  // Images et textes demandent tous deux un traitement APRÈS instanciation :
  // l'un dépend des dimensions natives du fichier, l'autre des métriques de
  // la police. On met les consignes de côté avant d'appeler fabric, qui
  // refuserait des propriétés inconnues.
  // Les ornements ne passent pas par `enlivenObjects` : leur chargement est
  // asynchrone et produit un groupe, pas un objet declaratif. On garde leur
  // PLACE dans la pile pour que l'ordre d'empilement du document soit
  // respecte — un cadre pose sous une photo n'est pas un cadre pose dessus.
  //
  // `_emplacement_vide` suit le meme chemin que `_ornement` : ce sont les deux
  // types que fabric ne sait pas instancier depuis une declaration. Ils
  // gardent leur PLACE dans la pile — un emplacement de photo pose sous un
  // cadre doit rester sous le cadre.
  const plan = scene.objects.map((o) => {
    if (o.type === '_ornement') return { ornement: o };
    if (o.type === '_emplacement_vide') return { vide: o };
    return { boite: o._boite ?? null, regle: o._ajustement ?? null, brut: o };
  });
  for (const e of plan) {
    if (e.brut) { delete e.brut._boite; delete e.brut._ajustement; }
  }

  const declaratifs = plan.filter((e) => e.brut).map((e) => e.brut);
  const vivants = await util.enlivenObjects(declaratifs);
  canvas.backgroundColor = scene.background;

  // Ce que l'ajustement a dû faire pour que ça tienne. Voir `ajusterTexte` :
  // une correction qui ne se signale pas finit par passer pour normale.
  const ajustements = [];
  let k = 0;
  for (const e of plan) {
    if (e.vide) {
      canvas.add(instancierEmplacementVide({ Rect, Line, Group }, e.vide));
      continue;
    }
    if (e.ornement) {
      const meta = metasOrnements[e.ornement._id] || {};
      canvas.add(await instancierOrnement(
        { charger: loadSVGFromString, grouper: util.groupSVGElements },
        { ...e.ornement._boiteOrnement,
          remplir: meta.mise_a_l_echelle === 'remplir' },
        e.ornement._svg));
      continue;
    }
    const obj = vivants[k++];
    if (e.boite && obj instanceof FabricImage) ajusterImage(obj, e.boite);
    if (e.regle) {
      const r = ajusterTexte(obj, e.regle);
      if (r) ajustements.push(r);
    }
    canvas.add(obj);
  }
  return ajustements;
}
