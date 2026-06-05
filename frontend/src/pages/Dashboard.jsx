import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Grid, Card, CardActionArea, CardContent, CardActions, Typography, Button, Box,
  Chip, Stack, Skeleton, Alert, TextField, IconButton, Tooltip,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EventIcon from "@mui/icons-material/Event";
import CelebrationIcon from "@mui/icons-material/Celebration";
import PaidIcon from "@mui/icons-material/Paid";
import UpcomingIcon from "@mui/icons-material/Upcoming";
import FavoriteIcon from "@mui/icons-material/Favorite";
import CakeIcon from "@mui/icons-material/Cake";
import LocalFloristIcon from "@mui/icons-material/LocalFlorist";
import DiamondIcon from "@mui/icons-material/Diamond";
import CampaignIcon from "@mui/icons-material/Campaign";
import MusicNoteIcon from "@mui/icons-material/MusicNote";
import QrCodeScannerIcon from "@mui/icons-material/QrCodeScanner";
import ShareIcon from "@mui/icons-material/Share";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { motion } from "framer-motion";
import dayjs from "dayjs";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import Tilt from "../components/Tilt";
import StatCard from "../components/StatCard";
import EmptyState from "../components/EmptyState";
import { containerStagger, itemRise } from "../anim/transitions";

const MotionGrid = motion(Grid);

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// Icône + libellé par type d'événement.
const TYPE_META = {
  mariage: { icon: <FavoriteIcon fontSize="small" />, label: "Mariage" },
  anniversaire: { icon: <CakeIcon fontSize="small" />, label: "Anniversaire" },
  bapteme: { icon: <LocalFloristIcon fontSize="small" />, label: "Baptême" },
  gala: { icon: <DiamondIcon fontSize="small" />, label: "Gala" },
  conference: { icon: <CampaignIcon fontSize="small" />, label: "Conférence" },
  concert: { icon: <MusicNoteIcon fontSize="small" />, label: "Concert" },
};
const metaType = (t) => TYPE_META[t] || { icon: <CelebrationIcon fontSize="small" />, label: cap(t) || "Événement" };

function compteARebours(dateStr) {
  if (!dateStr) return null;
  const d = dayjs(dateStr).startOf("day");
  if (!d.isValid()) return null;
  const j = d.diff(dayjs().startOf("day"), "day");
  if (j < 0) return { label: "Passé", color: "default" };
  if (j === 0) return { label: "Aujourd'hui", color: "secondary" };
  if (j === 1) return { label: "Demain", color: "secondary" };
  return { label: `Dans ${j} jours`, color: "secondary" };
}

