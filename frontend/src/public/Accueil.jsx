// L'ACCUEIL (maquettes Main à 1440 px et Accueil-telephone à 390 px ;
// ADR-007 phase 2).
//
// Une seule page, deux mises en page. Sur téléphone, la maquette allège :
// l'essai ne garde que les prénoms, les univers deviennent des bandeaux,
// « quatre temps », le jour J et les tarifs disparaissent (ils ont leur page),
// et l'annuaire ne montre qu'une fiche.
//
// Écart assumé : la maquette téléphone passe les artisans sur fond ivoire.
// On garde la nuit d'un bout à l'autre, parce que Christian refuse les
// changements de couleur brusques au milieu d'une page (sa règle de design).
//
// L'essai : la carte de droite s'allume au fil de la frappe. « Allumer ma
// carte » emmène les prénoms, la date et le genre de fête vers la création
// (lot 6·e) : rien n'est créé tant que la personne n'a pas de compte.
import "./accueil.css";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useT } from "../i18n";
import { useAuth } from "../auth/AuthContext";
import { Bouton, Champ, Icone, Lanterne, NavigationPublique, PagePublique, chemins } from "../ui";
import { usePrixFormules, FORMULES } from "./formules";

const UNIVERS = [
  { cle: "mariage", couleur: "or" },
  { cle: "anniversaire", couleur: "anniversaire" },
  { cle: "bapteme", couleur: "bapteme" },
  { cle: "gala", couleur: "gala" },
];

function Riviere() {
  return (
    <svg className="acc-riviere" aria-hidden="true" viewBox="0 0 1440 260" preserveAspectRatio="none">
      <path d="M0 170 C140 120 260 150 380 125 C520 95 610 140 760 112 C910 84 1020 128 1160 104 C1280 84 1370 110 1440 98 L1440 260 L0 260 Z" style={{ fill: "var(--riviere-1)" }} />
      <path d="M0 205 C180 172 330 196 520 176 C700 158 860 190 1040 170 C1200 152 1330 176 1440 168 L1440 260 L0 260 Z" style={{ fill: "var(--riviere-2)" }} />
    </svg>
  );
}

function Ouverture() {
  const { t } = useT();
  const { estConnecte } = useAuth();
  return (
    <header className="acc-ouverture">
      <span className="acc-brume" aria-hidden="true" />
      <Riviere />
      <span className="acc-eau" aria-hidden="true" />
      <Lanterne couleur="or" x="62%" y="150px" largeur={34} halo={60} duree={7} />
      <Lanterne couleur="anniversaire" x="74%" y="230px" largeur={24} halo={44} duree={9} />
      <Lanterne couleur="bapteme" x="84%" y="120px" largeur={20} halo={40} duree={8} />
      <Lanterne couleur="gala" x="55%" y="300px" largeur={16} halo={34} duree={10} />
      <Lanterne couleur="rose" x="90%" y="300px" largeur={28} halo={50} duree={11} />
      <span className="acc-reflet acc-reflet--or" aria-hidden="true" />
      <span className="acc-reflet acc-reflet--corail" aria-hidden="true" />
      <span className="acc-reflet acc-reflet--rose" aria-hidden="true" />

      <div className="acc-ouverture__nav"><NavigationPublique ambiance="nuit" connecte={estConnecte} /></div>

      <div className="acc-ouverture__texte">
        <p className="cv-surtitre acc-surtitre">
          <span className="acc-ordi">{t("acc.surtitre")}</span><span className="acc-tel">{t("acc.surtitreCourt")}</span>
        </p>
        <h1 className="cv-titre acc-h1">{t("acc.titre")} <em>{t("acc.titreEm")}</em></h1>
        <p className="acc-intro">
          <span className="acc-ordi">{t("acc.intro")}</span><span className="acc-tel">{t("acc.introCourte")}</span>
        </p>
        <div className="acc-boutons">
          <Bouton href="#essai" className="acc-gros acc-lueur">{t("acc.essayer")}</Bouton>
          <Bouton vers="/demo" variante="contour" className="acc-gros">
            <span className="acc-ordi">{t("acc.demo")}</span><span className="acc-tel">{t("acc.demoCourt")}</span>
          </Bouton>
        </div>
        <p className="acc-discret acc-ordi">{t("acc.sansCompte")}</p>
      </div>

      <nav className="acc-univers-barre" aria-label={t("acc.votreFete")}>
        <span className="acc-univers-barre__titre acc-ordi">{t("acc.votreFete")}</span>
        {UNIVERS.map((u, i) => (
          <a key={u.cle} href={chemins.univers(u.cle)} className={`acc-pilule${i === 0 ? " acc-pilule--or" : ""}`} onFocus={enVue}>
            <span aria-hidden="true" className="acc-pilule__flamme" style={{ "--l2": `var(--flamme-${u.couleur}-2)` }} />
            {t(`univ.${u.cle}`)}
          </a>
        ))}
        <a href={chemins.univers("autres")} className="acc-pilule acc-pilule--nu" onFocus={enVue}>{t("acc.etPlus")}</a>
      </nav>
    </header>
  );
}

