import { useEffect, useState, useCallback } from "react";
import {
  Box, Typography, Button, Stack, ImageList, ImageListItem, Grid, Paper,
} from "@mui/material";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { galerieListe, galerieImageUrl, fetchImageObjectURL } from "../api/client";
import { useToast } from "./Toast";
import Lightbox from "./Lightbox";
import BoutonCopier from "./BoutonCopier";

export default function GaleriePanel({ id }) {
  const toast = useToast();
  const [photos, setPhotos] = useState([]);
  const [qr, setQr] = useState(null);
  const [actif, setActif] = useState(-1);
  const lien = `${window.location.origin}/galerie/${id}`;

  const rafraichir = useCallback(async () => {
    try { setPhotos((await galerieListe(id)).photos || []); } catch { /* */ }
  }, [id]);

  useEffect(() => {
    rafraichir();
    const t = setInterval(rafraichir, 15000);
    let obj;
    fetchImageObjectURL(`/api/evenements/${id}/galerie-qr`)
      .then((u) => { obj = u; setQr(u); }).catch(() => {});
    return () => { clearInterval(t); if (obj) URL.revokeObjectURL(obj); };
  }, [id, rafraichir]);

  return (
    <Box>
      <Grid container spacing={2}>
        <Grid item xs={12} md={5}>
          <Paper variant="outlined" sx={{ p: 2, textAlign: "center" }}>
            <Typography variant="subtitle2" gutterBottom>QR de la galerie</Typography>
            <Typography variant="body2" color="text.secondary" mb={1}>
              Affichez ce QR le jour J : les invités le scannent pour déposer et voir les photos.
            </Typography>
            {qr ? (
              <Box component="img" src={qr} alt="QR galerie"
                sx={{ width: 200, height: 200, mx: "auto", display: "block" }} />
            ) : <Box sx={{ height: 200 }} />}
            <Stack direction="row" spacing={1} justifyContent="center" mt={1}>
              <BoutonCopier valeur={lien} label="Copier le lien" onCopie={() => toast("Lien copié")} />
              <Button size="small" startIcon={<OpenInNewIcon />}
                href={lien} target="_blank" rel="noopener">Ouvrir</Button>
            </Stack>
          </Paper>
        </Grid>
        <Grid item xs={12} md={7}>
          <Typography variant="subtitle2" gutterBottom>
            Photos partagées ({photos.length})
          </Typography>
          {photos.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              Aucune photo pour l'instant. Elles apparaîtront ici en direct.
            </Typography>
          ) : (
            <ImageList variant="masonry" cols={3} gap={6}>
              {photos.map((p, i) => (
                <ImageListItem key={p} sx={{ cursor: "zoom-in" }} onClick={() => setActif(i)}>
                  <img src={galerieImageUrl(id, p)} alt="" loading="lazy"
                    style={{ borderRadius: 6, width: "100%", display: "block" }} />
                </ImageListItem>
              ))}
            </ImageList>
          )}
        </Grid>
      </Grid>

      <Lightbox photos={photos} index={actif} setIndex={setActif}
        srcFor={(nom) => galerieImageUrl(id, nom)} />
    </Box>
  );
}
