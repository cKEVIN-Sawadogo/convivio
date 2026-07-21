import { useEffect, useState, useCallback } from "react";
import {
  Box, Typography, Button, Stack, ImageList, ImageListItem, Grid, Paper,
  Switch, FormControlLabel, IconButton, Dialog, DialogTitle, DialogContent,
  DialogActions, Tooltip, Checkbox,
} from "@mui/material";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { api, galerieListe, galerieImageUrl, galerieSupprimer, fetchImageObjectURL,
  livreStatut, livreCheckout, galerieInteractions } from "../api/client";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutline";
import { Chip, Badge } from "@mui/material";
import { useToast } from "./Toast";
import Lightbox from "./Lightbox";
import BoutonCopier from "./BoutonCopier";
import CommentairesDialog from "./CommentairesDialog";
import { useT } from "../i18n";

export default function GaleriePanel({ id, ev, onChange }) {
  const { t } = useT();
  const toast = useToast();
  const [photos, setPhotos] = useState([]);
  const [qr, setQr] = useState(null);
  const [actif, setActif] = useState(-1);
  // N5 : interrupteur — true par défaut (comportement historique).
  const [active, setActive] = useState(ev?.galerie_active !== false);
  const [aSupprimer, setASupprimer] = useState(null); // nom de la photo en attente de confirmation
  const [suppression, setSuppression] = useState(false);
  // Mur de Souvenirs P2 : coffre opt-in + livre souvenir.
  const [coffre, setCoffre] = useState(Boolean(ev?.conservation_etendue));
  const [livre, setLivre] = useState(null); // {disponible, commande, prix, devise}
  // P3 : compteurs d'interactions + modération des commentaires.
  const [inter, setInter] = useState(null);
  const [commentairesDe, setCommentairesDe] = useState(null);
  // Verrou juridique : attestation du droit à l'image avant de commander.
  const [droitImage, setDroitImage] = useState(false);
  const lien = `${window.location.origin}/galerie/${id}`;

  useEffect(() => { setActive(ev?.galerie_active !== false); }, [ev?.galerie_active]);
  useEffect(() => { setCoffre(Boolean(ev?.conservation_etendue)); }, [ev?.conservation_etendue]);
  useEffect(() => {
    livreStatut(id).then(setLivre).catch(() => {}); // flag éteint => {disponible:false}
  }, [id]);

  const rafraichir = useCallback(async () => {
    try {
      setPhotos((await galerieListe(id)).photos || []);
      const i = await galerieInteractions(id);
      setInter("mes_likes" in i ? i : null);
    } catch { /* */ }
  }, [id]);

  useEffect(() => {
    rafraichir();
    const iv = setInterval(rafraichir, 15000);
    let obj;
    fetchImageObjectURL(`/api/evenements/${id}/galerie-qr`)
      .then((u) => { obj = u; setQr(u); }).catch(() => {});
    return () => { clearInterval(iv); if (obj) URL.revokeObjectURL(obj); };
  }, [id, rafraichir]);

  const basculer = async (_e, v) => {
    setActive(v); // optimiste
    try {
      await api.modifierEvenement(id, { galerie_active: v });
      onChange?.();
    } catch (x) {
      setActive(!v);
      toast(x.message, "error");
    }
  };

  const confirmerSuppression = async () => {
    if (!aSupprimer) return;
    setSuppression(true);
    try {
      await galerieSupprimer(id, aSupprimer);
      toast(t("gp.photoDeleted"));
      setASupprimer(null);
      rafraichir();
    } catch (x) {
      toast(x.message, "error");
    } finally {
      setSuppression(false);
    }
  };

  return (
    <Box>
      {/* N5 : interrupteur galerie (SEC-04 / LEG-02) */}
      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <FormControlLabel
          control={<Switch checked={active} onChange={basculer} />}
          label={t("gp.switch")}
        />
        <Typography variant="body2" color="text.secondary">
          {t("gp.switchDesc")}
        </Typography>
        {/* P2 : coffre opt-in — consentement explicite à la conservation longue */}
        <FormControlLabel sx={{ mt: 1 }}
          control={<Switch checked={coffre} onChange={async (_e, v) => {
            setCoffre(v);
            try { await api.modifierEvenement(id, { conservation_etendue: v }); onChange?.(); }
            catch (x) { setCoffre(!v); toast(x.message, "error"); }
          }} />}
          label={t("gp.coffre")}
        />
        <Typography variant="body2" color="text.secondary">
          {t("gp.coffreDesc")}
        </Typography>
      </Paper>

      {/* P2 : livre souvenir proposé à J+7 (si le backend l'a préparé) */}
      {livre?.disponible && (
        <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
          <Typography variant="subtitle2" gutterBottom>{t("gp.livreTitle")}</Typography>
          {livre.commande.statut === "brouillon" ? (
            <>
              <Typography variant="body2" color="text.secondary" mb={1}>
                {t("gp.livreReady", { n: livre.commande.nb_photos,
                  prix: `${livre.commande.montant} ${livre.devise}` })}
              </Typography>
              {/* Verrou juridique (droit à l'image) : attestation obligatoire */}
              {livre.commandable !== false && (
                <FormControlLabel
                  sx={{ alignItems: "flex-start", mb: 1 }}
                  control={<Checkbox size="small" checked={droitImage}
                    onChange={(e) => setDroitImage(e.target.checked)} sx={{ pt: 0 }} />}
                  label={<Typography variant="caption" color="text.secondary">
                    {t("gp.livreConsent")}
                  </Typography>} />
              )}
              <Stack direction="row" spacing={1}>
                <Button size="small" variant="outlined" onClick={async () => {
                  try {
                    const u = await fetchImageObjectURL(`/api/evenements/${id}/livre/pdf`);
                    window.open(u, "_blank", "noopener");
                  } catch (x) { toast(x.message, "error"); }
                }}>{t("gp.livreView")}</Button>
                <Button size="small" variant="contained"
                  disabled={livre.commandable === false || !droitImage}
                  onClick={async () => {
                  try {
                    const r = await livreCheckout(id, droitImage);
                    window.location.href = r.url_paiement;
                  } catch (x) { toast(x.message, "error"); }
                }}>{t("gp.livreOrder")}</Button>
              </Stack>
              {livre.commandable === false && (
                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: "block" }}>
                  {t("gp.livreSoon")}
                </Typography>
              )}
            </>
          ) : (
            <Typography variant="body2" color="success.main">
              {t("gp.livreOrdered")}
            </Typography>
          )}
        </Paper>
      )}

      <Grid container spacing={2}>
        <Grid item xs={12} md={5}>
          <Paper variant="outlined" sx={{ p: 2, textAlign: "center" }}>
            <Typography variant="subtitle2" gutterBottom>{t("gp.qrTitle")}</Typography>
            <Typography variant="body2" color="text.secondary" mb={1}>
              {t("gp.qrDesc")}
            </Typography>
            {qr ? (
              <Box component="img" src={qr} alt={t("gp.qrAlt")}
                sx={{ width: 200, height: 200, mx: "auto", display: "block" }} />
            ) : <Box sx={{ height: 200 }} />}
            <Stack direction="row" spacing={1} justifyContent="center" mt={1}>
              <BoutonCopier valeur={lien} label={t("gp.copyLink")} onCopie={() => toast(t("ed.linkCopied"))} />
              <Button size="small" startIcon={<OpenInNewIcon />}
                href={lien} target="_blank" rel="noopener">{t("ed.open")}</Button>
            </Stack>
          </Paper>
        </Grid>
        <Grid item xs={12} md={7}>
          <Typography variant="subtitle2" gutterBottom>
            {t("gp.sharedPhotos", { n: photos.length })}
          </Typography>
          {photos.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              {t("gp.noPhotos")}
            </Typography>
          ) : (
            <ImageList variant="masonry" cols={3} gap={6}>
              {photos.map((p, i) => (
                <ImageListItem key={p} sx={{ cursor: "zoom-in", position: "relative" }}
                  onClick={() => setActif(i)}>
                  <img src={galerieImageUrl(id, p)} alt="" loading="lazy"
                    style={{ borderRadius: 6, width: "100%", display: "block" }} />
                  {/* N5 / LEG-02 : retrait d'une photo (droit à l'image) */}
                  <Tooltip title={t("gp.deletePhoto")}>
                    <IconButton size="small" aria-label={t("gp.deletePhoto")}
                      onClick={(e) => { e.stopPropagation(); setASupprimer(p); }}
                      sx={{
                        position: "absolute", top: 4, right: 4,
                        bgcolor: "rgba(0,0,0,0.55)", color: "#fff",
                        "&:hover": { bgcolor: "error.main" },
                      }}>
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  {/* P3 : compteurs + modération des commentaires */}
                  {inter && (
                    <Chip size="small"
                      onClick={(e) => { e.stopPropagation(); setCommentairesDe(p); }}
                      icon={<ChatBubbleOutlineIcon sx={{ fontSize: 14, color: "#fff !important" }} />}
                      label={`${inter.compteurs?.[p]?.likes || 0} ♥ · ${inter.compteurs?.[p]?.commentaires || 0}`}
                      sx={{ position: "absolute", bottom: 4, left: 4,
                        bgcolor: "rgba(0,0,0,0.55)", color: "#fff", fontWeight: 700 }} />
                  )}
                </ImageListItem>
              ))}
            </ImageList>
          )}
        </Grid>
      </Grid>

      <Dialog open={Boolean(aSupprimer)} onClose={() => !suppression && setASupprimer(null)}
        maxWidth="xs" fullWidth>
        <DialogTitle>{t("gp.deleteQ")}</DialogTitle>
        <DialogContent>
          <Typography variant="body2">{t("gp.deleteBody")}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setASupprimer(null)} disabled={suppression}>{t("ed.cancel")}</Button>
          <Button color="error" variant="contained" onClick={confirmerSuppression} disabled={suppression}>
            {t("gp.deletePhoto")}
          </Button>
        </DialogActions>
      </Dialog>

      <Lightbox photos={photos} index={actif} setIndex={setActif}
        srcFor={(nom) => galerieImageUrl(id, nom)} />
      <CommentairesDialog id={id} photo={commentairesDe} peutSupprimer
        onClose={() => { setCommentairesDe(null); rafraichir(); }} />
    </Box>
  );
}
