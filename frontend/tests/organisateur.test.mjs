// L'ESPACE DE LA FÊTE — ce que ces tests protègent :
//
//  - AUCUNE fonction de l'ancienne page ne se perd. Jusqu'au retrait 2
//    (2026-11-12, ADR-007), ce fichier vérifiait que chaque panneau de
//    l'ancienne page (lot 6) était rangé dans une section de l'ancien espace.
//    Cet espace est supprimé : chaque fonction doit maintenant avoir sa
//    MAISON dans le nouvel espace, prouvée par l'appel serveur qu'elle fait.
//    (Le retrait 1 avait laissé quatre fonctions sans écran : masquer un mot,
//    le coffre, le livre souvenir, le photographe, et « À ton tour ». Ce test
//    les aurait vues.)
//  - chaque tâche « À faire » calculée par le serveur ouvre une section qui
//    existe (le Python et le JavaScript sont tenus ensemble) ;
//  - les anciennes adresses mènent au nouvel espace ;
//  - le temps relatif dit « hier » et « il y a 12 minutes ».
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { SECTIONS, A_FAIRE, adresse, sectionDe, tachesAFaire, titreFete } from "../src/organisateur/sections.js";
import { ilYa } from "../src/organisateur/temps.js";

const lire = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// Ancien panneau → [fichier de la refonte, gestes qu'il doit contenir].
// « CotesPanel » (parure, pagne) n'y est pas : retiré volontairement le
// 2026-11-12 (décision 20). « AccesPorte » montrait le code PIN aux hôtes :
// les clés du trousseau le remplacent (phase 6) ; les PIN déjà donnés
// ouvrent toujours /scan/:id (jourj/AccesPin.jsx).
const MAISONS = {
  OngletInfos: [["orga/fete/Reglages.jsx", ["api.modifierEvenement("]]],
  OngletInvites: [["orga/fete/Invites.jsx", ["modifierInvite(", "supprimerInvite(", "noterReponse(", "changerGroupe(", "export-invites.csv", "noterEnvoi("]],
    ["orga/creation/EtapeInvites.jsx", ["api.ajouterInvite(", "importerApercu(", "importerConfirmer("]]],
  // « InvitationsTab » préparait les cartes à imprimer (recto, verso, QR).
  // Le moteur est parti (ADR-010) : le seul papier qui reste est le passe
  // d'entrée, imprimé invité par invité depuis la liste (ADR-009).
  InvitationsTab: [["orga/fete/Invites.jsx", ["passe.pdf"]]],
  OngletPaiement: [["orga/creation/Paiement.jsx", ["api.payer("]]],
  OngletStats: [["orga/fete/Telecharger.jsx", ["rapport.pdf"]]],
  OngletRsvp: [["orga/fete/Messages.jsx", ["lienWhatsApp(", "lienSms(", "apiMessages.envoi(", "apiMessages.apercu("]],
    ["orga/fete/Reglages.jsx", ["questions_rsvp"]]],
  PlanTable: [["orga/fete/PlanDeTable.jsx", ["creerTablesLot", "supprimerTable", "affecterTable", "modifierTable", "placerAuto", "window.print()", "onDrop"]]],
  GaleriePanel: [["orga/fete/Souvenirs.jsx", ["galerie_active", "souvenirs.zip", "api.souvenirDecider(", "signalementsListe(", "signalementRetablir("]],
    ["orga/fete/ApresFete.jsx", ["conservation_etendue", "livreCheckout(", "livre/pdf"]]],
  BenedictionsPanel: [["orga/fete/ApresFete.jsx", ["listerBenedictions(", "masquerBenediction("]]],
  TrousseauPanel: [["orga/fete/Accueil.jsx", ["creerCle(", "listerCles("]]],
  DonsPanel: [["orga/fete/ApresFete.jsx", ["listerDons(", "creerDon("]]],
  LivraisonPanel: [["orga/fete/ApresFete.jsx", ["listerLivraisons(", "creerLivraison(", "fermerLivraison(", "listerDiffusion("]]],
  CagnotteOrga: [["orga/fete/Reglages.jsx", ["cagnotte_active", "cagnotte_objectif"]]],
  SupprimerFete: [["orga/fete/Reglages.jsx", ["api.supprimerEvenement("]]],
};

