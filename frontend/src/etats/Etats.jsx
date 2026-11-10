// LES ÉCRANS D'ÉTAT (maquettes Etats, Etats-erreurs, Etats-chargement ;
// REFONTE.md §9 phase 1). Un seul endroit pour dire « introuvable »,
// « vide », « fini », « refusé », « expiré », « en panne », « en chargement »
// et « hors ligne », pour que chaque page le dise de la même façon.
import "./etats.css";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useT } from "../i18n";
import { api } from "../api/client";
import { Bandeau, Bouton, Champ, Icone, chemins } from "../ui";
import { minutesLienConnexion } from "../valeurs";

function Pastille({ icone, ton }) {
  return <span className={`etat-pastille etat-pastille--${ton || "or"}`} aria-hidden="true"><Icone nom={icone} taille={34} /></span>;
}

function PageEtat({ ambiance = "nuit", children, etiquette }) {
  return (
    <div className="cv-page" data-ambiance={ambiance}>
      <main id="contenu" className="etat-plein">
        <section className="etat-carte" aria-label={etiquette}>{children}</section>
      </main>
    </div>
  );
}

/* ---------- 404 ---------- */
export function Introuvable() {
  const { t } = useT();
  return (
    <PageEtat etiquette={t("etat.404.surtitre")}>
      <span className="cv-surtitre">{t("etat.404.surtitre")}</span>
      <span className="etat-lanterne" aria-hidden="true" />
      <h1 className="cv-titre etat-titre">{t("etat.404.titre")} <em>{t("etat.404.titreEm")}</em></h1>
      <p className="cv-doux">{t("etat.404.texte")}</p>
      <div className="etat-actions">
        <Bouton vers={chemins.accueil()}>{t("etat.404.accueil")}</Bouton>
        <Bouton vers={chemins.aide()} variante="contour">{t("etat.404.aide")}</Bouton>
      </div>
      <span className="cv-doux cv-petit">{t("etat.404.invitation")}</span>
    </PageEtat>
  );
}

/* ---------- 500 ---------- */
// `code` : un repère court à donner au support, pour retrouver l'erreur dans
// les journaux sans demander à la personne de décrire ce qu'elle voyait.
export function codeIncident() {
  const a = Math.random().toString(36).slice(2, 6).toUpperCase();
  const b = Date.now().toString(36).slice(-2).toUpperCase();
  return `CV-${a}-${b}`;
}

export function Erreur500({ code, onReessayer }) {
  const { t } = useT();
  return (
    <PageEtat etiquette={t("etat.500.titre")}>
      <Pastille icone="reglages" />
      <h1 className="cv-titre etat-titre">{t("etat.500.titre")} <em>{t("etat.500.titreEm")}</em></h1>
      <p className="cv-doux">{t("etat.500.texte")}</p>
      <div className="etat-actions">
        <Bouton onClick={onReessayer || (() => window.location.reload())}>{t("etat.500.reessayer")}</Bouton>
        {/* href et pas vers : cet écran s'affiche aussi hors du routeur (ErrorBoundary). */}
        <Bouton href={`${chemins.aide()}?code=${encodeURIComponent(code || "")}`} variante="contour">{t("etat.500.prevenir")}</Bouton>
      </div>
      {code && <span className="cv-doux cv-petit">{t("etat.500.code", { code })}</span>}
    </PageEtat>
  );
}

/* ---------- Lien de connexion expiré ---------- */
export function EtatLienExpire({ suspendu }) {
  const { t, langue } = useT();
  const [email, setEmail] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoye, setEnvoye] = useState(false);
  const duree = t("etat.minutes", { n: minutesLienConnexion() });
  const envoyer = async (e) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setErreur(t("cx.err.courriel")); return; }
    setErreur("");
    try { await api.demanderLien({ email: email.trim(), langue }); setEnvoye(true); } catch { setErreur(t("cx.err.reseau")); }
  };
  if (suspendu) {
    return (
      <PageEtat etiquette={t("cx.err.compteSuspendu")}>
        <Pastille icone="cadenas" />
        <p className="cv-doux">{t("cx.err.compteSuspendu")}</p>
        <Bouton vers={chemins.aide()} variante="contour">{t("etat.404.aide")}</Bouton>
      </PageEtat>
    );
  }
  return (
    <PageEtat etiquette={t("etat.lien.titre")}>
      <Pastille icone="courriel" />
      <h1 className="cv-titre etat-titre">{t("etat.lien.titre")} <em>{t("etat.lien.titreEm")}</em></h1>
      <p className="cv-doux">{t("etat.lien.texte", { duree })}</p>
      {envoye ? (
        <p role="status">{t("cx.envoye.texte", { email: email.trim(), duree })}</p>
      ) : (
        <form onSubmit={envoyer} noValidate className="etat-form">
          <Champ label={t("etat.lien.courriel")} type="email" autoComplete="email" value={email} erreur={erreur} onChange={(e) => setEmail(e.target.value)} />
          <Bouton type="submit" large>{t("etat.lien.nouveau")}</Bouton>
        </form>
      )}
      <span className="cv-doux cv-petit">{t("etat.lien.indesirables")}</span>
    </PageEtat>
  );
}

