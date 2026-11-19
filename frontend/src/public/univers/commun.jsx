// Les briques communes des quatre pages d'univers (REFONTE.md §4 : chaque
// univers garde SA structure et sa couleur ; seules ces briques se
// partagent) : la navigation entre univers et le carnet d'artisans d'exemple.
// (La galerie des modèles de l'univers est partie avec le moteur, ADR-010.)
import "./univers.css";
import { useT } from "../../i18n";
import { useAuth } from "../../auth/AuthContext";
import { NavigationPublique, chemins } from "../../ui";

export const UNIVERS = ["mariage", "anniversaire", "bapteme", "gala"];

/** La navigation des pages d'univers (maquettes Univers-*) : les quatre univers et les Artisans. */
export function NavUnivers({ actif, ambiance = "ivoire", trait, flamme }) {
  const { estConnecte } = useAuth();
  const liens = [
    ...UNIVERS.map((u) => [u, `univ.${u}`, () => chemins.univers(u)]),
    ["artisans", "nav.artisansCourt", chemins.artisans],
  ];
  return (
    <header className="un-entete">
      <NavigationPublique ambiance={ambiance} actif={actif} liens={liens} connecte={estConnecte} trait={trait} flamme={flamme} />
    </header>
  );
}

/** Le carnet d'artisans d'exemple (l'annuaire réel est la phase 9). */
export function Carnet({ lignes }) {
  const { t } = useT();
  return (
    <>
      <ul className="un-carnet">
        {lignes.map(([metier, nom, ville]) => (
          <li key={nom}>
            <a href={chemins.artisans()}>
              <span className="un-carnet__metier">{metier}</span>
              <span className="un-carnet__nom">{nom}</span>
              <span className="un-carnet__ville">{ville}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="cv-doux cv-petit">{t("un.exemples")}</p>
    </>
  );
}
