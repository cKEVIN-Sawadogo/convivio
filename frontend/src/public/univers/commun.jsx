// Les briques communes des quatre pages d'univers (REFONTE.md §4 : chaque
// univers garde SA structure et sa couleur ; seules ces briques se
// partagent) : la navigation entre univers, la galerie des vrais modèles de
// l'univers et le carnet d'artisans d'exemple.
import "./univers.css";
import { useT } from "../../i18n";
import { useAuth } from "../../auth/AuthContext";
import { NavigationPublique, chemins } from "../../ui";
import { Vignette, useCatalogue } from "../catalogue";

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

/**
 * Les modèles réels pensés pour ce type de fête (au plus `nb`), dessinés aux
 * prénoms d'exemple de la page. Un clic commence la carte avec ce modèle.
 */
export function GalerieUnivers({ type, noms, nb = 6, surtitre }) {
  const { t } = useT();
  const modeles = useCatalogue();
  if (!modeles) return null;
  const choix = modeles.filter((m) => m.types.includes(type)).slice(0, nb);
  return (
    <div className="un-galerie">
      {choix.map((m, i) => {
        const n = noms[i % noms.length];
        return (
          <a key={m.id} className="un-galerie__item" href={`${chemins.creer()}?fete=${type}&modele=${encodeURIComponent(m.id)}`}
            aria-label={t("mo.choisir", { nom: `${m.structure_nom}, ${m.habillage_nom}` })}>
            <Vignette m={m} noms={n} surtitre={surtitre} libelle={t("mo.modele", { nom: m.habillage_nom })} />
            <span className="un-galerie__nom">{m.habillage_nom}</span>
          </a>
        );
      })}
    </div>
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
