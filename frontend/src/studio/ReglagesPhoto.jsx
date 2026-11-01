// Les réglages d'une photo sélectionnée — partagés par les deux éditeurs.
//
// Extrait d'`EditeurCarte` le 2026-10-29 (ADR-005) : le studio plein écran
// les montre dans son panneau « Photos ». Les mêmes réglages, avec les mêmes
// libellés, aux deux endroits — ou un organisateur qui passe de l'un à
// l'autre réapprend une interface qui fait la même chose.
import { useRef } from "react";
import {
  Box, Button, CircularProgress, Slider, Stack, ToggleButton, ToggleButtonGroup,
  Typography,
} from "@mui/material";
import AddPhotoAlternateIcon from "@mui/icons-material/AddPhotoAlternate";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { useT } from "../i18n";

export default function ReglagesPhoto({ objet, depot, onDeposer, onRetirer, regler }) {
  const { t } = useT();
  const fichierRef = useRef(null);

  const deposer = async (fichier) => {
    await onDeposer(fichier);
    if (fichierRef.current) fichierRef.current.value = "";   // redéposer le même fichier
  };

  const cadrage = objet.cadrage || "couvrir";
  const zoom = objet.zoom ?? 1;

  return (
    <Stack spacing={1.5}>
      <input ref={fichierRef} type="file" hidden
             accept="image/jpeg,image/png,image/webp"
             onChange={(ev) => deposer(ev.target.files?.[0])} />
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        <Button size="small" variant="contained" disabled={depot}
                startIcon={depot ? <CircularProgress size={14} /> : <AddPhotoAlternateIcon />}
                onClick={() => fichierRef.current?.click()}>
          {objet.cle ? t("studio.photo.remplacer") : t("studio.photo.deposer")}
        </Button>
        <Button size="small" color="inherit" startIcon={<DeleteOutlineIcon />}
                onClick={onRetirer}>
          {t("studio.photo.retirer")}
        </Button>
      </Stack>
      <Typography variant="caption" color="text.secondary">
        {t("studio.photo.formats")}
      </Typography>
      <ToggleButtonGroup size="small" exclusive value={cadrage}
                         onChange={(ev, v) => v && regler("cadrage", true)(ev, v)}
                         aria-label={t("studio.photo.cadrage")}>
        <ToggleButton value="couvrir">{t("studio.photo.couvrir")}</ToggleButton>
        <ToggleButton value="contenir">{t("studio.photo.contenir")}</ToggleButton>
      </ToggleButtonGroup>
      <Box>
        <Typography variant="caption" id="reglage-zoom">{t("studio.photo.zoom")}</Typography>
        <Slider size="small" min={1} max={3} step={0.05} value={zoom}
                aria-labelledby="reglage-zoom"
                onChange={regler("zoom", false)} onChangeCommitted={regler("zoom", true)} />
      </Box>
      {/* Le décalage n'a de sens que si l'image déborde de son cadre — en
          « couvrir », ou zoomée. En « contenir » sans zoom, il ne bougerait
          rien : on ne propose pas un réglage sans effet. */}
      {(cadrage === "couvrir" || zoom > 1) && (
        <>
          <Box>
            <Typography variant="caption" id="reglage-x">{t("studio.photo.horizontal")}</Typography>
            <Slider size="small" min={0} max={100} value={objet.decalage_x ?? 50}
                    aria-labelledby="reglage-x"
                    onChange={regler("decalage_x", false)}
                    onChangeCommitted={regler("decalage_x", true)} />
          </Box>
          <Box>
            <Typography variant="caption" id="reglage-y">{t("studio.photo.vertical")}</Typography>
            <Slider size="small" min={0} max={100} value={objet.decalage_y ?? 50}
                    aria-labelledby="reglage-y"
                    onChange={regler("decalage_y", false)}
                    onChangeCommitted={regler("decalage_y", true)} />
          </Box>
        </>
      )}
    </Stack>
  );
}
