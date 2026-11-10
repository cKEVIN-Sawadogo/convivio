// Créer un compte.
//
// Ce qui a changé, et pourquoi
// -----------------------------
// Le panneau de gauche portait une icône de QR et une promesse. Au moment
// précis où quelqu'un décide de s'inscrire, lui MONTRER la carte qu'il va
// fabriquer vaut mieux que la lui promettre. Voir `AuthLayout`.
//
// Trois corrections qui ne se voient pas mais qui se sentent :
//
//   · `autoComplete` sur les trois champs — sans ces attributs, aucun
//     gestionnaire de mots de passe ne propose de retenir celui qu'on vient de
//     créer, et l'organisateur se retrouve dehors dans trois semaines ;
//   · la robustesse du mot de passe est un FILET qui s'étend, plus une phrase
//     qu'on lit ou pas — avec le mot à côté, parce qu'une couleur seule ne dit
//     rien à qui ne la distingue pas ;
//   · la réassurance « gratuit jusqu'à 25 invités, sans carte bancaire » est
//     posée SOUS le bouton. C'est là qu'on hésite, pas sur la page d'accueil.
import { useState } from "react";
import { useNavigate, Link as RouterLink, useSearchParams } from "react-router-dom";
import {
  Alert, Box, Button, IconButton, InputAdornment, Link, Stack, TextField, Typography,
} from "@mui/material";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import { useAuth } from "../auth/AuthContext";
import PageTransition from "../components/PageTransition";
import { useT } from "../i18n";
import AuthLayout, { boutonPlein, champ, JaugeMotDePasse } from "../components/AuthLayout";
import { PALETTES } from "../components/marque";

const IVOIRE = PALETTES.or_ivoire;

export default function Register() {
  const { t } = useT();
  const { inscription } = useAuth();
  const nav = useNavigate();
  // « À ton tour » : le cadeau voyage dans l'URL depuis la page du filleul.
  const [params] = useSearchParams();
  const don = params.get("don") || "";
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [erreur, setErreur] = useState("");
  const [charge, setCharge] = useState(false);
  const [voirMdp, setVoirMdp] = useState(false);

  const niveau = mdp.length >= 12 ? "fort" : mdp.length >= 8 ? "moyen" : mdp ? "faible" : "";
  const libelle = niveau && t({ fort: "auth.strengthStrong", moyen: "auth.strengthOk",
                                faible: "auth.strengthWeak" }[niveau]);

  const soumettre = async (e) => {
    e.preventDefault();
    setErreur("");
    if (mdp.length < 8) { setErreur(t("auth.passwordTooShort")); return; }
    setCharge(true);
    try {
      await inscription(email, mdp, nom, don);
      // « Garder ma carte » (accueil, lot 4·a) apporte les prénoms, la date et
      // l'univers essayés : on les emporte vers la création (lot 6·e) au lieu
      // de les perdre au tableau de bord vide.
      const essai = new URLSearchParams();
      for (const k of ["prenoms", "date", "fete"]) if (params.get(k)) essai.set(k, params.get(k));
      nav(essai.toString() ? `/evenements/nouveau?${essai}` : "/");
    } catch (err) { setErreur(err.message); } finally { setCharge(false); }
  };

  return (
    <PageTransition>
      <AuthLayout
        carte="or_ivoire"
        dessous={t("auth.heroRegisterTitle")}
        titre={t("auth.createAccount")}
        sous_titre={t("auth.registerSubtitle")}
      >
        {erreur && <Alert severity="error" sx={{ mb: 2.5, borderRadius: 0 }}>{erreur}</Alert>}

        <Box component="form" onSubmit={soumettre} noValidate>
          <Stack spacing={2.5}>
            <TextField label={t("auth.nameOptional")} value={nom} sx={champ}
                       onChange={(e) => setNom(e.target.value)} fullWidth
                       autoComplete="name" />
            <TextField label={t("auth.email")} type="email" value={email} sx={champ}
                       onChange={(e) => setEmail(e.target.value)} required fullWidth
                       autoComplete="email" inputMode="email" autoFocus />
            <Box>
              <TextField label={t("auth.passwordCreate")} sx={champ}
                         type={voirMdp ? "text" : "password"} value={mdp}
                         onChange={(e) => setMdp(e.target.value)} required fullWidth
                         autoComplete="new-password"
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
              <JaugeMotDePasse niveau={niveau} libelle={libelle} />
            </Box>
            <Button type="submit" size="large" disabled={charge} fullWidth sx={boutonPlein}>
              {charge ? t("auth.creating") : t("auth.createBtn")}
            </Button>
          </Stack>
        </Box>

        {/* Le doute se lève ICI, au moment de cliquer — pas sur la page
            d'accueil, où il n'était encore qu'une curiosité. */}
        <Typography sx={{ mt: 2, fontSize: 13, color: IVOIRE.douce, textAlign: "center" }}>
          {t("home.hero.free")}
        </Typography>

        <Box sx={{ mt: 4, pt: 3, borderTop: `1px solid ${IVOIRE.encre}1A` }}>
          <Typography sx={{ fontSize: 14.5, color: IVOIRE.douce }}>
            {t("auth.alreadyMember")}{" "}
            <Link component={RouterLink} to="/connexion" underline="hover"
                  sx={{ color: IVOIRE.encre, fontWeight: 700 }}>{t("auth.login")}</Link>
          </Typography>
        </Box>
      </AuthLayout>
    </PageTransition>
  );
}
