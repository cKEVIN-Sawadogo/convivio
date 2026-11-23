// LES MISES EN PAGE DE LA REFONTE (REFONTE.md §5 ; ADR-007).
//
// public       : nuit ou ivoire, navigation principale et pied de page
// organisateur : ivoire, barre latérale prune ; sur téléphone, en-tête prune
//                et barre de cinq onglets
// invité       : nuit, colonne de 480 px, barre de cinq onglets
// artisan      : ivoire, barre latérale #14121c
// back-office  : ivoire, barre latérale #0f1115
// écran de salle : 1920×1080, nuit, sans aucune navigation
//
// Chaque mise en page pose son ambiance (data-ambiance) et un lien
// d'évitement « Aller au contenu ». Elle marque l'entrée active
// (aria-current) d'après la clé `actif` que la page lui donne.
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useT, LANGUES } from "../i18n";
import Icone from "./Icone";
import Logo from "./Logo";
import { chemins } from "./chemins";

const cls = (...l) => l.filter(Boolean).join(" ");

// Exporté pour la démo (2026-11-23) : son bandeau précède l'espace invité,
// le lien d'évitement doit passer AVANT lui (premier élément atteint au
// clavier ; axe « region » sinon).
export function Evitement() {
  const { t } = useT();
  return <a href="#contenu" className="cv-evitement">{t("lien.evitement")}</a>;
}

/* ================= Public ================= */

// « Modèles » a quitté la navigation avec la galerie (ADR-010).
const LIENS_NUIT = [
  ["univers", "nav.univers", () => "/#univers"], ["comment", "nav.comment", chemins.comment],
  ["fil", "nav.fil", chemins.leFil],
  ["artisans", "nav.artisans", chemins.artisans], ["tarifs", "nav.tarifs", chemins.tarifs],
];
const LIENS_IVOIRE = [
  ["univers", "nav.univers", () => "/#univers"],
  ["artisans", "nav.artisansCourt", chemins.artisans], ["tarifs", "nav.tarifs", chemins.tarifs],
  ["aide", "nav.aide", chemins.aide],
];

export function NavigationPublique({ ambiance = "nuit", actif, connecte, flamme = "or", trait, liens }) {
  const { t } = useT();
  const [ouvert, setOuvert] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOuvert(false), [pathname]);
  const nuit = ambiance === "nuit";
  const items = liens || (nuit ? LIENS_NUIT : LIENS_IVOIRE);
  return (
    <nav aria-label={t("nav.principale")} className={cls("cv-nav", nuit ? "cv-nav--nuit" : "cv-nav--ivoire")}>
      <div className="cv-nav__rangee">
        <Link to="/" className="cv-nav__marque" aria-label={t("nav.accueil")}>
          <Logo trait={trait || (nuit ? "or" : "prune")} anneau flamme={flamme} tailleNom={24} titre="" />
        </Link>
        <button type="button" className="cv-nav__burger" aria-expanded={ouvert} aria-controls="cv-nav-liens"
          aria-label={ouvert ? t("nav.fermerMenu") : t("nav.menu")} onClick={() => setOuvert((o) => !o)}>
          <Icone nom={ouvert ? "fermer" : "menu"} taille={22} />
        </button>
        <div id="cv-nav-liens" className={cls("cv-nav__tiroir", ouvert && "cv-nav__tiroir--ouvert")}>
          <ul className="cv-nav__liens">
            {items.map(([cle, libelle, vers]) => (
              <li key={cle}>
                <Link to={vers()} aria-current={actif === cle ? "page" : undefined}>{t(libelle)}</Link>
              </li>
            ))}
          </ul>
          <div className="cv-nav__actions">
            {connecte
              ? <Link to={chemins.mesFetes()} className="cv-nav__connexion">{t("nav.mesFetes")}</Link>
              : <Link to={chemins.connexion()} className="cv-nav__connexion">{t("nav.connexion")}</Link>}
            <Link to={chemins.creer()} className={cls("cv-bouton", nuit ? "cv-bouton--or" : "cv-bouton--prune")}>{t("nav.creer")}</Link>
          </div>
        </div>
      </div>
    </nav>
  );
}

