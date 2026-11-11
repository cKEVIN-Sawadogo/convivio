// PASSERELLES TEMPORAIRES (refonte, phases 3 à 5).
//
// Les nouvelles adresses existent déjà dans les liens de la refonte : /f/:id
// (l'espace de la fête) et /i/:jeton (la page de l'invité). Leurs écrans
// arrivent aux phases 4 et 5. D'ici là, ces passerelles mènent aux écrans du
// lot 6, pour qu'aucun lien ne tombe dans le vide. Chacune disparaît quand sa
// page est refaite (noté au journal de l'ADR-007).
import { Navigate, useParams } from "react-router-dom";
import { lireJeton } from "../ui/chemins";
import { Introuvable } from "../etats/Etats";

export function VersEspaceFete() {
  const { id, section } = useParams();
  return <Navigate to={section ? `/evenements/${id}/${section}` : `/evenements/${id}`} replace />;
}

export function VersPageInvite() {
  const { jeton } = useParams();
  const j = lireJeton(jeton);
  if (!j) return <Introuvable />;
  return <Navigate to={`/e/${j.evenementId}/${encodeURIComponent(j.code)}`} replace />;
}
