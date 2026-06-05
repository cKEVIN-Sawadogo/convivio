import { useState } from "react";
import { useSearchParams, useNavigate, Link as RouterLink } from "react-router-dom";
import { Box, Paper, TextField, Button, Typography, Alert, Link, Stack } from "@mui/material";
import { api } from "../api/client";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const token = params.get("token") || "";
  const [mdp, setMdp] = useState("");
  const [mdp2, setMdp2] = useState("");
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState(false);
  const [charge, setCharge] = useState(false);

  const soumettre = async (e) => {
    e.preventDefault();
    setErreur("");
    if (mdp.length < 8) { setErreur("Mot de passe trop court (8+ caractères)."); return; }
    if (mdp !== mdp2) { setErreur("Les deux mots de passe ne correspondent pas."); return; }
    setCharge(true);
    try {
      await api.reinitialiser(token, mdp);
      setOk(true);
      setTimeout(() => nav("/connexion"), 1800);
    } catch (err) { setErreur(err.message); } finally { setCharge(false); }
  };

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      bgcolor: "background.default", p: 2 }}>
      <Paper elevation={3} sx={{ p: 4, width: 400, maxWidth: "92vw" }}>
        <Typography variant="h5" gutterBottom>Nouveau mot de passe</Typography>
        {!token ? (
          <Alert severity="error">Lien invalide. Refaites une demande de réinitialisation.</Alert>
        ) : ok ? (
          <Alert severity="success">Mot de passe mis à jour. Redirection vers la connexion…</Alert>
        ) : (
          <form onSubmit={soumettre}>
            {erreur && <Alert severity="error" sx={{ mb: 2 }}>{erreur}</Alert>}
            <Stack spacing={2}>
              <TextField label="Nouveau mot de passe (8+ caractères)" type="password" value={mdp}
                onChange={(e) => setMdp(e.target.value)} required fullWidth />
              <TextField label="Confirmer le mot de passe" type="password" value={mdp2}
                onChange={(e) => setMdp2(e.target.value)} required fullWidth />
              <Button type="submit" variant="contained" size="large" disabled={charge}>
                {charge ? "Mise à jour…" : "Définir le mot de passe"}
              </Button>
            </Stack>
          </form>
        )}
        <Typography variant="body2" mt={3}>
          <Link component={RouterLink} to="/connexion">Retour à la connexion</Link>
        </Typography>
      </Paper>
    </Box>
  );
}
