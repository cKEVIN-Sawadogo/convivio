// Choisir un nouveau mot de passe.
//
// Comme les trois autres, elle rejoint le cadre commun. Et elle gagne la même
// jauge en filet que l'inscription : les deux pages font exactement le même
// geste — créer un mot de passe — et il n'y a aucune raison qu'elles le
// présentent différemment. Une incohérence entre deux écrans jumeaux est ce
// qui fait douter du reste.
//
// Le champ de confirmation dit maintenant ce qui ne va pas SOUS lui, au lieu
// d'attendre le clic sur le bouton : on corrige une faute de frappe pendant
// qu'on la fait, pas après avoir été renvoyé en haut de la page.
import { useState } from "react";
import { useSearchParams, useNavigate, Link as RouterLink } from "react-router-dom";
import { Alert, Box, Button, Link, Stack, TextField } from "@mui/material";
import { api } from "../api/client";
import { useT } from "../i18n";
import PageTransition from "../components/PageTransition";
import AuthLayout, { boutonPlein, champ, JaugeMotDePasse } from "../components/AuthLayout";
import { PALETTES } from "../components/marque";

const IVOIRE = PALETTES.or_ivoire;

export default function ResetPassword() {
  const { t } = useT();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const token = params.get("token") || "";
  const [mdp, setMdp] = useState("");
  const [mdp2, setMdp2] = useState("");
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState(false);
  const [charge, setCharge] = useState(false);

  const niveau = mdp.length >= 12 ? "fort" : mdp.length >= 8 ? "moyen" : mdp ? "faible" : "";
  const libelle = niveau && t({ fort: "auth.strengthStrong", moyen: "auth.strengthOk",
                                faible: "auth.strengthWeak" }[niveau]);
  // On le dit pendant la frappe, pas après le clic.
  const discordance = mdp2 && mdp !== mdp2;

  const soumettre = async (e) => {
    e.preventDefault();
    setErreur("");
    if (mdp.length < 8) { setErreur(t("auth.resetTooShort")); return; }
    if (mdp !== mdp2) { setErreur(t("auth.passwordsMismatch")); return; }
    setCharge(true);
    try {
      await api.reinitialiser(token, mdp);
      setOk(true);
      setTimeout(() => nav("/connexion"), 1800);
    } catch (err) { setErreur(err.message); } finally { setCharge(false); }
  };

  return (
    <PageTransition>
      <AuthLayout
        carte="ciel_clair"
        dessous={t("auth.heroLoginText")}
        titre={t("auth.newPasswordTitle")}
      >
        {!token ? (
          <Alert severity="error" sx={{ borderRadius: 0 }}>{t("auth.resetInvalid")}</Alert>
        ) : ok ? (
          <Alert severity="success" sx={{ borderRadius: 0, py: 2,
                                          border: `1px solid ${IVOIRE.filet}` }}>
            {t("auth.resetOk")}
          </Alert>
        ) : (
          <Box component="form" onSubmit={soumettre} noValidate>
            {erreur && <Alert severity="error" sx={{ mb: 2.5, borderRadius: 0 }}>{erreur}</Alert>}
            <Stack spacing={2.5}>
              <Box>
                <TextField label={t("auth.newPasswordLabel")} type="password" value={mdp}
                           onChange={(e) => setMdp(e.target.value)} required fullWidth
                           sx={champ} autoComplete="new-password" autoFocus />
                <JaugeMotDePasse niveau={niveau} libelle={libelle} />
              </Box>
              <TextField label={t("auth.confirmPassword")} type="password" value={mdp2}
                         onChange={(e) => setMdp2(e.target.value)} required fullWidth
                         sx={champ} autoComplete="new-password"
                         error={!!discordance}
                         helperText={discordance ? t("auth.passwordsMismatch") : " "} />
              <Button type="submit" size="large" disabled={charge} fullWidth sx={boutonPlein}>
                {charge ? t("auth.updating") : t("auth.setPassword")}
              </Button>
            </Stack>
          </Box>
        )}

        <Box sx={{ mt: 4, pt: 3, borderTop: `1px solid ${IVOIRE.encre}1A` }}>
          <Link component={RouterLink} to="/connexion" underline="hover"
                sx={{ fontSize: 14.5, color: IVOIRE.encre, fontWeight: 700 }}>
            {t("auth.backToLogin")}
          </Link>
        </Box>
      </AuthLayout>
    </PageTransition>
  );
}
