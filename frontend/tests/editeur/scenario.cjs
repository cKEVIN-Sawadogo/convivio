// Un scénario du geste complet, dans un DOM neuf. Écrit un JSON sur stdout.
//   node scenario.cjs <bundle> <deposer|annuler|retirer>
const path = require("node:path");
const { JSDOM } = require("jsdom");
const [bundle, nom] = process.argv.slice(2);

const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: "http://localhost/", pretendToBeVisual: true });
const w = dom.window;
for (const k of ["window","document","navigator","localStorage","sessionStorage","HTMLElement","Element","Node",
  "getComputedStyle","requestAnimationFrame","cancelAnimationFrame","MutationObserver","CustomEvent","Event",
  "KeyboardEvent","MouseEvent","DOMParser","SVGElement","DocumentFragment","FocusEvent","HTMLTextAreaElement","HTMLImageElement","Image","FormData","File","Blob"])
  if (w[k] !== undefined) try { global[k] = typeof w[k] === "function" && !/^[A-Z]/.test(k) ? w[k].bind(w) : w[k]; } catch {}
w.matchMedia = global.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
global.ResizeObserver = w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
global.URL.createObjectURL = () => "blob:apercu"; global.URL.revokeObjectURL = () => {};
w.localStorage.setItem("langue", "fr");     // textes déterministes

// Le FAUX SERVEUR : il enregistre chaque appel pour qu'on vérifie ce qui part.
const appels = [];
const ZONE = require(path.join(__dirname, "etat-croix.json")).zone_interdite;
global.fetch = w.fetch = async (url, opts = {}) => {
  const corps = opts.body instanceof w.FormData ? "FormData" : opts.body ? JSON.parse(opts.body) : null;
  appels.push({ url: String(url), methode: opts.method || "GET", corps });
  const rep = (d) => ({ ok: true, status: 200, json: async () => d, headers: { get: () => null }, blob: async () => new w.Blob(["x"]) });
  if (String(url).endsWith("/carte/images")) return rep({ cle: "ev1/carte/abc123.jpg", largeur_px: 800, hauteur_px: 600 });
  // Comme le vrai serveur : l'état renvoyé porte la zone du QR. Sans elle,
  // tout contrôle du registre A fait après un enregistrement passerait à vide.
  if (opts.method === "PUT") return rep({ document: corps.document, maj_le: "t1", avertissements: [],
                                          emplacements_vides: [], zone_interdite: ZONE });
  return rep({});
};
const erreurs = [];
console.error = (...a) => erreurs.push(a.map(String).join(" ").slice(0, 300));
console.warn = () => {};

