import { useEffect, useRef, useState } from "react";
import {
  Box, Typography, Button, Stack, Slider, Switch, FormControlLabel,
  TextField, MenuItem, Grid, Alert, Divider,
} from "@mui/material";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { api, televerserGabarit, fetchImageObjectURL } from "../api/client";
import { useToast } from "./Toast";

const DEFAUT = {
  actif: true,
  qr: { actif: true, face: "recto", x: 82, y: 82, taille: 22 },
  nom: { actif: false, face: "recto", x: 50, y: 90, taille: 5, couleur: "#000000" },
};

export default function GabaritPerso({ id, ev, onChange }) {
  const toast = useToast();
  const [cfg, setCfg] = useState({ ...DEFAUT, ...(ev?.gabarit || {}) });
  const [urls, setUrls] = useState({ recto: null, verso: null });
  const [enreg, setEnreg] = useState(false);
  const inputs = { recto: useRef(null), verso: useRef(null) };

  const chargerFace = (face) =>
    fetchImageObjectURL(`/api/evenements/${id}/gabarit/${face}`)
      .then((u) => setUrls((x) => ({ ...x, [face]: u })))
      .catch(() => setUrls((x) => ({ ...x, [face]: null })));

  useEffect(() => { chargerFace("recto"); chargerFace("verso"); /* eslint-disable-next-line */ }, [id]);

  const majQr = (k, v) => setCfg((c) => ({ ...c, qr: { ...c.qr, [k]: v } }));
  const majNom = (k, v) => setCfg((c) => ({ ...c, nom: { ...c.nom, [k]: v } }));

  const importer = async (face, file) => {
    if (!file) return;
    try {
      await televerserGabarit(id, face, file);
      await chargerFace(face);
      toast(`Visuel ${face} importé`);
    } catch (e) { toast(e.message, "error"); }
  };

  const enregistrer = async () => {
    setEnreg(true);
    try {
      await api.modifierEvenement(id, { gabarit_config: cfg });
      toast("Gabarit enregistré");
      onChange?.();
    } catch (e) { toast(e.message, "error"); } finally { setEnreg(false); }
  };

  const Apercu = ({ face }) => (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
        <Typography variant="subtitle2">{face === "recto" ? "Recto" : "Verso (optionnel)"}</Typography>
        <Button size="small" startIcon={<UploadFileIcon />}
          onClick={() => inputs[face].current?.click()}>
          {urls[face] ? "Remplacer" : "Importer"}
        </Button>
        <input ref={inputs[face]} type="file" accept="image/*" hidden
          onChange={(e) => { importer(face, e.target.files?.[0]); e.target.value = ""; }} />
      </Stack>
      <Box sx={{ position: "relative", borderRadius: 2, overflow: "hidden",
        border: "1px solid", borderColor: "divider", bgcolor: "#f1f5f9",
        minHeight: 180, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {urls[face] ? (
          <>
            <Box component="img" src={urls[face]} alt={face} sx={{ width: "100%", display: "block" }} />
            {cfg.qr.actif && cfg.qr.face === face && (
              <Box sx={{ position: "absolute", left: `${cfg.qr.x}%`, top: `${cfg.qr.y}%`,
                width: `${cfg.qr.taille}%`, aspectRatio: "1", transform: "translate(-50%,-50%)",
                bgcolor: "rgba(255,255,255,0.9)", border: "2px dashed #2563EB",
                display: "grid", placeItems: "center", fontSize: 10, color: "#2563EB", fontWeight: 700 }}>
                QR
              </Box>
            )}
            {cfg.nom.actif && cfg.nom.face === face && (
              <Box sx={{ position: "absolute", left: `${cfg.nom.x}%`, top: `${cfg.nom.y}%`,
                transform: "translate(-50%,-50%)", color: cfg.nom.couleur, fontWeight: 700,
                fontSize: `${Math.max(10, cfg.nom.taille)}px`, whiteSpace: "nowrap",
                textShadow: "0 0 3px rgba(255,255,255,0.6)" }}>
                Prénom Invité
              </Box>
            )}
          </>
        ) : (
          <Typography variant="caption" color="text.secondary" sx={{ p: 3 }}>
            Aucun visuel importé.
          </Typography>
        )}
      </Box>
    </Box>
  );

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" mb={2}>
        Importez votre propre carte (JPG/PNG), placez le QR et, si vous voulez, le prénom de
        chaque invité. À la génération, Convivio incruste le QR personnalisé de chacun.
      </Typography>

      <Grid container spacing={2} mb={2}>
        <Grid item xs={12} md={6}><Apercu face="recto" /></Grid>
        <Grid item xs={12} md={6}><Apercu face="verso" /></Grid>
      </Grid>

      <Divider sx={{ my: 2 }} />

      {/* Réglages QR */}
      <Typography variant="subtitle2" gutterBottom>Position du QR</Typography>
      <Grid container spacing={2} alignItems="center">
        <Grid item xs={12} sm={3}>
          <TextField select size="small" fullWidth label="Face" value={cfg.qr.face}
            onChange={(e) => majQr("face", e.target.value)}>
            <MenuItem value="recto">Recto</MenuItem>
            <MenuItem value="verso">Verso</MenuItem>
          </TextField>
        </Grid>
        <Grid item xs={12} sm={3}>
          <Typography variant="caption">Horizontale</Typography>
          <Slider size="small" value={cfg.qr.x} min={0} max={100}
            onChange={(_, v) => majQr("x", v)} />
        </Grid>
        <Grid item xs={12} sm={3}>
          <Typography variant="caption">Verticale</Typography>
          <Slider size="small" value={cfg.qr.y} min={0} max={100}
            onChange={(_, v) => majQr("y", v)} />
        </Grid>
        <Grid item xs={12} sm={3}>
          <Typography variant="caption">Taille</Typography>
          <Slider size="small" value={cfg.qr.taille} min={8} max={45}
            onChange={(_, v) => majQr("taille", v)} />
        </Grid>
      </Grid>

      <Divider sx={{ my: 2 }} />

      {/* Réglages prénom */}
      <FormControlLabel control={
        <Switch checked={cfg.nom.actif} onChange={(e) => majNom("actif", e.target.checked)} />
      } label="Incruster le prénom de l'invité" />
      {cfg.nom.actif && (
        <Grid container spacing={2} alignItems="center" mt={0}>
          <Grid item xs={6} sm={2}>
            <TextField select size="small" fullWidth label="Face" value={cfg.nom.face}
              onChange={(e) => majNom("face", e.target.value)}>
              <MenuItem value="recto">Recto</MenuItem>
              <MenuItem value="verso">Verso</MenuItem>
            </TextField>
          </Grid>
          <Grid item xs={6} sm={2}>
            <Typography variant="caption">Horizontale</Typography>
            <Slider size="small" value={cfg.nom.x} min={0} max={100} onChange={(_, v) => majNom("x", v)} />
          </Grid>
          <Grid item xs={6} sm={2}>
            <Typography variant="caption">Verticale</Typography>
            <Slider size="small" value={cfg.nom.y} min={0} max={100} onChange={(_, v) => majNom("y", v)} />
          </Grid>
          <Grid item xs={6} sm={2}>
            <Typography variant="caption">Taille</Typography>
            <Slider size="small" value={cfg.nom.taille} min={2} max={12} step={0.5}
              onChange={(_, v) => majNom("taille", v)} />
          </Grid>
          <Grid item xs={6} sm={2}>
            <TextField type="color" size="small" fullWidth label="Couleur" value={cfg.nom.couleur}
              onChange={(e) => majNom("couleur", e.target.value)} InputLabelProps={{ shrink: true }} />
          </Grid>
        </Grid>
      )}

      <Box mt={3}>
        <Button variant="contained" onClick={enregistrer} disabled={enreg || !urls.recto}>
          {enreg ? "Enregistrement…" : "Enregistrer le gabarit"}
        </Button>
        {!urls.recto && (
          <Alert severity="info" sx={{ mt: 2 }}>Importez au moins le recto pour activer ce mode.</Alert>
        )}
      </Box>
    </Box>
  );
}
