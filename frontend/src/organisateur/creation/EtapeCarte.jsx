// ÉTAPE 2 — LA CARTE (ADR-006, lot 6·e ; maquette « Création · 2 La carte »).
//
// Les textes, les couleurs, la photo, les moments et les lieux, la langue
// de la carte — et, à côté, « ce que voit l'invité » : la VRAIE page invité
// de cette fête (/e/:id), dans un cadre de téléphone, rechargée après chaque
// enregistrement. Pas une imitation : ce qu'on voit est ce qui partira.
//
// Tout s'enregistre au fil de l'eau (l'en-tête dit « Enregistré »). La
// composition fine de la carte imprimée reste au studio, à un clic.
import { useEffect, useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, Button, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { useT } from "../../i18n";
import { JOUR, POLICE_TITRES } from "../../identite";
import PhotoUpload from "../../components/PhotoUpload";
import LieuPicker from "../../components/LieuPicker";

const CARTE = { bgcolor: JOUR.papier, border: "1px solid rgba(28,20,36,0.1)", borderRadius: "22px",
  p: { xs: 2.25, md: 3 }, display: "flex", flexDirection: "column", gap: 2 };
const LANGUES = ["fr", "en", "es", "pt", "ar", "zh"];
const CHAMPS = ["nom_marie", "nom_mariee", "titre", "sous_titre", "texte_intro", "date_limite_reponse",
  "couleur_primaire", "couleur_secondaire", "date_ceremonie", "heure_ceremonie", "lieu_ceremonie",
  "heure_reception", "lieu_reception", "langue"];

export default function EtapeCarte({ ev, onEnregistrer }) {
  const { t } = useT();
  const [f, setF] = useState(() => Object.fromEntries(CHAMPS.map((k) => [k, ev[k] ?? ""])));
  const [version, setVersion] = useState(0);
  const enAttente = useRef({});
  const minuterie = useRef(null);
  const estMariage = (ev.type || "mariage") === "mariage";

  // Enregistrement au fil de l'eau : on regroupe les frappes (700 ms) et on
  // n'envoie que ce qui a changé. Le cadre du téléphone se recharge ensuite.
  const vider = async () => {
    const champs = enAttente.current;
    enAttente.current = {};
    if (Object.keys(champs).length && (await onEnregistrer(champs))) setVersion((v) => v + 1);
  };
  useEffect(() => () => { clearTimeout(minuterie.current); vider(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const changer = (k, v) => {
    setF((x) => ({ ...x, [k]: v }));
    enAttente.current[k] = v;
    clearTimeout(minuterie.current);
    minuterie.current = setTimeout(vider, 700);
  };
  const champ = (k, label, props = {}) => (
    <TextField label={label} value={f[k] || ""} onChange={(e) => changer(k, e.target.value)} fullWidth {...props} />
  );

  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 3, alignItems: "flex-start" }}>
      <Stack spacing={2.5} sx={{ flex: "999 1 420px", minWidth: 0 }}>
        <Box component="section" aria-labelledby="t-textes" sx={CARTE}>
          <Typography id="t-textes" component="h2" sx={{ fontFamily: POLICE_TITRES, fontSize: 26 }}>{t("crea.carte.textes")}</Typography>
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
            {estMariage ? (
              <>{champ("nom_marie", t("crea.fete.prenom1"))}{champ("nom_mariee", t("crea.fete.prenom2"))}</>
            ) : (
              <>{champ("titre", t("create.titleLabel"))}{champ("sous_titre", t("create.subtitleOptional"))}</>
            )}
          </Box>
          {champ("texte_intro", t("crea.carte.phrase"), { multiline: true, minRows: 2, helperText: t("crea.carte.phraseAide") })}
          {champ("date_limite_reponse", t("msg.dateLimite"), { type: "date", InputLabelProps: { shrink: true },
            helperText: t("crea.carte.dateLimiteAide") })}
        </Box>

        <Box component="section" aria-labelledby="t-couleurs" sx={CARTE}>
          <Typography id="t-couleurs" component="h2" sx={{ fontFamily: POLICE_TITRES, fontSize: 26 }}>{t("crea.carte.couleurs")}</Typography>
          <Stack direction="row" gap={2} flexWrap="wrap">
            {[["couleur_primaire", t("ed.colorPrimary")], ["couleur_secondaire", t("ed.colorSecondary")]].map(([k, l]) => (
              <TextField key={k} type="color" label={l} value={f[k] || "#8a6416"} sx={{ width: 160 }}
                InputLabelProps={{ shrink: true }} onChange={(e) => changer(k, e.target.value)} />
            ))}
          </Stack>
          <Typography sx={{ fontSize: 13, color: JOUR.encre_douce }}>{t("ed.pageColorsHint")}</Typography>
        </Box>

        <Box component="section" aria-labelledby="t-photo" sx={CARTE}>
          <Typography id="t-photo" component="h2" sx={{ fontFamily: POLICE_TITRES, fontSize: 26 }}>{t("crea.carte.photo")}</Typography>
          <PhotoUpload eventId={ev.id} />
        </Box>

        <Box component="section" aria-labelledby="t-lieux" sx={CARTE}>
          <Typography id="t-lieux" component="h2" sx={{ fontFamily: POLICE_TITRES, fontSize: 26 }}>{t("crea.carte.moments")}</Typography>
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 190px" } }}>
            {champ("date_ceremonie", t("create.date"), { type: "date", InputLabelProps: { shrink: true } })}
            <span />
            <LieuPicker label={t("create.venueMain")} value={f.lieu_ceremonie || ""} onChange={(v) => changer("lieu_ceremonie", v)} />
            {champ("heure_ceremonie", t("crea.fete.heureCeremonie"), { type: "time", InputLabelProps: { shrink: true } })}
            <LieuPicker label={t("crea.fete.lieuReception")} value={f.lieu_reception || ""} onChange={(v) => changer("lieu_reception", v)} />
            {champ("heure_reception", t("crea.fete.heureReception"), { type: "time", InputLabelProps: { shrink: true } })}
          </Box>
        </Box>

        <Box component="section" aria-labelledby="t-langue" sx={CARTE}>
          <Typography id="t-langue" component="h2" sx={{ fontFamily: POLICE_TITRES, fontSize: 26 }}>{t("crea.carte.langue")}</Typography>
          <TextField select value={f.langue || "fr"} sx={{ maxWidth: 260 }} onChange={(e) => changer("langue", e.target.value)}
            helperText={t("crea.carte.langueAide")} inputProps={{ "aria-label": t("crea.carte.langue") }}>
            {LANGUES.map((lg) => <MenuItem key={lg} value={lg}>{t(`crea.langue.${lg}`)}</MenuItem>)}
          </TextField>
        </Box>

        <Box sx={{ ...CARTE, flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
          <Typography sx={{ color: JOUR.encre_douce, flex: "1 1 260px" }}>{t("crea.carte.studio")}</Typography>
          <Button component={RouterLink} to={`/evenements/${ev.id}/studio`} variant="outlined" sx={{ borderRadius: 999 }}>
            {t("crea.carte.ouvrirStudio")}
          </Button>
        </Box>
      </Stack>

      <Stack spacing={1.25} alignItems="center" sx={{ flex: "1 1 300px", position: { md: "sticky" }, top: 24 }}>
        <Typography sx={{ fontSize: 13, color: JOUR.encre_douce }}>{t("crea.carte.apercu")}</Typography>
        <Box sx={{ width: 300, maxWidth: "100%", borderRadius: "38px", bgcolor: JOUR.encre, p: 1.25,
          boxShadow: "0 24px 50px rgba(28,20,36,0.2)" }}>
          <Box sx={{ borderRadius: "28px", overflow: "hidden", height: 560, bgcolor: JOUR.fond, position: "relative" }}>
            {/* 390 px de large réduits au cadre : la page est vue comme sur un téléphone. */}
            <Box component="iframe" key={version} title={t("crea.carte.apercu")} src={`/e/${ev.id}`}
              sx={{ border: 0, width: 390, height: 560 / 0.705, transform: "scale(0.705)", transformOrigin: "0 0" }} />
          </Box>
        </Box>
        <Typography sx={{ fontSize: 13, color: JOUR.encre_douce, maxWidth: 300, textAlign: "center" }}>
          {t("crea.carte.apercuAide")}
        </Typography>
      </Stack>
    </Box>
  );
}
