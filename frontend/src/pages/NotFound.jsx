import { useNavigate } from "react-router-dom";
import { Box, Typography, Button, Stack } from "@mui/material";
import HomeIcon from "@mui/icons-material/Home";
import { useT } from "../i18n";
import Monogramme from "../components/Monogramme";
import { POLICE_TITRES } from "../identite/index.js";

export default function NotFound() {
  const { t } = useT();
  const nav = useNavigate();
  return (
    <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center",
      bgcolor: "background.default", p: 3, textAlign: "center" }}>
      <Box>
        <Box sx={{ display: "grid", placeItems: "center", mb: 2 }}><Monogramme taille={56} /></Box>
        <Typography variant="h2" sx={{ fontFamily: POLICE_TITRES, fontWeight: 500 }}>
          404
        </Typography>
        <Typography variant="h6" gutterBottom>{t("nf.title")}</Typography>
        <Typography color="text.secondary" sx={{ maxWidth: 420, mx: "auto", mb: 3 }}>
          {t("nf.desc")}
        </Typography>
        <Stack direction="row" spacing={1.5} justifyContent="center">
          <Button variant="contained" startIcon={<HomeIcon />} onClick={() => nav("/")}>
            {t("nf.home")}
          </Button>
        </Stack>
      </Box>
    </Box>
  );
}
