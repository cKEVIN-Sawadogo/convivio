import { useEffect, useState, useCallback, useRef } from "react";
import {
  Box, Typography, Grid, Card, CardActionArea, Stack, Button,
  TextField, Alert, CircularProgress, Chip, Slider, Divider,
  ToggleButton, ToggleButtonGroup,
} from "@mui/material";
import ViewQuiltIcon from "@mui/icons-material/ViewQuilt";
import PaletteIcon from "@mui/icons-material/Palette";
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera";
import TextFieldsIcon from "@mui/icons-material/TextFields";
import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import { api, listerThemes, paletteAuto, fetchImageObjectURL } from "../api/client";
import { useToast } from "./Toast";

const ETAPES = [
  { key: "modele", label: "Modèle", icon: <ViewQuiltIcon /> },
  { key: "couleurs", label: "Couleurs", icon: <PaletteIcon /> },
  { key: "photo", label: "Photo", icon: <PhotoCameraIcon /> },
  { key: "textes", label: "Textes", icon: <TextFieldsIcon /> },
];

// Palettes harmonieuses prêtes à l'emploi (accent + fond).
const PALETTES = [
  { nom: "Or & nuit", c1: "#C9A96E", c2: "#23190F" },
  { nom: "Émeraude", c1: "#D4AF37", c2: "#0B3D2E" },
  { nom: "Bordeaux", c1: "#E8C9A0", c2: "#4A0E1E" },
  { nom: "Océan", c1: "#9CC3D5", c2: "#0F2A43" },
  { nom: "Rose poudré", c1: "#9C6B5C", c2: "#F3E3DC" },
  { nom: "Minuit & argent", c1: "#C0C7D1", c2: "#10131A" },
];

