// REJOINDRE L'ACCUEIL (maquette Accueil-rejoindre) — /cle/:id?i=…
// L'adresse ne change pas : les codes déjà montrés par les organisateurs
// mènent ici. La clé se lie à CE téléphone dès l'ouverture (trousseau.py),
// la liste des invités se charge pour le hors-ligne, puis on ouvre le scan.
// Pas de « porte » à choisir ni de prénom à taper : la clé porte déjà son
// nom, donné par l'organisateur.
import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useT } from "../i18n";
import { empreinteAppareil, reclamerCle, scanCodes, scanConfirmer, scanPorte, scanVerifier } from "../api/client";
import { Bouton, Logo } from "../ui";
import VueScan from "./Scan";
import "./jourj.css";

export default function Rejoindre() {
  const { t } = useT();
  const { id } = useParams();
  const [params] = useSearchParams();
  const [cle, setCle] = useState(null);
  const [erreur, setErreur] = useState("");
  const [nb, setNb] = useState(null);
  const [scan, setScan] = useState(false);

  useEffect(() => {
    const invitation = params.get("i");
    if (!invitation) { setErreur(t("cle.missing")); return; }
    reclamerCle(id, invitation, empreinteAppareil()).then(setCle).catch((e) => setErreur(e.message));
  }, [id, params, t]);
  useEffect(() => {
    if (!cle) return;
    scanCodes(id, cle.token).then((l) => setNb(l.length)).catch(() => setNb(null));
  }, [cle, id]);

  if (cle && scan) {
    return (
      <VueScan id={id} porte={cle.nom} titre={cle.titre}
        fnCodes={() => scanCodes(id, cle.token)}
        fnPorte={() => scanPorte(id, cle.token)}
        fnVerifier={(qr, moment) => scanVerifier(id, qr, cle.token, moment)}
        fnConfirmer={(code, heure, presents, qr, porte) => scanConfirmer(id, code, heure, cle.token, presents, qr, porte)} />
    );
  }
  return (
    <div className="cv-page jj jj--ciel" data-ambiance="nuit">
      <main className="jj-colonne">
        <p className="jj-sur jj-sur--logo"><Logo trait="or" nom={false} taille={22} titre="" />{t("jj.equipe")}</p>
        {erreur ? (
          <>
            <h1 className="jj-titre">{t("jj.cleErreur", { raison: erreur })}</h1>
            <p className="cv-doux">{t("jj.cleAutre")}</p>
          </>
        ) : !cle ? <p role="status">{t("jj.reclamer")}</p> : (
          <>
            <h1 className="jj-titre">{t("jj.confie")} <em>{t("jj.confieEm")}</em></h1>
            <p className="cv-doux">{cle.titre} · {t("jj.cle", { nom: cle.nom })}</p>
            <section className="jj-avant" aria-labelledby="jj-avant">
              <h2 id="jj-avant">{t("jj.avant")}</h2>
              <p className="jj-ligne">
                <span>{t("jj.liste", { n: nb ?? cle.total })}</span>
                <span className={nb === null ? "cv-doux" : "jj-pret"}>{nb === null ? t("jj.chargement") : t("jj.prete")}</span>
              </p>
              <div className="jj-barre jj-barre--vert" aria-hidden="true"><span style={{ width: nb === null ? "30%" : "100%" }} /></div>
              <p className="cv-doux cv-petit">{t("jj.listeAide")}</p>
              <ul>
                <li>{t("jj.conseil1")}</li>
                <li>{t("jj.conseil2")}</li>
                <li>{t("jj.conseil3")}</li>
              </ul>
            </section>
            <Bouton large onClick={() => setScan(true)}>{t("jj.ouvrir")}</Bouton>
          </>
        )}
      </main>
    </div>
  );
}
