import { useEffect, useRef, useState, useCallback } from "react";
import { useParams } from "react-router-dom";
import {
  Box, Typography, Button, Alert, ImageList, ImageListItem, Stack, Paper,
} from "@mui/material";
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera";
import { galerieListe, galerieUpload, galerieImageUrl, galerieInteractions,
  galerieLike, galeriePouls, empreinteVisiteur } from "../api/client";
import Lightbox from "../components/Lightbox";
import CommentairesDialog from "../components/CommentairesDialog";
import FavoriteIcon from "@mui/icons-material/Favorite";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutline";
import { Chip } from "@mui/material";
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
  // P3 : interactions (compteurs par photo + mes likes) — absentes si flag éteint.
  const [inter, setInter] = useState(null);
  const [commentairesDe, setCommentairesDe] = useState(null); // photo du fil ouvert

  const rafraichir = useCallback(async () => {
    try {
      const r = await galerieListe(id);
      setPhotos(r.photos || []);
      setActive(r.galerie_active !== false);
      const i = await galerieInteractions(id, empreinteVisiteur(id));
      setInter("mes_likes" in i ? i : null); // clé absente = fonction inactive
    } catch { /* silencieux */ }
  }, [id]);

  const aimer = async (e, nom) => {
    e.stopPropagation();
    try {
      await galerieLike(id, nom, empreinteVisiteur(id));
      track("photo_like"); // N2/P3 : engagement galerie
      rafraichir();
    } catch { /* silencieux */ }
  };

  // Quasi-live : on sonde un « battement » très léger toutes les 3 s et on ne
  // recharge vraiment la galerie que si la signature change. Sans le flag Mur,
  // le battement renvoie actif=false et on retombe sur un rythme lent (~15 s).
  useEffect(() => {
    rafraichir();
    let sig = null, tick = 0;
    const iv = setInterval(async () => {
      try {
        const p = await galeriePouls(id);
        if (p.actif) {
          const s = `${p.n}:${p.i}`;
          if (sig !== null && s !== sig) rafraichir();
          sig = s;
        } else if (++tick % 5 === 0) {
          rafraichir(); // mode lent quand le live n'est pas activé
        }
      } catch { /* silencieux */ }
    }, 3000);
    return () => clearInterval(iv);
  }, [id, rafraichir]);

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
            {photos.map((p, i) => {
              const c = inter?.compteurs?.[p] || {};
              const aime = inter?.mes_likes?.includes(p);
              return (
                <ImageListItem key={p} sx={{ cursor: "zoom-in", position: "relative" }}
                  onClick={() => setActif(i)}>
                  <img src={galerieImageUrl(id, p)} alt="" loading="lazy"
                    style={{ borderRadius: 8, display: "block", width: "100%" }} />
                  {/* P3 : likes + commentaires */}
                  {inter && (
                    <Stack direction="row" spacing={0.5}
                      sx={{ position: "absolute", bottom: 6, left: 6 }}>
                      <Chip size="small" onClick={(e) => aimer(e, p)}
                        icon={aime
                          ? <FavoriteIcon sx={{ fontSize: 14, color: "#e0245e !important" }} />
                          : <FavoriteBorderIcon sx={{ fontSize: 14, color: "#fff !important" }} />}
                        label={c.likes || 0} aria-label={t("gal.like")}
                        sx={{ bgcolor: "rgba(0,0,0,0.55)", color: "#fff", fontWeight: 700 }} />
                      <Chip size="small"
                        onClick={(e) => { e.stopPropagation(); setCommentairesDe(p); }}
                        icon={<ChatBubbleOutlineIcon sx={{ fontSize: 14, color: "#fff !important" }} />}
                        label={c.commentaires || 0} aria-label={t("gal.comments")}
                        sx={{ bgcolor: "rgba(0,0,0,0.55)", color: "#fff", fontWeight: 700 }} />
                    </Stack>
                  )}
                </ImageListItem>
              );
            })}
          </ImageList>
        )}
      </Box>

        {/* Boucle virale : chaque invité qui vit la galerie peut devenir
            organisateur. C'est notre premier canal de croissance (coût nul). */}
        <Paper elevation={0} sx={{ mt: 4, p: 3, textAlign: "center",
          bgcolor: "action.hover", borderRadius: 3 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1.5 }}>
            {t("gal.viralHook")}
          </Typography>
          <Button variant="contained" href="/?ref=galerie"
            onClick={() => track("viral_cta_clic", { source: "galerie" })}>
            {t("pub.viralCta")}
          </Button>
        </Paper>

      <Lightbox photos={photos} index={actif} setIndex={setActif}
        srcFor={(nom) => galerieImageUrl(id, nom)} />
      <CommentairesDialog id={id} photo={commentairesDe}
        onClose={() => { setCommentairesDe(null); rafraichir(); }} />
    </Box>
  );
}
