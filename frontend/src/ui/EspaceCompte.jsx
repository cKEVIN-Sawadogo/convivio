// La mise en page « compte » (maquettes Mes-fetes et Creation-*) : une barre
// prune en haut (le logo, éventuellement « Nouvelle fête · Brouillon
// enregistré », l'aide et le menu du compte), le contenu sur l'ivoire.
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useT } from "../i18n";
import { useAuth } from "../auth/AuthContext";
import Logo from "./Logo";
import { chemins } from "./chemins";
import { initiales } from "./outils";

function MenuCompte() {
  const { t } = useT();
  const { compte, deconnexion } = useAuth();
  const nav = useNavigate();
  const [ouvert, setOuvert] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!ouvert) return undefined;
    const fermer = (e) => { if (!ref.current?.contains(e.target)) setOuvert(false); };
    const echap = (e) => { if (e.key === "Escape") setOuvert(false); };
    document.addEventListener("mousedown", fermer);
    document.addEventListener("keydown", echap);
    return () => { document.removeEventListener("mousedown", fermer); document.removeEventListener("keydown", echap); };
  }, [ouvert]);
  const nom = compte?.prenom || compte?.nom || compte?.email || "";
  return (
    <div className="cv-compte-menu" ref={ref}>
      <button type="button" className="cv-compte-menu__bouton" aria-expanded={ouvert} aria-haspopup="true"
        aria-label={t("compte.menu", { nom })} onClick={() => setOuvert((o) => !o)}>
        <span aria-hidden="true">{initiales(nom).slice(0, 1)}</span>
      </button>
      {ouvert && (
        <ul className="cv-compte-menu__liste">
          <li><Link to={chemins.mesFetes()} onClick={() => setOuvert(false)}>{t("nav.mesFetes")}</Link></li>
          <li><Link to={chemins.compte()} onClick={() => setOuvert(false)}>{t("orga.compte")}</Link></li>
          <li><button type="button" onClick={() => { deconnexion(); nav(chemins.accueil()); }}>{t("compte.deconnexion")}</button></li>
        </ul>
      )}
    </div>
  );
}

export function EspaceCompte({ libelle, etat, children, sousBarre, pied, className }) {
  const { t } = useT();
  return (
    <div className={`cv-page cv-compte ${className || ""}`} data-ambiance="ivoire">
      <a href="#contenu" className="cv-evitement">{t("lien.evitement")}</a>
      <header className="cv-compte__barre" data-ambiance="nuit">
        <div className="cv-compte__gauche">
          <Link to={chemins.accueil()} className="cv-compte__logo" aria-label={t("nav.accueil")}><Logo trait="or" titre="" tailleNom={22} /></Link>
          {libelle && <span className="cv-compte__libelle" title={libelle}>{libelle}</span>}
          {etat && <span className="cv-compte__etat" role="status">{etat}</span>}
        </div>
        <div className="cv-compte__droite">
          <Link to={chemins.aide()} className="cv-compte__aide">{t("nav.aide")}</Link>
          <MenuCompte />
        </div>
      </header>
      {sousBarre}
      <main id="contenu" tabIndex={-1} className="cv-compte__contenu">{children}</main>
      {pied}
    </div>
  );
}
