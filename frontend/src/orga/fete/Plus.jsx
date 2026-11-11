// LE MENU « PLUS » du téléphone (maquette Mobile-plus) : ce que la barre du
// bas ne montre pas.
import { useT } from "../../i18n";
import { ActionFeuille, chemins } from "../../ui";
import { useFete } from "./EspaceFete";

export default function Plus() {
  const { t } = useT();
  const { id } = useFete();
  const f = (s) => chemins.fete(id, s);
  return (
    <div className="fe">
      <h1 className="cv-titre cv-titre--1 fe-h1">{t("pl.titre")}</h1>
      <nav aria-label={t("pl.titre")} className="fe-plus">
        <ActionFeuille icone="tables" vers={f("plan-de-table")}>{t("orga.plan")}</ActionFeuille>
        <ActionFeuille icone="courriel" vers={f("messages")}>{t("orga.messages")}</ActionFeuille>
        <ActionFeuille icone="appareil" vers={f("souvenirs")}>{t("orga.souvenirs")}</ActionFeuille>
        <ActionFeuille icone="qr" vers={f("accueil")}>{t("orga.accueil")}</ActionFeuille>
        <ActionFeuille icone="telecharger" vers={f("telecharger")}>{t("pl.telecharger")}</ActionFeuille>
        <ActionFeuille icone="reglages" vers={f("reglages")}>{t("orga.reglages")}</ActionFeuille>
        <ActionFeuille icone="moi" vers={chemins.compte()}>{t("orga.compte")}</ActionFeuille>
      </nav>
    </div>
  );
}
