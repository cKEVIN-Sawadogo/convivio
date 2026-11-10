// L'ESPACE DE LA FÊTE (ADR-006, lot 6·a) — ce que ces tests protègent :
//
//  - AUCUNE fonction de l'ancienne page à treize onglets ne se perd : chaque
//    panneau qu'elle affichait est rangé dans une section, et la section
//    l'affiche vraiment (le registre `sections.js` ne peut pas mentir sur ce
//    que rend EspaceFete.jsx) ;
//  - chaque tâche « À faire » calculée par le serveur ouvre une section qui
//    existe (le Python et le JavaScript sont tenus ensemble) ;
//  - les adresses sont stables (un lien partagé « /evenements/x/plan » doit
//    toujours ouvrir le plan de table) ;
//  - le temps relatif dit « hier » et « il y a 12 minutes ».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SECTIONS, A_FAIRE, adresse, sectionDe, tachesAFaire, titreFete } from "../src/organisateur/sections.js";
import { ilYa } from "../src/organisateur/temps.js";

const lire = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const espace = lire("../src/organisateur/EspaceFete.jsx");

// Ce que rendait pages/EventDetail.jsx avant le lot 6·a (13 onglets, plus la
// cagnotte logée dans l'onglet des réponses, le partage et la suppression).
// Un panneau refait d'après sa maquette prend la place de l'ancien : le
// remplaçant doit alors faire TOUT ce que faisait l'ancien (son test le dit).
const REMPLACES = { OngletInvites: "ListeInvites", PlanTable: "PlanDeTable" };
const ANCIENS_PANNEAUX = [
  "OngletInfos", "OngletInvites", "InvitationsTab", "OngletPaiement", "OngletStats",
  "OngletRsvp", "PlanTable", "GaleriePanel", "BenedictionsPanel", "CotesPanel",
  "TrousseauPanel", "DonsPanel", "LivraisonPanel", "CagnotteOrga", "AccesPorte",
  "SupprimerFete",
];

function blocDuCas(cle) {
  const debut = espace.indexOf(`case "${cle}":`);
  assert.ok(debut >= 0, `EspaceFete ne traite pas la section « ${cle} »`);
  const suite = espace.slice(debut + 1);
  const fin = suite.search(/case "|default:/);
  return suite.slice(0, fin);
}

test("aucun panneau de l'ancienne page ne se perd", () => {
  const ranges = SECTIONS.flatMap((s) => s.panneaux);
  for (const p of ANCIENS_PANNEAUX) {
    const actuel = REMPLACES[p] || p;
    assert.ok(ranges.includes(actuel), `${p} n'a plus de section`);
  }
});

test("chaque section affiche vraiment les panneaux qu'elle annonce", () => {
  for (const s of SECTIONS) {
    const bloc = blocDuCas(s.cle);
    for (const p of s.panneaux) assert.match(bloc, new RegExp(`<${p}\\b`), `${s.cle} n'affiche pas ${p}`);
  }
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

test("les adresses sont stables", () => {
  assert.equal(adresse("x", "tableau"), "/evenements/x");
  assert.equal(adresse("x", "plan"), "/evenements/x/plan");
  assert.equal(adresse("x", "jourj"), "/evenements/x/jour-j");
  assert.equal(sectionDe(undefined).cle, "tableau");
  assert.equal(sectionDe("jour-j").cle, "jourj");
  assert.equal(sectionDe("scanner"), null);
  assert.throws(() => adresse("x", "nimporte"));
  // Les chemins ne doivent pas avaler les pages fixes de la fête.
  for (const s of SECTIONS) assert.ok(!["scanner", "studio"].includes(s.chemin));
  const app = lire("../src/App.jsx");
  assert.match(app, /path="\/evenements\/:id" element=\{<Protected><EspaceFete \/>/);
  assert.match(app, /path="\/evenements\/:id\/:section" element=\{<Protected><EspaceFete \/>/);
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
  const { fr } = await import("../src/i18n/locales/fr.js");
  const { zh } = await import("../src/i18n/locales/zh.js");
  assert.equal(cleSelonNombre(fr, "fete.motsLaisses", { n: 1 }, "fr"), "fete.motsLaisses.un");
  assert.equal(cleSelonNombre(fr, "fete.motsLaisses", { n: 2 }, "fr"), "fete.motsLaisses");
  assert.equal(cleSelonNombre(fr, "fete.motsLaisses", { n: 0 }, "en"), "fete.motsLaisses");
  assert.equal(cleSelonNombre(zh, "fete.motsLaisses", { n: 1 }, "zh"), "fete.motsLaisses");
  assert.equal(cleSelonNombre(fr, "fete.reponses", { n: 1 }, "fr"), "fete.reponses");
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

test("6·b : la nouvelle liste fait tout ce que faisait l'ancienne", () => {
  const src = lire("../src/organisateur/ListeInvites.jsx");
  for (const geste of ["<ImportInvites", "<ReprendreInvites", "exporterInvitesCsv(", "supprimerInvite(",
    "api.ajouterInvite(", "quotaAtteint", "modifierInvite(", "noterReponse(", "changerGroupe(", "lienSms("]) {
    assert.ok(src.includes(geste), `ListeInvites ne fait plus : ${geste}`);
  }
});

test("6·b : le suivi des envois ne vit plus dans un seul navigateur", () => {
  const eg = lire("../src/components/EnvoiGroupe.jsx");
  assert.ok(!/localStorage\.(get|set)Item/.test(eg), "EnvoiGroupe range encore les envois dans localStorage");
  assert.match(eg, /noterEnvoi\(id, inv\.id, "whatsapp"\)/);
  assert.match(lire("../src/components/InvitationsTab.jsx"), /noterEnvoi\(id, inv\.id, "whatsapp"\)/);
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

test("6·c : le nouveau plan fait tout ce que faisait l'ancien", () => {
  const src = lire("../src/organisateur/PlanDeTable.jsx");
  for (const g of ["creerTablesLot(", "supprimerTable(", "affecterTable(", "modifierTable(", "placerAuto(",
    "window.print()", "onDrop", "aria-pressed"]) {
    assert.ok(src.includes(g), `PlanDeTable ne fait plus : ${g}`);
  }
});
