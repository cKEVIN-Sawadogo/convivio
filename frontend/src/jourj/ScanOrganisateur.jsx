// Le scan de l'organisateur lui-même (« Scanner moi-même ») — /f/:id/scan.
// Même vue que l'équipe d'accueil, avec les routes de l'organisateur connecté.
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, confirmerArrivee, porteCodesOrganisateur, porteOrganisateur, verifierQr } from "../api/client";
import { chemins } from "../ui";
import { titreFete } from "../organisateur/sections";
import VueScan from "./Scan";
import Verrou, { permis } from "../orga/fete/Verrou";
import { Chargement } from "../etats/Etats";

export default function ScanOrganisateur() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [titre, setTitre] = useState("");
  const [ev, setEv] = useState(null);
  useEffect(() => { api.voirEvenement(id).then((e) => { setEv(e); setTitre(titreFete(e)); }).catch(() => setEv({})); }, [id]);
  // Décision 21 : sans le scan dans la formule, la porte le dit tout de suite
  // (le serveur refuserait chaque carte, une à une, le soir même).
  if (!ev) return <Chargement quoi="" blocs={2} />;
  if (!permis(ev, "scan")) return <main id="contenu" className="fe" style={{ padding: 16 }}><Verrou ev={{ ...ev, id }} fonction="scan" /></main>;
  return (
    <VueScan id={id} titre={titre}
      // ADR-009 : la même liste que l'équipe d'accueil (réponse et moments
      // de chaque invité), pour que la règle s'applique aussi hors ligne.
      fnCodes={() => porteCodesOrganisateur(id)}
      fnPorte={() => porteOrganisateur(id)}
      fnVerifier={(qr, moment) => verifierQr(id, qr, moment)}
      fnConfirmer={(code, heure, presents, qr, porte) => confirmerArrivee(id, code, heure, presents, qr, porte)}
      onRetour={() => navigate(chemins.fete(id, "accueil"))} />
  );
}
