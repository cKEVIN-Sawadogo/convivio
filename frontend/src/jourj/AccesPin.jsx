// L'ACCÈS À L'ACCUEIL PAR CODE PIN — /scan/:id (retrait 2).
// Les clés du trousseau (/cle/:id, Rejoindre.jsx) sont le chemin de la
// refonte ; ce code PIN est l'ancien chemin, gardé parce que des organisateurs
// l'ont déjà donné à leurs équipes d'accueil : leurs liens doivent marcher le
// jour J. L'écran prend l'habit du jour J, et le scan est celui de la refonte
// (VueScan) — même liste hors ligne, mêmes vérifications côté serveur.
import { useState } from "react";
import { useParams } from "react-router-dom";
import { useT } from "../i18n";
import { scanCodes, scanConfirmer, scanOuvrir, scanPorte, scanVerifier } from "../api/client";
import { Bouton, Champ, Logo } from "../ui";
import VueScan from "./Scan";
import "./jourj.css";

export default function AccesPin() {
  const { t } = useT();
  const { id } = useParams();
  const [pin, setPin] = useState("");
  const [acces, setAcces] = useState(null);
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  async function ouvrir(e) {
    e.preventDefault();
    setErreur(""); setEnvoi(true);
    try { setAcces(await scanOuvrir(id, pin.trim())); } catch (x) { setErreur(x.message || t("sa.erreur")); } finally { setEnvoi(false); }
  }
  if (acces) {
    return (
      <VueScan id={id} porte={t("sa.porte")} titre={acces.titre || ""}
        fnCodes={() => scanCodes(id, acces.token)}
        fnPorte={() => scanPorte(id, acces.token)}
        fnVerifier={(qr, moment) => scanVerifier(id, qr, acces.token, moment)}
        fnConfirmer={(code, heure, presents, qr, porte) => scanConfirmer(id, code, heure, acces.token, presents, qr, porte)} />
    );
  }
  return (
    <div className="cv-page jj jj--ciel" data-ambiance="nuit">
      <main className="jj-colonne">
        <p className="jj-sur jj-sur--logo"><Logo trait="or" nom={false} taille={22} titre="" />{t("jj.equipe")}</p>
        <h1 className="jj-titre">{t("sa.title")}</h1>
        <p className="cv-doux">{t("sa.desc")}</p>
        <form onSubmit={ouvrir} className="jj-pin">
          <Champ label={t("sa.pin")} value={pin} onChange={(e) => setPin(e.target.value)} inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={12} />
          <Bouton large type="submit" disabled={envoi || !pin.trim()}>{envoi ? t("sa.opening") : t("sa.open")}</Bouton>
        </form>
        {erreur && <p role="alert">{erreur}</p>}
        <p className="cv-doux cv-petit">{t("sa.limited")}</p>
      </main>
    </div>
  );
}