const etat = require(path.join(__dirname, "etat-croix.json"));
// La palette du studio, tirée du VRAI registre des polices : un texte ajouté
// doit recevoir une police qui existe, avec son vrai plancher.
const REGISTRE = require(path.join(__dirname, "../../../polices/registre.json"));
const PALETTE = {
  polices: Object.entries(REGISTRE.polices).map(([jeton, p]) => ({
    jeton, famille: p.famille, graisse: p.graisse || "normal", style: p.style || "normal",
    scripts: p.scripts || [], corps_min_pt: p.corps_min_pt ?? null, url: `/api/studio/polices/${p.fichier}`,
  })),
  replis: REGISTRE.replis || {},
  // Les zones libres RÉELLES des ornements : sans elles, le cadre de la carte
  // « La croix » passerait pour un élément posé sur le QR.
  ornements_moteur: Object.fromEntries(Object.entries(
    require(path.join(__dirname, "../../../ornements/registre.json")).ornements)
    .map(([id, o]) => [id, { svg: "<svg/>", mise_a_l_echelle: o.mise_a_l_echelle, zone_libre: o.zone_libre }])),
  marqueurs: ["prenom", "nom", "table", "date", "lieu"],
  limites: { corps_pt_min: 4, texte: 2000 },
};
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
// Le dernier document enregistré sort avec le résultat : on peut le passer
// dans le VRAI validateur Python (`carte_document.valider`).
const dernierDocument = () => {
  const puts = appels.filter((a) => a.methode === "PUT");
  return puts.length ? puts[puts.length - 1].corps.document : null;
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
    r.rail = !!bouton("Textes") && !!bouton("Calques") && !!bouton("Photos");
    clic(bouton("Calques")); await pause(300);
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
    // Le cadre de « La croix » entoure le QR sans le toucher : le serveur
    // l'accepte, l'éditeur ne doit pas crier au registre A (2026-11-01).
    r.pas_de_fausse_alarme_qr = !!pop && !/recouvre le QR/.test(pop.textContent);
    return r;
  },
  // LES TEXTES (P1) : ajouter, écrire, insérer un champ, dupliquer au
  // clavier, supprimer au clavier, annuler — puis ce qui part au serveur.
  async studio_textes() {
    const r = {};
    const touche = (key, plus = {}) => w.dispatchEvent(new w.KeyboardEvent("keydown", { key, bubbles: true, ...plus }));
    clic(bouton("Ajouter un texte")); await pause(400);
    const zone = w.document.querySelector("textarea");
    r.champ_texte = !!zone;
    const saisir = (v) => {
      const proto = Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value");
      proto.set.call(zone, v);
      zone.dispatchEvent(new w.Event("input", { bubbles: true }));
    };
    saisir("Bienvenue "); await pause(200);
    zone.setSelectionRange(10, 10);
    const puce = [...w.document.querySelectorAll(".MuiChip-root")].find((c) => c.textContent === "Prénom");
    clic(puce); await pause(300);
    zone.dispatchEvent(new w.FocusEvent("focusout", { bubbles: true })); await pause(200);
    saisir(zone.value + " {{surnom}}"); await pause(200);
    r.champ_inconnu_signale = /Champ inconnu/.test(texte());
    saisir(zone.value.replace(" {{surnom}}", "")); await pause(200);
    zone.dispatchEvent(new w.FocusEvent("focusout", { bubbles: true })); await pause(200);
    // Suppr DANS le champ de texte efface une lettre, jamais le bloc.
    zone.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
    await pause(300);
    r.suppr_dans_le_champ_sans_effet = w.document.querySelector("textarea") === zone;
    w.document.body.focus();
    touche("d", { ctrlKey: true }); await pause(400);
    r.copie_selectionnee = w.document.querySelector("textarea")?.value === "Bienvenue {{prenom}}";
    touche("Delete"); await pause(400);
    r.suppr_hors_champ_retire = !w.document.querySelector("textarea");
    clic(w.document.querySelector('button[aria-label="Annuler"]')); await pause(400);
    const o = (await enregistrer())?.document?.faces?.recto?.objets || [];
    const ajoutes = o.slice(n0);
    r.deux_textes = ajoutes.length === 2 && ajoutes.every((x) => x.t === "texte");
    r.contenu_avec_champ = ajoutes[0]?.contenu === "Bienvenue {{prenom}}";
    r.copie_decalee = ajoutes.length === 2 && ajoutes[1].x !== ajoutes[0].x;
    r.ajustement_explicite = ajoutes.every((x) => ["retrecir", "retour", "couper"].includes(x.ajustement));
    return r;
  },
  // UNE FRAPPE N'EST PAS UN GESTE, ET UN GESTE SANS EFFET N'EN EST PAS UN.
  async studio_frappe() {
    const r = {};
    const touche = (key, plus = {}) => w.dispatchEvent(new w.KeyboardEvent("keydown", { key, bubbles: true, ...plus }));
    clic(bouton("Ajouter un texte")); await pause(400);
    const zone = w.document.querySelector("textarea");
    const avant = zone.value;
    const proto = Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value");
    for (const v of ["M", "Me", "Mer", "Merc", "Merci"]) {
      proto.set.call(zone, v); zone.dispatchEvent(new w.Event("input", { bubbles: true })); await pause(60);
    }
    zone.dispatchEvent(new w.FocusEvent("focusout", { bubbles: true })); await pause(200);
    clic(w.document.querySelector('button[aria-label="Annuler"]')); await pause(400);
    // UN « Annuler » défait toute la frappe, pas la dernière lettre.
    r.un_pas_pour_toute_la_frappe = w.document.querySelector("textarea")?.value === avant;
    clic(w.document.querySelector('button[aria-label="Rétablir"]')); await pause(300);
    await enregistrer();
    r.a_jour_apres_enregistrement = !!bouton("À jour");
    w.document.body.focus();
    touche("]", { ctrlKey: true }); await pause(300);      // déjà tout en haut
    r.geste_sans_effet_ne_salit_pas = !!bouton("À jour");
    // Ctrl+Z PENDANT la frappe (le champ n'a pas été quitté) : la frappe
    // s'en va, le texte reste.
    const z = w.document.querySelector("textarea");
    for (const v of ["Merci !", "Merci !!"]) {
      proto.set.call(z, v); z.dispatchEvent(new w.Event("input", { bubbles: true })); await pause(60);
    }
    z.dispatchEvent(new w.KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true }));
    await pause(300);
    r.ctrl_z_en_tapant_defait_la_frappe = w.document.querySelector("textarea")?.value === "Merci";
    // Taper puis dupliquer SANS quitter le champ : deux gestes, deux pas.
    const z2 = w.document.querySelector("textarea");
    proto.set.call(z2, "Merci beaucoup"); z2.dispatchEvent(new w.Event("input", { bubbles: true }));
    await pause(100);
    touche("d", { ctrlKey: true }); await pause(300);
    clic(w.document.querySelector('button[aria-label="Annuler"]')); await pause(300);
    clic(w.document.querySelector('button[aria-label="Annuler"]')); await pause(300);
    const o = (await enregistrer())?.document?.faces?.recto?.objets || [];
    // Premier « Annuler » : la copie s'en va. Second : la frappe s'en va.
    r.dupliquer_clot_la_frappe = o.length === n0 + 1 && o[n0].contenu === "Merci";
    return r;
  },
  // ÉCRIRE SUR LA CARTE (P1·a) : la zone se pose sur la boîte, prend le
  // clavier, reçoit les champs, et chaque façon d'en sortir fait UN pas.
  async studio_ecriture() {
    const r = {};
    const carte = () => w.document.querySelector('textarea[aria-label^="Écrire sur la carte"]');
    const panneau = () => [...w.document.querySelectorAll("textarea")]
      .find((z) => !z.getAttribute("aria-hidden") && z !== carte());
    const boite = () => w.document.querySelector('[role="button"][aria-pressed="true"]');
    const proto = Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value");
    const taper = (z, v) => { proto.set.call(z, v); z.dispatchEvent(new w.Event("input", { bubbles: true })); };
    const touche = (el, key, plus = {}) =>
      el.dispatchEvent(new w.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...plus }));
    const ouvrir = async () => { boite().dispatchEvent(new w.MouseEvent("dblclick", { bubbles: true })); await pause(300); };
    const annuler = async () => { clic(w.document.querySelector('button[aria-label="Annuler"]')); await pause(300); };
    const retablir = async () => { clic(w.document.querySelector('button[aria-label="Rétablir"]')); await pause(300); };

    clic(bouton("Ajouter un texte")); await pause(400);
    const neuf = panneau().value;
    r.fermee_au_depart = !carte();
    await ouvrir();
    const z = carte();
    r.zone_sur_la_carte = !!z;
    r.zone_a_le_clavier = w.document.activeElement === z;
    r.curseur_a_la_fin = !!z && z.selectionStart === z.value.length;
    // La zone parle comme le moteur : corps en pixels, alignement du texte.
    r.style_du_texte = !!z && /px$/.test(z.style.fontSize) && z.style.textAlign === "center";
    // jsdom n'a pas de moteur local : on est en secours serveur, l'ancien
    // texte est peint dans l'image — la zone doit le couvrir.
    r.fond_en_secours = !!z && z.style.background !== "" && !/transparent/.test(z.style.background);

    taper(z, "Bonjour "); await pause(200);
    r.le_panneau_suit = panneau().value === "Bonjour ";
    carte().setSelectionRange(8, 8);
    clic([...w.document.querySelectorAll(".MuiChip-root")].find((c) => c.textContent === "Prénom"));
    await pause(300);
    r.champ_insere_sur_la_carte = carte()?.value === "Bonjour {{prenom}}";
    // Flèches et Suppr appartiennent au texte : le bloc ne bouge pas, ne
    // disparaît pas.
    touche(carte(), "ArrowLeft"); touche(carte(), "Delete"); await pause(200);
    r.fleches_et_suppr_au_texte = !!carte() && !!boite();
    touche(carte(), "Enter"); await pause(100);
    r.entree_va_a_la_ligne = !!carte();
    touche(carte(), "Enter", { ctrlKey: true }); await pause(300);
    r.ctrl_entree_valide = !carte();
    await annuler();
    r.un_pas_pour_toute_l_ecriture = panneau()?.value === neuf;
    await retablir();
    r.retabli = panneau()?.value === "Bonjour {{prenom}}";

    // Au clavier seul : Entrée sur la boîte ouvre l'écriture.
    boite().focus(); touche(boite(), "Enter"); await pause(300);
    r.entree_sur_la_boite_ouvre = !!carte();
    // Échap SANS rien taper ne défait pas le geste d'avant.
    touche(carte(), "Escape"); await pause(300);
    r.echap_ferme = !carte();
    r.echap_a_vide_ne_defait_rien = panneau()?.value === "Bonjour {{prenom}}";
    // Échap après une frappe : la frappe s'en va… et « Rétablir » la rend.
    await ouvrir(); taper(carte(), "Au revoir"); await pause(150);
    touche(carte(), "Escape"); await pause(300);
    r.echap_abandonne_la_frappe = !carte() && panneau()?.value === "Bonjour {{prenom}}";
    await retablir();
    r.retablir_rend_la_frappe = panneau()?.value === "Au revoir";
    await annuler();

    // Quitter la zone (clic ailleurs) valide.
    await ouvrir(); taper(carte(), "Merci {{prenom}}"); await pause(150);
    carte().dispatchEvent(new w.FocusEvent("focusout", { bubbles: true })); await pause(300);
    r.quitter_valide = !carte() && panneau()?.value === "Merci {{prenom}}";

    // Désélectionner en écrivant ferme la zone ET clôt la frappe : le geste
    // suivant (une flèche) est un AUTRE pas d'annulation.
    const x0 = (await enregistrer()).document.faces.recto.objets[n0].x;
    await ouvrir(); taper(carte(), "Fin"); await pause(150);
    // Un appui sur la carte, hors de toute boîte : la surface désélectionne.
    boite().parentElement.dispatchEvent(new w.Event("pointerdown", { bubbles: true }));
    await pause(300);
    r.deselectionner_ferme = !carte() && !boite();
    const boites = [...w.document.querySelectorAll('[role="button"][aria-pressed]')];
    boites[n0].focus(); await pause(200);
    touche(boites[n0], "ArrowRight"); await pause(300);
    await annuler();
    r.la_fleche_est_un_pas_a_part = panneau()?.value === "Fin";
    await annuler();
    r.la_frappe_aussi = panneau()?.value === "Merci {{prenom}}";

    const o = (await enregistrer())?.document?.faces?.recto?.objets || [];
    r.enregistre = o.length === n0 + 1 && o[n0].contenu === "Merci {{prenom}}" && o[n0].x === x0;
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
  process.stdout.write(JSON.stringify({ etapes, echec, erreurs: graves.slice(0, 3), document: dernierDocument() }));
  process.exit(0);
})();
