// PASSERELLES TEMPORAIRES (refonte, phases 3 à 5).
//
// Les nouvelles adresses existent déjà dans les liens de la refonte : /f/:id
// (l'espace de la fête), dont l'écran arrive à la phase 5 ; /i/:jeton (la
// page de l'invité) est faite depuis la phase 4. D'ici là, ces passerelles mènent aux écrans du
// lot 6, pour qu'aucun lien ne tombe dans le vide. Chacune disparaît quand sa
// page est refaite (noté au journal de l'ADR-007).
import { Navigate, useParams } from "react-router-dom";
import { chemins, jetonInvite } from "../ui/chemins";
import { Introuvable } from "../etats/Etats";

export function VersEspaceFete() {
  const { id, section } = useParams();
  return <Navigate to={section ? `/evenements/${id}/${section}` : `/evenements/${id}`} replace />;
}

// Les liens d'invitation déjà envoyés (/e/:id/:code, lot 6 et avant) mènent
// à l'espace de l'invité de la refonte (phase 4) : un lien envoyé ne meurt pas.
export function VersNouvelleInvite() {
  const { id, code } = useParams();
  if (!/^[0-9a-f]{1,32}$/.test(id || "") || !code) return <Introuvable />;
  return <Navigate to={chemins.invite(jetonInvite(id, code))} replace />;
}
