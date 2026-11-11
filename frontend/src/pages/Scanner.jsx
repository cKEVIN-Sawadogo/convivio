import { useParams, useNavigate } from "react-router-dom";
import {
  Box, AppBar, Toolbar, Typography, Button, Paper, Chip, Stack, Alert,
  TextField, LinearProgress,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SyncIcon from "@mui/icons-material/Sync";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import ReportProblemIcon from "@mui/icons-material/ReportProblem";
import { motion, AnimatePresence } from "framer-motion";
import { api, verifierQr, confirmerArrivee } from "../api/client";
import { useT } from "../i18n";
import { useScanneur } from "../scan/useScanneur";

// Wrapper « organisateur » : scanner accessible depuis le compte connecté.
export default function Scanner() {
  const { id } = useParams();
  const nav = useNavigate();
  return (
    <ScanneurUI
      id={id}
      onRetour={() => nav(`/evenements/${id}`)}
      fnCodes={() => api.listerInvites(id)}
      fnVerifier={(qr) => verifierQr(id, qr)}
      fnConfirmer={(code, heure, presents, qr) => confirmerArrivee(id, code, heure, presents, qr)}
    />
  );
}

function IconeResultat({ couleur }) {
  const props = { sx: { fontSize: 64, color: "#fff" } };
  if (couleur === "success.main") return <CheckCircleIcon {...props} />;
  if (couleur === "warning.main") return <ReportProblemIcon {...props} />;
  return <CancelIcon {...props} />;
}

export function ScanneurUI({ id, onRetour, fnCodes, fnVerifier, fnConfirmer }) {
  const { t } = useT();
  // Le moteur vit dans scan/useScanneur.js (partagé avec l'accueil de la refonte).
  const { pret, invMap, enAttente, resultat, setResultat, enLigne, aSync, compteur, total, seq, manuel, setManuel, traiter, choisirPresents, synchroniser } = useScanneur({ id, fnCodes, fnVerifier, fnConfirmer });
  void setResultat; void invMap; void pret;
  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "#111" }}>
      <AppBar position="static">
        <Toolbar>
          <Button color="inherit" startIcon={<ArrowBackIcon />} onClick={onRetour}>
            {t("scan.back")}
          </Button>
          <Typography sx={{ flexGrow: 1, ml: 1, fontWeight: 700 }}>{t("scan.title")}</Typography>
          <Chip size="small" label={enLigne ? t("scan.online") : t("scan.offline")}
            color={enLigne ? "success" : "warning"} />
        </Toolbar>
      </AppBar>

      <Box sx={{ p: 2, maxWidth: 480, mx: "auto" }}>
        <Box id="lecteur-qr" sx={{ width: "100%", borderRadius: 2, overflow: "hidden", bgcolor: "#000" }} />

        <AnimatePresence mode="wait">
          {resultat && (
            <motion.div
              key={seq}
              initial={{ opacity: 0, scale: 0.8, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 320, damping: 22 }}
            >
              <Paper sx={{ mt: 2, p: 3, textAlign: "center", bgcolor: resultat.couleur, color: "#fff" }}>
                <motion.div
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 400, damping: 14, delay: 0.05 }}
                >
                  <IconeResultat couleur={resultat.couleur} />
                </motion.div>
                <Typography variant="h6" fontWeight={800} mt={1}>{resultat.titre}</Typography>
                <Typography>{resultat.detail}</Typography>
                {resultat.table && (
                  <Chip label={t("scan.table", { t: resultat.table })}
                    sx={{ mt: 1.2, bgcolor: "rgba(255,255,255,0.25)", color: "#fff", fontWeight: 700 }} />
                )}
                {resultat.presents > 1 && (
                  <Typography variant="body2" sx={{ mt: 0.5, opacity: 0.9 }}>
                    {t("scan.peopleIn", { n: resultat.presents })}
                  </Typography>
                )}
              </Paper>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Confirmation du nombre réel de personnes présentes sous ce QR */}
        <AnimatePresence>
          {enAttente && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 320, damping: 24 }}
            >
              <Paper sx={{ mt: 2, p: 2.5, textAlign: "center", bgcolor: "#1e293b", color: "#fff",
                border: "2px solid", borderColor: "success.main", borderRadius: 3 }}>
                <Typography variant="h6" fontWeight={800}>{enAttente.nom}</Typography>
                {enAttente.table && (
                  <Chip label={t("scan.table", { t: enAttente.table })} size="small"
                    sx={{ mt: 0.5, bgcolor: "rgba(255,255,255,0.18)", color: "#fff", fontWeight: 700 }} />
                )}
                <Typography variant="body2" sx={{ mt: 1.2, opacity: 0.9 }}>
                  {t("scan.announced", { n: enAttente.max - 1 })}
                </Typography>
                <Stack direction="row" spacing={1} justifyContent="center" flexWrap="wrap" useFlexGap mt={1.5}>
                  {Array.from({ length: enAttente.max }, (_, i) => i + 1).map((n) => (
                    <Button key={n} variant={n === enAttente.max ? "contained" : "outlined"}
                      color="success" onClick={() => choisirPresents(n)}
                      sx={{ minWidth: 52, fontWeight: 800,
                        color: n === enAttente.max ? undefined : "#fff",
                        borderColor: "rgba(255,255,255,0.5)" }}>
                      {n}
                    </Button>
                  ))}
                </Stack>
                <Typography variant="caption" sx={{ display: "block", mt: 1, opacity: 0.6 }}>
                  {t("scan.totalHint")}
                </Typography>
              </Paper>
            </motion.div>
          )}
        </AnimatePresence>

        <Box mt={2}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="body2" sx={{ color: "#fff" }}>
              {t("scan.arrivals")} : <b>{compteur}</b>{total ? ` / ${total}` : ""}
            </Typography>
            {aSync > 0 && (
              <Button variant="contained" color="warning" startIcon={<SyncIcon />} size="small"
                onClick={synchroniser} disabled={!enLigne}>
                {t("scan.sync", { n: aSync })}
              </Button>
            )}
          </Stack>
          {total > 0 && (
            <LinearProgress variant="determinate"
              value={Math.min(100, Math.round((compteur / total) * 100))}
              sx={{ mt: 1, height: 8, borderRadius: 4 }} color="success" />
          )}
        </Box>

        {/* Saisie manuelle : repli si le QR est illisible */}
        <Stack direction="row" spacing={1} mt={2}>
          <TextField size="small" fullWidth placeholder={t("scan.manualPlaceholder")}
            value={manuel} onChange={(e) => setManuel(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && manuel.trim()) { traiter(manuel.trim()); setManuel(""); } }}
            sx={{ bgcolor: "#1c1c1c", borderRadius: 1, input: { color: "#fff" },
              "& .MuiOutlinedInput-notchedOutline": { borderColor: "#444" } }} />
          <Button variant="outlined" sx={{ color: "#fff", borderColor: "#555" }}
            disabled={!manuel.trim()}
            onClick={() => { traiter(manuel.trim()); setManuel(""); }}>
            {t("scan.validate")}
          </Button>
        </Stack>

        {!enLigne && (
          <Alert severity="info" sx={{ mt: 2 }}>
            {t("scan.offlineInfo")}
          </Alert>
        )}
      </Box>
    </Box>
  );
}
