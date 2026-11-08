import { Box } from "@mui/material";
import { keyframes } from "@mui/system";
import { NUIT, JOUR } from "../identite/index.js";

// Fond degrade tres doux qui derive lentement. Purement decoratif,
// faible opacite, transforms GPU -> aucun impact perceptible sur les perfs.
//
// Teintes de l'identite (ADR-006 §6) selon le mode : ivoire le jour, nuit
// prune le soir. Corrige le 2026-11-08 : le degrade ardoise d'origine etait
// fixe, et en mode nuit il recouvrait la page d'un voile gris clair qui
// rendait le texte secondaire illisible (vu a l'ecran sur le tableau de bord).
const derive = keyframes`
  0%   { background-position: 0% 50%; }
  50%  { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
`;

export default function AnimatedBackground() {
  return (
    <Box
      aria-hidden
      sx={{
        position: "fixed",
        inset: 0,
        zIndex: 0,
        pointerEvents: "none",
        opacity: 0.6,
        background: (t) => (t.palette.mode === "dark"
          ? `linear-gradient(120deg, ${NUIT.fond} 0%, ${NUIT.fond_2} 25%, #120d19 50%, ${NUIT.fond_3} 75%, ${NUIT.fond} 100%)`
          : `linear-gradient(120deg, ${JOUR.fond} 0%, #f4ecdf 25%, #fbf7f1 50%, ${JOUR.fond_2} 75%, ${JOUR.fond} 100%)`),
        backgroundSize: "300% 300%",
        animation: `${derive} 24s ease infinite`,
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      }}
    />
  );
}
