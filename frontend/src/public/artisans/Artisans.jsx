// LES ARTISANS, CÔTÉ PUBLIC (maquettes Devenir-artisan, Artisans-annuaire,
// Artisan) — /devenir-artisan, /artisans, /artisans/:slug.
// L'annuaire ne montre QUE des artisans vérifiés (backend/artisans.py ;
// décision 16). Aucune réservation ni paiement : Convivio met en relation.
// La maquette montrait des fiches d'exemple, des avis, une carte et la
// disponibilité à une date : rien de cela n'est inventé ici (les demandes et
// les disponibilités arrivent à l'étape suivante, les avis après une
// première fête réelle).
import "../public.css";
import "./artisans.css";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useT } from "../../i18n";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { Avatar, Bouton, Champ, Lanterne, PagePublique, chemins } from "../../ui";
import { Chargement, Introuvable } from "../../etats/Etats";

export const METIERS = ["photographe", "videaste", "traiteur", "decoration", "fleuriste", "musique", "dj", "salle",
  "beaute", "tenue", "patisserie", "animation", "autre"];

export function Devenir() {
  const { t, langue } = useT();
  const { estConnecte } = useAuth();
  const [f, setF] = useState({ nom: "", metier: "photographe", ville: "", email: "", site: "" });
  const [erreur, setErreur] = useState("");
  const [envoye, setEnvoye] = useState("");
  const champ = (c) => ({ value: f[c], onChange: (e) => setF((x) => ({ ...x, [c]: e.target.value })) });
  const suite = `${chemins.artisanEspace("fiche")}?${new URLSearchParams({ nom: f.nom, metier: f.metier, ville: f.ville, site: f.site })}`;
  async function creer(e) {
    e.preventDefault();
    setErreur("");
    if (!f.nom.trim() || (!estConnecte && !f.email.trim())) { setErreur(t("dv.obligatoire")); return; }
    if (estConnecte) { window.location.assign(suite); return; }
    try {
      await api.demanderLien({ email: f.email.trim(), creer: true, langue, suite });
      setEnvoye(t("dv.envoye", { email: f.email.trim() }));
    } catch { setErreur(t("dv.erreur")); }
  }
  return (
    <PagePublique ambiance="nuit" actif="artisans" connecte={estConnecte}>
      <header className="pub-ouverture ar-ouverture">
        <Lanterne couleur="or" x="8%" y="40px" largeur={16} halo={36} />
        <div className="pub-ouverture__contenu">
          <p className="cv-surtitre">{t("dv.sur")}</p>
          <h1 className="cv-titre pub-h1">{t("dv.titre")} <em>{t("dv.titreEm")}</em></h1>
          <p className="pub-chapeau">{t("dv.texte")}</p>
          <div className="ar-boutons">
            <Bouton href="#creer">{t("dv.creer")}</Bouton>
            <Bouton variante="contour" vers={chemins.artisans()}>{t("dv.annuaire")}</Bouton>
          </div>
        </div>
      </header>
      <section className="pub-section" aria-labelledby="dv-comment">
        <div className="pub-contenu">
          <h2 id="dv-comment" className="cv-titre pub-h2">{t("dv.comment")}</h2>
          <ol className="ar-etapes">
            {[1, 2, 3, 4].map((n) => <li key={n}><b>{t(`dv.c${n}`)}</b><span>{t(`dv.c${n}t`)}</span></li>)}
          </ol>
        </div>
      </section>
      <section id="creer" className="pub-section pub-section--blanc" data-ambiance="ivoire" aria-labelledby="dv-form">
        <div className="pub-contenu ar-creer">
          <div>
            <h2 id="dv-form" className="cv-titre pub-h2">{t("dv.form")} <em>{t("dv.formEm")}</em></h2>
            <p className="cv-doux">{t("dv.formAide")}</p>
            <p className="ar-note">{t("dv.conditions")}</p>
          </div>
          {envoye ? <p role="status" className="ar-envoye">{envoye}</p> : (
            <form className="cv-carte ar-form" onSubmit={creer} noValidate>
              <Champ label={t("dv.nom")} maxLength={120} required {...champ("nom")} />
              <div className="ar-deux">
                <Champ label={t("dv.metier")} {...champ("metier")} choix={METIERS.map((m) => ({ valeur: m, libelle: t(`mt.${m}`) }))} />
                <Champ label={t("dv.ville")} maxLength={80} {...champ("ville")} />
              </div>
              {!estConnecte && <Champ label={t("dv.courriel")} type="email" autoComplete="email" required {...champ("email")} />}
              <Champ label={t("dv.site")} type="url" maxLength={255} {...champ("site")} />
              {erreur && <p role="alert" className="cv-petit">{erreur}</p>}
              <Bouton type="submit" variante="prune" large>{t("dv.creer")}</Bouton>
            </form>
          )}
        </div>
      </section>
    </PagePublique>
  );
}

