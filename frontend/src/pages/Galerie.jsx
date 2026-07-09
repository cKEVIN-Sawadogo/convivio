import { useEffect, useRef, useState, useCallback } from "react";
import { useParams } from "react-router-dom";
import {
  Box, Typography, Button, Alert, ImageList, ImageListItem, Stack,
} from "@mui/material";
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera";
import { galerieListe, galerieUpload, galerieImageUrl } from "../api/client";
import Lightbox from "../components/Lightbox";
import { useT } from "../i18n";
import { track } from "../analytics";
import LangSwitcher from "../components/LangSwitcher";

export default function Galerie() {
  const { t } = useT();
  const { id } = useParams();
  const inputRef = useRef(null);
  const [photos, setPhotos] = useState([]);
  const [charge, setCharge] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [actif, setActif] = useState(-1); // index ouvert dans la visionneuse
  const [active, setActive] = useState(true); // N5 : interrupteur organisateur

  const rafraichir = useCallback(async () => {
    try {
      const r = await galerieListe(id);
      setPhotos(r.photos || []);
      setActive(r.galerie_active !== false);
    } catch { /* silencieux */ }
  }, [id]);

  useEffect(() => {
    rafraichir();
    const t = setInterval(rafraichir, 15000); // live : rafraîchit toutes les 15 s
    return () => clearInterval(t);
  }, [rafraichir]);

  const onFichiers = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setCharge(true); setErr(""); setMsg("");
    let ok = 0;
    for (const f of files) {
      try { await galerieUpload(id, f); ok++; } catch (x) { setErr(x.message); }
    }
    setCharge(false);
    if (ok) {
      track("photo_deposee", { n: ok }); // N2 : usage galerie
      setMsg(t("gal.added", { n: ok }));
      rafraichir();
    }
  };

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
      <Box sx={{ position: "sticky", top: 0, zIndex: 2, bgcolor: "rgba(255,255,255,0.9)",
        backdropFilter: "blur(8px)", borderBottom: "1px solid", borderColor: "divider",
        p: 2, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        <Box>
          <Typography variant="h6">{t("gal.title")}</Typography>
          {photos.length > 0 && (
            <Typography variant="caption" color="text.secondary">
              {t("gal.count", { n: photos.length })}
            </Typography>
          )}
        </Box>
        <Stack direction="row" spacing={1} alignItems="center">
          <LangSwitcher />
          {active && (
            <Button variant="contained" startIcon={<PhotoCameraIcon />}
              onClick={() => inputRef.current?.click()} disabled={charge}>
              {charge ? t("gal.uploading") : t("gal.add")}
            </Button>
          )}
        </Stack>
        <input ref={inputRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={onFichiers} />
      </Box>

      <Box sx={{ p: 2 }}>
        {/* N5 : galerie coupée par l'organisateur */}
        {!active && <Alert severity="info" sx={{ mb: 2 }}>{t("gal.disabled")}</Alert>}
        {/* LEG-02 : droit à l'image — consentement au dépôt de photos */}
        {active && (
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 2 }}>
            {t("gal.consent")}
          </Typography>
        )}
        {msg && <Alert severity="success" sx={{ mb: 2 }}>{msg}</Alert>}
        {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
        {!active ? null : photos.length === 0 ? (
          <Box sx={{ textAlign: "center", py: 8, color: "text.secondary" }}>
            <PhotoCameraIcon sx={{ fontSize: 48, opacity: 0.4 }} />
            <Typography mt={1}>{t("gal.empty")}</Typography>
          </Box>
        ) : (
          <ImageList variant="masonry" cols={3} gap={8}>
            {photos.map((p, i) => (
              <ImageListItem key={p} sx={{ cursor: "zoom-in" }} onClick={() => setActif(i)}>
                <img src={galerieImageUrl(id, p)} alt="" loading="lazy"
                  style={{ borderRadius: 8, display: "block", width: "100%" }} />
              </ImageListItem>
            ))}
          </ImageList>
        )}
      </Box>

      <Lightbox photos={photos} index={actif} setIndex={setActif}
        srcFor={(nom) => galerieImageUrl(id, nom)} />
    </Box>
  );
}
