// L'ESPACE DE LA FÊTE (refonte, phase 5) : /f/:id[/:section].
//
// La barre latérale de la maquette (ui/MisesEnPage.jsx, SECTIONS_ORGA) et,
// au centre, l'écran de la section. La fête est chargée une fois et partagée
// (useFete). Les sections que la phase 5 n'a pas encore refaites passent
// par les écrans du lot 6 (/evenements/:id/...) : aucun geste ne se perd en
// route ; le fil et les artisans arrivent aux phases 7 et 9.
import Verrou, { permis } from "./Verrou";
import "./fete.css";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { useT } from "../../i18n";
import { api } from "../../api/client";
import { EspaceOrganisateur, jetonInvite } from "../../ui";
import { Chargement, Erreur500, Introuvable } from "../../etats/Etats";
import { titreFete } from "../../organisateur/sections";
import { dateLongue } from "../dates";
import TableauDeBord from "./TableauDeBord";
import Invites from "./Invites";
import PlanDeTable from "./PlanDeTable";
import Messages from "./Messages";
import Reglages from "./Reglages";
import Telecharger from "./Telecharger";
import Accueil from "./Accueil";
import Plus from "./Plus";
import FilHotes from "./Fil";
import SouvenirsHotes from "./Souvenirs";
import MesArtisans from "./MesArtisans";

const Ctx = createContext(null);
export const useFete = () => useContext(Ctx);

// Les écrans refaits, par section. Les autres : passerelle vers le lot 6.
// Décision 21 (backend/droits.py) : les sections qu'une formule ne comprend
// pas montrent le verrou. L'accueil (clés de porte) n'a rien à lire sans le
// scan : le verrou seul. Le plan et les souvenirs gardent, sous le verrou, ce
// qui a été préparé pendant l'essai (le serveur refuse les modifications).
const VERROUS = { accueil: ["scan", false], "plan-de-table": ["plan_de_table", true], souvenirs: ["souvenirs", true] };

const ECRANS = { "": TableauDeBord, invites: Invites, "plan-de-table": PlanDeTable, messages: Messages, reglages: Reglages, telecharger: Telecharger, accueil: Accueil, plus: Plus, fil: FilHotes, souvenirs: SouvenirsHotes, artisans: MesArtisans };
// Plus aucune passerelle vers le lot 6 depuis la phase 8.
const ANCIENNES = {};
const ACTIF = { "": "tableau", invites: "invites", "plan-de-table": "plan", messages: "messages", fil: "fil",
  artisans: "artisans", souvenirs: "souvenirs", accueil: "accueil", reglages: "reglages", telecharger: "reglages", plus: "plus" };

export function sousTitreFete(ev, langue) {
  const d = dateLongue(ev.date_ceremonie, langue, { weekday: "short", day: "numeric", month: "long", year: "numeric" });
  return [d ? d.charAt(0).toUpperCase() + d.slice(1) : "", ev.ville].filter(Boolean).join(" · ");
}

export default function EspaceFete() {
  const { id, section = "" } = useParams();
  const { t, langue } = useT();
  const [ev, setEv] = useState(null);
  const [resume, setResume] = useState(null);
  const [erreur, setErreur] = useState(null);

  const recharger = useCallback(() => Promise.all([api.voirEvenement(id), api.tableauDeBord(id)])
    .then(([e, r]) => { setEv(e); setResume(r); }), [id]);
  useEffect(() => { recharger().catch((x) => setErreur(x?.statut === 404 || x?.statut === 403 ? 404 : 500)); }, [recharger]);

  if (erreur === 404) return <Introuvable />;
  if (erreur) return <Erreur500 onReessayer={() => window.location.reload()} />;
  if (!(section in ACTIF)) return <Introuvable />;
  const Ecran = ECRANS[section];
  if (!Ecran && section in ANCIENNES) {
    const vieux = ANCIENNES[section];
    return <Navigate to={vieux ? `/evenements/${id}/${vieux}` : `/evenements/${id}`} replace />;
  }

  const fete = ev && {
    id, titre: titreFete(ev), sousTitre: sousTitreFete(ev, langue),
    jetonApercu: resume?.apercu_code ? `${jetonInvite(id, resume.apercu_code)}?apercu=1` : null,
  };
  return (
    <Ctx.Provider value={{ id, ev, resume, recharger }}>
      <EspaceOrganisateur fete={fete} actif={ACTIF[section]} compteurs={{ invites: resume?.reponses?.total || 0 }}>
        {!ev ? <Chargement quoi="" blocs={3} /> : !Ecran ? <p className="fe-bientot">{t("fe.bientot")}</p>
          : VERROUS[section] && !permis(ev, VERROUS[section][0])
            ? <div className="fe"><Verrou ev={{ ...ev, id }} fonction={VERROUS[section][0]} garde={VERROUS[section][1]} />{VERROUS[section][1] && <Ecran />}</div>
            : <Ecran />}
      </EspaceOrganisateur>
    </Ctx.Provider>
  );
}
