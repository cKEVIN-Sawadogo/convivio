// LES POLICES DU STUDIO — les mêmes fichiers que le service de rendu.
//
// ADR-005 §2.2 : à police et version de fabric identiques, les mesures de
// texte sont identiques. « Identiques » veut dire LES MÊMES OCTETS : le
// navigateur charge par `FontFace` les fichiers du registre, servis par
// `/api/studio/polices/<fichier>`, et jamais une police système ou une
// Google Font du même nom — dont la version, donc les chasses, diffèrent.
//
// SEULES LES POLICES DE LA CARTE SONT CHARGÉES. Le registre en compte dix-huit,
// dont Noto Sans SC : 10 Mo à lui seul. Les charger toutes à l'ouverture
// ferait attendre un organisateur francophone pour des glyphes chinois.
//
// UNE POLICE QUI NE S'APPLIQUE PAS EST UNE PANNE, PAS UN DÉTAIL.
// Le navigateur, comme node-canvas, retombe en silence sur une autre fonte.
// La carte s'afficherait, juste — sauf que chaque retour à la ligne serait
// calculé dans la mauvaise police, et la carte imprimée ne serait pas celle
// que l'organisateur a validée. On VÉRIFIE donc que chaque police est
// réellement employée (`appliquee`), et l'appelant refuse le rendu local si
// une seule manque : il retombe sur l'aperçu serveur, lent mais vrai.

// Un texte par écriture : une police arabe mesurée sur du latin retomberait
// glyphe par glyphe sur une autre fonte, et la vérification mentirait.
const ECHANTILLONS = {
  latin: "Awa Ba Ouedraogo",
  arabe: "مرحبا بكم في حفلنا",
  chinois: "欢迎光临我们的婚礼",
};

export function echantillon(police) {
  const s = police.scripts || [];
  if (s.includes("latin")) return ECHANTILLONS.latin;
  if (s.includes("arabe")) return ECHANTILLONS.arabe;
  if (s.includes("chinois")) return ECHANTILLONS.chinois;
  return ECHANTILLONS.latin;
}

// La chaîne CSS que fabric construit lui-même pour un Textbox : style,
// graisse, corps, famille. La vérification interroge donc la police exacte
// que le rendu demandera.
const prefixe = (police, px) =>
  `${police.style === "italic" ? "italic " : ""}${police.graisse === "bold" ? "bold " : ""}${px}px`;

export function cssPolice(police, px, repli) {
  return `${prefixe(police, px)} "${police.famille}"${repli ? `, ${repli}` : ""}`;
}

// La même demande, SANS la police : ce que donne le repli seul.
const cssRepli = (police, px, repli) => `${prefixe(police, px)} ${repli}`;

/**
 * La police est-elle VRAIMENT employée ?
 *
 * Si elle l'est, le même texte mesure la même largeur quelle que soit la
 * fonte de repli déclarée derrière elle. Si elle ne l'est pas, chaque repli
 * s'applique, et `monospace` n'a pas la chasse de `serif`.
 *
 * `mesurer(css, texte)` → largeur en pixels (un contexte 2D, en pratique).
 */
export function appliquee(police, mesurer) {
  const t = echantillon(police);
  const a = mesurer(cssPolice(police, 40, "monospace"), t);
  const b = mesurer(cssPolice(police, 40, "serif"), t);
  const ra = mesurer(cssRepli(police, 40, "monospace"), t);
  const rb = mesurer(cssRepli(police, 40, "serif"), t);
  // Un environnement où monospace et serif se confondent ne permet pas la
  // comparaison croisée : on se rabat sur « différent du repli ».
  if (ra === rb) return a !== ra;
  return a === b;
}

/** Les polices du registre qu'emploient les textes de ces documents. */
export function policesDe(documents, polices) {
  const parJeton = new Map(polices.map((p) => [p.jeton, p]));
  const jetons = new Set();
  for (const d of documents) {
    for (const f of Object.values(d.faces || {})) {
      for (const o of f.objets || []) if (o.t === "texte") jetons.add(o.police);
    }
  }
  const inconnues = [...jetons].filter((j) => !parJeton.has(j));
  return { polices: [...jetons].filter((j) => parJeton.has(j)).map((j) => parJeton.get(j)),
           inconnues };
}

/**
 * Un chargeur, à créer UNE fois par page : une police déjà chargée ne se
 * recharge pas quand on passe du recto au verso.
 *
 * `env` : `{ base, FontFace, fonts, mesurer }` — le navigateur en production,
 * des doublures dans les tests.
 */
export function creerChargeur(env) {
  const charges = new Map();   // jeton → Promise<null | raison>

  const chargerUne = (p) => {
    if (!charges.has(p.jeton)) {
      // `Promise.resolve().then` et non une fonction async appelée tout de
      // suite : si `new FontFace` levait de façon SYNCHRONE, l'oubli de
      // l'échec (plus bas) s'exécuterait AVANT l'inscription ci-dessous, et
      // l'échec resterait en cache pour toute la session.
      const promesse = Promise.resolve().then(async () => {
        try {
          const face = new env.FontFace(p.famille, `url("${env.base}${p.url}")`,
                                        { weight: p.graisse || "normal",
                                          style: p.style || "normal" });
          await face.load();
          env.fonts.add(face);
          return null;
        } catch (e) {
          // On oublie l'échec : une coupure réseau ne doit pas condamner la
          // police pour toute la session. Le prochain rendu réessaiera.
          charges.delete(p.jeton);
          return `fichier illisible ou injoignable (${e?.message || e})`;
        }
      });
      charges.set(p.jeton, promesse);
    }
    return charges.get(p.jeton);
  };

  return async function charger(polices) {
    const nouvelles = polices.filter((p) => !charges.has(p.jeton)).length;
    const raisons = await Promise.all(polices.map(chargerUne));
    const echecs = [];
    polices.forEach((p, i) => {
      if (raisons[i]) echecs.push({ jeton: p.jeton, raison: raisons[i] });
      else if (!appliquee(p, env.mesurer)) {
        echecs.push({ jeton: p.jeton, raison: "chargée mais non appliquée" });
      }
    });
    // `nouvelles` : combien de polices CET appel a fait entrer. L'appelant
    // vide alors le cache de chasses de fabric (voir useRenduLocal).
    return { echecs, nouvelles };
  };
}

/** L'environnement réel du navigateur. */
export function environnementNavigateur(base) {
  const ctx = document.createElement("canvas").getContext("2d");
  return {
    base,
    FontFace: window.FontFace,
    fonts: document.fonts,
    mesurer: (css, texte) => { ctx.font = css; return ctx.measureText(texte).width; },
  };
}
