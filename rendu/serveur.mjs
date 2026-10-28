/**
 * Service de rendu — la zone d'annonce, et rien d'autre (ADR-004).
 *
 * Ce que ce service NE fait pas, et c'est l'essentiel
 * ---------------------------------------------------
 * Il ne pose pas le QR. Il ne connaît ni la base, ni les invités, ni les clés
 * HMAC, ni le stockage. Il ne sort pas sur le réseau. Il reçoit un document
 * déjà validé par `carte_document.py`, avec les images déjà inlinées par
 * l'appelant, et il rend une image.
 *
 * Le bloc d'accès — QR signé, nom, code — est tamponné ensuite par Pillow,
 * côté Python. C'est la frontière de registre de l'ADR-004 §3, rendue
 * physique : le registre A ne traverse jamais cette dépendance. Si ce service
 * était un jour compromis, il ne pourrait ni forger un QR, ni lire une liste
 * d'invités, ni joindre quoi que ce soit.
 *
 * Aucune dépendance hors fabric : le serveur HTTP est celui de Node.
 * Une dépendance de confort ici serait une dette d'exploitation à vie.
 */

import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { StaticCanvas, FabricImage, Group, Line, Rect, util, loadSVGFromString }
  from 'fabric/node';
import { createCanvas, registerFont } from 'canvas';

import { versFabric, ajusterImage, ajusterTexte, instancierOrnement,
         instancierEmplacementVide,
         ConversionImpossible } from './document-vers-fabric.mjs';

const PORT = Number(process.env.PORT || 5001);

// Chemin relatif au MODULE, jamais au répertoire courant.
//
// `./polices` fonctionnait dans l'image Docker (où le dossier est copié à
// côté du script) et nulle part ailleurs : en développement il est un cran
// au-dessus, et `node rendu/serveur.mjs` lancé depuis la racine échouait
// aussi. Un chemin relatif au cwd fait dépendre le démarrage de l'endroit
// d'où l'on tape la commande.
const ICI = dirname(fileURLToPath(import.meta.url));
const CANDIDATS_POLICES = [join(ICI, 'polices'), join(ICI, '..', 'polices')];
const DOSSIER_POLICES = process.env.DOSSIER_POLICES
  || CANDIDATS_POLICES.find(existsSync)
  || CANDIDATS_POLICES[0];
const MAX_OCTETS = Number(process.env.MAX_OCTETS || 8 * 1024 * 1024);
const DELAI_MS = Number(process.env.DELAI_MS || 20_000);
const PPP_MAX = 600;

// --- Polices ----------------------------------------------------------------
//
// Le registre est la SOURCE UNIQUE, lue aussi par `carte_document.py`. Deux
// listes tenues à la main auraient dérivé, et une police déclarée d'un côté
// mais absente de l'autre fait retomber fabric sur une autre fonte — en
// silence. Le rendu cesserait de correspondre à ce que l'organisateur a vu.

function chargerPolices() {
  if (!existsSync(DOSSIER_POLICES)) {
    throw new Error(
      `dossier de polices introuvable : ${DOSSIER_POLICES}\n` +
      `  cherché dans : ${CANDIDATS_POLICES.join('\n                 ')}\n` +
      `  forcer avec la variable DOSSIER_POLICES, ou lancer\n` +
      `  scripts/telecharger_polices.py (voir polices/README.md)`);
  }
  const cheminRegistre = join(DOSSIER_POLICES, 'registre.json');
  if (!existsSync(cheminRegistre)) {
    throw new Error(`registre introuvable : ${cheminRegistre}`);
  }
  const registre = JSON.parse(readFileSync(cheminRegistre, 'utf8'));

  const manquantes = [];
  for (const [jeton, entree] of Object.entries(registre.polices)) {
    if (!entree.licence) {
      // Une police sans licence documentée ne rentre pas. La contrainte est
      // ici plutôt que dans une note de bas de page : elle empêche, elle ne
      // rappelle pas.
      throw new Error(`police « ${jeton} » sans licence dans le registre`);
    }
    if (!entree.famille) {
      throw new Error(`police « ${jeton} » sans nom de famille réel`);
    }
    const chemin = join(DOSSIER_POLICES, entree.fichier);
    if (!existsSync(chemin)) { manquantes.push(entree.fichier); continue; }
    // Tentative, pas garantie. `registerFont` fonctionne sur certaines
    // plateformes et pas sur d'autres : sous Windows il lit le fichier, en
    // extrait le nom, puis échoue à le charger (vérifié le 2026-08-06 avec
    // diagnostic-polices.mjs). La voie fiable est l'installation système,
    // faite par le Dockerfile ; ceci ne fait que dépanner en développement.
    try { registerFont(chemin, { family: entree.famille }); } catch { /* voir ci-dessus */ }
  }

  if (manquantes.length) {
    // On refuse de démarrer plutôt que de rendre des cartes dans une police
    // qui n'est pas celle qu'a vue l'organisateur. Un service qui démarre en
    // mentant est pire qu'un service qui ne démarre pas.
    throw new Error(
      `polices déclarées mais absentes : ${manquantes.join(', ')}. ` +
      `Lancer scripts/telecharger_polices.py (voir polices/README.md).`);
  }
  return registre.polices;
}

