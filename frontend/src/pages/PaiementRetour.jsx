import { useSearchParams, useNavigate } from "react-router-dom";
import { Box, Paper, Typography, Button, Alert } from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { useT } from "../i18n";

// Page de retour apres paiement. Le statut FAIT FOI cote serveur (webhook) ;
// cette page informe simplement l'organisateur.
export default function PaiementRetour() {
  const { t } = useT();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const ref = params.get("ref") || "";

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", bgcolor: "background.default" }}>
      <Paper elevation={3} sx={{ p: 4, width: 440, maxWidth: "90vw", textAlign: "center" }}>
        <CheckCircleIcon sx={{ fontSize: 56, color: "success.main" }} />
        <Typography variant="h5" fontWeight={700} mt={1}>{t("pay.thanks")}</Typography>
        <Typography color="text.secondary" mt={1}>
          {t("pay.confirming")}
        </Typography>
        {ref && (
          <Alert severity="info" sx={{ mt: 2, textAlign: "start" }}>
            {t("pay.refLabel")} <strong>{ref}</strong>
          </Alert>
        )}
        <Button variant="contained" sx={{ mt: 3 }} onClick={() => nav("/")}>
          {t("pay.back")}
        </Button>
      </Paper>
    </Box>
  );
}
