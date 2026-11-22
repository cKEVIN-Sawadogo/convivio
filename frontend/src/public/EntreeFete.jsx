// LA PORTE D'UNE FÊTE — /e/:id (retrait 2).
// L'ancienne page publique montrait la fête à quiconque avait l'adresse
// (programme, lieux, galerie, cagnotte). La refonte veut qu'une fête se vive
// par le lien PERSONNEL de chaque invité (REFONTE.md) : cette adresse ne dit
// plus que le nom de la fête et sa date, et demande le code d'invitation,
// qui ouvre l'espace de l'invité (/i/<fête>-<code>). Elle reste parce que
// des QR et des partages déjà imprimés y mènent (page-qr, aperçu de partage).
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useT } from "../i18n";
import { entrerParCode, publicEvenement } from "../api/client";
import { Bouton, Champ, PagePublique, chemins, jetonInvite } from "../ui";
import { formaterDateFete } from "../utils/dateFete";
import { Introuvable } from "../etats/Etats";
import "./public.css";

export default function EntreeFete() {
  const { t, langue } = useT();
  const { id } = useParams();
  const naviguer = useNavigate();
  const [ev, setEv] = useState(undefined);
  const [code, setCode] = useState("");
  useEffect(() => { publicEvenement(id).then(setEv).catch(() => setEv(null)); }, [id]);
  if (ev === null) return <Introuvable />;
  const [erreur, setErreur] = useState("");
  // Le code tapé ne fabrique plus le lien ici : le serveur le vérifie (limité
  // par adresse et par fête) et rend le lien SIGNÉ (audit de sécurité H1).
  async function entrer(e) {
    e.preventDefault();
    const c = code.trim();
    if (!c) return;
    setErreur("");
    try { naviguer(chemins.invite((await entrerParCode(id, c)).jeton)); }
    catch (x) { setErreur(x.statut === 429 ? t("pg.entree.trop") : t("pg.entree.inconnu")); }
  }
  return (
    <PagePublique>
      <section className="ef">
        {ev && (
          <>
            <h1 className="cv-titre cv-titre--1">{ev.titre}</h1>
            {ev.date && <p className="cv-doux ef-date">{formaterDateFete(ev.date, langue)}</p>}
          </>
        )}
        <p>{t("ef.texte")}</p>
        <form onSubmit={entrer} className="ef-code">
          <Champ label={t("ef.code")} aide={t("ef.codeAide")} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" maxLength={40} />
          <Bouton type="submit" disabled={!code.trim()}>{t("ef.entrer")}</Bouton>
        </form>
        {erreur && <p role="alert" className="cv-petit">{erreur}</p>}
      </section>
    </PagePublique>
  );
}
