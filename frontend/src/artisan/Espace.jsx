// L'ESPACE DE L'ARTISAN (maquettes Artisan-inscription, Artisan-fiche) —
// /artisan/:section. Le chemin de la décision 16 :
//   compte → fiche → formulaire de consentement et preuve → vérification par
//   l'équipe Convivio → fiche visible dans l'annuaire.
// Les pièces sont chiffrées et l'artisan peut les supprimer en tout temps.
// Demandes et disponibilités arrivent à l'étape suivante (9·b).
import "./artisan.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useT } from "../i18n";
import { api } from "../api/client";
import { Bouton, Carte, Case, Champ, EspaceArtisan } from "../ui";
import { Chargement, Erreur500 } from "../etats/Etats";
import { METIERS } from "../public/artisans/Artisans";
import { dateLongue } from "../orga/dates";
import { valeur } from "../valeurs";
import Demande from "./Demande";
import "../fil/fil.css";

const PIECES = ["page_officielle", "permis", "identite", "passeport"];
const CHAMPS = ["nom", "metier", "ville", "presentation", "langues", "tarif_indicatif", "site"];

function Etat({ a }) {
  const { t } = useT();
  const titre = { brouillon: t("ar.pasVisible"), a_verifier: t("ar.enVerif"), verifie: t("ar.verifiee"),
    precisions: t("ar.precisions"), refuse: t("ar.refusee") }[a.etat];
  const aide = a.etat === "brouillon" ? t("ar.pasVisibleAide") : a.etat === "a_verifier"
    // Le délai vient de valeurs/ (ADR-007) ; tant qu'il n'est pas décidé, on
    // montre l'emplacement plutôt que d'inventer un chiffre.
    ? t("ar.enVerifAide", { delai: valeur("durees.verification_artisan_jours") == null ? "[DÉLAI]" : t("aide.jours", { n: valeur("durees.verification_artisan_jours") }) })
    : a.motif;
  return (
    <div className={`ar-etat ar-etat--${a.etat}`} role="status">
      <b>{titre}</b>
      {aide && <span>{aide}</span>}
    </div>
  );
}

function Etapes({ a }) {
  const { t } = useT();
  const n = { brouillon: 2, precisions: 2, refuse: 2, a_verifier: 3, verifie: 5 }[a.etat] || 2;
  return (
    <Carte titre={t("ar.etapes")}>
      <ol className="ar-etapes-espace">
        {[1, 2, 3, 4].map((k) => (
          <li key={k} className={k < n ? "ar-fait" : k === n ? "ar-encours" : ""}>
            <span className="ar-rond" aria-hidden="true">{k < n ? "✓" : k}</span>{t(`ar.e${k}`)}
          </li>
        ))}
      </ol>
    </Carte>
  );
}

function FormFiche({ a, onEnregistre, creer = false }) {
  const { t } = useT();
  const [f, setF] = useState(() => Object.fromEntries(CHAMPS.map((c) => [c, a[c] || ""])));
  const [etat, setEtat] = useState("");
  const champ = (c) => ({ value: f[c], onChange: (e) => setF((x) => ({ ...x, [c]: e.target.value })) });
  async function enregistrer() {
    try { onEnregistre((await (creer ? api.artisanCreer(f) : api.artisanModifier(f))).artisan); setEtat(t("ar.enregistre")); } catch (x) { setEtat(x.message || t("ar.erreur")); }
  }
  return (
    <Carte titre={t("ar.fiche")}>
      <div className="fe-form">
        <Champ label={t("ar.nom")} maxLength={120} {...champ("nom")} />
        <Champ label={t("ar.metier")} {...champ("metier")} choix={[{ valeur: "", libelle: "—" }, ...METIERS.map((m) => ({ valeur: m, libelle: t(`mt.${m}`) }))]} />
        <Champ label={t("ar.ville")} maxLength={80} {...champ("ville")} />
        <Champ label={t("ar.presentation")} multiligne maxLength={2000} {...champ("presentation")} />
        <Champ label={t("ar.langues")} maxLength={40} {...champ("langues")} />
        <Champ label={t("ar.tarif")} maxLength={120} {...champ("tarif_indicatif")} />
        <Champ label={t("ar.site")} type="url" maxLength={255} {...champ("site")} />
      </div>
      <div className="fe-boutons"><Bouton variante="prune" onClick={enregistrer}>{creer ? t("ar.creer") : t("ar.enregistrer")}</Bouton></div>
      <p role="status" className="cv-petit">{etat}</p>
    </Carte>
  );
}

