// CONNEXION ET INSCRIPTION (maquette Connexion ; REFONTE.md §6 ; ADR-007 1·c).
//
// La voie principale est un lien reçu par courriel : pas de mot de passe à
// retenir. Le mot de passe existant reste accepté derrière « Utiliser un mot
// de passe » pendant la transition (décision 3).
//
// « Continuer avec Google » (2026-11-13) : un simple lien vers le serveur,
// qui fait tout le parcours et revient par /connexion/lien, comme le
// courriel (backend/connexion_google.py). Aucun script Google dans la page.
// Le bouton n'apparaît que si le serveur dit Google configuré : un bouton
// qui mène à une erreur serait pire que pas de bouton. Apple est retiré
// pour l'ouverture (décision de Christian, 2026-11-13) ; il était affiché
// désactivé, « bientôt », depuis la décision 9.
import "./connexion.css";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useT } from "../i18n";
import { useAuth } from "../auth/AuthContext";
import { api, API_BASE } from "../api/client";
import { Bouton, Champ, Lanterne, Logo, Onglets, chemins } from "../ui";
import { minutesLienConnexion } from "../valeurs";

const COURRIEL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function suiteSure(suite) {
  // Même règle que le serveur : une adresse interne seulement.
  return typeof suite === "string" && suite.startsWith("/") && !suite.startsWith("//") && !suite.includes("\\") ? suite : "";
}

export function MoitieNuit() {
  const { t } = useT();
  return (
    <aside aria-hidden="true" className="cx-nuit">
      <Lanterne couleur="or" x="58%" y="26%" largeur={40} halo={80} duree={7} />
      <Lanterne couleur="anniversaire" x="34%" y="46%" largeur={22} halo={50} duree={9} />
      <Lanterne couleur="bapteme" x="72%" y="58%" largeur={18} halo={44} duree={8} />
      <span className="cx-nuit__marque"><Logo trait="or" tailleNom={24} titre="" /></span>
      <span className="cx-nuit__phrase">{t("cx.accroche")} <em>{t("cx.accrocheEm")}</em></span>
    </aside>
  );
}