/**
 * Les polices s'appliquent-elles VRAIMENT ?
 *
 * node-canvas ne signale rien quand il ne trouve pas une famille : il retombe
 * sur sa fonte par défaut et rend la carte comme si de rien n'était. C'est la
 * pire sorte de panne — silencieuse, invisible aux tests, et découverte à
 * l'impression.
 *
 * Le contrôle est indirect mais décisif : deux familles très différentes
 * doivent donner deux largeurs différentes pour la même chaîne. Si elles
 * s'égalent, elles sont rendues par la même fonte, donc par le repli.
 */
function verifierPolicesAppliquees(polices) {
  const ctx = createCanvas(8, 8).getContext('2d');
  const largeur = (p) => {
    ctx.font = `${p.style === 'italic' ? 'italic ' : ''}` +
               `${p.graisse === 'bold' ? 'bold ' : ''}40px "${p.famille}"`;
    return +ctx.measureText('Awa Ba Ouedraogo').width.toFixed(2);
  };
  const repli = (() => { ctx.font = '40px sans-serif';
                         return +ctx.measureText('Awa Ba Ouedraogo').width.toFixed(2); })();

  const mesures = Object.entries(polices)
    .filter(([, p]) => (p.scripts || []).includes('latin'))
    .map(([jeton, p]) => [jeton, largeur(p)]);
  const distinctes = new Set(mesures.map(([, l]) => l)).size;

  if (distinctes > 2) return { ok: true, repli, distinctes };

  const detail = mesures.map(([j, l]) => `    ${j.padEnd(22)} ${l}`).join('\n');
  const message =
    'les polices ne sont PAS appliquées : les familles ne se distinguent pas.\n' +
    `  repli (sans-serif) : ${repli}\n${detail}\n` +
    '  En production, le Dockerfile installe les polices dans le système.\n' +
    '  En développement local, installer les polices de polices/ dans le\n' +
    '  système, ou passer AUTORISER_POLICES_DE_REPLI=1 en sachant que les\n' +
    '  cartes produites ne seront PAS celles que verra un organisateur.';

  if (process.env.AUTORISER_POLICES_DE_REPLI === '1') {
    console.warn('ATTENTION : ' + message);
    return { ok: false, repli, distinctes };
  }
  throw new Error(message);
}

// --- Rendu ------------------------------------------------------------------

async function rendre({ document: doc, face = 'recto', ppp = 150, images = {}, rtl = false }) {
  if (!doc || typeof doc !== 'object') throw new ConversionImpossible('document manquant');
  if (!Number.isFinite(ppp) || ppp <= 0 || ppp > PPP_MAX) {
    throw new ConversionImpossible(`ppp hors bornes : ${ppp}`);
  }

  const { scene, largeur, hauteur } =
    versFabric(doc, face, ppp, images, POLICES, !!rtl, ORNEMENTS);
  const canvas = new StaticCanvas(null, { width: largeur, height: hauteur });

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
      const meta = METAS_ORNEMENTS[e.ornement._id] || {};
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

  canvas.renderAll();

  // JAMAIS toSVG() : les deux XSS connues de fabric sont dans la
  // sérialisation SVG (ADR-004 §2.1, règle 2). Cette chaîne sort du PNG.
  const noeud = canvas.getNodeCanvas?.();
  if (!noeud) throw new Error('sortie PNG indisponible sur ce canvas');
  const png = noeud.toBuffer('image/png');

  canvas.dispose();
  return { png, largeur, hauteur, ajustements };
}

// --- HTTP -------------------------------------------------------------------

