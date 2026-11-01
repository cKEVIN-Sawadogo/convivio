// Un scénario du geste complet, dans un DOM neuf. Écrit un JSON sur stdout.
//   node scenario.cjs <bundle> <deposer|annuler|retirer>
const path = require("node:path");
const { JSDOM } = require("jsdom");
const [bundle, nom] = process.argv.slice(2);

const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: "http://localhost/", pretendToBeVisual: true });
const w = dom.window;
for (const k of ["window","document","navigator","localStorage","sessionStorage","HTMLElement","Element","Node",
  "getComputedStyle","requestAnimationFrame","cancelAnimationFrame","MutationObserver","CustomEvent","Event",
  "KeyboardEvent","MouseEvent","DOMParser","SVGElement","DocumentFragment","HTMLImageElement","Image","FormData","File","Blob"])
  if (w[k] !== undefined) try { global[k] = typeof w[k] === "function" && !/^[A-Z]/.test(k) ? w[k].bind(w) : w[k]; } catch {}
w.matchMedia = global.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
global.ResizeObserver = w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
global.URL.createObjectURL = () => "blob:apercu"; global.URL.revokeObjectURL = () => {};
w.localStorage.setItem("langue", "fr");     // textes déterministes

// Le FAUX SERVEUR : il enregistre chaque appel pour qu'on vérifie ce qui part.
const appels = [];
global.fetch = w.fetch = async (url, opts = {}) => {
  const corps = opts.body instanceof w.FormData ? "FormData" : opts.body ? JSON.parse(opts.body) : null;
  appels.push({ url: String(url), methode: opts.method || "GET", corps });
  const rep = (d) => ({ ok: true, status: 200, json: async () => d, headers: { get: () => null }, blob: async () => new w.Blob(["x"]) });
  if (String(url).endsWith("/carte/images")) return rep({ cle: "ev1/carte/abc123.jpg", largeur_px: 800, hauteur_px: 600 });
  if (opts.method === "PUT") return rep({ document: corps.document, maj_le: "t1", avertissements: [], emplacements_vides: [] });
  return rep({});
};
const erreurs = [];
console.error = (...a) => erreurs.push(a.map(String).join(" ").slice(0, 300));
console.warn = () => {};

const etat = require(path.join(__dirname, "etat-croix.json"));
const PALETTE = { polices: [], replis: {}, ornements_moteur: {}, limites: { corps_pt_min: 4 } };
if (nom.startsWith("studio")) require(bundle).monterStudio(w.document.getElementById("root"), etat, PALETTE);
else require(bundle).monter(w.document.getElementById("root"), etat);

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const bouton = (t) => [...w.document.querySelectorAll("button")].find((b) => b.textContent.trim() === t);
const clic = (el) => { if (!el) throw new Error("élément introuvable"); el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); };
const texte = () => w.document.body.textContent;
const enregistrer = async () => {
  clic(bouton("Enregistrer")); await pause(600);
  const puts = appels.filter((a) => a.methode === "PUT");
  return puts.length ? puts[puts.length - 1].corps : null;
};
const n0 = etat.document.faces.recto.objets.length;

const SCENARIOS = {
  async deposer() {
    const r = {};
    clic(bouton("Ajouter une photo")); await pause(500);
    r.bandeau_vide = /attend encore 1 photo/.test(texte());
    const input = w.document.querySelector('input[type="file"]');
    Object.defineProperty(input, "files", { value: [new w.File(["x"], "p.jpg", { type: "image/jpeg" })] });
    input.dispatchEvent(new w.Event("change", { bubbles: true })); await pause(700);
    r.depot_envoye_en_formdata = appels.some((a) => a.url.endsWith("/carte/images") && a.corps === "FormData");
    r.bouton_remplacer = !!bouton("Remplacer la photo");
    r.bandeau_disparu = !/attend encore/.test(texte());
    const put = await enregistrer();
    const o = put?.document?.faces?.recto?.objets || [];
    r.photo_au_fond = o[0]?.t === "image";
    r.cle_posee = o[0]?.cle === "ev1/carte/abc123.jpg";
    r.rien_perdu = o.length === n0 + 1;
    r.garde_maj_le = put?.maj_le === "t0";
    return r;
  },
  async annuler() {
    clic(bouton("Ajouter une photo")); await pause(500);
    clic(w.document.querySelector('button[aria-label="Annuler"]')); await pause(500);
    const o = (await enregistrer())?.document?.faces?.recto?.objets || [];
    return { annule: o.length === n0 && o.every((x) => x.t !== "image") };
  },
  async retirer() {
    clic(bouton("Ajouter une photo")); await pause(500);
    clic(bouton("Retirer cette photo")); await pause(500);
    const o = (await enregistrer())?.document?.faces?.recto?.objets || [];
    return { retire: o.length === n0 && o.every((x) => x.t !== "image"), selection_videe: !bouton("Retirer cette photo") };
  },
  // LE STUDIO PLEIN ÉCRAN, sans moteur local : jsdom n'a ni FontFace ni
  // canevas. Le studio doit le dire, retomber sur l'aperçu serveur, et
  // rester une page d'édition complète — annuler, enregistrer, calques.
  async studio() {
    const r = {};
    r.secours_annonce = /Rendu instantané indisponible/.test(texte());
    r.apercu_serveur_demande = appels.some((a) => a.url.endsWith("/carte/apercu"));
    r.rail = !!bouton("Calques") && !!bouton("Photos");
    r.calque_acces_cadenasse = /Bloc d'accès \(QR\)/.test(texte());
    r.un_calque_par_objet = w.document.querySelectorAll('nav ~ div [role="button"]').length >= n0;
    clic(bouton("Photos")); await pause(300);
    clic(bouton("Ajouter une photo")); await pause(500);
    r.reglages_photo = !!bouton("Déposer une photo");
    clic(w.document.querySelector('button[aria-label="Annuler"]')); await pause(500);
    const o = (await enregistrer())?.document?.faces?.recto?.objets || [];
    r.annule_puis_enregistre = o.length === n0 && o.every((x) => x.t !== "image");
    // Les vérifications s'ouvrent, et disent quelque chose : la liste de ce
    // qui reste à régler, ou explicitement « rien ».
    clic([...w.document.querySelectorAll("button")].find((b) => b.textContent.includes("Vérifications")));
    await pause(400);
    const pop = w.document.querySelector(".MuiPopover-paper");
    r.verifications_ouvertes = !!pop && (/Rien à signaler/.test(pop.textContent)
                                          || pop.querySelectorAll('[role="alert"]').length > 0);
    return r;
  },
};

(async () => {
  await pause(700);
  let etapes, echec = null;
  try { etapes = await SCENARIOS[nom](); } catch (e) { echec = String(e); }
  // `anchorEl … should be part of the document layout` : MUI le déduit d'un
  // rectangle tout à zéro, ce que jsdom renvoie pour TOUT élément (il ne
  // calcule aucune mise en page). Un artefact du banc, pas de l'application.
  const graves = erreurs.filter((e) => !/motion\(\)|not wrapped in act|anchorEl` prop provided/.test(e));
  process.stdout.write(JSON.stringify({ etapes, echec, erreurs: graves.slice(0, 3) }));
  process.exit(0);
})();