function Carte({ a }) {
  const { t } = useT();
  return (
    <article className="cv-carte ar-carte">
      <Avatar nom={a.nom} taille={64} />
      <div className="ar-carte__corps">
        <span className="ar-pastille">{t("an.verifie")}</span>
        <h2 className="ar-carte__nom">{a.nom}</h2>
        <p className="cv-doux">{[t(`mt.${a.metier}`), a.ville, a.langues].filter(Boolean).join(" · ")}</p>
        {a.tarif_indicatif && <p className="cv-doux cv-petit">{t("an.tarif", { tarif: a.tarif_indicatif })}</p>}
        <Bouton variante="contour" taille="petit" vers={chemins.artisan(a.slug)}>{t("an.voir")}</Bouton>
      </div>
    </article>
  );
}

export function Annuaire() {
  const { t } = useT();
  const { estConnecte } = useAuth();
  const [q, setQ] = useSearchParams();
  const [metier, setMetier] = useState(q.get("metier") || "");
  const [ville, setVille] = useState(q.get("ville") || "");
  const [l, setL] = useState(null);
  useEffect(() => {
    api.artisans({ metier: q.get("metier") || "", ville: q.get("ville") || "" }).then(setL).catch(() => setL([]));
  }, [q]);
  function chercher(e) { e.preventDefault(); setQ(Object.fromEntries(Object.entries({ metier, ville }).filter(([, v]) => v))); }
  return (
    <PagePublique ambiance="nuit" actif="artisans" connecte={estConnecte}>
      <header className="pub-ouverture ar-ouverture ar-ouverture--gauche">
        <div className="pub-ouverture__contenu">
          <p className="cv-surtitre">{t("an.sur")}</p>
          <h1 className="cv-titre pub-h1">{t("an.titre")} <em>{t("an.titreEm")}</em></h1>
          <form className="ar-recherche" onSubmit={chercher} data-ambiance="ivoire">
            <Champ label={t("an.quoi")} value={metier} onChange={(e) => setMetier(e.target.value)}
              choix={[{ valeur: "", libelle: t("an.tous") }, ...METIERS.map((m) => ({ valeur: m, libelle: t(`mt.${m}`) }))]} />
            <Champ label={t("an.ou")} value={ville} maxLength={80} onChange={(e) => setVille(e.target.value)} />
            <Bouton type="submit">{t("an.chercher")}</Bouton>
          </form>
          <Link to={chemins.devenirArtisan()} className="ar-lien">{t("an.artisan")}</Link>
        </div>
      </header>
      <section className="pub-section" data-ambiance="ivoire" aria-live="polite">
        <div className="pub-contenu">
          {l === null ? <Chargement quoi="" blocs={2} /> : (
            <>
              <p><b>{t("an.resultat", { n: l.length })}</b></p>
              {l.length ? <div className="ar-liste">{l.map((a) => <Carte key={a.slug} a={a} />)}</div> : <p className="cv-doux">{t("an.vide")}</p>}
              <p className="cv-doux cv-petit">{t("an.note")}</p>
            </>
          )}
        </div>
      </section>
    </PagePublique>
  );
}

