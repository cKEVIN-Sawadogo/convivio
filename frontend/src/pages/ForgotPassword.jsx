// Mot de passe oublié.
//
// Cette page était une carte grise flottant au milieu du vide — la seule du
// parcours à ne ressembler à rien d'autre. Elle rejoint le cadre commun.
//
// LE MOMENT COMPTE PLUS QU'IL N'Y PARAÎT. On arrive ici parce qu'on est
// bloqué, souvent pressé, parfois la veille de sa fête. Deux égards :
//
//   · la réponse est TOUJOURS la même, qu'un compte existe ou non. C'est ce
//     que fait déjà le serveur (`api.motDePasseOublie` avale l'erreur), et
//     l'écran ne doit pas trahir ce que la route protège : dire « ce compte
//     n'existe pas » offre à n'importe qui la liste de vos clients ;
//   · une fois le lien parti, on dit quoi faire ensuite — regarder les
//     indésirables — parce que c'est là que la moitié des gens s'arrêtent.
import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Alert, Box, Button, Link, Stack, TextField } from "@mui/material";
import { api } from "../api/client";
import { useT } from "../i18n";
import PageTransition from "../components/PageTransition";
import AuthLayout, { boutonPlein, champ } from "../components/AuthLayout";
import { PALETTES } from "../components/marque";

const IVOIRE = PALETTES.or_ivoire;

export default function ForgotPassword() {
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [envoye, setEnvoye] = useState(false);
  const [charge, setCharge] = useState(false);

  const soumettre = async (e) => {
    e.preventDefault();
    setCharge(true);
    // On n'expose RIEN : la réponse est la même qu'un compte existe ou non.
    try { await api.motDePasseOublie(email); } catch { /* volontairement muet */ }
    setEnvoye(true); setCharge(false);
  };

  return (
    <PageTransition>
      <AuthLayout
        carte="feuille_tendre"
        dessous={t("auth.heroLoginText")}
        titre={t("auth.forgotTitle")}
        sous_titre={envoye ? "" : t("auth.forgotPrompt")}
      >
        {envoye ? (
          <Alert severity="success" sx={{ borderRadius: 0, py: 2,
                                          border: `1px solid ${IVOIRE.filet}` }}>
            {t("auth.forgotSent")}
          </Alert>
        ) : (
          <Box component="form" onSubmit={soumettre} noValidate>
            <Stack spacing={2.5}>
              <TextField label={t("auth.email")} type="email" value={email} sx={champ}
                         onChange={(e) => setEmail(e.target.value)} required fullWidth
                         autoComplete="email" inputMode="email" autoFocus />
              <Button type="submit" size="large" disabled={charge} fullWidth sx={boutonPlein}>
                {charge ? t("auth.sending") : t("auth.sendLink")}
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
