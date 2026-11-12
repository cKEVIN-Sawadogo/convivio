// MES ARTISANS (maquette Mes-artisans) — /f/:id/artisans : les demandes
// envoyées pour cette fête et leurs conversations (backend/demandes.py).
// Aucune réservation ni paiement : Convivio met en relation.
import "../../artisan/artisan.css";
import "../../fil/fil.css";
import { useEffect, useState } from "react";
import { useT } from "../../i18n";
import { api } from "../../api/client";
import { Bouton, chemins } from "../../ui";
import { Chargement } from "../../etats/Etats";
import Demande from "../../artisan/Demande";
import { useFete } from "./EspaceFete";

export default function MesArtisans() {
  const { t } = useT();
  const { id } = useFete();
  const [l, setL] = useState(null);
  useEffect(() => { api.demandesFete(id).then(setL).catch(() => setL([])); }, [id]);
  if (!l) return <Chargement quoi="" blocs={2} />;
  const maj = (d) => setL((x) => x.map((y) => (y.id === d.id ? d : y)));
  return (
    <div className="fe">
      <div className="fe-tete">
        <h1 className="cv-titre cv-titre--1 fe-h1">{t("dm2.titreHote")}</h1>
        <Bouton variante="contour" vers={chemins.artisans()}>{t("dm2.annuaire")}</Bouton>
      </div>
      {l.length ? l.map((d) => <Demande key={d.id} d={d} cote="hote" onChange={maj} />) : <p className="cv-doux">{t("dm2.videHote")}</p>}
      <p className="cv-doux cv-petit">{t("dm2.note")}</p>
    </div>
  );
}
