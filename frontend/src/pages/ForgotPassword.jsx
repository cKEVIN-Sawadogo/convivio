import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, Paper, TextField, Button, Typography, Alert, Link, Stack } from "@mui/material";
import { api } from "../api/client";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [envoye, setEnvoye] = useState(false);
  const [charge, setCharge] = useState(false);

  const soumettre = async (e) => {
    e.preventDefault();
    setCharge(true);
    try { await api.motDePasseOublie(email); } catch { /* on n'expose rien */ }
    setEnvoye(true); setCharge(false);
  };

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      bgcolor: "background.default", p: 2 }}>
      <Paper elevation={3} sx={{ p: 4, width: 400, maxWidth: "92vw" }}>
        <Typography variant="h5" gutterBottom>Mot de passe oublié</Typography>
        {envoye ? (
          <Alert severity="success">
            Si un compte existe avec cet e-mail, un lien de réinitialisation vient d'être envoyé.
            Vérifiez votre boîte de réception.
          </Alert>
        ) : (
          <>
            <Typography variant="body2" color="text.secondary" mb={3}>
              Entrez votre e-mail : nous vous enverrons un lien pour définir un nouveau mot de passe.
            </Typography>
            <form onSubmit={soumettre}>
              <Stack spacing={2}>
                <TextField label="Email" type="email" value={email}
                  onChange={(e) => setEmail(e.target.value)} required fullWidth />
                <Button type="submit" variant="contained" size="large" disabled={charge}>
                  {charge ? "Envoi…" : "Envoyer le lien"}
                </Button>
              </Stack>
            </form>
          </>
        )}
        <Typography variant="body2" mt={3}>
          <Link component={RouterLink} to="/connexion">Retour à la connexion</Link>
        </Typography>
      </Paper>
    </Box>
  );
}