export default function Connexion() {
  const { t, langue } = useT();
  const { connexion } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  // « À ton tour » : le cadeau d'un couple voyage jusqu'à la création du
  // compte (pages/ATonTour → /inscription?don=… → ici). Défaut trouvé le
  // 2026-11-12 (retrait 2) : la page de la refonte l'ignorait, et le cadeau
  // accepté ne se rattachait jamais au compte.
  const don = params.get("don") || "";
  const [onglet, setOnglet] = useState(params.get("onglet") === "creer" || don ? "creer" : "connexion");
  const [mode, setMode] = useState("lien");             // lien | mdp
  const [email, setEmail] = useState(params.get("email") || "");
  const [prenom, setPrenom] = useState("");
  const [mdp, setMdp] = useState("");
  const [erreurs, setErreurs] = useState({});
  const [general, setGeneral] = useState("");
  const [encours, setEncours] = useState(false);
  const [envoye, setEnvoye] = useState(false);
  const [google, setGoogle] = useState(false);
  // Retour du parcours Google en échec : le serveur renvoie ?erreur=…
  const ERREURS_RETOUR = { google: "cx.err.google", google_courriel: "cx.err.googleCourriel",
    inscriptions_fermees: "cx.err.fermees", compte_non_actif: "cx.err.compteSuspendu" };
  const erreurRetour = ERREURS_RETOUR[params.get("erreur")];
  useEffect(() => {
    let vivant = true;
    api.fournisseurs().then((f) => { if (vivant) setGoogle(!!f?.google); }).catch(() => {});
    return () => { vivant = false; };
  }, []);
  const suite = suiteSure(params.get("suite"));
  const duree = t("etat.minutes", { n: minutesLienConnexion() });
  const creer = onglet === "creer";
  const versGoogle = API_BASE + "/api/auth/google/debut?" + new URLSearchParams(
    { langue, ...(suite ? { suite } : {}), ...(don ? { don } : {}) }).toString();

  const valider = () => {
    const e = {};
    if (!COURRIEL.test(email.trim())) e.email = t("cx.err.courriel");
    if (mode === "mdp" && !creer && !mdp) e.mdp = t("cx.err.mdp");
    setErreurs(e);
    return !Object.keys(e).length;
  };

  const soumettre = async (ev) => {
    ev.preventDefault();
    setGeneral("");
    if (!valider()) return;
    setEncours(true);
    try {
      if (mode === "mdp" && !creer) {
        await connexion(email.trim(), mdp);
        nav(suite || chemins.mesFetes());
      } else {
        await api.demanderLien({ email: email.trim(), creer, prenom: prenom.trim(), langue, suite, ...(creer && don ? { don } : {}) });
        setEnvoye(true);
      }
    } catch (e) {
      if (e.champ === "email") setErreurs({ email: t("cx.err.courriel") });
      else if (e.statut === 401) setErreurs({ mdp: t("cx.err.mdp") });
      else if (e.statut === 429) setGeneral(t("cx.err.trop"));
      else if (e.code === "compte_non_actif") setGeneral(t("cx.err.compteSuspendu"));
      // Rideau baissé : le serveur refuse la création (503, voir app.py,
      // demander_lien). Le dire, plutôt que d'accuser le réseau.
      else if (e.code === "inscriptions_fermees") setGeneral(t("cx.err.fermees"));
      else setGeneral(t("cx.err.reseau"));
    } finally {
      setEncours(false);
    }
  };

  return (
    <div className="cv-page cx" data-ambiance="ivoire">
      <MoitieNuit />
      <main id="contenu" className="cx-formulaire">
        <div className="cx-colonne">
          <Link to={chemins.accueil()} className="cx-retour">{t("cx.retour")}</Link>

          {envoye ? (
            <div className="cx-envoye" role="status">
              <h1 className="cv-titre cv-titre--1">{t("cx.envoye.titre")}</h1>
              <p className="cv-doux">{t(creer ? "cx.envoye.cree" : "cx.envoye.texte", { email: email.trim(), duree })}</p>
              <p className="cv-doux cv-petit">{t("etat.lien.indesirables")}</p>
              <Bouton variante="lien" onClick={() => { setEnvoye(false); setEmail(""); }}>{t("cx.envoye.autre")}</Bouton>
            </div>
          ) : (
            <>
              <Onglets className="cv-bascule" libelle={t("cx.onglets")} actif={onglet} onChange={(o) => { setOnglet(o); setErreurs({}); setGeneral(""); if (o === "creer") setMode("lien"); }}
                onglets={[{ cle: "connexion", libelle: t("cx.seConnecter") }, { cle: "creer", libelle: t("cx.creer") }]} />
              <h1 className="cv-titre cx-titre">
                {creer ? t("cx.titre.creer") : t("cx.titre.connexion")} <em>{creer ? t("cx.titre.creerEm") : t("cx.titre.connexionEm")}</em>
              </h1>

              {google && (
                <>
                  <div className="cx-fournisseurs">
                    <Bouton variante="contour" className="cv-bouton--fournisseur" href={versGoogle}>{t("cx.google")}</Bouton>
                  </div>
                  <div className="cv-separateur" aria-hidden="true">{t("cx.ou")}</div>
                </>
              )}

              <form onSubmit={soumettre} noValidate className="cx-form">
                {(general || erreurRetour) && <div role="alert" className="cv-alerte"><span className="cv-alerte__titre">{general || t(erreurRetour)}</span></div>}
                {creer && <Champ label={t("cx.prenom")} value={prenom} onChange={(e) => setPrenom(e.target.value)} autoComplete="given-name" />}
                <Champ id="cx-mail" label={t("cx.courriel")} type="email" value={email} autoComplete="email" inputMode="email"
                  erreur={erreurs.email} onChange={(e) => setEmail(e.target.value)} />
                {mode === "mdp" && !creer && (
                  <Champ id="cx-mdp" label={t("cx.mdp")} type="password" value={mdp} autoComplete="current-password"
                    erreur={erreurs.mdp} onChange={(e) => setMdp(e.target.value)} />
                )}
                <Bouton type="submit" variante="prune" large disabled={encours}>
                  {encours ? t("cx.envoi") : mode === "mdp" && !creer ? t("cx.connecter") : t("cx.recevoir")}
                </Bouton>
                {!creer && mode === "lien" && (
                  <p className="cv-doux cx-aide">
                    {t("cx.explication", { duree })}{" "}
                    <Bouton variante="lien" className="cx-lien-inline" onClick={() => setMode("mdp")}>{t("cx.utiliserMdp")}</Bouton>
                  </p>
                )}
                {!creer && mode === "mdp" && (
                  <p className="cv-doux cx-aide">
                    <Link to="/mot-de-passe-oublie">{t("cx.mdpOublie")}</Link>{" · "}
                    <Bouton variante="lien" className="cx-lien-inline" onClick={() => setMode("lien")}>{t("cx.utiliserLien")}</Bouton>
                  </p>
                )}
                {/* Loi 25 : la politique de confidentialité est LIÉE, pas seulement
                    nommée (revue externe, 2026-11-12 ; seul « Conditions » l'était). */}
                {creer && <p className="cv-doux cv-petit">{t("cx.conditions")}{" "}<Link to={chemins.confidentialite("conditions")}>{t("pied.conditions")}</Link>{" · "}<Link to={chemins.confidentialite()}>{t("pied.confidentialite")}</Link></p>}
              </form>

              <div className="cv-encart">
                <span style={{ fontWeight: 500 }}>{t("cx.invitation.titre")}</span>
                <span className="cv-doux">{t("cx.invitation.texte")}</span>
              </div>
              <p className="cv-doux cv-petit">{t("cx.artisan")} <Link to={chemins.artisanEspace("demandes")}>{t("cx.artisanLien")}</Link>.</p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