function Essai() {
  const { t } = useT();
  const nav = useNavigate();
  const [prenoms, setPrenoms] = useState(t("acc.essai.prenomsDefaut"));
  const [date, setDate] = useState(t("acc.essai.dateDefaut"));
  const [fete, setFete] = useState("mariage");
  // « Awa & Kofi » -> deux lignes ; un seul prénom (anniversaire) -> une ligne.
  const noms = useMemo(() => {
    const p = prenoms.split(/\s*(?:&|\+| et | and )\s*/i).map((x) => x.trim()).filter(Boolean);
    return p.length ? p.slice(0, 2) : [t("acc.essai.prenomsDefaut")];
  }, [prenoms, t]);
  const allumer = (e) => {
    e.preventDefault();
    const q = new URLSearchParams({ prenoms: prenoms.trim(), date: date.trim(), fete });
    nav(`${chemins.creer()}?${q}`);
  };
  return (
    <section id="essai" aria-labelledby="t-essai" className="acc-section acc-section--nuit0">
      <div className="acc-grille-2">
        <div className="acc-colonne">
          <p className="cv-surtitre acc-surtitre">{t("acc.essai.surtitre")}</p>
          <h2 id="t-essai" className="cv-titre acc-h2">{t("acc.essai.titre")} <em>{t("acc.essai.titreEm")}</em></h2>
          <p className="acc-texte acc-ordi">{t("acc.essai.texte")}</p>
          <form className="acc-essai" onSubmit={allumer}>
            <Champ className="acc-champ" label={t("acc.essai.prenoms")} value={prenoms} onChange={(e) => setPrenoms(e.target.value)} />
            <div className="acc-essai__deux acc-ordi-grille">
              <Champ className="acc-champ" label={t("acc.essai.date")} value={date} onChange={(e) => setDate(e.target.value)} />
              <Champ className="acc-champ" label={t("acc.essai.fete")} value={fete} onChange={(e) => setFete(e.target.value)}
                choix={UNIVERS.map((u) => ({ valeur: u.cle, libelle: t(`univ.${u.cle}`) }))} />
            </div>
            <Bouton type="submit" className="acc-gros acc-essai__bouton">{t("acc.essai.allumer")}</Bouton>
          </form>
        </div>
        <div className="acc-apercu">
          <span className="acc-apercu__halo" aria-hidden="true" />
          <div role="img" aria-label={t("acc.essai.apercu", { noms: noms.join(" & ") })} className="acc-carte">
            <span className="acc-carte__ensemble">{t("acc.essai.ensemble")}</span>
            <span className="acc-carte__nom">{noms[0]}</span>
            {noms[1] && <><span className="acc-carte__et">&amp;</span><span className="acc-carte__nom">{noms[1]}</span></>}
            <span className="acc-carte__trait" />
            <span className="acc-carte__date">{date}</span>
            <span className="acc-carte__ville">{t("acc.essai.ville")}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

// Les cartes d'exemple de chaque univers (deux petites cartes inclinées).
const VIGNETTES = {
  mariage: [["Léa & Marc", "papier"], ["Priya & Yao", "nuit"]],
  anniversaire: [["50", "papier"], ["Amina a 30 ans", "nuit"]],
  bapteme: [["Lina", "papier"], ["Noah", "gris"]],
  gala: [["Fondation Horizon", "nuit"], ["Prix de l'innovation", "papier"]],
};

function Univers() {
  const { t } = useT();
  return (
    <section id="univers" aria-labelledby="t-univers" className="acc-section acc-section--degrade">
      <div className="acc-contenu">
        <div className="acc-tete">
          <p className="cv-surtitre acc-surtitre acc-ordi">{t("acc.univers.surtitre")}</p>
          <h2 id="t-univers" className="cv-titre acc-h2">{t("acc.univers.titre")} <em>{t("acc.univers.titreEm")}</em></h2>
        </div>
        <div className="acc-univers">
          {UNIVERS.map((u) => (
            <a key={u.cle} href={chemins.univers(u.cle)} className={`acc-univ acc-univ--${u.cle}`}>
              <div className="acc-univ__scene" aria-hidden="true">
                {VIGNETTES[u.cle].map(([texte, ton], i) => (
                  <span key={i} className={`acc-vignette acc-vignette--${ton} acc-vignette--${i}`}>
                    {u.cle === "anniversaire" && i === 0 ? <>Les <b>50</b> ans de Paul</> : texte}
                  </span>
                ))}
              </div>
              <div className="acc-univ__texte">
                <span className="acc-univ__nom">{t(`univ.${u.cle}`)}</span>
                <span className="acc-univ__desc">{t(`acc.univers.${u.cle}`)}</span>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

function QuatreTemps() {
  const { t } = useT();
  return (
    <section id="comment" aria-labelledby="t-comment" className="acc-section acc-section--nuit1 acc-ordi-bloc">
      <div className="acc-contenu">
        <div className="acc-tete">
          <p className="cv-surtitre acc-surtitre">{t("acc.temps.surtitre")}</p>
          <h2 id="t-comment" className="cv-titre acc-h2">{t("acc.temps.titre")} <em>{t("acc.temps.titreEm")}</em></h2>
        </div>
        <ol className="acc-temps">
          {["I.", "II.", "III.", "IV."].map((n, i) => (
            <li key={n}>
              <span className="acc-temps__num" aria-hidden="true">{n}</span>
              <span className="acc-temps__nom">{t(`acc.temps.${i + 1}`)}</span>
              <span className="acc-temps__texte">{t(`acc.temps.${i + 1}t`)}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function JourJ() {
  const { t } = useT();
  return (
    <section aria-labelledby="t-jourj" className="acc-section acc-section--jourj acc-ordi-bloc">
      <div className="acc-grille-2">
        <div className="acc-telephone-cadre">
          <div role="img" aria-label={t("acc.jourj.ecran")} className="acc-telephone">
            <div className="acc-telephone__ecran">
              <span className="cv-surtitre">{t("acc.jourj.porte")}</span>
              <span className="acc-scan-ok"><Icone nom="valider" taille={56} epaisseur={2.4} /></span>
              <span className="acc-scan-nom">Mariam Koné</span>
              <span className="cv-doux">{t("acc.jourj.table")}</span>
              <span className="acc-scan-bienvenue">{t("acc.jourj.bienvenue")}</span>
            </div>
          </div>
        </div>
        <div className="acc-colonne">
          <p className="cv-surtitre acc-surtitre">{t("acc.jourj.surtitre")}</p>
          <h2 id="t-jourj" className="cv-titre acc-h2">{t("acc.jourj.titre")} <em>{t("acc.jourj.titreEm")}</em></h2>
          <p className="acc-texte">{t("acc.jourj.texte")}</p>
          <p>{t("acc.jourj.taille")}</p>
        </div>
      </div>
    </section>
  );
}

const ARTISANS_EXEMPLE = [
  { n: 1, nom: "Studio Lumière d'Ébène", photo: "acc-portfolio--1" },
  { n: 2, nom: "La Table de Mama Aïssa", photo: "acc-portfolio--2" },
  { n: 3, nom: "DJ Kora Nights", photo: "acc-portfolio--3" },
];

function Artisans() {
  const { t } = useT();
  return (
    <section id="artisans" aria-labelledby="t-artisans" className="acc-section acc-section--nuit1">
      <div className="acc-contenu">
        <div className="acc-tete acc-tete--ligne">
          <div className="acc-colonne">
            <p className="cv-surtitre acc-surtitre">{t("acc.art.surtitre")}</p>
            <h2 id="t-artisans" className="cv-titre acc-h2">{t("acc.art.titre")} <em>{t("acc.art.titreEm")}</em></h2>
            <p className="acc-texte">{t("acc.art.texte")}</p>
          </div>
          <Bouton vers={chemins.artisans()} className="acc-gros acc-ordi">{t("acc.art.trouver")}</Bouton>
        </div>
        <ul className="acc-metiers acc-ordi-flex" aria-label={t("acc.art.surtitre")}>
          {["photographes", "traiteurs", "dj", "salles", "decorateurs"].map((m) => (
            <li key={m}><a href={`${chemins.artisans()}?metier=${m}`} className="acc-pilule">{t(`acc.art.${m}`)}</a></li>
          ))}
        </ul>
        <div className="acc-artisans">
          {ARTISANS_EXEMPLE.map((a) => (
            <article key={a.n} className={`acc-artisan${a.n > 1 ? " acc-ordi-flex" : ""}`}>
              <div role="img" aria-label={t(`acc.art.${a.n}.photo`)} className={`acc-portfolio ${a.photo}`} />
              <div className="acc-artisan__texte">
                <span className="acc-artisan__metier">{t(`acc.art.${a.n}.metier`)}</span>
                <span className="acc-artisan__nom">{a.nom}</span>
                <span className="cv-doux acc-ordi">{/* Sans prix : des fiches d'exemple n'annoncent pas de tarif (« dès [PRIX] » retiré le 2026-11-12). */}{t(`acc.art.${a.n}.langues`)}</span>
                {/* « Exemple », jamais « Artisan vérifié » (2026-12-02) : ces fiches sont
                    inventées. Le badge vert et le bouclier, sous un titre qui promet
                    des artisans « vérifiés par l'équipe Convivio », faisaient passer
                    une invention pour un engagement. Le badge « vérifié » appartient
                    à l'annuaire réel (public/artisans/Artisans.jsx), seul juge. */}
                <span className="acc-artisan__exemple">{t("acc.art.badgeExemple")}</span>
              </div>
            </article>
          ))}
        </div>
        <Bouton vers={chemins.artisans()} variante="contour" large className="acc-tel">{t("acc.art.trouver")}</Bouton>
        <p className="acc-discret">{t("acc.art.exemple")}</p>
      </div>
    </section>
  );
}

function Tarifs() {
  const { t, langue } = useT();
  const prix = usePrixFormules(langue);
  return (
    <section id="tarifs" aria-labelledby="t-tarifs" className="acc-section acc-section--nuit0 acc-ordi-bloc">
      <div className="acc-contenu">
        <div className="acc-tete">
          <p className="cv-surtitre acc-surtitre">{t("acc.tarifs.surtitre")}</p>
          <h2 id="t-tarifs" className="cv-titre acc-h2">{t("acc.tarifs.titre")} <em>{t("acc.tarifs.titreEm")}</em></h2>
          <p className="acc-texte">{t("acc.tarifs.texte")}</p>
        </div>
        {/* Les trois formules ont exactement le même habillage : aucune n'est mise en avant. */}
        <div className="acc-formules">
          {FORMULES.map((f) => (
            <div key={f} className="acc-formule">
              <span className="acc-formule__nom">{t(`formule.${f}`)}</span>
              <span className="cv-doux">{t(`formule.${f}.pour`)}</span>
              <span className="acc-formule__prix">{prix[f]}</span>
              <span className="cv-doux">{t(`formule.${f}.court`)}</span>
            </div>
          ))}
        </div>
        <a href={chemins.tarifs()} className="acc-lien-seul">{t("acc.tarifs.voir")}</a>
      </div>
    </section>
  );
}

function DerniereLanterne() {
  const { t } = useT();
  return (
    <section aria-labelledby="t-fin" className="acc-section acc-fin">
      <span className="acc-fin__lanterne" aria-hidden="true" />
      <h2 id="t-fin" className="cv-titre acc-h2 acc-fin__titre">{t("acc.fin.titre")} <em>{t("acc.fin.titreEm")}</em></h2>
      <Bouton href="#essai" className="acc-gros">{t("acc.essai.allumer")}</Bouton>
    </section>
  );
}

// Sur téléphone, la rangée des fêtes défile de côté : une pastille atteinte au
// clavier restait À MOITIÉ COUPÉE (le navigateur ne fait pas défiler ce qui
// est déjà en partie visible). Audit des parcours, 2026-11-23 (WCAG 2.4.11).
const enVue = (e) => e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });

export default function Accueil() {
  return (
    <PagePublique ambiance="nuit" entete={<Ouverture />} className="acc">
      <Essai />
      <Univers />
      <QuatreTemps />
      <JourJ />
      <Artisans />
      <Tarifs />
      <DerniereLanterne />
    </PagePublique>
  );
}