export function PiedDePage() {
  const { t, langue, setLangue } = useT();
  return (
    <footer className="cv-pied">
      <div className="cv-pied__rangee">
        <span>{t("pied.signature")}</span>
        <span className="cv-pied__liens">
          <Link to={chemins.confidentialite()}>{t("pied.confidentialite")}</Link>
          <Link to={chemins.confidentialite("conditions")}>{t("pied.conditions")}</Link>
          <Link to={chemins.devenirArtisan()}>{t("pied.devenirArtisan")}</Link>
          <Link to={chemins.aide()}>{t("pied.aide")}</Link>
          <span className="cv-pied__langues" role="group" aria-label={t("pied.langues")}>
            {LANGUES.map((l) => (
              <button key={l.code} type="button" lang={l.code} aria-pressed={langue === l.code} onClick={() => setLangue(l.code)}>{l.nom}</button>
            ))}
          </span>
        </span>
      </div>
    </footer>
  );
}

/**
 * Page publique. `entete` remplace la navigation seule quand la page a une
 * ouverture qui l'enveloppe (l'accueil, les univers) : la page pose alors
 * elle-même <NavigationPublique/> dans son en-tête.
 */
export function PagePublique({ ambiance = "nuit", actif, entete, connecte, children, pied = true, className }) {
  return (
    <div className={cls("cv-page", className)} data-ambiance={ambiance}>
      <Evitement />
      {entete === undefined ? <header className="cv-entete-simple"><NavigationPublique ambiance={ambiance} actif={actif} connecte={connecte} /></header> : entete}
      <main id="contenu" tabIndex={-1}>{children}</main>
      {pied && <PiedDePage />}
    </div>
  );
}

/* ================= Organisateur ================= */

export const SECTIONS_ORGA = [
  { cle: "tableau", libelle: "orga.tableau", section: "" },
  { cle: "invites", libelle: "orga.invites", section: "invites", compteur: "invites" },
  { cle: "plan", libelle: "orga.plan", section: "plan-de-table" },
  { cle: "messages", libelle: "orga.messages", section: "messages" },
  { cle: "fil", libelle: "orga.fil", section: "fil", compteur: "fil" },
  { cle: "artisans", libelle: "orga.artisans", section: "artisans" },
  { cle: "souvenirs", libelle: "orga.souvenirs", section: "souvenirs" },
  { cle: "accueil", libelle: "orga.accueil", section: "accueil" },
  { cle: "carte", libelle: "orga.carte", vers: (id) => chemins.creation(id, "carte") },
];

const ONGLETS_ORGA_MOBILE = [
  { cle: "tableau", libelle: "orga.mobile.accueil", icone: "maison", section: "" },
  { cle: "invites", libelle: "orga.invites", icone: "groupe", section: "invites" },
  { cle: "fil", libelle: "orga.fil", icone: "photo", section: "fil", compteur: "fil" },
  { cle: "carte", libelle: "orga.mobile.carte", icone: "carte", vers: (id) => chemins.creation(id, "carte") },
  { cle: "plus", libelle: "orga.mobile.plus", icone: "options", section: "plus" },
];

const versSection = (fete, s) => (s.vers ? s.vers(fete.id) : chemins.fete(fete.id, s.section));

/**
 * @param fete      { id, titre, sousTitre }   (« Awa & Kofi », « Sam. 12 juin 2027 · Montréal »)
 * @param actif     clé de SECTIONS_ORGA (ou « reglages », « compte », « plus »)
 * @param compteurs { invites: 248, fil: 2 }
 */