export default function Dashboard() {
  const nav = useNavigate();
  const { compte } = useAuth();
  const [evenements, setEvenements] = useState([]);
  const [charge, setCharge] = useState(true);
  const [erreur, setErreur] = useState("");
  const [recherche, setRecherche] = useState("");

  const recharger = () => api.listerEvenements().then(setEvenements).catch((e) => setErreur(e.message));
  useEffect(() => { recharger().finally(() => setCharge(false)); }, []);

  const payes = evenements.filter((e) => e.statut_paiement === "paye").length;
  const aVenir = evenements.filter((e) => e.date_ceremonie &&
    dayjs(e.date_ceremonie).startOf("day").diff(dayjs().startOf("day"), "day") >= 0).length;
  const prenom = (compte?.nom || compte?.email || "").split(/[ @]/)[0];

  const titreDe = (ev) => ev.titre || [ev.nom_marie, ev.nom_mariee].filter(Boolean).join(" & ") || "Sans titre";

  // Tri : à venir d'abord (par date croissante), puis sans date / passés.
  const triees = [...evenements].sort((a, b) => {
    const da = a.date_ceremonie ? dayjs(a.date_ceremonie).valueOf() : Infinity;
    const dbb = b.date_ceremonie ? dayjs(b.date_ceremonie).valueOf() : Infinity;
    return da - dbb;
  });
  const liste = triees.filter((e) =>
    titreDe(e).toLowerCase().includes(recherche.trim().toLowerCase()));

  const dupliquer = async (ev) => {
    try {
      await api.creerEvenement({
        type: ev.type, titre: ev.titre ? `${ev.titre} (copie)` : "",
        sous_titre: ev.sous_titre, nom_marie: ev.nom_marie, nom_mariee: ev.nom_mariee,
        lieu_ceremonie: ev.lieu_ceremonie, lieu_reception: ev.lieu_reception,
        theme_id: ev.theme_id, couleur_primaire: ev.couleur_primaire,
        couleur_secondaire: ev.couleur_secondaire, devise: ev.devise,
      });
      recharger();
    } catch (e) { setErreur(e.message); }
  };

  return (
    <Box>
      <Box mb={3}>
        <Typography variant="h4">
          Bonjour{prenom ? ` ${prenom}` : ""} 👋
        </Typography>
        <Typography variant="body2" color="text.secondary" mt={0.5}>
          {dayjs().format("dddd D MMMM YYYY")} — voici vos événements.
        </Typography>
      </Box>

      {!charge && evenements.length > 0 && (
        <Grid container spacing={2} mb={3}>
          <Grid item xs={12} sm={4}>
            <StatCard label="Événements" value={evenements.length} icon={<CelebrationIcon />} />
          </Grid>
          <Grid item xs={12} sm={4}>
            <StatCard label="Payés" value={payes} icon={<PaidIcon />} />
          </Grid>
          <Grid item xs={12} sm={4}>
            <StatCard label="À venir" value={aVenir} icon={<UpcomingIcon />} />
          </Grid>
        </Grid>
      )}

      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2} gap={1} flexWrap="wrap">
        <Typography variant="h6">Mes événements</Typography>
        <Button variant="contained" startIcon={<AddIcon />}
          onClick={() => nav("/evenements/nouveau")}>
          Nouvel événement
        </Button>
      </Stack>

      {!charge && evenements.length > 4 && (
        <TextField size="small" fullWidth placeholder="Rechercher un événement…"
          value={recherche} onChange={(e) => setRecherche(e.target.value)} sx={{ mb: 2 }} />
      )}

      {erreur && <Alert severity="error" sx={{ mb: 2 }}>{erreur}</Alert>}

      {charge ? (
        <Grid container spacing={2}>
          {[0, 1, 2].map((i) => (
            <Grid item xs={12} sm={6} md={4} key={i}>
              <Card variant="outlined"><CardContent>
                <Skeleton variant="text" width="70%" height={32} />
                <Skeleton variant="text" width="40%" />
                <Stack direction="row" spacing={1} mt={1.5}>
                  <Skeleton variant="rounded" width={64} height={24} />
                  <Skeleton variant="rounded" width={64} height={24} />
                </Stack>
              </CardContent></Card>
            </Grid>
          ))}
        </Grid>
      ) : evenements.length === 0 ? (
        <EmptyState
          icon={<EventIcon />}
          title="Aucun événement pour l'instant"
          description="Créez votre premier événement : invitations personnalisées, QR sécurisé et pointage des arrivées le jour J."
          actionLabel="Créer mon premier événement"
          startIcon={<AddIcon />}
          onAction={() => nav("/evenements/nouveau")}
        />
      ) : (
        <MotionGrid container spacing={2} variants={containerStagger} initial="initial" animate="animate">
          {liste.map((ev) => {
            const cd = compteARebours(ev.date_ceremonie);
            const meta = metaType(ev.type);
            const couleur = ev.couleur_primaire || "#2563EB";
            return (
              <Grid item xs={12} sm={6} md={4} key={ev.id}>
                <motion.div variants={itemRise}>
                  <Tilt>
                    <Card variant="outlined" sx={{ overflow: "hidden", height: "100%",
                      display: "flex", flexDirection: "column" }}>
                      <CardActionArea onClick={() => nav(`/evenements/${ev.id}`)} sx={{ flexGrow: 1 }}>
                        <Box sx={{ height: 8, bgcolor: couleur }} />
                        <CardContent>
                          <Stack direction="row" spacing={1} alignItems="center" mb={0.5}>
                            <Box sx={{ color: couleur, display: "flex" }}>{meta.icon}</Box>
                            <Typography variant="caption" color="text.secondary">{meta.label}</Typography>
                          </Stack>
                          <Typography variant="h6" noWrap>{titreDe(ev)}</Typography>
                          <Typography variant="body2" color="text.secondary">
                            {ev.date_ceremonie ? dayjs(ev.date_ceremonie).format("D MMMM YYYY") : "Date à définir"}
                          </Typography>
                          <Stack direction="row" spacing={1} mt={1.5} flexWrap="wrap" gap={1}>
                            {cd && <Chip size="small" label={cd.label} color={cd.color} />}
                            <Chip size="small" label={cap(ev.plan)}
                              color={ev.plan === "gratuit" ? "default" : "secondary"} variant="outlined" />
                            <Chip size="small"
                              label={ev.statut_paiement === "paye" ? "Payé" : "Impayé"}
                              color={ev.statut_paiement === "paye" ? "success" : "warning"} variant="outlined" />
                          </Stack>
                        </CardContent>
                      </CardActionArea>
                      <CardActions sx={{ px: 1.5, pb: 1.5, pt: 0, justifyContent: "flex-end" }}>
                        <Tooltip title="Page publique">
                          <IconButton size="small" aria-label="Ouvrir la page publique"
                            onClick={() => window.open(`/e/${ev.id}`, "_blank")}>
                            <ShareIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Scanner (jour J)">
                          <IconButton size="small" aria-label="Ouvrir le scanner"
                            onClick={() => nav(`/evenements/${ev.id}/scanner`)}>
                            <QrCodeScannerIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Dupliquer">
                          <IconButton size="small" aria-label="Dupliquer l'événement"
                            onClick={() => dupliquer(ev)}>
                            <ContentCopyIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </CardActions>
                    </Card>
                  </Tilt>
                </motion.div>
              </Grid>
            );
          })}
          {liste.length === 0 && (
            <Grid item xs={12}>
              <Typography color="text.secondary" sx={{ py: 2 }}>Aucun résultat.</Typography>
            </Grid>
          )}
        </MotionGrid>
      )}
    </Box>
  );
}
