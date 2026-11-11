// L'ESPACE DE L'INVITÉ (refonte, phase 4) : /i/:jeton[/:section].
//
//   (rien)      l'invitation          reponse   « Je serai là »
//   absent      « Je ne pourrai pas venir »     entree    la carte d'entrée
//   programme   sa journée            cagnotte  la cagnotte
//
// Le jeton est « <id de la fête>-<code> » (ui/chemins.js). Les données sont
// chargées une fois et partagées par les écrans. La page s'affiche dans la
// langue de l'invité, sinon celle de la fête ; l'invité peut changer parmi
// les langues de la carte.
import "./invite.css";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useT } from "../i18n";
import { EspaceInvite as Mise, chemins, lireJeton } from "../ui";
import { Chargement, Introuvable } from "../etats/Etats";
import { SOURCE_API } from "./source";
import Invitation from "./Invitation";
import Reponse from "./Reponse";
import Absent from "./Absent";
import CarteEntree from "./CarteEntree";
import Programme from "./Programme";
import Cagnotte from "./Cagnotte";

const Ctx = createContext(null);
export const useInvite = () => useContext(Ctx);

const SECTIONS = { "": Invitation, reponse: Reponse, absent: Absent, entree: CarteEntree, programme: Programme, cagnotte: Cagnotte };

export function EspaceInviteAvec({ jeton, section = "", source, demo }) {
  const { setLangue, langue } = useT();
  const j = demo ? { evenementId: demo.id, code: demo.code } : lireJeton(jeton);
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState(false);

  const recharger = useCallback(() => source.info(j.evenementId, j.code).then((d) => { setDonnees(d); return d; }), [source, j?.evenementId, j?.code]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!j) { setErreur(true); return; }
    recharger().then((d) => {
      // La langue : celle de l'invité, sinon la première de la carte.
      const voulue = d.invite?.langue || (d.evenement?.langues || [])[0];
      if (voulue && voulue !== langue && !sessionStorage.getItem("convivio.langue-choisie")) setLangue(voulue);
    }).catch(() => setErreur(true));
  }, [jeton]); // eslint-disable-line react-hooks/exhaustive-deps

  if (erreur || !j) return <Introuvable />;
  const Ecran = SECTIONS[section];
  if (!Ecran) return <Introuvable />;
  // Les adresses entre écrans : /i/<jeton>/<section>, ou /demo/<section> pour la démonstration.
  const vers = (sec = "") => (demo ? `/demo${sec ? `/${sec}` : ""}` : chemins.invite(jeton, sec));
  const valeur = { ...j, jeton: demo ? "demo" : jeton, source, donnees, recharger, demo: Boolean(demo), vers };
  return (
    <Ctx.Provider value={valeur}>
      <Mise jeton={valeur.jeton} actif="carte" onglets={false} langue={langue}>
        {donnees ? <Ecran /> : <Chargement quoi="" blocs={2} />}
      </Mise>
    </Ctx.Provider>
  );
}

export default function EspaceInvite() {
  const { jeton, section } = useParams();
  return <EspaceInviteAvec jeton={jeton} section={section || ""} source={SOURCE_API} />;
}
