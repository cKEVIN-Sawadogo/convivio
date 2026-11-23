// REJOINDRE UNE FÊTE EN CO-ORGANISATEUR (lot V2 de la vitrine, 2026-11-23 ;
// serveur : backend/coorganisation.py) — /rejoindre/:jeton.
// Derrière la connexion (Protected) : il faut être connecté AVEC le courriel
// invité ; le serveur le vérifie et dit pourquoi s'il refuse (lien transféré,
// expiré, retiré). Accepté : on ouvre la fête.
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useT } from "../i18n";
import { apiCoorganisation } from "../api/client";
import { Bouton, EspaceCompte, chemins } from "../ui";

export default function RejoindreFete() {
  const { t } = useT();
  const { jeton } = useParams();
  const navigate = useNavigate();
  const [erreur, setErreur] = useState("");
  useEffect(() => {
    let vivant = true;
    apiCoorganisation.accepter(jeton)
      .then((r) => { if (vivant) navigate(chemins.fete(r.evenement_id), { replace: true }); })
      .catch((x) => { if (vivant) setErreur(x?.message || t("co.erreur")); });
    return () => { vivant = false; };
  }, [jeton, navigate, t]);
  return (
    <EspaceCompte>
      <div className="fe">
        <h1 className="cv-titre cv-titre--1 fe-h1">{t("co.rejoindre")}</h1>
        {erreur ? (
          <>
            <p role="alert">{erreur}</p>
            <Bouton variante="contour" vers={chemins.mesFetes()}>{t("co.mesFetes")}</Bouton>
          </>
        ) : <p className="cv-doux" role="status">{t("co.enCours")}</p>}
      </div>
    </EspaceCompte>
  );
}
