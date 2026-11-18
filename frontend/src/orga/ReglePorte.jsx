// LA RÈGLE DE LA PORTE (ADR-009), choisie à la création (EtapeFete) et
// modifiable ensuite (orga/fete/Accueil). Une seule vue pour les deux : le
// même choix, les mêmes mots.
//
// Pour un invité qui n'a pas dit « oui » : AVERTIR l'équipe d'accueil (par
// défaut, y compris pour les fêtes d'avant), ou REFUSER — seuls
// l'organisateur et les clés « peut laisser passer » font alors entrer.
import { useT } from "../i18n";
import { Groupe } from "../ui";
import { REGLES } from "../scan/porte";
// Les tuiles de la création (cr-tuile) : la page Accueil de la fête ne charge
// pas la feuille de la création, et la règle doit y avoir le même visage.
import "./creation/creation.css";

export default function ReglePorte({ valeur, onChange, plusTard = true, nom = "porte_sans_oui" }) {
  const { t } = useT();
  return (
    <Groupe legende={t("po.c.titre")} id="c1-porte">
      <p className="cv-doux cv-petit">{t("po.c.aide")}</p>
      <div className="cr-tuiles">
        {REGLES.map((r) => (
          <label key={r} className={`cr-tuile${valeur === r ? " cr-tuile--actif" : ""}`}>
            <input type="radio" name={nom} value={r} checked={valeur === r} onChange={() => onChange(r)} />
            <span className="cr-tuile__texte">
              <span className="cr-tuile__nom">{t(`po.c.${r}`)}</span>
              <span className="cv-doux cv-petit">{t(`po.c.${r}Aide`)}</span>
            </span>
          </label>
        ))}
      </div>
      {plusTard && <p className="cv-doux cv-petit">{t("po.c.plusTard")}</p>}
    </Groupe>
  );
}
