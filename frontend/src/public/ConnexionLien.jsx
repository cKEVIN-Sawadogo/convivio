// /connexion/lien?jeton=… : la page qu'ouvre le lien du courriel.
//
// Elle échange le jeton contre une session par un POST (jamais au simple
// chargement côté serveur : voir backend/liens_connexion.py, les messageries
// qui ouvrent les liens pour les inspecter). Si le lien n'est plus bon, elle
// montre l'écran « Ce lien a expiré » de la maquette Etats-erreurs, avec de
// quoi en recevoir un nouveau.
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useT } from "../i18n";
import { useAuth } from "../auth/AuthContext";
import { chemins } from "../ui";
import { EtatLienExpire } from "../etats/Etats";
import { suiteSure } from "./Connexion";

export default function ConnexionLien() {
  const { t } = useT();
  const { connexionParLien } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [echec, setEchec] = useState(null);
  const fait = useRef(false);

  useEffect(() => {
    // En mode strict, React monte deux fois en développement : sans cette
    // garde, le second POST trouverait le lien déjà consommé.
    if (fait.current) return;
    fait.current = true;
    const jeton = params.get("jeton") || "";
    connexionParLien(jeton)
      .then(() => nav(suiteSure(params.get("suite")) || chemins.mesFetes(), { replace: true }))
      .catch((e) => setEchec(e.code === "compte_non_actif" ? "suspendu" : "expire"));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (echec) return <EtatLienExpire suspendu={echec === "suspendu"} />;
  return (
    <div className="cv-page" data-ambiance="nuit">
      <main id="contenu" className="etat-plein">
        <p role="status" className="cv-titre cv-titre--2">{t("cx.verif.titre")}</p>
      </main>
    </div>
  );
}
