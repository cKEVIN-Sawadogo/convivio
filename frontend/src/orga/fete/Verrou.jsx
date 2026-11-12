// LE VERROU D'UNE FONCTION HORS FORMULE (décision 21, backend/droits.py).
//
// Le serveur refuse déjà (402, code « formule ») ; cet encart le dit AVANT
// que l'hôte ne tente : quelle formule comprend la fonction, et le chemin pour
// y passer (le paiement ne prend que la différence). Il ne retire rien : ce
// qui a été préparé pendant l'essai reste visible en dessous.
import { useT } from "../../i18n";
import { Bouton, Carte, Pastille, chemins } from "../../ui";

/** La fonction est-elle comprise ? `ev.droits` absent (ancien serveur) = oui. */
export const permis = (ev, fonction) => ev?.droits?.fonctions?.[fonction] !== false;

const REQUIS = { scan: "signature", plan_de_table: "signature", souvenirs: "signature", plusieurs_jours: "prestige" };

export default function Verrou({ ev, fonction, garde = false }) {
  const { t } = useT();
  if (permis(ev, fonction)) return null;
  const requis = REQUIS[fonction] || "signature";
  return (
    <Carte className="fe-verrou" titre={t(`vr.${fonction}`)}>
      <p><Pastille ton="or">{t("vr.des", { formule: t(`formule.${requis}`) })}</Pastille></p>
      <p className="cv-doux">{t(`vr.${fonction}.texte`)}{garde ? ` ${t("vr.garde")}` : ""}</p>
      <div><Bouton variante="prune" vers={`${chemins.creation(ev.id, "paiement")}?formule=${requis}`}>
        {t("vr.passer", { formule: t(`formule.${requis}`) })}
      </Bouton></div>
      <p className="cv-doux cv-petit">{t("vr.difference")}</p>
    </Carte>
  );
}
