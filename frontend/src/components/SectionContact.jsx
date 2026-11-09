// PARLONS-EN — le formulaire de contact de la page d'accueil.
//
// Il remplace le bloc « qui construit ça ». La différence est de nature :
// l'un racontait, celui-ci ouvre une conversation. Sur une page qui vise aussi
// les agences — le revenu récurrent du plan d'affaires —, un formulaire de
// prise de contact vaut mieux qu'une biographie.
//
// Ce que ce formulaire NE fait PAS
// ---------------------------------
// Il n'enregistre rien. Le message part par courriel et disparaît : pas de
// table qui se remplit de pourriel, pas de stock de données personnelles à
// déclarer, à protéger et à purger. On le dit au visiteur sous le bouton,
// parce qu'on ne peut pas vendre l'effacement automatique et rester vague sur
// ce qu'on fait de son adresse.
//
// L'anti-pourriel est un PIÈGE, pas une énigme : un champ caché que les
// humains ne voient jamais. Aucun captcha — ils sont pénibles pour tout le
// monde et infranchissables pour qui utilise un lecteur d'écran.
import { useState } from "react";
import {
  Alert, Box, Button, CircularProgress, Container, Grid, MenuItem, Stack,
  TextField, Typography,
} from "@mui/material";
import SendIcon from "@mui/icons-material/Send";
import { envoyerContact } from "../api/client";
import { PALETTES, TitreSection, boutonFilet } from "./marque";

// « Or sur ivoire » — la palette de la papeterie de mariage, celle qu'on
// reconnaît sans la nommer. La section qui invite à parler est la plus chaude
// de la page : c'est un choix, pas un hasard.
const PAL_DEFAUT = PALETTES.or_ivoire;

// `palette` : l'accueil de nuit (ADR-006, lot 4) la passe en couleurs de nuit ;
// sans elle, la section garde son papier ivoire d'origine.
export default function SectionContact({ t, palette }) {
  const PAL = palette || PAL_DEFAUT;
  const [f, setF] = useState({ nom: "", email: "", motif: "question", sujet: "", message: "", site: "" });
  const [envoi, setEnvoi] = useState(false);
  const [fait, setFait] = useState(false);
  const [err, setErr] = useState("");

  const maj = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const soumettre = async (e) => {
    e.preventDefault();
    setErr(""); setEnvoi(true);
    try {
      await envoyerContact(f);
      setFait(true);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setEnvoi(false);
    }
  };

  const MOTIFS = [
    { v: "question", l: t("home.contact.m.question") },
    { v: "demo", l: t("home.contact.m.demo") },
    { v: "agence", l: t("home.contact.m.agence") },
    { v: "autre", l: t("home.contact.m.autre") },
  ];

  return (
    <Box id="contact" sx={{ bgcolor: PAL.fond, py: { xs: 8, md: 12 } }}>
      <Container maxWidth="md">
        <Box sx={{ mb: 5 }}>
          <TitreSection palette={PAL}>{t("home.contact.h2")}</TitreSection>
          <Typography sx={{ mt: 3, color: PAL.douce, fontSize: 17, maxWidth: 560, lineHeight: 1.65 }}>
            {t("home.contact.p")}
          </Typography>
        </Box>

        {fait ? (
          <Alert severity="success" sx={{ borderRadius: 0, py: 2.5, border: `1px solid ${PAL.filet}` }}>
            <Typography fontWeight={800} sx={{ mb: .5 }}>{t("home.contact.okTitre")}</Typography>
            <Typography variant="body2">{t("home.contact.okTexte")}</Typography>
          </Alert>
        ) : (
          <Box component="form" onSubmit={soumettre}
               sx={{ pt: 4, borderTop: `2px solid ${PAL.filet}` }}>
            {err && <Alert severity="warning" sx={{ mb: 2.5 }} onClose={() => setErr("")}>{err}</Alert>}

            <Grid container spacing={2.5}>
              <Grid item xs={12} sm={6}>
                <TextField label={t("home.contact.nom")} value={f.nom} onChange={maj("nom")}
                           fullWidth required inputProps={{ maxLength: 120 }} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label={t("home.contact.email")} type="email" value={f.email}
                           onChange={maj("email")} fullWidth required
                           inputProps={{ maxLength: 200 }} />
              </Grid>
              <Grid item xs={12} sm={5}>
                <TextField select label={t("home.contact.motif")} value={f.motif}
                           onChange={maj("motif")} fullWidth>
                  {MOTIFS.map((m) => <MenuItem key={m.v} value={m.v}>{m.l}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={7}>
                <TextField label={t("home.contact.sujet")} value={f.sujet} onChange={maj("sujet")}
                           fullWidth inputProps={{ maxLength: 160 }} />
              </Grid>
              <Grid item xs={12}>
                <TextField label={t("home.contact.message")} value={f.message}
                           onChange={maj("message")} fullWidth required multiline minRows={5}
                           inputProps={{ maxLength: 4000 }}
                           helperText={t("home.contact.messageAide")} />
              </Grid>
            </Grid>

            {/* LE PIÈGE. Invisible à l'œil ET au lecteur d'écran (aria-hidden
                + tabIndex -1), donc jamais rempli par un humain. Les robots,
                eux, remplissent tout ce qu'ils trouvent. `display:none` est
                évité : certains robots l'ignorent justement. */}
            <Box aria-hidden="true" sx={{
              position: "absolute", width: 1, height: 1, overflow: "hidden",
              clip: "rect(0 0 0 0)", whiteSpace: "nowrap",
            }}>
              <label htmlFor="site-web-conv">Ne pas remplir</label>
              <input id="site-web-conv" name="site" type="text" tabIndex={-1}
                     autoComplete="off" value={f.site} onChange={maj("site")} />
            </Box>

            <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems="center"
                   justifyContent="space-between" sx={{ mt: 3.5 }}>
              <Typography variant="caption" sx={{ maxWidth: 420, color: PAL.douce }}>
                {t("home.contact.rgpd")}
              </Typography>
              <Button type="submit" size="large" disabled={envoi}
                      endIcon={envoi ? <CircularProgress size={16} color="inherit" /> : <SendIcon />}
                      sx={{ ...boutonFilet(PAL), flexShrink: 0 }}>
                {envoi ? t("home.contact.envoiEnCours") : t("home.contact.envoyer")}
              </Button>
            </Stack>
          </Box>
        )}
      </Container>
    </Box>
  );
}
