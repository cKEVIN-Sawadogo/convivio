import { useCallback, useEffect } from "react";
import { Box, Typography, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import DownloadIcon from "@mui/icons-material/Download";
import { useT } from "../i18n";

/**
 * Visionneuse plein écran réutilisable.
 * props :
 *   photos  : tableau d'identifiants (noms de fichier)
 *   index   : index affiché (< 0 = fermée)
 *   setIndex: setter de l'index (reçoit -1 pour fermer)
 *   srcFor  : (nom) => URL de l'image
 */
export default function Lightbox({ photos, index, setIndex, srcFor }) {
  const { t } = useT();
  const fermer = useCallback(() => setIndex(-1), [setIndex]);
  const precedent = useCallback(
    () => setIndex((i) => (i > 0 ? i - 1 : photos.length - 1)), [setIndex, photos.length]);
  const suivant = useCallback(
    () => setIndex((i) => (i < photos.length - 1 ? i + 1 : 0)), [setIndex, photos.length]);

  useEffect(() => {
    if (index < 0) return;
    const onKey = (e) => {
      if (e.key === "Escape") fermer();
      else if (e.key === "ArrowLeft") precedent();
      else if (e.key === "ArrowRight") suivant();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, fermer, precedent, suivant]);

  if (index < 0 || !photos[index]) return null;
  const nom = photos[index];

  const telecharger = () => {
    const a = document.createElement("a");
    a.href = srcFor(nom); a.download = nom;
    document.body.appendChild(a); a.click(); a.remove();
  };

  return (
    <Box onClick={fermer}
      sx={{ position: "fixed", inset: 0, zIndex: 1300, bgcolor: "rgba(0,0,0,0.92)",
        display: "flex", alignItems: "center", justifyContent: "center" }}>
      <IconButton onClick={fermer} aria-label={t("lb.close")}
        sx={{ position: "absolute", top: 12, right: 12, color: "#fff" }}>
        <CloseIcon />
      </IconButton>
      <IconButton onClick={(e) => { e.stopPropagation(); telecharger(); }} aria-label={t("lb.download")}
        sx={{ position: "absolute", top: 12, right: 60, color: "#fff" }}>
        <DownloadIcon />
      </IconButton>
      <IconButton onClick={(e) => { e.stopPropagation(); precedent(); }} aria-label={t("lb.prev")}
        sx={{ position: "absolute", left: 8, color: "#fff" }}>
        <ChevronLeftIcon fontSize="large" />
      </IconButton>
      <Box component="img" src={srcFor(nom)} alt="" onClick={(e) => e.stopPropagation()}
        sx={{ maxWidth: "92vw", maxHeight: "88vh", borderRadius: 1,
          boxShadow: "0 10px 40px rgba(0,0,0,0.5)" }} />
      <IconButton onClick={(e) => { e.stopPropagation(); suivant(); }} aria-label={t("lb.next")}
        sx={{ position: "absolute", right: 8, color: "#fff" }}>
        <ChevronRightIcon fontSize="large" />
      </IconButton>
      <Typography sx={{ position: "absolute", bottom: 16, color: "rgba(255,255,255,0.8)" }}>
        {index + 1} / {photos.length}
      </Typography>
    </Box>
  );
}
