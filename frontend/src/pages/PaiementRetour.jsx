import { useSearchParams, useNavigate } from "react-router-dom";
import { Box, Paper, Typography, Button, Alert } from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";

// Page de retour apres paiement. Le statut FAIT FOI cote serveur (webhook) ;
// cette page informe simplement l'organisateur.
export default function PaiementRetour() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const ref = params.get("ref") || "";

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", bgcolor: "background.default" }}>
      <Paper elevation={3} sx={{ p: 4, width: 440, maxWidth: "90vw", textAlign: "center" }}>
        <CheckCircleIcon sx={{ fontSize: 56, color: "success.main" }} />
        <Typography variant="h5" fontWeight={700} mt={1}>Merci pour votre paiement</Typography>
        <Typography color="text.secondary" mt={1}>
          Votre paiement est en cours de confirmation. Dès qu'il est validé,
          votre événement est débloqué automatiquement (génération sans filigrane).
        </Typography>
        {ref && (
          <Alert severity="info" sx={{ mt: 2, textAlign: "left" }}>
            Référence de transaction : <strong>{ref}</strong>
          </Alert>
        )}
        <Button variant="contained" sx={{ mt: 3 }} onClick={() => nav("/")}>
          Retour à mes événements
        </Button>
      </Paper>
    </Box>
  );
}