function lireCorps(req) {
  return new Promise((resolve, reject) => {
    let taille = 0;
    const morceaux = [];
    req.on('data', (c) => {
      taille += c.length;
      if (taille > MAX_OCTETS) {
        reject(Object.assign(new Error('corps trop volumineux'), { code: 413 }));
        req.destroy();
        return;
      }
      morceaux.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(morceaux)));
    req.on('error', reject);
  });
}

const json = (res, code, corps) => {
  const b = Buffer.from(JSON.stringify(corps));
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8',
                        'Content-Length': b.length });
  res.end(b);
};

function chargerOrnements() {
  // Le DOSSIER est celui des ornements, a cote de celui des polices. Meme
  // discipline : registre = source unique, lu aussi par carte_document.py.
  const dossier = [join(ICI, 'ornements'), join(ICI, '..', 'ornements')]
    .find(existsSync);
  if (!dossier) {
    throw new Error('dossier des ornements introuvable (ornements/)');
  }
  const registre = JSON.parse(
    readFileSync(join(dossier, 'registre.json'), 'utf8'));
  // La consigne d'echelle voyage avec le SVG : le convertisseur ne lit rien.
  METAS_ORNEMENTS = registre.ornements;
  const svgs = {};
  const manquants = [];
  for (const [ident, e] of Object.entries(registre.ornements)) {
    const chemin = join(dossier, e.fichier);
    if (!existsSync(chemin)) { manquants.push(e.fichier); continue; }
    svgs[ident] = readFileSync(chemin, 'utf8');
  }
  if (manquants.length) {
    // Meme regle que pour les polices : plutot ne pas demarrer que rendre une
    // carte a laquelle il manque un element, sans que personne ne le sache.
    throw new Error(`ornements declares mais absents : ${manquants.join(', ')}`);
  }
  return svgs;
}

const POLICES = chargerPolices();
let METAS_ORNEMENTS = {};
const ORNEMENTS = chargerOrnements();
const etatPolices = verifierPolicesAppliquees(POLICES);

const serveur = createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/sante') {
    return json(res, 200, { ok: true, polices: Object.keys(POLICES).length,
                            ornements: Object.keys(ORNEMENTS).length,
                            appliquees: etatPolices.ok });
  }
  if (req.method !== 'POST' || req.url !== '/rendre') {
    return json(res, 404, { erreur: 'route inconnue' });
  }

  let minuteur;
  try {
    const corps = await lireCorps(req);
    const demande = JSON.parse(corps.toString('utf8'));

    // Un document pathologique doit échouer, pas geler la file de rendu :
    // 300 invités passent par ici pour un seul événement.
    const rendu = await Promise.race([
      rendre(demande),
      new Promise((_, rej) => {
        minuteur = setTimeout(
          () => rej(Object.assign(new Error('rendu trop long'), { code: 504 })),
          DELAI_MS);
      }),
    ]);

    // Le rapport d'ajustement voyage dans un EN-TÊTE, pas dans le corps : le
    // corps est le PNG, et le contrat d'un appelant qui veut juste une image
    // ne doit pas changer parce qu'on s'est mis à rendre des comptes.
    //
    // Base64 parce qu'un en-tête HTTP est limité à l'ASCII et qu'un nom propre
    // porte des accents — « Ouédraogo » dans un en-tête brut casse le
    // transport, silencieusement chez certains intermédiaires.
    const entetes = {
      'Content-Type': 'image/png',
      'Content-Length': rendu.png.length,
      'X-Taille': `${rendu.largeur}x${rendu.hauteur}`,
    };
    if (rendu.ajustements.length) {
      entetes['X-Ajustements'] =
        Buffer.from(JSON.stringify(rendu.ajustements), 'utf8').toString('base64');
    }
    res.writeHead(200, entetes);
    res.end(rendu.png);
  } catch (e) {
    const code = e.code === 413 ? 413
               : e.code === 504 ? 504
               : e instanceof ConversionImpossible ? 400
               : 500;
    // Le message part à l'appelant, qui est notre backend, pas un invité.
    // Il ne contient aucune donnée personnelle : ce service n'en voit aucune.
    json(res, code, { erreur: e.message });
  } finally {
    clearTimeout(minuteur);
  }
});

serveur.listen(PORT, () => {
  console.log(`rendu: ecoute sur ${PORT}, ${Object.keys(POLICES).length} polices, `
    + `${Object.keys(ORNEMENTS).length} ornements, `
    + `${etatPolices.distinctes} largeurs distinctes`
    + (etatPolices.ok ? '' : ' — REPLI ACTIF, cartes non conformes'));
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => serveur.close(() => process.exit(0)));
}
