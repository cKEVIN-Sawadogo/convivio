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
import { useParams, useSearchParams } from "react-router-dom";
import { useT } from "../i18n";
import { EspaceInvite as Mise, chemins, lireJeton } from "../ui";
import { Chargement, Introuvable } from "../etats/Etats";
import { SOURCE_API } from "./source";
import { API_BASE } from "../api/client";
import { chargerPolice, stylesAmbiance } from "./ambiance";
import Invitation from "./Invitation";
import Reponse from "./Reponse";
import Absent from "./Absent";
import CarteEntree from "./CarteEntree";
import Programme from "./Programme";
import Cagnotte from "./Cagnotte";
import { FilInvite, Publier } from "../fil/Fil";
import Salons from "../fil/Salons";
import { Moi, QuiVient } from "../fil/Profil";
import Souvenirs from "../fil/Souvenirs";

const Ctx = createContext(null);
export const useInvite = () => useContext(Ctx);

const SECTIONS = { "": Invitation, reponse: Reponse, absent: Absent, entree: CarteEntree, programme: Programme, cagnotte: Cagnotte,
  fil: FilInvite, publier: Publier, salons: Salons, invites: QuiVient, moi: Moi, souvenirs: Souvenirs };
// Les onglets dont l'écran existe (refonte, phase 7, par étapes). La démo et
// l'aperçu de l'organisateur n'ont pas de fil : il n'y a rien à y montrer.
const ONGLETS_FAITS = ["carte", "fil", "discussion", "invites", "moi"];
const ACTIF = { fil: "fil", publier: "fil", salons: "discussion", invites: "invites", moi: "moi" };

export function EspaceInviteAvec({ jeton, section = "", source, demo, incruste = false }) {
  const { t, setLangue, langue } = useT();
  const j = demo ? { evenementId: demo.id, code: demo.code } : lireJeton(jeton);
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState(false);

  const recharger = useCallback(() => source.info(j.evenementId, j.code).then((d) => { setDonnees(d); return d; }), [source, j?.evenementId, j?.code]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!j) { setErreur(true); return; }
    recharger().then((d) => {
      // La langue : celle de l'invité, sinon la première de la carte.
      const voulue = d.invite?.langue || (d.evenement?.langues || [])[0];
      // En aperçu, l'organisateur garde SA langue : changer celle de tout le
      // site sous ses pieds le suivrait jusque dans son espace.
      if (voulue && voulue !== langue && !source.apercu && !sessionStorage.getItem("convivio.langue-choisie")) setLangue(voulue);
    }).catch((x) => setErreur(x?.code === "lien_a_renouveler" ? "lien" : true));
  }, [jeton]); // eslint-disable-line react-hooks/exhaustive-deps

  // Le manifeste de CET invité (ADR-012) : ajoutée à l'écran d'accueil —
  // condition des notifications sur iPhone —, l'icône doit rouvrir SA page,
  // pas l'espace des organisateurs (le manifeste du site). Remis en partant.
  useEffect(() => {
    if (demo || source.apercu || incruste || !jeton) return undefined;
    const lien = document.querySelector('link[rel="manifest"]');
    if (!lien) return undefined;
    const avant = lien.getAttribute("href");
    lien.setAttribute("href", `${API_BASE}/api/fil/${encodeURIComponent(jeton)}/manifeste.webmanifest`);
    return () => lien.setAttribute("href", avant);
  }, [jeton, demo, source, incruste]);

  // L'ambiance de la fête habille tout l'espace de l'invité (ADR-010, D4).
  const amb = donnees?.carte?.ambiance;
  useEffect(() => { if (amb) { chargerPolice(amb.titre); chargerPolice(amb.texte); } }, [amb?.titre, amb?.texte]); // eslint-disable-line react-hooks/exhaustive-deps
  const { sombre, style } = stylesAmbiance(amb);

  // Un ancien lien sans signature, d'un code trop court (audit H1) : on dit
  // quoi faire plutôt que « page introuvable ».
  if (erreur === "lien") {
    return (
      <Mise jeton="" actif="carte" onglets={false} langue={langue}>
        <div className="iv pg-lien-ancien" role="alert">
          <h1 className="iv-titre">{t("pg.lien.titre")}</h1>
          <p>{t("pg.lien.texte")}</p>
        </div>
      </Mise>
    );
  }
  if (erreur || !j) return <Introuvable />;
  const Ecran = SECTIONS[section];
  if (!Ecran) return <Introuvable />;
  // Les adresses entre écrans : /i/<jeton>/<section>, ou /demo/<section> pour la démonstration.
  const vers = (sec = "") => (demo ? `/demo${sec ? `/${sec}` : ""}` : `${chemins.invite(jeton, sec)}${source.apercu ? "?apercu=1" : ""}`);
  const valeur = { ...j, jeton: demo ? "demo" : jeton, source, donnees, recharger, demo: Boolean(demo), vers };
  return (
    <Ctx.Provider value={valeur}>
      <Mise jeton={valeur.jeton} actif={ACTIF[section] || "carte"} onglets={!demo && !source.apercu} sections={ONGLETS_FAITS} langue={langue}
        ambiance={sombre ? "nuit" : "ivoire"} style={style} incruste={incruste} evitement={!demo}>
        {source.apercu && <p className="iv-apercu" role="status">{t("tb.apercu")}</p>}
        {donnees ? <Ecran /> : <Chargement quoi="" blocs={2} />}
      </Mise>
    </Ctx.Provider>
  );
}

// « Voir la carte comme un invité » (?apercu=1) : l'organisateur lit la
// vraie page, mais rien de ce qu'il y fait n'est écrit, et son passage ne
// compte pas comme une ouverture de l'invité (backend, rsvp_info).
export const SOURCE_APERCU = {
  ...SOURCE_API,
  apercu: true,
  info: (id, code) => SOURCE_API.info(id, code, { apercu: true }),
  repondre: async () => ({ ok: true }),
  benir: async () => ({ ok: true }),
  contribuer: async () => ({ demo: true }),
};

export default function EspaceInvite() {
  const { jeton, section } = useParams();
  const [q] = useSearchParams();
  const apercu = q.get("apercu") === "1";
  return <EspaceInviteAvec jeton={jeton} section={section || ""} source={apercu ? SOURCE_APERCU : SOURCE_API} />;
}
