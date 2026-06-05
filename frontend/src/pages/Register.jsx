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

export default function Register() {
  const { inscription } = useAuth();
  const nav = useNavigate();
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [erreur, setErreur] = useState("");
  const [charge, setCharge] = useState(false);
  const [voirMdp, setVoirMdp] = useState(false);
  const force = mdp.length >= 12 ? "Fort" : mdp.length >= 8 ? "Correct" : mdp ? "Faible" : "";

  const soumettre = async (e) => {
    e.preventDefault();
    setErreur("");
    if (mdp.length < 8) { setErreur("Le mot de passe doit contenir au moins 8 caractères."); return; }
    setCharge(true);
    try {
      await inscription(email, mdp, nom);
      nav("/");
    } catch (err) { setErreur(err.message); } finally { setCharge(false); }
  };

  return (
    <PageTransition>
      <Box sx={{ minHeight: "100vh", display: "flex" }}>
        <Box sx={{ flex: 1, display: { xs: "none", md: "flex" }, flexDirection: "column",
          alignItems: "center", justifyContent: "center", p: 6, textAlign: "center",
          bgcolor: "#0F172A", color: "#fff" }}>
          <QrCode2Icon sx={{ fontSize: 56, opacity: 0.9, mb: 2, color: "secondary.main" }} />
          <Typography variant="h4" sx={{ color: "#fff", mb: 1 }}>
            Donnez vie à vos invitations
          </Typography>
          <Typography variant="body1" sx={{ opacity: 0.85, maxWidth: 380 }}>
            Modèles élégants, QR sécurisé, partage WhatsApp et contrôle des arrivées — tout en un.
          </Typography>
        </Box>

        <Box sx={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center",
          p: 3, bgcolor: "background.default" }}>
          <Box sx={{ width: 380, maxWidth: "90vw" }}>
            <Stack direction="row" spacing={1.2} alignItems="center" mb={4}>
              <Avatar sx={{ bgcolor: "primary.main", width: 36, height: 36 }}>
                <QrCode2Icon fontSize="small" />
              </Avatar>
              <Typography variant="h6" fontWeight={700}>Convivio</Typography>
            </Stack>
            <Typography variant="h4" gutterBottom>Créer un compte</Typography>
            <Typography variant="body2" color="text.secondary" mb={3}>
              Gérez vos invitations et le pointage de vos événements.
            </Typography>
            {erreur && <Alert severity="error" sx={{ mb: 2 }}>{erreur}</Alert>}
            <form onSubmit={soumettre}>
              <Stack spacing={2}>
                <TextField label="Nom (optionnel)" value={nom}
                  onChange={(e) => setNom(e.target.value)} fullWidth />
                <TextField label="Email" type="email" value={email}
                  onChange={(e) => setEmail(e.target.value)} required fullWidth />
                <TextField label="Mot de passe (8+ caractères)" type={voirMdp ? "text" : "password"}
                  value={mdp} onChange={(e) => setMdp(e.target.value)} required fullWidth
                  helperText={force && `Robustesse : ${force}`}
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
                  {charge ? "Création…" : "Créer mon compte"}
                </Button>
              </Stack>
            </form>
            <Typography variant="body2" mt={3}>
              Déjà inscrit ?{" "}
              <Link component={RouterLink} to="/connexion">Se connecter</Link>
            </Typography>
          </Box>
        </Box>
      </Box>
    </PageTransition>
  );
}