test("chaque fonction de l'ancienne page a sa maison dans le nouvel espace", () => {
  for (const [ancien, maisons] of Object.entries(MAISONS)) {
    for (const [fichier, gestes] of maisons) {
      const src = lire(`../src/${fichier}`);
      for (const g of gestes) assert.ok(src.includes(g), `${ancien} : ${fichier} ne fait plus ${g}`);
    }
  }
});

test("l'ancien espace est parti, et ses adresses mènent au nouveau", () => {
  for (const f of ["organisateur/EspaceFete.jsx", "organisateur/panneauxFete.jsx", "components/InvitationsTab.jsx", "pages/EventPublic.jsx"]) {
    assert.ok(!existsSync(new URL(`../src/${f}`, import.meta.url)), `${f} existe encore`);
  }
  const app = lire("../src/App.jsx");
  assert.match(app, /path="\/evenements\/:id" element=\{<VersNouvelEspace \/>/);
  assert.match(app, /path="\/evenements\/:id\/:section" element=\{<VersNouvelEspace \/>/);
  assert.ok(!/evenements\/:id\/(carte|scanner)"/.test(app), "une ancienne page de l'espace a encore sa route");
  const p = lire("../src/orga/Passerelles.jsx");
  assert.match(p, /carte: "telecharger"/);
  assert.match(p, /scanner: "scan"/);
});

test("chaque tâche du serveur ouvre une section qui existe", () => {
  const py = lire("../../backend/tableau_bord.py");
  const cles = [...py.matchAll(/"cle": "(\w+)"/g)].map((m) => m[1]);
  assert.ok(cles.length >= 4, "tâches introuvables dans tableau_bord.py");
  for (const c of [...cles, "infos"]) {
    assert.ok(A_FAIRE[c], `tâche « ${c} » sans section`);
    assert.ok(SECTIONS.some((s) => s.cle === A_FAIRE[c]), `section « ${A_FAIRE[c]} » inconnue`);
  }
});

test("les adresses de sections sont stables", () => {
  assert.equal(adresse("x", "tableau"), "/evenements/x");
  assert.equal(adresse("x", "plan"), "/evenements/x/plan");
  assert.equal(adresse("x", "jourj"), "/evenements/x/jour-j");
  assert.equal(sectionDe(undefined).cle, "tableau");
  assert.equal(sectionDe("jour-j").cle, "jourj");
  assert.equal(sectionDe("scanner"), null);
  assert.throws(() => adresse("x", "nimporte"));
});

test("« À faire » demande la date et le lieu quand ils manquent", () => {
  const r = { a_faire: [{ cle: "placer", n: 3 }, { cle: "inconnue", n: 1 }] };
  assert.deepEqual(tachesAFaire({ date_ceremonie: "", lieu_ceremonie: "x" }, r).map((x) => x.cle),
    ["infos", "placer"]);
  assert.deepEqual(tachesAFaire({ date_ceremonie: "2027-06-14", lieu_ceremonie: "x" }, r).map((x) => x.cle),
    ["placer"]);
  assert.equal(titreFete({ nom_marie: "Kofi", nom_mariee: "Awa" }), "Kofi & Awa");
  assert.equal(titreFete({ titre: "Gala" }), "Gala");
});

test("le temps se dit comme on le dit", () => {
  const maintenant = Date.parse("2027-04-12T12:00:00Z");
  assert.match(ilYa("2027-04-12T11:48:00Z", "fr", maintenant), /12 minutes/);
  assert.equal(ilYa("2027-04-11T12:00:00Z", "fr", maintenant), "hier");
  assert.equal(ilYa("2027-04-11T12:00:00Z", "en", maintenant), "yesterday");
  assert.equal(ilYa("pas une date", "fr", maintenant), "");
});

test("le singulier : « 1 a laissé un mot », pas « 1 ont laissé un mot »", async () => {
  const { cleSelonNombre } = await import("../src/i18n/pluriel.js");
  // Un pluriel RÉELLEMENT affiché (le compteur des signalements) : l'ancien
  // exemple, « fete.motsLaisses », n'était plus utilisé par aucun écran et a
  // été retiré avec les clés mortes (2026-11-24, outils/cles-mortes.mjs).
  const { paquet } = await import("../outils/paquets-langues.mjs");
  const fr = paquet("fr"), zh = paquet("zh");
  assert.equal(cleSelonNombre(fr, "bo.sig.fois", { n: 1 }, "fr"), "bo.sig.fois.un");
  assert.equal(cleSelonNombre(fr, "bo.sig.fois", { n: 2 }, "fr"), "bo.sig.fois");
  assert.equal(cleSelonNombre(fr, "bo.sig.fois", { n: 0 }, "en"), "bo.sig.fois");
  assert.equal(cleSelonNombre(zh, "bo.sig.fois", { n: 1 }, "zh"), "bo.sig.fois");
  assert.equal(cleSelonNombre(fr, "pg.programme", { n: 1 }, "fr"), "pg.programme");
  // Un singulier sans sa forme de base serait une clé morte.
  for (const k of Object.keys(fr).filter((k) => k.endsWith(".un"))) {
    assert.ok(k.slice(0, -3) in fr, `${k} sans forme de base`);
  }
});

// --- Lot 6·b : invités et réponses -------------------------------------
import * as L from "../src/organisateur/invites.js";

const INV = [
  { id: "1", prenom: "Mariam", nom: "Koné", telephone: "+1514", rsvp_reponse: "present", rsvp_nb: 1, accompagnants_max: 1 },
  { id: "2", prenom: "Famille", nom: "Ouédraogo", telephone: "", rsvp_reponse: "", accompagnants_max: 3, cote: "Famille élargie" },
  { id: "3", prenom: "Tonton", nom: "Diallo", telephone: "", rsvp_reponse: "absent", accompagnants_max: 0 },
  { id: "4", prenom: "Julie", nom: "Tremblay", telephone: "+1514", rsvp_reponse: "", accompagnants_max: 0, ouverte_nb: 2, ouverte_le: "2027-04-11T12:00:00+00:00" },
];

test("6·b : les comptes des filtres et la recherche sans accents", () => {
  assert.deepEqual(L.compter(INV), { tous: 4, acceptees: 1, sans_reponse: 2, declinees: 1, sans_contact: 1 });
  assert.deepEqual(L.filtrer(INV, "tous", "ouedraogo").map((i) => i.id), ["2"]);
  assert.deepEqual(L.filtrer(INV, "sans_reponse", "").map((i) => i.id), ["2", "4"]);
  assert.deepEqual(L.filtrer(INV, "acceptees", "famille").map((i) => i.id), []);
});

test("6·b : « sans contact » dit la même chose que le tableau de bord", () => {
  // Même règle que backend/tableau_bord.py : celui qui a décliné n'a plus
  // besoin d'être joint. Si l'une change sans l'autre, les deux comptes
  // diraient deux chiffres différents pour la même fête.
  const py = lire("../../backend/tableau_bord.py");
  assert.match(py, /not \(i\.telephone or ""\)\.strip\(\) and i\.rsvp_reponse != "absent"/);
  assert.equal(L.compter(INV).sans_contact, 1);
});

test("6·b : places, état de la carte, relance", () => {
  assert.deepEqual(INV.map(L.places), [2, 4, 0, 1]);
  assert.equal(L.etatCarte(INV[3]).cle, "ouverte");
  assert.equal(L.etatCarte({ envoyee_par: "papier" }).cle, "papier");
  assert.equal(L.etatCarte({ envoyee_par: "sms" }).cle, "envoyee");
  assert.equal(L.etatCarte({}).cle, "pas_envoyee");
  // Qui a répondu lui-même a ouvert sa carte, même avant le suivi.
  assert.equal(L.etatCarte({ rsvp_reponse: "present", reponse_par: "" }).cle, "repondu");
  assert.equal(L.etatCarte({ rsvp_reponse: "present", reponse_par: "organisateur" }).cle, "pas_envoyee");
  assert.deepEqual(INV.filter(L.peutRelancer).map((i) => i.id), ["4"]);
  assert.equal(L.lienSms("+1 (514) 555", "a b"), "sms:+1514555?&body=a%20b");
  assert.equal(L.lienWhatsApp("+1 514", "x"), "https://wa.me/1514?text=x");
  assert.deepEqual(L.groupes(INV), ["Famille élargie"]);
  assert.equal(L.teinteGroupe("Amis"), L.teinteGroupe("Amis"));
});

test("6·b : le suivi des envois ne vit pas dans un seul navigateur", () => {
  const src = lire("../src/orga/fete/Invites.jsx");
  assert.ok(!/localStorage\.(get|set)Item/.test(src));
  assert.match(src, /noterEnvoi\(/);
});

// --- Lot 6·c : plan de table ---------------------------------------------
import * as P from "../src/organisateur/plan.js";

test("6·c : « À placer » range les confirmés par groupe, à part ceux sans réponse", () => {
  const np = [
    { id: "a", cote: "Amis", rsvp_reponse: "present", places: 2 },
    { id: "b", cote: "Famille", rsvp_reponse: "present", places: 4 },
    { id: "c", cote: "", rsvp_reponse: "present", places: 1 },
    { id: "d", cote: "Amis", rsvp_reponse: "", places: 3 },
    { id: "e", cote: "Amis", rsvp_reponse: "absent", places: 0 },
  ];
  const r = P.aPlacer(np);
  assert.deepEqual(r.groupes.map((g) => g.groupe), ["Famille", "Amis", ""]);
  assert.deepEqual(r.enAttente.map((i) => i.id), ["d"]);
  assert.equal(r.personnes, 7);
});

test("6·c : état d'une table, espaces, convive", () => {
  assert.equal(P.etatTable({ occupation: 11, capacite: 10 }), "deborde");
  assert.equal(P.etatTable({ occupation: 0, capacite: 10 }), "vide");
  assert.equal(P.etatTable({ occupation: 9, capacite: 10 }), "complete");
  assert.equal(P.etatTable({ occupation: 4, capacite: 10 }), "libre");
  assert.deepEqual(P.espaces([{ espace: "" }, { espace: "Terrasse" }, { espace: "" }]), ["", "Terrasse"]);
  const q = [{ id: "m", type: "choix" }, { id: "al", type: "texte" }];
  assert.deepEqual(P.resumeConvive({ extra: { m: "Yassa", al: "arachides" } }, q), { choix: "Yassa", notes: "arachides" });
});

test("6·c : les places viennent du serveur, une seule règle", () => {
  // plan.js ne recalcule pas les places : il lit le champ `places` envoyé par
  // backend/plan_table.py. Une seconde règle côté navigateur finirait par
  // dire autre chose que le serveur (c'était le défaut de l'ancien plan).
  const src = lire("../src/organisateur/plan.js");
  assert.ok(!/accompagnants_max|rsvp_nb/.test(src), "plan.js recalcule les places");
  assert.match(lire("../../backend/app.py"), /"places": plan_table\.places\(i\)/);
});

// --- Lot 6·d : messages et relances -------------------------------------
import * as MS from "../src/organisateur/messages.js";

test("6·d : les champs des messages sont ceux que le serveur sait remplir", () => {
  // Le navigateur insère les champs, le serveur les remplace
  // (backend/messages_fete.py). Un champ ajouté d'un seul côté resterait
  // écrit tel quel dans le message de l'invité.
  const py = lire("../../backend/messages_fete.py");
  const serveur = JSON.parse(py.match(/^CHAMPS = (\([^)]*\))/m)[1].replace(/\(/, "[").replace(/,?\s*\)$/, "]").replace(/'/g, '"'));
  assert.deepEqual(MS.CHAMPS, serveur);
  const rep = JSON.parse(py.match(/^REPONSES = (\([^)]*\))/m)[1].replace(/\(/, "[").replace(/,?\s*\)$/, "]").replace(/'/g, '"'));
  assert.deepEqual(MS.REPONSES, rep);
});

test("6·d : insérer un champ au curseur", () => {
  assert.deepEqual(MS.inserer("Bonjour , ça va", 8, 8, "prenom"), { texte: "Bonjour {prenom}, ça va", curseur: 16 });
  assert.deepEqual(MS.inserer("ab", 0, 2, "lien"), { texte: "{lien}", curseur: 6 });
  assert.equal(MS.inserer("ab", undefined, undefined, "date").texte, "ab{date}");
});

test("6·d : à envoyer, envoyés, rappel du jour", () => {
  const ms = [{ id: 1, destinataires: 3, envoyes: 3 }, { id: 2, destinataires: 0, envoyes: 0 },
    { id: 3, destinataires: 5, envoyes: 2, rappel_le: "2027-04-16" }];
  const g = MS.regrouper(ms);
  assert.deepEqual(g.aEnvoyer.map((m) => m.id), [2, 3]);
  assert.deepEqual(g.envoyes.map((m) => m.id), [1]);
  assert.equal(MS.rappelArrive(ms[2], "2027-04-16"), true);
  assert.equal(MS.rappelArrive(ms[2], "2027-04-15"), false);
  assert.equal(MS.rappelArrive({ ...ms[2], envoyes: 5 }, "2027-04-20"), false);
  // Sans la date du serveur, on ne devine pas avec l'horloge du navigateur.
  assert.equal(MS.rappelArrive({ rappel_le: "2020-01-01", destinataires: 5, envoyes: 0 }), false);
});

// --- Lot 6·e : la création en quatre étapes -------------------------------
import * as CR from "../src/organisateur/creation/etapes.js";

test("6·e : l'essai de l'accueil pré-remplit la création, sans inventer", () => {
  assert.equal(CR.dateDepuis("Samedi 14 juin 2027"), "2027-06-14");
  assert.equal(CR.dateDepuis("Saturday, June 14, 2027"), "2027-06-14");
  assert.equal(CR.dateDepuis("14 de junio de 2027"), "2027-06-14");
  assert.equal(CR.dateDepuis("1er mai 2027"), "2027-05-01");
  assert.equal(CR.dateDepuis("14/06/2027"), "2027-06-14");
  assert.equal(CR.dateDepuis("31 février 2027"), "");      // impossible : vide, pas un 3 mars
  assert.equal(CR.dateDepuis("bientôt"), "");
  assert.deepEqual(CR.prenomsDepuis("Awa & Kofi"), { nom_marie: "Awa", nom_mariee: "Kofi" });
  assert.deepEqual(CR.prenomsDepuis("Awa et Kofi"), { nom_marie: "Awa", nom_mariee: "Kofi" });
  const p = CR.preRemplissage(new URLSearchParams("prenoms=Les 40 ans de Kofi&date=2027-06-14&fete=anniversaire"));
  assert.deepEqual(p, { type: "anniversaire", date_ceremonie: "2027-06-14", titre: "Les 40 ans de Kofi" });
  assert.equal(CR.preRemplissage(new URLSearchParams("fete=pirate")).type, "mariage");
});

test("6·e : ce qui bloque l'étape 1, et où reprendre", () => {
  assert.deepEqual(Object.keys(CR.erreursFete({ type: "mariage", nom_marie: "A", date_ceremonie: "2027-06-14" }, "2026-11-09")), ["nom_mariee"]);
  assert.deepEqual(Object.keys(CR.erreursFete({ type: "gala", titre: "G", date_ceremonie: "2020-01-01" }, "2026-11-09")), ["date_ceremonie"]);
  assert.deepEqual(CR.erreursFete({ type: "gala", titre: "G", date_ceremonie: "2027-01-01" }, "2026-11-09"), {});
  assert.equal(CR.etapeSuivante({}, []), "invites");
  assert.equal(CR.etapeSuivante({}, [{ envoyee_par: "" }]), "envoi");
  assert.equal(CR.etapeSuivante({}, [{ envoyee_par: "sms" }]), null);
  assert.equal(CR.fourchetteDe(120), "50_200");
  assert.equal(CR.fourchetteDe(0), "");
  assert.deepEqual(CR.canauxEnvoi([{ telephone: "+1" }, { telephone: "" }, { envoyee_par: "papier" }]),
    { message: 1, papier: 1, a_completer: 1 });
});

test("6·e : l'aperçu encadré est autorisé par la CSP de production", () => {
  // La directive elle-même, pas le commentaire qui l'explique.
  const csp = lire("../../Caddyfile").split(/\r?\n/).find((l) => /^\s*Content-Security-Policy "/.test(l));
  assert.ok(csp, "CSP introuvable dans le Caddyfile");
  assert.match(csp, /frame-src 'self'/);
  assert.match(csp, /frame-ancestors 'self'/);
});