function FormVerification({ a, onEnvoye }) {
  const { t } = useT();
  const [f, setF] = useState({ nom_legal: "", telephone: "", adresse: "", type_piece: "identite", page_url: "" });
  const [fichier, setFichier] = useState(null);
  const [accord, setAccord] = useState(false);
  const [etat, setEtat] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const champ = (c) => ({ value: f[c], onChange: (e) => setF((x) => ({ ...x, [c]: e.target.value })) });
  async function envoyer(e) {
    e.preventDefault();
    if (!a.metier) { setEtat(t("ar.metierRequis")); return; }
    const d = new FormData();
    Object.entries(f).forEach(([k, v]) => d.append(k, v));
    d.append("consentement", accord ? "oui" : "");
    if (fichier && f.type_piece !== "page_officielle") d.append("fichier", fichier);
    setEnvoi(true); setEtat("");
    try { onEnvoye((await api.artisanSoumettre(d)).artisan); } catch (x) { setEtat(x.message || t("ar.erreur")); }
    setEnvoi(false);
  }
  return (
    <Carte titre={t("ar.verif")}>
      <p className="cv-doux cv-petit">{t("ar.verifAide")}</p>
      <form className="fe-form" onSubmit={envoyer} noValidate>
        <Champ label={t("ar.nomLegal")} maxLength={200} autoComplete="name" {...champ("nom_legal")} />
        <Champ label={t("ar.telephone")} type="tel" maxLength={40} autoComplete="tel" {...champ("telephone")} />
        <Champ label={t("ar.adresse")} maxLength={200} autoComplete="street-address" {...champ("adresse")} />
        <Champ label={t("ar.preuve")} {...champ("type_piece")} choix={PIECES.map((p) => ({ valeur: p, libelle: t(`ar.p.${p}`) }))} />
        {f.type_piece === "page_officielle"
          ? <Champ label={t("ar.pageUrl")} type="url" maxLength={500} {...champ("page_url")} />
          : (
            <label className="cv-champ">{t("ar.fichier")}
              <input type="file" className="cv-saisie" accept="image/jpeg,image/png,application/pdf" onChange={(e) => setFichier(e.target.files[0] || null)} />
            </label>
          )}
        <Case libelle={t("ar.consentement")} checked={accord} onChange={(e) => setAccord(e.target.checked)} />
        <Bouton type="submit" variante="prune" disabled={envoi || !accord}>{envoi ? t("ar.envoi") : t("ar.envoyer")}</Bouton>
        {etat && <p role="alert" className="cv-petit">{etat}</p>}
      </form>
    </Carte>
  );
}

function MesPieces({ pieces, onSupprime }) {
  const { t, langue } = useT();
  const [confirmer, setConfirmer] = useState(false);
  const [etat, setEtat] = useState("");
  if (!pieces.length) return etat ? <p role="status" className="cv-petit">{etat}</p> : null;
  async function supprimer() {
    try { onSupprime((await api.artisanSupprimerPieces()).artisan); setEtat(t("ar.supprimees")); setConfirmer(false); } catch { setEtat(t("ar.erreur")); }
  }
  return (
    <Carte titre={t("ar.mesPieces")}>
      <ul className="cv-liste">
        {pieces.map((p) => <li key={p.id}>{t("ar.piece", { type: t(`ar.p.${p.type}`), date: dateLongue((p.cree_le || "").slice(0, 10), langue, { day: "numeric", month: "long", year: "numeric" }) })}</li>)}
      </ul>
      <p className="cv-doux cv-petit">{t("ar.supprimerAide")}</p>
      {confirmer
        ? <Bouton variante="danger" onClick={supprimer}>{t("ar.supprimerConfirmer")}</Bouton>
        : <Bouton variante="danger" onClick={() => setConfirmer(true)}>{t("ar.supprimer")}</Bouton>}
      {etat && <p role="status" className="cv-petit">{etat}</p>}
    </Carte>
  );
}