/* ---------- Paiement refusé ---------- */
export function PaiementRefuse({ raison, onAutreCarte, onAutreMoyen }) {
  const { t } = useT();
  return (
    <section className="etat-bloc" aria-labelledby="t-paiement-refuse">
      <Pastille icone="carte-bancaire" ton="erreur" />
      <h2 id="t-paiement-refuse" className="cv-titre etat-titre">{t("etat.paiement.titre")}</h2>
      <p className="cv-doux">{t("etat.paiement.texte")}</p>
      {raison && <div className="cv-encart cv-doux">{t("etat.paiement.raison", { raison })}</div>}
      <div className="etat-actions">
        <Bouton variante="prune" onClick={onAutreCarte}>{t("etat.paiement.autreCarte")}</Bouton>
        <Bouton variante="contour" onClick={onAutreMoyen}>{t("etat.paiement.autreMoyen")}</Bouton>
      </div>
    </section>
  );
}

/* ---------- Fête terminée (côté invité) ---------- */
export function FeteTerminee({ noms, date, versSouvenirs }) {
  const { t } = useT();
  return (
    <section className="etat-bloc" aria-labelledby="t-fin">
      {date && <span className="cv-surtitre">{date}</span>}
      <h1 id="t-fin" className="cv-titre etat-titre">{t("etat.fin.titre", { noms })} <em>{t("etat.fin.titreEm")}</em></h1>
      <p className="cv-doux">{t("etat.fin.texte")}</p>
      {versSouvenirs && <Bouton vers={versSouvenirs} large>{t("etat.fin.mur")}</Bouton>}
      <span className="cv-doux cv-petit">{t("etat.fin.decouvrir")} <Link to={chemins.accueil()}>{t("etat.fin.decouvrirLien")}</Link></span>
    </section>
  );
}

/* ---------- Liste vide (invités) ---------- */
export function ListeVide({ onImporter, onAjouter, versModele }) {
  const { t } = useT();
  return (
    <section className="etat-bloc etat-bloc--ivoire" aria-labelledby="t-vide">
      <div className="etat-fiches" aria-hidden="true"><span /><span /><span /></div>
      <h2 id="t-vide" className="cv-titre etat-titre">{t("etat.vide.titre")} <em>{t("etat.vide.titreEm")}</em></h2>
      <p className="cv-doux">{t("etat.vide.texte")}</p>
      <div className="etat-actions">
        <Bouton variante="prune" onClick={onImporter}>{t("etat.vide.importer")}</Bouton>
        <Bouton variante="contour" onClick={onAjouter}>{t("etat.vide.ajouter")}</Bouton>
      </div>
      {versModele && <a href={versModele} download className="etat-lien-seul">{t("etat.vide.modele")}</a>}
    </section>
  );
}

/* ---------- Chargement ---------- */
// Des blocs qui gardent la place du contenu : rien ne saute à l'écran quand
// les données arrivent. L'annonce est polie (role=status), une seule fois.
export function Chargement({ quoi, blocs = 3 }) {
  const { t } = useT();
  return (
    <div className="etat-chargement">
      <div role="status" aria-live="polite" className="cv-invisible">{t("etat.chargement.annonce", { quoi: quoi || "" })}</div>
      <span className="etat-squelette etat-squelette--titre" aria-hidden="true" />
      <span className="etat-squelette etat-squelette--ligne" aria-hidden="true" />
      <div className="etat-squelette-grille" aria-hidden="true">
        {Array.from({ length: blocs }, (_, i) => <span key={i} className="etat-squelette etat-squelette--bloc" />)}
      </div>
    </div>
  );
}

/* ---------- Hors ligne ---------- */
export function useEnLigne() {
  const [enLigne, setEnLigne] = useState(typeof navigator === "undefined" ? true : navigator.onLine !== false);
  useEffect(() => {
    const oui = () => setEnLigne(true);
    const non = () => setEnLigne(false);
    window.addEventListener("online", oui);
    window.addEventListener("offline", non);
    return () => { window.removeEventListener("online", oui); window.removeEventListener("offline", non); };
  }, []);
  return enLigne;
}

export function BandeauHorsLigne({ texte }) {
  const { t } = useT();
  const enLigne = useEnLigne();
  if (enLigne) return null;
  return <Bandeau ton="hors-ligne">{texte || t("etat.horsLigne")}</Bandeau>;
}

/* ---------- Envoi en cours (invitations) ---------- */
export function EnvoiEnCours({ partis, total, canaux = [], aCorriger, versTableau }) {
  const { t } = useT();
  return (
    <section className="etat-bloc etat-bloc--ivoire" aria-labelledby="t-envoi">
      <h2 id="t-envoi" className="cv-titre etat-titre">{t("etat.envoi.titre", { n: partis })} <em>{t("etat.envoi.titreEm", { total })}</em></h2>
      <p className="cv-doux">{t("etat.envoi.texte")}</p>
      {canaux.map((c) => {
        const pct = c.total ? Math.round((100 * c.partis) / c.total) : 0;
        return (
          <div key={c.cle} className="etat-canal">
            <span className="etat-canal__tete"><span>{c.libelle}</span><span className="cv-doux">{c.partis} / {c.total}</span></span>
            <span role="progressbar" aria-label={c.libelle} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="etat-jauge">
              <span style={{ width: `${pct}%` }} />
            </span>
          </div>
        );
      })}
      {aCorriger ? <div className="cv-bandeau cv-bandeau--hors-ligne">{aCorriger}</div> : null}
      {versTableau && <Bouton vers={versTableau} variante="prune">{t("etat.envoi.tableau")}</Bouton>}
    </section>
  );
}
