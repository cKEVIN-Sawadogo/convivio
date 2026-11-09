// L'accueil de Convivio (ADR-006, lot 4) — la page que voit un visiteur.
//
// Traduit de la toile Claude Design « Convivio — le site » (écrans « Accueil »),
// validée par Christian le 2026-11-08 : entièrement de nuit, le monogramme,
// « L'hôte des grandes fêtes », une lanterne par univers.
//
// L'ESSAI : on tape ses prénoms, la carte se met à jour sous les yeux. C'est
// un aperçu dessiné en HTML, instantané et sans rien télécharger de lourd ;
// le rendu par le vrai moteur de cartes viendra au lot 4·b (promesse
// `essai_moteur_reel`). « Garder ma carte » emporte les prénoms, la date et la
// fête vers l'inscription.
//
// Textes : vitrine/textes.js (fr, en, es). Promesses : vitrine/promesses.js.
import { useEffect, useMemo, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { ThemeProvider } from "@mui/material/styles";
import { useT } from "../i18n";
import { makeTheme } from "../theme.js";
import LangSwitcher from "../components/LangSwitcher";
import SectionContact from "../components/SectionContact";
import Monogramme from "../components/Monogramme";
import { grilleTarifaire } from "../tarifs";
import { UNIVERS } from "../identite/index.js";
import { textesPour, remplir } from "./textes";
import "./accueil.css";

const ORDRE_UNIVERS = ["mariage", "anniversaire", "bapteme", "gala"];
// Le fond de la carte d'essai suit l'univers choisi : clair pour le mariage et
// le baptême, prune ou nuit pour l'anniversaire et le gala (comme sur la toile).
const CARTE = {
  mariage: { fond: "#f8f1e4", encre: "#1c1424", liseré: "#fdf9f1" },
  anniversaire: { fond: "#2d1b24", encre: "#fbeee6", liseré: "#3a2430" },
  bapteme: { fond: "#eef4fb", encre: "#1d3a5c", liseré: "#f7fbff" },
  gala: { fond: "#14121c", encre: "#ece8f3", liseré: "#1f1c2a" },
};
const EXEMPLES = ["fr", "en", "es"].map(textesPour);
const PALETTE_CONTACT_NUIT = { fond: "#0d0a12", encre: "#f6f1ea", douce: "#b8b0ad", filet: "#e9c77b" };

// Lanternes de l'ouverture : position (%), taille (px), couleur, durée.
const LANTERNES = [
  { x: 62, y: 150, l: 34, c: UNIVERS.mariage, d: 7 },
  { x: 74, y: 230, l: 24, c: UNIVERS.anniversaire, d: 9 },
  { x: 84, y: 120, l: 20, c: UNIVERS.bapteme, d: 8 },
  { x: 55, y: 300, l: 16, c: UNIVERS.gala, d: 10 },
  { x: 90, y: 300, l: 28, c: "#e58a9d", d: 11 },
];

function Lanterne({ x, y, l, c, d }) {
  return (
    <span className="cva-lanterne" aria-hidden="true" style={{
      left: `${x}%`, top: y, width: l, height: Math.round(l * 1.36),
      background: `radial-gradient(circle at 50% 38%, #fffaf0, ${c} 45%, color-mix(in srgb, ${c} 60%, #000))`,
      boxShadow: `0 0 ${l * 1.6}px ${l / 2.4}px color-mix(in srgb, ${c} 45%, transparent)`,
      animationDuration: `${d}s`,
    }} />
  );
}

function IconeMenu() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
  );
}

function Prix({ plan, devise, T }) {
  const montant = plan.prix?.[devise] ?? 0;
  if (!montant) return <span className="cva-prix">{T.tarifs_gratuit}</span>;
  let texte;
  try {
    texte = new Intl.NumberFormat(undefined, { style: "currency", currency: devise, maximumFractionDigits: 0 }).format(montant);
  } catch {
    texte = `${montant} ${devise}`;
  }
  return <span className="cva-prix">{texte}</span>;
}