function Contacter({ a }) {
  const { t } = useT();
  const { estConnecte } = useAuth();
  const [fetes, setFetes] = useState(null);
  const [fete, setFete] = useState("");
  const [besoin, setBesoin] = useState("");
  const [etat, setEtat] = useState("");
  const [envoyee, setEnvoyee] = useState(false);
  useEffect(() => {
    if (!estConnecte) return;
    api.mesFetes().then((d) => { const l = [...(d.preparation || []), ...(d.aide || [])]; setFetes(l); setFete(l[0]?.id || ""); }).catch(() => setFetes([]));
  }, [estConnecte]);
  if (!estConnecte) return <Bouton vers={`${chemins.connexion()}?suite=${encodeURIComponent(chemins.artisan(a.slug))}`}>{t("ct.connexion")}</Bouton>;
  if (fetes === null) return null;
  if (!fetes.length) return <p className="cv-doux">{t("ct.aucuneFete")} <Link to={chemins.creer()}>{t("ct.creer")}</Link></p>;
  if (envoyee) return <p role="status" className="ar-envoye">{t("ct.envoyee")}</p>;
  async function envoyer(e) {
    e.preventDefault();
    setEtat("");
    try { await api.demandeCreer(a.slug, fete, besoin.trim()); setEnvoyee(true); } catch (x) { setEtat(x.message); }
  }
  return (
    <form className="cv-carte ar-form ar-contact" onSubmit={envoyer}>
      <h2 className="cv-titre--section">{t("ct.titre", { nom: a.nom })}</h2>
      <Champ label={t("ct.fete")} value={fete} onChange={(e) => setFete(e.target.value)} choix={fetes.map((f) => ({ valeur: f.id, libelle: f.titre || f.nom || f.id }))} />
      <Champ label={t("ct.besoin")} aide={t("ct.besoinAide")} multiligne maxLength={2000} value={besoin} onChange={(e) => setBesoin(e.target.value)} />
      {etat && <p role="alert" className="cv-petit">{etat}</p>}
      <Bouton type="submit" variante="prune" disabled={!besoin.trim() || !fete}>{t("ct.envoyer")}</Bouton>
    </form>
  );
}

export function Fiche() {
  const { t } = useT();
  const { slug } = useParams();
  const { estConnecte } = useAuth();
  const [a, setA] = useState(null);
  useEffect(() => { api.artisan(slug).then(setA).catch(() => setA(false)); }, [slug]);
  if (a === false) return <Introuvable />;
  return (
    <PagePublique ambiance="ivoire" actif="artisans" connecte={estConnecte}>
      <section className="pub-section">
        <div className="pub-contenu pub-contenu--etroit">
          <Link to={chemins.artisans()} className="ar-lien">{t("an.retour")}</Link>
          {!a ? <Chargement quoi="" blocs={2} /> : (
            <div className="ar-fiche">
              <Avatar nom={a.nom} taille={96} />
              <span className="ar-pastille">{t("an.verifie")}</span>
              <h1 className="cv-titre pub-h1">{a.nom}</h1>
              <p className="cv-doux">{[t(`mt.${a.metier}`), a.ville].filter(Boolean).join(" · ")}</p>
              {a.presentation && <p className="ar-presentation">{a.presentation}</p>}
              {a.langues && <p className="cv-doux">{t("an.langues", { langues: a.langues })}</p>}
              {a.tarif_indicatif && <p className="cv-doux">{t("an.tarif", { tarif: a.tarif_indicatif })}</p>}
              {/^https:\/\//.test(a.site || "") && <Bouton variante="contour" href={a.site} target="_blank" rel="noopener noreferrer nofollow">{t("an.site")}</Bouton>}
              <Contacter a={a} />
              <p className="cv-doux cv-petit">{t("an.note")}</p>
            </div>
          )}
        </div>
      </section>
    </PagePublique>
  );
}
