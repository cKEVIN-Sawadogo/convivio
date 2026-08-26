// Se connecter.
//
// Même cadre que l'inscription, une carte différente — « Nuit et or » plutôt
// qu'« Or sur ivoire ». Ce n'est pas une coquetterie : quelqu'un qui se
// connecte revient. Voir une autre carte que celle de son inscription lui
// rappelle, sans un mot, que le catalogue en contient soixante-quatre.
//
// La correction invisible qui compte le plus ici : `autoComplete
// ="current-password"`. Sans lui, les gestionnaires de mots de passe ne
// remplissent pas — et un organisateur qui n'arrive pas à se connecter la
// veille de sa fête n'écrit pas au support, il s'en va.
import { useState } from "react";
import { useNavigate, Link as RouterLink } from "react-router-dom";
import {
  Alert, Box, Button, IconButton, InputAdornment, Link, Stack, TextField, Typography,
} from "@mui/material";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import { useAuth } from "../auth/AuthContext";
import PageTransition from "../components/PageTransition";
import { useT } from "../i18n";
import AuthLayout, { boutonPlein, champ } from "../components/AuthLayout";
import { PALETTES } from "../components/marque";

const IVOIRE = PALETTES.or_ivoire;

export default function Login() {
  const { t } = useT();
  const { connexion } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [erreur, setErreur] = useState("");
  const [charge, setCharge] = useState(false);
  const [voirMdp, setVoirMdp] = useState(false);

  const soumettre = async (e) => {
    e.preventDefault();
    setErreur(""); setCharge(true);
    try {
      await connexion(email, mdp);
      nav("/");
    } catch (err) {
      // Message plus humain pour le cas le plus fréquent.
      const m = /401|invalide|incorrect|identifiant/i.test(err.message || "")
        ? t("auth.badCredentials")
        : err.message;
      setErreur(m);
    } finally { setCharge(false); }
  };

  return (
    <PageTransition>
      <AuthLayout
        carte="nuit_or"
        dessous={t("auth.heroLoginTitle")}
        titre={t("auth.welcomeBack")}
        sous_titre={t("auth.loginSubtitle")}
      >
        {erreur && <Alert severity="error" sx={{ mb: 2.5, borderRadius: 0 }}>{erreur}</Alert>}

        <Box component="form" onSubmit={soumettre} noValidate>
          <Stack spacing={2.5}>
            <TextField label={t("auth.email")} type="email" value={email} sx={champ}
                       onChange={(e) => setEmail(e.target.value)} required fullWidth
                       autoComplete="email" inputMode="email" autoFocus />
            <TextField label={t("auth.password")} sx={champ}
                       type={voirMdp ? "text" : "password"} value={mdp}
                       onChange={(e) => setMdp(e.target.value)} required fullWidth
                       autoComplete="current-password"
                       InputProps={{
                         endAdornment: (
                           <InputAdornment position="end">
                             <IconButton onClick={() => setVoirMdp((v) => !v)} edge="end"
                               aria-label={voirMdp ? t("auth.hidePassword") : t("auth.showPassword")}>
                               {voirMdp ? <VisibilityOffIcon /> : <VisibilityIcon />}
                             </IconButton>
                           </InputAdornment>
                         ),
                       }} />
            <Button type="submit" size="large" disabled={charge} fullWidth sx={boutonPlein}>
              {charge ? t("auth.loggingIn") : t("auth.login")}
            </Button>
          </Stack>
        </Box>

        <Stack direction="row" justifyContent="space-between" alignItems="center"
               sx={{ mt: 4, pt: 3, borderTop: `1px solid ${IVOIRE.encre}1A` }}
               flexWrap="wrap" useFlexGap>
          <Typography sx={{ fontSize: 14.5, color: IVOIRE.douce }}>
            {t("auth.noAccount")}{" "}
            <Link component={RouterLink} to="/inscription" underline="hover"
                  sx={{ color: IVOIRE.encre, fontWeight: 700 }}>{t("auth.createAccount")}</Link>
          </Typography>
          <Link component={RouterLink} to="/mot-de-passe-oublie" underline="hover"
                sx={{ fontSize: 14, color: IVOIRE.douce }}>{t("auth.forgot")}</Link>
        </Stack>
      </AuthLayout>
    </PageTransition>
  );
}
