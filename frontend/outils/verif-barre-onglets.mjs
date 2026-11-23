// LA BARRE D'ONGLETS DE L'ESPACE INVITÉ NE RECOUVRE PAS CE QU'ON ATTEINT.
// Audit visuel du 2026-11-23 : le lien « Covoiturage », en fin de Programme,
// restait sous la barre collée en bas (axe : « partially obscured »).
// Corrigé par scroll-padding-bottom (ui/mises-en-page.css). Ce contrôle
// amène le lien en vue et vérifie que c'est bien LUI sous son bas, pas la
// barre. Prouvé en cassant : sans la marge, il sort en échec.
//   CHROME=… SITE=http://localhost:4173 API=http://127.0.0.1:5000 node outils/verif-barre-onglets.mjs
import { chromium } from "playwright-core";
const API = process.env.API || "http://127.0.0.1:5000", SITE = process.env.SITE || "http://localhost:4173";
async function appel(m, c, corps, j) {
  const r = await fetch(`${API}${c}`, { method: m, headers: { "Content-Type": "application/json", ...(j ? { Authorization: `Bearer ${j}` } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return r.json();
}
const { jeton: j } = await appel("POST", "/api/auth/inscription", { email: `focus-${Date.now()}@exemple.test`, mot_de_passe: "motdepasse-audit-123" });
const ev = await appel("POST", "/api/evenements", { type: "mariage", nom_marie: "Awa", nom_mariee: "Moussa-Ouédraogo", date_ceremonie: "2031-06-14" }, j);
await appel("PUT", `/api/evenements/${ev.id}/moments`, { moments: [{ nom: "Cérémonie civile", heure: "10:00", lieu: "Mairie de Ouaga 2000" }, { nom: "Dîner", heure: "19:30", lieu: "Salle des fêtes Laïco" }] }, j);
await appel("POST", `/api/evenements/${ev.id}/invites`, { nom: "Kaboré", prenom: "Marie-Christine", code: "F1", cote: "Famille de la mariée" }, j);
await appel("POST", `/api/evenements/${ev.id}/invites`, { nom: "Sawadogo", prenom: "Issa", code: "F2", cote: "Famille du marié" }, j);
await appel("PATCH", `/api/evenements/${ev.id}`, { ordre_passage: ["Famille du marié", "Famille de la mariée"], covoiturage: true, surprise: true,
  hebergements: [{ nom: "Hôtel Laïco Ouaga 2000 — aile des congrès", adresse: "Avenue Pascal Zagré, Ouaga 2000, Ouagadougou", lien: "https://hotel.exemple/reserver", code: "AWAMOUSSA2031", note: "Tarif garanti jusqu'au 1er mai 2031" }] }, j);
const lien = (await appel("GET", `/api/evenements/${ev.id}/invites`, null, j)).find((i) => i.code === "F1").jeton;
const nav = await chromium.launch({ executablePath: process.env.CHROME });
let ko = 0;
for (const largeur of [375, 1440]) {
  const p = await nav.newPage({ viewport: { width: largeur, height: 900 } });
  await p.goto(`${SITE}/i/${lien}/programme`, { waitUntil: "networkidle" });
  const r = await p.evaluate(() => {
    const a = [...document.querySelectorAll("a")].find((x) => /Covoiturage/.test(x.textContent));
    const avant = a.getBoundingClientRect();
    const dessousAvant = document.elementFromPoint(avant.left + 10, avant.bottom - 4);
    let el = a; const conteneurs = []; while (el) { const s = getComputedStyle(el); if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight) conteneurs.push((el.className || el.tagName) + " " + el.scrollHeight + "/" + el.clientHeight); el = el.parentElement; } window.__c = conteneurs.join(" ; ") || "aucun (fenetre)"; a.scrollIntoView({ block: "nearest", behavior: "instant" });
    const b = a.getBoundingClientRect();
    const dessous = document.elementFromPoint(b.left + 10, b.bottom - 4);
    return { avant: `${Math.round(avant.top)}-${Math.round(avant.bottom)} sous: ${dessousAvant?.className || dessousAvant?.tagName}`,
      qui: (() => { const r2 = dessous.getBoundingClientRect(); return dessous.textContent.trim().slice(0,30) + " | parent " + dessous.parentElement.className + " | " + Math.round(r2.top) + "-" + Math.round(r2.bottom) + " | defile: " + window.__c; })(),
      apres: `${Math.round(b.top)}-${Math.round(b.bottom)} sous: ${dessous?.className || dessous?.tagName}`, ok: a.contains(dessous) };
  });
  if (!r.ok) ko++;
  console.log(`${largeur} px | au chargement ${r.avant} | après défilement ${r.apres} | ${r.ok ? "VISIBLE" : "RECOUVERT"} | ${r.qui}`);
  await p.close();
}
await nav.close();
process.exit(ko ? 1 : 0);
