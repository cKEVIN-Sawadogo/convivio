// AUTRES FÊTES (maquette Autres-fetes ; ADR-007 phase 2).
// Chaque ligne mène à la création avec le genre de fête choisi (?fete=…).
// Ces genres entrent au registre du serveur (backend/types_evenement.py,
// avec leurs polices et modèles) à la phase 3 ; jusque-là, la création
// retombe sur « autre ».
import "./public.css";
import "./autres.css";
import { useT } from "../i18n";
import { useAuth } from "../auth/AuthContext";
import { Bouton, Lanterne, PagePublique, chemins } from "../ui";

export const AUTRES_FETES = [
  ["fiancailles", "rose"], ["dot", "or"], ["diplome", "vert"], ["prenatal", "bapteme"],
  ["retraite", "or"], ["reunion", "anniversaire"], ["association", "gala"],
];

const vers = (fete) => `${chemins.creer()}?fete=${fete}`;

export default function AutresFetes() {
  const { t } = useT();
  const { estConnecte } = useAuth();
  return (
    <PagePublique ambiance="nuit" actif="univers" connecte={estConnecte}>
      <header className="af-ouverture">
        <Lanterne couleur="or" x="12%" y="60px" largeur={18} halo={40} />
        <Lanterne couleur="vert" x="69%" y="30px" largeur={12} halo={30} duree={9} />
        <Lanterne couleur="rose" x="83%" y="100px" largeur={14} halo={34} duree={10} />
        <div className="pub-ouverture__contenu">
          <p className="cv-surtitre">{t("af.surtitre")}</p>
          <h1 className="cv-titre pub-h1">{t("af.titre")} <em>{t("af.titreEm")}</em></h1>
          <p className="pub-chapeau">{t("af.chapeau")}</p>
        </div>
      </header>

      <section aria-label={t("af.liste")} className="af-section">
        <ul className="af-liste">
          {AUTRES_FETES.map(([cle, couleur]) => (
            <li key={cle}>
              <a href={vers(cle)} className="af-ligne" aria-label={t("af.commencerType", { fete: t(`af.${cle}`) })}>
                <span className="af-puce" aria-hidden="true" style={{ "--l1": `var(--flamme-${couleur}-1)`, "--l2": `var(--flamme-${couleur}-2)`, "--l3": `var(--flamme-${couleur}-3)` }} />
                <span className="af-nom">{t(`af.${cle}`)}</span>
                <span className="af-desc">{t(`af.${cle}.d`)}</span>
                <span className="af-commencer" aria-hidden="true">{t("af.commencer")}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="t-hommage" className="af-section">
        <div className="af-hommage" data-ambiance="ivoire">
          <div className="af-hommage__texte">
            <h2 id="t-hommage" className="cv-titre pub-h2">{t("af.hommage.titre")}</h2>
            <p className="cv-doux">{t("af.hommage.texte")}</p>
            <Bouton vers={vers("hommage")} variante="prune" className="af-sobre">{t("af.hommage.bouton")}</Bouton>
          </div>
          <div role="img" aria-label={t("af.hommage.image")} className="af-faire-part">
            <span className="af-faire-part__memoire">{t("af.hommage.memoire")}</span>
            <span className="af-faire-part__nom">Joseph Mensah</span>
            <span className="cv-doux cv-petit">1948 · 2027</span>
            <span className="af-faire-part__trait" />
            <span className="cv-petit">{t("af.hommage.horaires")}</span>
          </div>
        </div>
      </section>

      <section aria-labelledby="t-blanc" className="af-section af-blanc">
        <div className="pub-contenu pub-contenu--etroit pub-centre">
          <h2 id="t-blanc" className="cv-titre pub-h2">{t("af.blanc.titre")}</h2>
          <p className="pub-chapeau">{t("af.blanc.texte")}</p>
          <Bouton vers={vers("autre")}>{t("af.blanc.bouton")}</Bouton>
        </div>
      </section>
    </PagePublique>
  );
}