function Demandes({ a }) {
  const { t } = useT();
  const [l, setL] = useState(null);
  useEffect(() => { api.demandesArtisan().then(setL).catch(() => setL([])); }, []);
  if (!l) return <Chargement quoi="" blocs={2} />;
  const maj = (d) => setL((x) => x.map((y) => (y.id === d.id ? d : y)));
  return (
    <>
      <h1 className="cv-titre cv-titre--1 fe-h1">{t("dm2.titreArtisan")}</h1>
      {a.etat !== "verifie" && <p className="fe-note">{t("dm2.pasVerifie")}</p>}
      {l.length ? l.map((d) => <Demande key={d.id} d={d} cote="artisan" onChange={maj} />) : <p className="cv-doux">{t("dm2.videArtisan")}</p>}
      <p className="cv-doux cv-petit">{t("dm2.note")}</p>
    </>
  );
}

export default function Espace() {
  const { t } = useT();
  const { section = "fiche" } = useParams();
  const [q, setQ] = useSearchParams();
  const [d, setD] = useState(null);
  const [erreur, setErreur] = useState(false);
  const charger = useCallback(() => api.artisanMoi().then(setD).catch(() => setErreur(true)), []);
  // Une seule fois, même quand React monte deux fois en développement
  // (StrictMode) : le 2026-11-12, le second passage recevait un 409 et son
  // état vide écrasait la fiche tout juste créée.
  const lance = useRef(false);
  useEffect(() => {
    if (lance.current) return;
    lance.current = true;
    // Arrivée depuis « Devenir artisan » (après le lien de connexion) : la
    // fiche se crée avec ce qui avait été saisi.
    (async () => {
      let x = await api.artisanMoi();
      if (!x.artisan && q.get("nom")) {
        try { await api.artisanCreer({ nom: q.get("nom"), metier: q.get("metier") || "", ville: q.get("ville") || "", site: q.get("site") || "" }); } catch { /* le formulaire reste */ }
        setQ({}, { replace: true });
        x = await api.artisanMoi();
      }
      setD(x);
    })().catch(() => setErreur(true));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (erreur) return <Erreur500 onReessayer={() => window.location.reload()} />;
  if (!d) return <Chargement quoi="" blocs={3} />;
  const a = d.artisan;
  const maj = (nouveau) => setD((x) => ({ ...x, artisan: nouveau })) || charger();
  return (
    <EspaceArtisan artisan={a} actif={section}>
      <div className="fe fe--large">
        {!a ? (
          <>
            <h1 className="cv-titre cv-titre--1 fe-h1">{t("ar.bienvenueSans")}</h1>
            <FormFiche a={{}} creer onEnregistre={() => charger()} key="vide" />
          </>
        ) : section === "demandes" ? <Demandes a={a} /> : section !== "fiche" ? <p className="cv-doux">{t("ar.bientot")}</p> : (
          <>
            <Etat a={a} />
            <h1 className="cv-titre cv-titre--1 fe-h1">{t("ar.bienvenue", { nom: a.nom })}</h1>
            <div className="fe-colonnes">
              <div className="fe-colonne">
                <Etapes a={a} />
                <FormFiche a={a} onEnregistre={maj} />
              </div>
              <div className="fe-colonne">
                {["brouillon", "precisions", "refuse"].includes(a.etat) && <FormVerification a={a} onEnvoye={maj} />}
                <MesPieces pieces={d.pieces || []} onSupprime={maj} />
              </div>
            </div>
          </>
        )}
      </div>
    </EspaceArtisan>
  );
}