export function EspaceOrganisateur({ fete, actif, compteurs = {}, children, enteteMobile }) {
  const { t } = useT();
  const plusActif = ["plus", "plan", "messages", "artisans", "souvenirs", "accueil", "reglages", "compte"].includes(actif);
  return (
    <div className="cv-page cv-espace" data-ambiance="ivoire">
      <Evitement />
      <nav aria-label={t("orga.menu")} className="cv-laterale cv-laterale--orga">
        <Link to="/" className="cv-laterale__marque" aria-label={t("nav.accueil")}><Logo trait="or" titre="" /></Link>
        {fete && (
          <Link to={chemins.mesFetes()} className="cv-laterale__fete">
            <span className="cv-laterale__nom">{fete.titre}</span>
            {fete.sousTitre && <span className="cv-laterale__detail">{fete.sousTitre}</span>}
          </Link>
        )}
        {fete && (
          <ul className="cv-laterale__liens">
            {SECTIONS_ORGA.map((s) => (
              <li key={s.cle}>
                <Link to={versSection(fete, s)} aria-current={actif === s.cle ? "page" : undefined}>
                  {t(s.libelle)}
                  {s.compteur && compteurs[s.compteur] ? <span className="cv-laterale__compte">{compteurs[s.compteur]}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="cv-laterale__bas">
          {fete && <Link to={chemins.fete(fete.id, "reglages")} aria-current={actif === "reglages" ? "page" : undefined}>{t("orga.reglages")}</Link>}
          <Link to={chemins.compte()} aria-current={actif === "compte" ? "page" : undefined}>{t("orga.compte")}</Link>
        </div>
      </nav>

      {fete && (
        <header className="cv-entete-mobile">
          {enteteMobile || (
            <div className="cv-entete-mobile__rangee">
              <Link to={chemins.mesFetes()} className="cv-entete-mobile__fete">
                <Logo trait="or" nom={false} taille={26} titre="" />
                <span>{fete.titre}</span>
                <Icone nom="chevron-bas" taille={18} />
              </Link>
              {fete.jetonApercu && (
                <Link to={chemins.invite(fete.jetonApercu)} className="cv-entete-mobile__oeil" aria-label={t("orga.voirCarte")}>
                  <Icone nom="oeil" taille={20} />
                </Link>
              )}
            </div>
          )}
        </header>
      )}

      <main id="contenu" tabIndex={-1} className="cv-espace__contenu">{children}</main>

      {fete && (
        <nav aria-label={t("orga.menu")} className="cv-onglets-bas cv-onglets-bas--ivoire">
          {ONGLETS_ORGA_MOBILE.map((o) => {
            const courant = o.cle === actif || (o.cle === "plus" && plusActif);
            const n = o.compteur && compteurs[o.compteur];
            return (
              <Link key={o.cle} to={versSection(fete, o)} aria-current={courant ? "page" : undefined}>
                <Icone nom={o.icone} taille={22} />{t(o.libelle)}
                {n ? <span className="cv-onglets-bas__pastille" aria-label={t("orga.aValider", { n })}>{n}</span> : null}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}

/* ================= Invité ================= */

const ONGLETS_INVITE = [
  { cle: "carte", libelle: "invite.carte", icone: "maison", section: "" },
  { cle: "fil", libelle: "invite.fil", icone: "photo", section: "fil" },
  { cle: "discussion", libelle: "invite.discussion", icone: "discussion", section: "salons" },
  { cle: "invites", libelle: "invite.invites", icone: "invites", section: "invites" },
  { cle: "moi", libelle: "invite.moi", icone: "moi", section: "moi", compteur: true },
];

/**
 * L'espace de l'invité, réglé pour le téléphone et centré sur une colonne
 * de 480 px à l'ordinateur. `onglets=false` pour les écrans qui ne montrent
 * pas la barre (la réponse, la cagnotte…).
 */
// `ambiance` / `style` : la page de l'invité prend l'ambiance de SA fête (ADR-010, D4 ;
// invite/ambiance.js). Par défaut, la nuit de Convivio.
// `incruste` : la page est montrée DANS une autre (l'aperçu de l'étape 2) ; elle
// n'y est pas la zone principale — un second <main> brouillerait la lecture.
export function EspaceInvite({ jeton, actif, notifications = 0, onglets = true, filActif = true, sections, children, langue, suffixe = "", ambiance = "nuit", style, incruste = false, evitement = true }) {
  const { t } = useT();
  // `sections` : les onglets dont l'écran existe déjà (refonte, phase 7, par étapes).
  const items = (filActif ? ONGLETS_INVITE : ONGLETS_INVITE.filter((o) => o.cle === "carte"))
    .filter((o) => !sections || sections.includes(o.cle));
  return (
    <div className="cv-page cv-invite" data-ambiance={ambiance} lang={langue} style={style}>
      {!incruste && evitement && <Evitement />}
      <div className="cv-invite__colonne">
        {incruste ? <div className="cv-invite__contenu">{children}</div>
          : <main id="contenu" tabIndex={-1} className="cv-invite__contenu">{children}</main>}
        {onglets && items.length > 1 && (
          <nav aria-label={t("invite.menu")} className={`cv-onglets-bas${ambiance === "nuit" ? " cv-onglets-bas--nuit" : ""}`}>
            {items.map((o) => (
              <Link key={o.cle} to={`${chemins.invite(jeton, o.section)}${suffixe}`} aria-current={actif === o.cle ? "page" : undefined}>
                <Icone nom={o.icone} taille={22} />{t(o.libelle)}
                {o.compteur && notifications > 0 && (
                  <span className="cv-onglets-bas__pastille" aria-label={t("invite.notifications", { n: notifications })}>{notifications}</span>
                )}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}

/* ================= Artisan ================= */

const SECTIONS_ARTISAN = [
  { cle: "demandes", libelle: "artisan.demandes", compteur: "demandes" },
  { cle: "fiche", libelle: "artisan.fiche" },
  { cle: "disponibilites", libelle: "artisan.dispos" },
];

export function EspaceArtisan({ artisan, actif, compteurs = {}, children }) {
  const { t } = useT();
  return (
    <div className="cv-page cv-espace" data-ambiance="ivoire">
      <Evitement />
      <nav aria-label={t("artisan.menu")} className="cv-laterale cv-laterale--artisan">
        <Link to="/" className="cv-laterale__marque" aria-label={t("nav.accueil")}><Logo trait="or" titre="" /></Link>
        <div className="cv-laterale__fete" aria-live="polite">
          <span className="cv-surtitre">{t("artisan.espace")}</span>
          {artisan && <span className="cv-laterale__nom">{artisan.nom}</span>}
          {artisan && <span className="cv-laterale__detail">{t(artisan.etat === "verifie" ? "artisan.etat.verifie" : "artisan.etat.attente")}</span>}
        </div>
        <ul className="cv-laterale__liens">
          {SECTIONS_ARTISAN.map((s) => (
            <li key={s.cle}>
              <Link to={chemins.artisanEspace(s.cle)} aria-current={actif === s.cle ? "page" : undefined}>
                {t(s.libelle)}
                {s.compteur && compteurs[s.compteur] ? <span className="cv-laterale__compte">{compteurs[s.compteur]}</span> : null}
              </Link>
            </li>
          ))}
          {artisan?.slug && artisan.etat === "verifie" && <li><Link to={chemins.artisan(artisan.slug)}>{t("artisan.fichePublique")}</Link></li>}
        </ul>
        <div className="cv-laterale__bas">
          <Link to={chemins.artisanEspace("reglages")} aria-current={actif === "reglages" ? "page" : undefined}>{t("artisan.reglages")}</Link>
        </div>
      </nav>
      <main id="contenu" tabIndex={-1} className="cv-espace__contenu">{children}</main>
    </div>
  );
}

/* ================= Back-office ================= */

const SECTIONS_ADMIN = [
  { cle: "artisans", libelle: "admin.artisans", compteur: "artisans" },
  { cle: "signalements", libelle: "admin.signalements", compteur: "signalements" },
  { cle: "support", libelle: "admin.support" },
  { cle: "journal", libelle: "admin.journal" },
  { cle: "console", libelle: "admin.console" },
];

export function BackOffice({ actif, membre, compteurs = {}, children }) {
  const { t } = useT();
  return (
    <div className="cv-page cv-espace" data-ambiance="ivoire" data-espace="admin">
      <Evitement />
      <nav aria-label={t("admin.menu")} className="cv-laterale cv-laterale--admin">
        <span className="cv-laterale__marque"><Logo trait="or" titre="" /><span className="cv-laterale__detail">{t("admin.equipe")}</span></span>
        <ul className="cv-laterale__liens">
          {SECTIONS_ADMIN.map((s) => (
            <li key={s.cle}>
              <Link to={chemins.admin(s.cle)} aria-current={actif === s.cle ? "page" : undefined}>
                {t(s.libelle)}
                {s.compteur && compteurs[s.compteur] ? <span className="cv-laterale__compte">{compteurs[s.compteur]}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
        <span className="cv-laterale__detail cv-laterale__bas">{t("admin.connecte", { nom: membre || "—" })}</span>
      </nav>
      <main id="contenu" tabIndex={-1} className="cv-espace__contenu">{children}</main>
    </div>
  );
}

/* ================= Écran de salle ================= */

export function EcranSalle({ children }) {
  return <div className="cv-page cv-salle" data-ambiance="nuit">{children}</div>;
}
