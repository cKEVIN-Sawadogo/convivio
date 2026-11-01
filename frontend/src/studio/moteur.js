// LE RENDU DANS LE NAVIGATEUR — le même moteur que le serveur (ADR-005 §2).
//
// Ce fichier n'importe NI fabric NI le module partagé : la page les lui
// passe (`fabric`, `moteur`). Deux raisons :
//   · fabric pèse 94 Ko compressés ; il ne doit entrer que dans le chunk du
//     studio, jamais dans celui que charge un invité ;
//   · le test (`tests/moteur.test.mjs`) passe le VRAI module partagé et une
//     doublure de fabric — sous Node, fabric exige `canvas`, que le front
//     n'installe pas (`npm ci --ignore-scripts`).
//
// Ce qui se passe ici, dans l'ordre, et rien d'autre :
//   1. personnaliser le document pour le spécimen (comme `carte_rendu`) ;
//   2. convertir en scène (`versFabric`, le même appel que `serveur.mjs`) ;
//   3. assembler (`peuplerScene`, la même fonction que `serveur.mjs`).
// Le QR n'est pas dessiné : côté serveur aussi il est posé APRÈS, par Pillow
// (ADR-004 §3). La page dessine à sa place un calque cadenassé.
import { personnaliser } from "./personnaliser.js";

const MM_PAR_POUCE = 25.4;
// En dessous, les déliés d'une calligraphie s'effacent à l'écran et l'on
// juge mal la carte ; au-dessus, le coût grimpe sans gain visible.
export const PPP_MIN = 48;
export const PPP_MAX = 300;

/** La résolution qui remplit `largeurPx` pixels d'écran avec la carte. */
export function pppPour(largeurPx, format) {
  const ppp = largeurPx / (format.largeur / MM_PAR_POUCE);
  return Math.min(PPP_MAX, Math.max(PPP_MIN, Math.round(ppp)));
}

/** Ce que `versFabric` attend, tiré de la palette — une fois par page. */
export function ressourcesDepuisPalette(palette) {
  const polices = Object.fromEntries((palette.polices || []).map((p) => [p.jeton, {
    famille: p.famille, graisse: p.graisse, style: p.style, scripts: p.scripts,
  }]));
  const ornements = {};
  const metas = {};
  for (const [id, o] of Object.entries(palette.ornements_moteur || {})) {
    ornements[id] = o.svg;
    metas[id] = { mise_a_l_echelle: o.mise_a_l_echelle };
  }
  return { polices, ornements, metas };
}

/** Les clés d'image qu'il faut fournir pour rendre cette face. */
export function clesImages(doc, face) {
  return [...new Set((doc.faces?.[face]?.objets || [])
    .filter((o) => o.t === "image" && o.cle).map((o) => o.cle))];
}

/**
 * Rend une face dans un canevas HORS ÉCRAN et le renvoie.
 *
 * Hors écran parce que l'assemblage est asynchrone (images, SVG) : rendu
 * directement dans le canevas visible, la carte s'effacerait à chaque
 * pixel de glisser le temps que les images se rechargent. L'appelant
 * recopie le résultat d'un coup, puis appelle `liberer()`.
 */
export async function rendreCarte({
  fabric, moteur, creerCanevas, document, face, ressources, registre,
  personnalisation, images, largeurPx,
}) {
  const { valeurs = {}, langue = "fr", rtl = false } = personnalisation || {};
  const doc = personnaliser(document, face, valeurs, langue, registre);
  const ppp = pppPour(largeurPx, doc.format);
  const { scene, largeur, hauteur } = moteur.versFabric(
    doc, face, ppp, images, ressources.polices, !!rtl, ressources.ornements);

  const element = creerCanevas();
  const canvas = new fabric.StaticCanvas(element, {
    width: largeur, height: hauteur,
    // Le canevas EST l'image : pas de mise à l'échelle Retina cachée, la
    // résolution est déjà choisie par `ppp` (densité d'écran comprise).
    enableRetinaScaling: false,
    renderOnAddRemove: false,
  });
  try {
    const ajustements = await moteur.peuplerScene(canvas, scene, {
      FabricImage: fabric.FabricImage, Group: fabric.Group, Line: fabric.Line,
      Rect: fabric.Rect, util: fabric.util, loadSVGFromString: fabric.loadSVGFromString,
    }, ressources.metas);
    canvas.renderAll();
    return { element, ajustements, largeur, hauteur, ppp, document: doc,
             liberer: () => canvas.dispose() };
  } catch (e) {
    canvas.dispose();
    throw e;
  }
}