export default function Accueil() {
  const { langue } = useT();
  const T = textesPour(langue);
  const [univers, setUnivers] = useState("mariage");
  const [noms, setNoms] = useState(T.essai_noms_defaut);
  const [date, setDate] = useState(T.essai_date_defaut);
  const [tiroir, setTiroir] = useState(false);
  const [grille, setGrille] = useState(null);
  const themeNuit = useMemo(() => makeTheme("dark"), []);

  // Les exemples suivent la langue tant que le visiteur ne les a pas changés.
  useEffect(() => {
    setNoms((v) => (EXEMPLES.some((x) => x.essai_noms_defaut === v) ? T.essai_noms_defaut : v));
    setDate((v) => (EXEMPLES.some((x) => x.essai_date_defaut === v) ? T.essai_date_defaut : v));
  }, [T]);

  useEffect(() => { grilleTarifaire().then(setGrille).catch(() => {}); }, []);

  // Le tiroir du téléphone se ferme avec Échap.
  useEffect(() => {
    if (!tiroir) return undefined;
    const fermer = (e) => { if (e.key === "Escape") setTiroir(false); };
    window.addEventListener("keydown", fermer);
    return () => window.removeEventListener("keydown", fermer);
  }, [tiroir]);

  const accent = UNIVERS[univers];
  const carte = CARTE[univers];
  const libelleUnivers = (u) => T[`univ_${u}`];
  const garder = `/inscription?${new URLSearchParams({ prenoms: noms, date, fete: univers })}`;
  const devise = grille?.devise_defaut || "CAD";

  const liens = [
    ["#univers", T.nav_univers], ["#comment", T.nav_comment],
    ["#artisans", T.nav_artisans], ["#tarifs", T.nav_tarifs],
  ];

  return (
    <div className="cva" style={{ "--accent": accent }}>
      {/* ================= L'OUVERTURE ================= */}
      <header className="cva-ouverture">
        <div className="cva-halo" aria-hidden="true" />
        {LANTERNES.map((p, i) => <Lanterne key={i} {...p} />)}
        <svg className="cva-collines" viewBox="0 0 1440 260" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 170 C140 120 260 150 380 125 C520 95 610 140 760 112 C910 84 1020 128 1160 104 C1280 84 1370 110 1440 98 L1440 260 L0 260 Z" fill="#1b1329" />
          <path d="M0 205 C180 172 330 196 520 176 C700 158 860 190 1040 170 C1200 152 1330 176 1440 168 L1440 260 L0 260 Z" fill="#150f20" />
        </svg>

        <div className="cva-cadre">
          <nav className="cva-nav" aria-label={T.nav_univers}>
            <a className="cva-marque" href="#haut"><Monogramme taille={36} trait="#e9c77b" titre="Convivio" /><span>Convivio</span></a>
            <div className="cva-liens">
              {liens.map(([h, l]) => <a key={h} href={h}>{l}</a>)}
            </div>
            <div className="cva-actions">
              <span className="cva-langue"><LangSwitcher couleur="#f6f1ea" /></span>
              <RouterLink className="cva-connexion" to="/connexion">{T.nav_connexion}</RouterLink>
              <RouterLink className="cva-bouton cva-bouton-or" to="/inscription">{T.nav_creer}</RouterLink>
            </div>
            <button type="button" className="cva-menu-bouton" aria-label={T.nav_menu}
              aria-expanded={tiroir} onClick={() => setTiroir(true)}><IconeMenu /></button>
          </nav>

          <div id="haut" className="cva-accroche">
            <p className="cva-surtitre">{T.hero_surtitre}</p>
            <h1>{T.hero_titre_1} <em>{T.hero_titre_2}</em></h1>
            <p className="cva-intro">{T.hero_texte}</p>
            <div className="cva-boutons">
              <a className="cva-bouton cva-bouton-or" href="#essai">{T.hero_essayer}</a>
              <RouterLink className="cva-bouton cva-bouton-trait" to="/demo">{T.hero_demo}</RouterLink>
            </div>
            <p className="cva-note">{T.hero_note}</p>
          </div>

          <div className="cva-pastilles" role="group" aria-label={T.hero_votre_fete}>
            <span>{T.hero_votre_fete}</span>
            {ORDRE_UNIVERS.map((u) => (
              <button key={u} type="button" className="cva-pastille" aria-pressed={univers === u}
                onClick={() => setUnivers(u)}>
                <i style={{ background: UNIVERS[u], boxShadow: `0 0 12px ${UNIVERS[u]}` }} />{libelleUnivers(u)}
              </button>
            ))}
            <a className="cva-pastille" href="#univers">{T.hero_et_plus}</a>
          </div>
        </div>
      </header>

      {tiroir && (
        <div className="cva-tiroir" role="dialog" aria-modal="true" aria-label={T.nav_menu}>
          <div className="cva-nav" style={{ paddingBlock: 0 }}>
            <span className="cva-marque"><Monogramme taille={34} trait="#e9c77b" /><span>Convivio</span></span>
            <button type="button" className="cva-menu-bouton" aria-label={T.nav_fermer} onClick={() => setTiroir(false)}>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
          {liens.map(([h, l]) => <a key={h} href={h} onClick={() => setTiroir(false)}>{l}</a>)}
          <RouterLink to="/connexion" onClick={() => setTiroir(false)}>{T.nav_connexion}</RouterLink>
          <RouterLink className="cva-bouton cva-bouton-or" to="/inscription">{T.nav_creer}</RouterLink>
          <span className="cva-langue" style={{ marginTop: 12 }}><LangSwitcher couleur="#f6f1ea" /></span>
        </div>
      )}

      <main>
        {/* ================= L'ESSAI ================= */}
        <section id="essai" className="cva-bande" aria-labelledby="t-essai">
          <div className="cva-cadre cva-essai">
            <div className="cva-essai-texte">
              <p className="cva-surtitre">{T.essai_surtitre}</p>
              <h2 id="t-essai" className="cva-titre-section">{T.essai_titre_1} <em>{T.essai_titre_2}</em></h2>
              <p className="cva-doux" style={{ fontSize: 18, maxWidth: "44ch" }}>{T.essai_texte}</p>
              <form className="cva-formulaire" onSubmit={(e) => e.preventDefault()}>
                <label className="cva-champ" htmlFor="essai-noms">{T.essai_noms}
                  <input id="essai-noms" value={noms} maxLength={60} onChange={(e) => setNoms(e.target.value)} />
                </label>
                <div className="cva-deux">
                  <label className="cva-champ" htmlFor="essai-date">{T.essai_date}
                    <input id="essai-date" value={date} maxLength={40} onChange={(e) => setDate(e.target.value)} />
                  </label>
                  <label className="cva-champ" htmlFor="essai-fete">{T.essai_fete}
                    <select id="essai-fete" value={univers} onChange={(e) => setUnivers(e.target.value)}>
                      {ORDRE_UNIVERS.map((u) => <option key={u} value={u}>{libelleUnivers(u)}</option>)}
                    </select>
                  </label>
                </div>
                <RouterLink className="cva-bouton cva-bouton-or" to={garder} style={{ justifySelf: "start" }}>{T.essai_garder}</RouterLink>
              </form>
            </div>
            <div className="cva-scene-carte">
              <div className="cva-carte" role="img" aria-live="polite"
                aria-label={`${T.essai_apercu} : ${noms} — ${date}`}
                style={{ background: carte.fond, color: carte.encre, borderColor: carte.liseré }}>
                <small style={{ color: univers === "mariage" || univers === "bapteme" ? "#8a6416" : accent }}>
                  {T[`carte_${univers}`]}
                </small>
                <b>{noms || T.essai_noms_defaut}</b>
                <span className="cva-filet-carte" style={{ background: accent }} />
                <span>{date || T.essai_date_defaut}</span>
              </div>
            </div>
          </div>
        </section>

        {/* ================= LES UNIVERS ================= */}
        <section id="univers" className="cva-bande" style={{ background: "linear-gradient(180deg, #0d0a12, #17111f)" }} aria-labelledby="t-univers">
          <div className="cva-cadre" style={{ display: "grid", gap: 40 }}>
            <div style={{ display: "grid", gap: 14, maxWidth: 760 }}>
              <p className="cva-surtitre">{T.univers_surtitre}</p>
              <h2 id="t-univers" className="cva-titre-section">{T.univers_titre_1} <em>{T.univers_titre_2}</em></h2>
            </div>
            <div className="cva-univers">
              {ORDRE_UNIVERS.map((u) => (
                <a key={u} className="cva-tuile" href="#essai" style={{ "--couleur": UNIVERS[u] }}
                  onClick={() => setUnivers(u)}>
                  <strong>{libelleUnivers(u)}</strong>
                  <span>{T[`univers_${u}_texte`]}</span>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* ================= QUATRE TEMPS (une vraie séquence) ================= */}
        <section id="comment" className="cva-bande" style={{ background: "#17111f" }} aria-labelledby="t-temps">
          <div className="cva-cadre" style={{ display: "grid", gap: 44 }}>
            <div style={{ display: "grid", gap: 14, maxWidth: 760 }}>
              <p className="cva-surtitre">{T.temps_surtitre}</p>
              <h2 id="t-temps" className="cva-titre-section">{T.temps_titre_1} <em>{T.temps_titre_2}</em></h2>
            </div>
            <ol className="cva-temps">
              {[1, 2, 3, 4].map((n) => (
                <li key={n}>
                  <span className="cva-numero">{["I.", "II.", "III.", "IV."][n - 1]}</span>
                  <h3>{T[`temps_${n}_titre`]}</h3>
                  <p className="cva-doux">{T[`temps_${n}_texte`]}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ================= LE JOUR J ================= */}
        <section className="cva-bande" aria-labelledby="t-jourj"
          style={{ background: "radial-gradient(60% 90% at 25% 50%, rgba(63,196,139,0.08), transparent 70%), #0d0a12" }}>
          <div className="cva-cadre cva-jourj">
            <div className="cva-telephone" role="img" aria-label={T.jourj_ecran}>
              <div className="cva-ecran">
                <span className="cva-surtitre" style={{ color: "#b8b0ad" }}>{T.jourj_porte}</span>
                <span className="cva-coche">
                  <svg width="52" height="52" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#3fc48b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                </span>
                <strong>Mariam Koné</strong>
                <span style={{ fontSize: 15 }}>{T.jourj_table}</span>
                <span style={{ fontSize: 13, color: "#3fc48b" }}>{T.jourj_bienvenue}</span>
              </div>
            </div>
            <div style={{ display: "grid", gap: 18 }}>
              <p className="cva-surtitre">{T.jourj_surtitre}</p>
              <h2 id="t-jourj" className="cva-titre-section">{T.jourj_titre_1} <em>{T.jourj_titre_2}</em></h2>
              <p className="cva-doux" style={{ fontSize: 18, maxWidth: "46ch" }}>{T.jourj_texte}</p>
              <p>{T.jourj_echelle}</p>
            </div>
          </div>
        </section>

        {/* ================= LES ARTISANS DE LA FÊTE ================= */}
        <section id="artisans" className="cva-bande" style={{ background: "#17111f" }} aria-labelledby="t-artisans">
          <div className="cva-cadre" style={{ display: "grid", gap: 28 }}>
            <div style={{ display: "grid", gap: 14, maxWidth: 760 }}>
              <p className="cva-surtitre">{T.artisans_surtitre}</p>
              <h2 id="t-artisans" className="cva-titre-section">{T.artisans_titre_1} <em>{T.artisans_titre_2}</em></h2>
              <p className="cva-doux" style={{ fontSize: 18 }}>{T.artisans_texte}</p>
            </div>
            <div className="cva-metiers">{T.artisans_metiers.map((m) => <span key={m}>{m}</span>)}</div>
            <RouterLink className="cva-bouton cva-bouton-trait" to="/artisans/devenir" style={{ justifySelf: "start" }}>{T.artisans_devenir}</RouterLink>
          </div>
        </section>

        {/* ================= TARIFS (aucune formule mise en avant) ================= */}
        <section id="tarifs" className="cva-bande" aria-labelledby="t-tarifs">
          <div className="cva-cadre" style={{ display: "grid", gap: 40 }}>
            <div style={{ display: "grid", gap: 14, maxWidth: 760 }}>
              <p className="cva-surtitre">{T.tarifs_surtitre}</p>
              <h2 id="t-tarifs" className="cva-titre-section">{T.tarifs_titre_1} <em>{T.tarifs_titre_2}</em></h2>
              <p className="cva-doux" style={{ fontSize: 18 }}>{T.tarifs_texte}</p>
            </div>
            <div className="cva-plans">
              {(grille?.plans || []).map((p) => (
                <div key={p.id} className="cva-plan">
                  <strong>{T[`plan_${p.id}`] || p.id}</strong>
                  <Prix plan={p} devise={devise} T={T} />
                  <span className="cva-doux">{p.quota >= 100000 ? T.tarifs_illimite : remplir(T.tarifs_invites, { n: p.quota })}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ================= PARLONS-EN (le formulaire existant, en nuit) ================= */}
        <ThemeProvider theme={themeNuit}>
          <ContactNuit />
        </ThemeProvider>

        {/* ================= LA DERNIÈRE LANTERNE ================= */}
        <section className="cva-fin" aria-labelledby="t-fin">
          <div className="cva-cadre">
            <span className="cva-lanterne" aria-hidden="true" style={{
              position: "relative", width: 40, height: 54,
              background: `radial-gradient(circle at 50% 38%, #fffaf0, ${UNIVERS.mariage} 45%, #b8862c)`,
              boxShadow: "0 0 70px 22px rgba(233,199,123,0.45)",
            }} />
            <h2 id="t-fin" className="cva-titre-section">{T.fin_titre_1} <em>{T.fin_titre_2}</em></h2>
            <a className="cva-bouton cva-bouton-or" href="#essai">{T.fin_bouton}</a>
          </div>
        </section>
      </main>

      <footer className="cva-pied">
        <div className="cva-cadre">
          <span>{T.pied_ligne}</span>
          <span style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
            <RouterLink to="/confidentialite">{T.pied_confidentialite}</RouterLink>
            <RouterLink to="/conditions">{T.pied_conditions}</RouterLink>
          </span>
        </div>
      </footer>
    </div>
  );
}

// Le formulaire de contact reste celui d'avant (il est relié à la boîte de
// l'équipe et testé), repeint en nuit. Il lit ses textes dans l'i18n de
// l'application, traduite dans les six langues.
function ContactNuit() {
  const { t } = useT();
  return <SectionContact t={t} palette={PALETTE_CONTACT_NUIT} />;
}
