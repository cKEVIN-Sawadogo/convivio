// MOT DE PASSE OUBLIÉ, ET LE NOUVEAU (retrait 2) — /mot-de-passe-oublie et
// /reinitialiser?token=… Ces deux pages portaient encore l'ancien habit ;
// elles prennent celui de la connexion (maquette Connexion : la moitié de nuit,
// le formulaire sur l'ivoire). Les règles d'avant restent :
// - la réponse est TOUJOURS la même, qu'un compte existe ou non : dire « ce
//   compte n'existe pas » offrirait à n'importe qui la liste de nos clients ;
// - une fois le lien parti, on dit de regarder les indésirables ;
// - la confirmation dit ce qui ne va pas PENDANT la frappe.
import "./connexion.css";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useT } from "../i18n";
import { api } from "../api/client";
import { Bouton, Champ, chemins } from "../ui";
import { MoitieNuit } from "./Connexion";

function Cadre({ titre, sous, children }) {
  const { t } = useT();
  return (
    <div className="cv-page cx" data-ambiance="ivoire">
      <MoitieNuit />
      <main id="contenu" className="cx-formulaire">
        <div className="cx-colonne">
          <Link to={chemins.connexion()} className="cx-retour">{t("auth.backToLogin")}</Link>
          <h1 className="cv-titre cv-titre--1">{titre}</h1>
          {sous && <p className="cv-doux">{sous}</p>}
          {children}
        </div>
      </main>
    </div>
  );
}

export function MotDePasseOublie() {
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [envoye, setEnvoye] = useState(false);
  const [encours, setEncours] = useState(false);
  async function soumettre(e) {
    e.preventDefault();
    setEncours(true);
    try { await api.motDePasseOublie(email.trim()); } catch { /* volontairement muet : même réponse pour tous */ }
    setEnvoye(true); setEncours(false);
  }
  return (
    <Cadre titre={t("auth.forgotTitle")} sous={envoye ? "" : t("auth.forgotPrompt")}>
      {envoye ? (
        <div role="status" className="cx-envoye">
          <p>{t("auth.forgotSent")}</p>
          <p className="cv-doux cv-petit">{t("etat.lien.indesirables")}</p>
        </div>
      ) : (
        <form onSubmit={soumettre} noValidate className="cx-champs">
          <Champ label={t("auth.email")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" autoFocus required />
          <Bouton type="submit" large disabled={encours || !email.trim()}>{encours ? t("auth.sending") : t("auth.sendLink")}</Bouton>
        </form>
      )}
    </Cadre>
  );
}

export function Reinitialiser() {
  const { t } = useT();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const token = params.get("token") || "";
  const [mdp, setMdp] = useState("");
  const [mdp2, setMdp2] = useState("");
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState(false);
  const [encours, setEncours] = useState(false);
  const discordance = mdp2 && mdp !== mdp2;
  async function soumettre(e) {
    e.preventDefault();
    setErreur("");
    if (mdp.length < 8) { setErreur(t("auth.resetTooShort")); return; }
    if (mdp !== mdp2) { setErreur(t("auth.passwordsMismatch")); return; }
    setEncours(true);
    try { await api.reinitialiser(token, mdp); setOk(true); setTimeout(() => nav(chemins.connexion()), 1800); }
    catch (x) { setErreur(x.message || t("auth.resetInvalid")); } finally { setEncours(false); }
  }
  return (
    <Cadre titre={t("auth.newPasswordTitle")}>
      {!token ? <p role="alert">{t("auth.resetInvalid")}</p> : ok ? <p role="status">{t("auth.resetOk")}</p> : (
        <form onSubmit={soumettre} noValidate className="cx-champs">
          <Champ label={t("auth.newPasswordLabel")} type="password" value={mdp} onChange={(e) => setMdp(e.target.value)} autoComplete="new-password" autoFocus required
            aide={mdp && mdp.length < 8 ? t("auth.resetTooShort") : undefined} />
          <Champ label={t("auth.confirmPassword")} type="password" value={mdp2} onChange={(e) => setMdp2(e.target.value)} autoComplete="new-password" required
            erreur={discordance ? t("auth.passwordsMismatch") : undefined} />
          {erreur && <p role="alert" className="cv-petit">{erreur}</p>}
          <Bouton type="submit" large disabled={encours}>{encours ? t("auth.updating") : t("auth.setPassword")}</Bouton>
        </form>
      )}
    </Cadre>
  );
}
