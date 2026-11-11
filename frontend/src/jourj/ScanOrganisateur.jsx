// Le scan de l'organisateur lui-même (« Scanner moi-même ») — /f/:id/scan.
// Même vue que l'équipe d'accueil, avec les routes de l'organisateur connecté.
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, confirmerArrivee, verifierQr } from "../api/client";
import { chemins } from "../ui";
import { titreFete } from "../organisateur/sections";
import VueScan from "./Scan";

export default function ScanOrganisateur() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [titre, setTitre] = useState("");
  useEffect(() => { api.voirEvenement(id).then((e) => setTitre(titreFete(e))).catch(() => {}); }, [id]);
  return (
    <VueScan id={id} titre={titre}
      fnCodes={() => api.listerInvites(id)}
      fnVerifier={(qr) => verifierQr(id, qr)}
      fnConfirmer={(code, heure, presents, qr) => confirmerArrivee(id, code, heure, presents, qr)}
      onRetour={() => navigate(chemins.fete(id, "accueil"))} />
  );
}
