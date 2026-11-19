// TÉLÉCHARGER (maquette Exports). Ce qui existe vraiment : la liste des
// invités pour le traiteur, l'accueil ou en entier (CSV — la maquette
// proposait .xlsx, que le serveur ne fabrique pas), le plan de table à
// imprimer et le bilan PDF. L'album complet et l'album imprimé arrivent
// avec Souvenirs (phase 8) ; leur prix et leur imprimeur restent à choisir.
import { useState } from "react";
import { useT } from "../../i18n";
import { telechargerFichier } from "../../api/client";
import { Bouton, Carte, chemins } from "../../ui";
import { useFete } from "./EspaceFete";

const LISTES = {
  traiteur: (id) => [`/api/evenements/${id}/export-traiteur.csv`, `traiteur_${id}.csv`],
  accueil: (id) => [`/api/evenements/${id}/export-accueil.csv`, `accueil_${id}.csv`],
  tout: (id) => [`/api/evenements/${id}/export-invites.csv`, `invites_${id}.csv`],
};

// « Les cartes à imprimer » (préparer les cartes de chaque invité, puis
// cartes.zip) sont parties le 2026-11-19 avec le moteur (ADR-010) : la carte
// devient la page de l'invité, et le seul papier qui reste est le passe
// d'entrée, imprimé invité par invité depuis la liste (ADR-009).
export default function Telecharger() {
  const { t } = useT();
  const { id } = useFete();
  const [pour, setPour] = useState("traiteur");
  const [erreur, setErreur] = useState(false);
  const telecharger = (chemin, nom) => { setErreur(false); telechargerFichier(chemin, nom).catch(() => setErreur(true)); };
  return (
    <div className="fe fe--large">
      <div className="fe-tete">
        <div>
          <h1 className="cv-titre cv-titre--1 fe-h1">{t("dl.titre")}</h1>
          <p className="cv-doux fe-resume">{t("dl.sous")}</p>
        </div>
      </div>
      {erreur && <p role="alert" className="fe-note">{t("dl.erreur")}</p>}
      <div className="fe-deux">
        <Carte titre={t("dl.liste")}>
          <fieldset className="fe-bloc">
            <legend className="fe-legende-champ">{t("dl.pourQui")}</legend>
            {["traiteur", "accueil", "tout"].map((x) => (
              <label key={x} className="cv-case"><input type="radio" name="pour" checked={pour === x} onChange={() => setPour(x)} />
                <span className="cv-case__texte"><span>{t(`dl.${x}`)}</span><span className="cv-doux cv-petit">{t(`dl.${x}Aide`)}</span></span></label>
            ))}
          </fieldset>
          <p className="cv-doux cv-petit">{t("dl.format")}</p>
          <div className="fe-boutons"><Bouton variante="prune" onClick={() => telecharger(...LISTES[pour](id))}>{t("dl.telecharger")}</Bouton></div>
          <p className="cv-doux cv-petit">{t("dl.perso")}</p>
        </Carte>
        <div className="fe-colonne">
          <Carte titre={t("dl.plan")}>
            <p className="cv-doux cv-petit">{t("dl.planAide")}</p>
            <div className="fe-boutons"><Bouton variante="contour" vers={chemins.fete(id, "plan-de-table")}>{t("dl.planOuvrir")}</Bouton></div>
          </Carte>
          <Carte titre={t("dl.rapport")}>
            <p className="cv-doux cv-petit">{t("dl.rapportAide")}</p>
            <div className="fe-boutons"><Bouton variante="contour" onClick={() => telecharger(`/api/evenements/${id}/rapport.pdf`, `bilan_${id}.pdf`)}>{t("dl.rapportBouton")}</Bouton></div>
          </Carte>
        </div>
      </div>
    </div>
  );
}
