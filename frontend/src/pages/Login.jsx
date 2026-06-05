import { useState } from "react";
import { useNavigate, Link as RouterLink } from "react-router-dom";
import {
  Box, TextField, Button, Typography, Alert, Link, Stack, Avatar,
  InputAdornment, IconButton,
} from "@mui/material";
import QrCode2Icon from "@mui/icons-material/QrCode2";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import { useAuth } from "../auth/AuthContext";
import PageTransition from "../components/PageTransition";

export default function Login() {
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
        ? "Email ou mot de passe incorrect."
        : err.message;
      setErreur(m);
    } finally { setCharge(false); }
  };

  return (
    <PageTransition>
      <Box sx={{ minHeight: "100vh", display: "flex" }}>
        <Box sx={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center",
          p: 3, bgcolor: "background.default" }}>
          <Box sx={{ width: 380, maxWidth: "90vw" }}>
            <Stack direction="row" spacing={1.2} alignItems="center" mb={4}>
              <Avatar sx={{ bgcolor: "primary.main", width: 36, height: 36 }}>
                <QrCode2Icon fontSize="small" />
              </Avatar>
              <Typography variant="h6" fontWeight={700}>Convivio</Typography>
            </Stack>
            <Typography variant="h4" gutterBottom>Bon retour</Typography>
            <Typography variant="body2" color="text.secondary" mb={3}>
              Connectez-vous à votre espace organisateur.
            </Typography>
            {erreur && <Alert severity="error" sx={{ mb: 2 }}>{erreur}</Alert>}
            <form onSubmit={soumettre}>
              <Stack spacing={2}>
                <TextField label="Email" type="email" value={email}
                  onChange={(e) => setEmail(e.target.value)} required fullWidth />
                <TextField label="Mot de passe" type={voirMdp ? "text" : "password"} value={mdp}
                  onChange={(e) => setMdp(e.target.value)} required fullWidth
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton onClick={() => setVoirMdp((v) => !v)} edge="end"
                          aria-label={voirMdp ? "Masquer le mot de passe" : "Afficher le mot de passe"}>
                          {voirMdp ? <VisibilityOffIcon /> : <VisibilityIcon />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }} />
                <Button type="submit" variant="contained" size="large" disabled={charge}>
                  {charge ? "Connexion…" : "Se connecter"}
                </Button>
              </Stack>
            </form>
            <Typography variant="body2" mt={2}>
              <Link component={RouterLink} to="/mot-de-passe-oublie">Mot de passe oublié ?</Link>
            </Typography>
            <Typography variant="body2" mt={1}>
              Pas encore de compte ?{" "}
              <Link component={RouterLink} to="/inscription">Créer un compte</Link>
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 3 }}>
              <Link component={RouterLink} to="/confidentialite">Confidentialité</Link>
              {" · "}
              <Link component={RouterLink} to="/conditions">Conditions</Link>
            </Typography>
          </Box>
        </Box>

        <Box sx={{ flex: 1, display: { xs: "none", md: "flex" }, flexDirection: "column",
          alignItems: "center", justifyContent: "center", p: 6, textAlign: "center",
          bgcolor: "#0F172A", color: "#fff" }}>
          <QrCode2Icon sx={{ fontSize: 56, opacity: 0.9, mb: 2, color: "secondary.main" }} />
          <Typography variant="h4" sx={{ color: "#fff", mb: 1 }}>
            Des invitations infalsifiables
          </Typography>
          <Typography variant="body1" sx={{ opacity: 0.85, maxWidth: 380 }}>
            Mariages, anniversaires, galas, conférences — du faire-part au pointage des arrivées, tout en un.
          </Typography>
        </Box>
      </Box>
    </PageTransition>
  );
}