// Luminance relative (WCAG) pour estimer le contraste accent / fond.
function _lum(hex) {
  const v = (hex || "").replace("#", "");
  if (v.length !== 6) return 0;
  const c = [0, 2, 4].map((i) => {
    let x = parseInt(v.slice(i, i + 2), 16) / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratioContraste(a, b) {
  const la = _lum(a), lb = _lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export default function DesignPanel({ id, ev, onChange, onNext }) {
  const toast = useToast();
  const [etape, setEtape] = useState("modele");
  const [themes, setThemes] = useState([]);
  const [themeId, setThemeId] = useState(ev?.theme_id || "classique");
  const [police, setPolice] = useState(ev?.police || "serif");
  const [c1, setC1] = useState(ev?.couleur_primaire || "#C9A96E");
  const [c2, setC2] = useState(ev?.couleur_secondaire || "#23190F");
  const [off, setOff] = useState(Number(ev?.photo_offset) || 0);
  const [zoom, setZoom] = useState(Number(ev?.photo_zoom) || 1);
  const [intro, setIntro] = useState(ev?.texte_intro || "");
  const [familles, setFamilles] = useState(ev?.texte_familles || "");
  const [verso, setVerso] = useState(ev?.message_verso || "");
  const [apercu, setApercu] = useState(null);
  const [chargeApercu, setChargeApercu] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const debounce = useRef(null);

  useEffect(() => { listerThemes().then(setThemes).catch(() => {}); }, []);

  const rafraichirApercu = useCallback(async () => {
    setChargeApercu(true); setErr("");
    try {
      const p = new URLSearchParams({
        theme: themeId, police, c1, c2, off, zoom,
        intro, familles, verso,
      });
      const url = await fetchImageObjectURL(`/api/evenements/${id}/apercu-design?${p.toString()}`);
      setApercu((prev) => { if (prev) URL.revokeObjectURL(prev); return url; });
    } catch (e) { setErr(e.message); }
    finally { setChargeApercu(false); }
  }, [id, themeId, police, c1, c2, off, zoom, intro, familles, verso]);

  // Aperçu live : recalcule 600 ms après le dernier changement.
  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(rafraichirApercu, 600);
    return () => clearTimeout(debounce.current);
  }, [rafraichirApercu]);

  const palette = async () => {
    setErr(""); setMsg("");
    try {
      const pal = await paletteAuto(id);
      setC1(pal.primaire); setC2(pal.secondaire);
      toast("Couleurs suggérées depuis la photo");
    } catch (e) { setErr(e.message); }
  };

  const enregistrer = async () => {
    setErr(""); setMsg("");
    try {
      await api.modifierEvenement(id, {
        theme_id: themeId, police, couleur_primaire: c1, couleur_secondaire: c2,
        photo_offset: off, photo_zoom: zoom,
        texte_intro: intro, texte_familles: familles, message_verso: verso,
      });
      toast("Design enregistré ✨");
      onChange && onChange();
    } catch (e) { setErr(e.message); }
  };

  return (
    <Box>
      {msg && <Alert severity="success" sx={{ mb: 2 }}>{msg}</Alert>}
      {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}

      <Grid container spacing={2}>
        {/* Éditeur : rail d'étapes + contenu */}
        <Grid item xs={12} md={7}>
          <Box sx={{ display: "flex", gap: 2 }}>
            <Stack spacing={1} sx={{ flexShrink: 0 }}>
              {ETAPES.map((e) => {
                const actif = etape === e.key;
                return (
                  <Box key={e.key} onClick={() => setEtape(e.key)}
                    role="tab" tabIndex={0} aria-selected={actif}
                    onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && setEtape(e.key)}
                    sx={{
                      cursor: "pointer", textAlign: "center", px: 1.5, py: 1.2,
                      borderRadius: 2, minWidth: 72,
                      bgcolor: actif ? "rgba(37,99,235,0.10)" : "transparent",
                      color: actif ? "secondary.dark" : "text.secondary",
                      transition: "background-color .2s",
                      "&:hover": { bgcolor: "rgba(37,99,235,0.06)" },
                    }}>
                    {e.icon}
                    <Typography variant="caption" display="block" fontWeight={actif ? 700 : 500}>
                      {e.label}
                    </Typography>
                  </Box>
                );
              })}
            </Stack>

            <Box sx={{ flex: 1, minWidth: 0 }}>
              {etape === "modele" && (
                <Grid container spacing={1}>
                  {themes.map((t) => (
                    <Grid item xs={6} key={t.id}>
                      <Card variant="outlined"
                        sx={{ borderColor: themeId === t.id ? "primary.main" : undefined,
                              borderWidth: themeId === t.id ? 2 : 1 }}>
                        <CardActionArea onClick={() => setThemeId(t.id)}>
                          <Box sx={{ height: 44, bgcolor: t.fond, borderBottom: `4px solid ${t.primaire}` }} />
                          <Box sx={{ p: 1 }}>
                            <Typography variant="body2" fontWeight={700}>{t.nom}</Typography>
                            <Typography variant="caption" color="text.secondary">{t.description}</Typography>
                          </Box>
                        </CardActionArea>
                      </Card>
                    </Grid>
                  ))}
                  <Grid item xs={12}>
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1, mb: 0.5 }}>
                      Police d'écriture
                    </Typography>
                    <ToggleButtonGroup exclusive size="small" value={police}
                      onChange={(_, v) => v && setPolice(v)}>
                      <ToggleButton value="serif" sx={{ textTransform: "none", fontFamily: "Georgia, 'Times New Roman', serif" }}>
                        Serif élégant
                      </ToggleButton>
                      <ToggleButton value="sans" sx={{ textTransform: "none", fontFamily: "Arial, Helvetica, sans-serif" }}>
                        Sans moderne
                      </ToggleButton>
                    </ToggleButtonGroup>
                  </Grid>
                </Grid>
              )}

              {etape === "couleurs" && (
                <Stack spacing={2}>
                  <Stack direction="row" spacing={2} alignItems="center">
                    <TextField type="color" label="Accent" value={c1}
                      onChange={(e) => setC1(e.target.value)} sx={{ width: 110 }} InputLabelProps={{ shrink: true }} />
                    <TextField type="color" label="Fond" value={c2}
                      onChange={(e) => setC2(e.target.value)} sx={{ width: 110 }} InputLabelProps={{ shrink: true }} />
                  </Stack>

                  <Box>
                    <Typography variant="caption" color="text.secondary">Palettes suggérées</Typography>
                    <Stack direction="row" spacing={1} mt={0.5} flexWrap="wrap" useFlexGap>
                      {PALETTES.map((p) => (
                        <Box key={p.nom} role="button" tabIndex={0}
                          onClick={() => { setC1(p.c1); setC2(p.c2); }}
                          onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && (setC1(p.c1), setC2(p.c2))}
                          title={p.nom}
                          sx={{ cursor: "pointer", borderRadius: 2, overflow: "hidden",
                            border: "2px solid", borderColor:
                              c1 === p.c1 && c2 === p.c2 ? "primary.main" : "divider",
                            width: 54, height: 30, display: "flex" }}>
                          <Box sx={{ flex: 1, bgcolor: p.c2 }} />
                          <Box sx={{ width: 16, bgcolor: p.c1 }} />
                        </Box>
                      ))}
                    </Stack>
                  </Box>

                  {ratioContraste(c1, c2) < 2.5 && (
                    <Alert severity="warning" sx={{ py: 0 }}>
                      Contraste faible entre l'accent et le fond : le texte risque d'être peu lisible.
                    </Alert>
                  )}

                  <Button variant="outlined" startIcon={<AutoFixHighIcon />} onClick={palette}
                    sx={{ alignSelf: "flex-start" }}>
                    Couleurs depuis la photo
                  </Button>
                </Stack>
              )}

              {etape === "photo" && (
                <Box sx={{ maxWidth: 380 }}>
                  <Typography variant="body2" color="text.secondary" gutterBottom>
                    Ajustez le cadrage si les visages sont mal positionnés.
                  </Typography>
                  <Typography variant="caption" color="text.secondary">Position verticale</Typography>
                  <Slider value={off} min={0} max={100} size="small" color="secondary"
                    onChange={(_, v) => setOff(v)} />
                  <Typography variant="caption" color="text.secondary">Zoom</Typography>
                  <Slider value={zoom} min={1} max={2.5} step={0.05} size="small" color="secondary"
                    onChange={(_, v) => setZoom(v)} />
                </Box>
              )}

              {etape === "textes" && (
                <Stack spacing={2}>
                  <TextField label="Ligne des familles" placeholder="Familles Sawadogo & Toguyeni"
                    value={familles} onChange={(e) => setFamilles(e.target.value)} fullWidth />
                  <TextField label="Phrase d'invitation" placeholder="Vous êtes convié au mariage de"
                    value={intro} onChange={(e) => setIntro(e.target.value)} fullWidth />
                  <TextField label="Message au verso" multiline minRows={2}
                    placeholder="Votre présence est le plus beau des cadeaux…"
                    value={verso} onChange={(e) => setVerso(e.target.value)} fullWidth />
                </Stack>
              )}
            </Box>
          </Box>

          <Divider sx={{ my: 2 }} />
          <Stack direction="row" spacing={2}>
            <Button variant="contained" onClick={enregistrer}>Enregistrer le design</Button>
            {onNext && <Button variant="text" onClick={onNext}>Continuer →</Button>}
          </Stack>
        </Grid>

        {/* Aperçu collant */}
        <Grid item xs={12} md={5}>
          <Box sx={{ position: { md: "sticky" }, top: 16 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
              <Typography variant="subtitle2">Aperçu en direct</Typography>
              <Chip size="small" label="exemple" />
            </Stack>
            <Box sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, p: 1,
              minHeight: 240, bgcolor: "#F8FAFC",
              display: "flex", alignItems: "center", justifyContent: "center" }}>
              {chargeApercu && !apercu ? <CircularProgress /> :
                apercu ? <Box component="img" src={apercu} alt="Aperçu"
                  sx={{ width: "100%", borderRadius: 1, opacity: chargeApercu ? 0.6 : 1, transition: "opacity .2s" }} /> :
                <Typography variant="caption" color="text.secondary">Préparation…</Typography>}
            </Box>
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
}
