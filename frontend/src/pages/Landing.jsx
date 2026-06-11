import { Link as RouterLink } from "react-router-dom";
import {
  Box, Container, Typography, Button, Grid, Stack, Chip, Link, Divider,
  ThemeProvider, CssBaseline,
} from "@mui/material";
import { makeTheme } from "../theme.js";
import QrCode2Icon from "@mui/icons-material/QrCode2";
import MailOutlineIcon from "@mui/icons-material/MailOutline";
import EventSeatIcon from "@mui/icons-material/EventSeat";
import VolunteerActivismIcon from "@mui/icons-material/VolunteerActivism";
import QrCodeScannerIcon from "@mui/icons-material/QrCodeScanner";
import CollectionsIcon from "@mui/icons-material/Collections";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import FormatQuoteIcon from "@mui/icons-material/FormatQuote";
import LockIcon from "@mui/icons-material/Lock";
import PublicIcon from "@mui/icons-material/Public";
import PriceCheckIcon from "@mui/icons-material/PriceCheck";

const INK = "#0F172A";
const BLUE = "#2563EB";

// Page publique : on force le thème CLAIR, quelle que soit la préférence
// (mode sombre) du téléphone. Sinon, le texte hérité du thème devient clair
// et disparaît sur les fonds blancs de la page.
const themeClair = makeTheme("light");

const FONCTIONS = [
  { icon: <QrCode2Icon />, titre: "Invitations + QR sécurisé", desc: "Des faire-part personnalisés avec un QR signé, infalsifiable, propre à chaque événement." },
  { icon: <MailOutlineIcon />, titre: "RSVP en ligne", desc: "Vos invités confirment leur présence en un clic, avec questions personnalisées (menu, accompagnants…)." },
  { icon: <QrCodeScannerIcon />, titre: "Pointage le jour J", desc: "Scannez les QR à l'entrée, même hors-ligne. Numéro de table affiché à l'accueil." },
  { icon: <EventSeatIcon />, titre: "Plan de table", desc: "Placez vos invités visuellement, avec jauge d'occupation par table." },
  { icon: <VolunteerActivismIcon />, titre: "Cagnotte", desc: "Recevez les contributions de vos invités directement par carte bancaire." },
  { icon: <CollectionsIcon />, titre: "Galerie live", desc: "Une galerie partagée où chacun dépose ses photos pendant l'événement." },
];

const ETAPES = [
  { n: "1", titre: "Créez votre événement", desc: "Mariage, anniversaire, gala, conférence ou concert — en quelques minutes." },
  { n: "2", titre: "Invitez & suivez", desc: "Générez les invitations, partagez par WhatsApp, suivez les réponses en direct." },
  { n: "3", titre: "Gérez le jour J", desc: "Contrôlez les entrées au QR, placez les invités, collectez les photos." },
];

// Témoignages clients — à remplir au fur et à mesure (rien ne s'affiche tant que vide).
// Format : { texte, auteur, role }
const TEMOIGNAGES = [
  // { texte: "Le scan à l'entrée a tout changé : zéro resquilleur, tout est allé vite.",
  //   auteur: "Awa D.", role: "Mariage, 350 invités — Montréal" },
];

// Réassurance (toujours affichée, faits réels).
const REASSURANCE = [
  { icon: <LockIcon />, texte: "Paiement sécurisé (Stripe)" },
  { icon: <PublicIcon />, texte: "Données hébergées au Canada" },
  { icon: <PriceCheckIcon />, texte: "Sans frais cachés" },
  { icon: <CheckCircleIcon />, texte: "Conforme Loi 25 / RGPD" },
];

const PLANS = [
  { nom: "Gratuit", prix: "0", detail: "jusqu'à 25 invités", reco: false,
    pts: ["Invitations sans filigrane", "RSVP en ligne", "Pointage QR", "Galerie & plan de table"] },
  { nom: "Essentiel", prix: "39 $", detail: "jusqu'à 150 invités", reco: true,
    pts: ["Tout le plan gratuit", "Jusqu'à 150 invités", "Cagnotte", "Support"] },
  { nom: "Prestige", prix: "99 $", detail: "invités illimités", reco: false,
    pts: ["Tout le plan Essentiel", "Invités illimités", "Priorité support"] },
];

export default function Landing() {
  return (
    <ThemeProvider theme={themeClair}>
    <CssBaseline />
    <Box sx={{ bgcolor: "#fff" }}>
      {/* Barre simple */}
      <Box sx={{ position: "sticky", top: 0, zIndex: 10, bgcolor: "rgba(255,255,255,0.9)",
        backdropFilter: "blur(8px)", borderBottom: "1px solid #e2e8f0" }}>
        <Container maxWidth="lg" sx={{ py: 1.5, display: "flex", alignItems: "center", gap: 1.5 }}>
          <Box sx={{ width: 32, height: 32, borderRadius: 1.5, bgcolor: INK, color: "#fff",
            display: "grid", placeItems: "center" }}><QrCode2Icon fontSize="small" /></Box>
          <Typography sx={{ fontFamily: "'Playfair Display', serif", fontWeight: 700, fontSize: 20, flexGrow: 1 }}>
            Convivio
          </Typography>
          <Button component={RouterLink} to="/connexion" size="small">Se connecter</Button>
          <Button component={RouterLink} to="/inscription" size="small" variant="contained"
            sx={{ bgcolor: INK, "&:hover": { bgcolor: "#1e293b" } }}>
            Commencer
          </Button>
        </Container>
      </Box>

      {/* Héros */}
      <Box sx={{ backgroundColor: INK,
        backgroundImage: `linear-gradient(160deg, ${INK} 0%, #1e293b 60%, ${BLUE} 140%)`,
        color: "#fff", py: { xs: 7, md: 12 } }}>
        <Container maxWidth="md" sx={{ textAlign: "center" }}>
          <Chip label="Mariages · Anniversaires · Galas · Conférences · Concerts"
            sx={{ mb: 3, color: "#fff", bgcolor: "rgba(255,255,255,0.14)" }} />
          <Typography sx={{ fontFamily: "'Playfair Display', serif", fontWeight: 700,
            fontSize: { xs: 34, sm: 46, md: 56 }, lineHeight: 1.1, mb: 2 }}>
            Vos événements, de l'invitation à l'entrée.
          </Typography>
          <Typography sx={{ fontSize: { xs: 16, md: 20 }, opacity: 0.9, maxWidth: 680, mx: "auto", mb: 4 }}>
            Convivio réunit invitations personnalisées, RSVP en ligne, QR sécurisé, plan de table,
            cagnotte et pointage des arrivées — le tout au même endroit.
          </Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} justifyContent="center">
            <Button component={RouterLink} to="/inscription" size="large" variant="contained"
              sx={{ bgcolor: "#fff", color: INK, px: 4, "&:hover": { bgcolor: "#f1f5f9" } }}>
              Créer mon événement gratuitement
            </Button>
            <Button component={RouterLink} to="/connexion" size="large"
              sx={{ color: "#fff", borderColor: "rgba(255,255,255,0.5)" }} variant="outlined">
              J'ai déjà un compte
            </Button>
          </Stack>
          <Typography variant="caption" sx={{ display: "block", mt: 2, opacity: 0.7 }}>
            Gratuit jusqu'à 25 invités. Sans carte bancaire.
          </Typography>
        </Container>
      </Box>

      {/* Réassurance */}
      <Box sx={{ borderBottom: "1px solid #e2e8f0", bgcolor: "#fff" }}>
        <Container maxWidth="lg" sx={{ py: 2.5 }}>
          <Grid container spacing={2} justifyContent="center">
            {REASSURANCE.map((r) => (
              <Grid item xs={6} sm={3} key={r.texte}>
                <Stack direction="row" spacing={1} alignItems="center" justifyContent="center"
                  sx={{ color: "text.secondary" }}>
                  <Box sx={{ color: BLUE, display: "flex" }}>{r.icon}</Box>
                  <Typography variant="body2" fontWeight={600}>{r.texte}</Typography>
                </Stack>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* Fonctionnalités */}
      <Container maxWidth="lg" sx={{ py: { xs: 6, md: 10 } }}>
        <Typography variant="h4" textAlign="center" sx={{ fontFamily: "'Playfair Display', serif", fontWeight: 700, mb: 1 }}>
          Tout ce qu'il faut pour un événement réussi
        </Typography>
        <Typography textAlign="center" color="text.secondary" sx={{ mb: 5, maxWidth: 620, mx: "auto" }}>
          Une seule plateforme, du premier faire-part au dernier invité pointé à l'entrée.
        </Typography>
        <Grid container spacing={3}>
          {FONCTIONS.map((f) => (
            <Grid item xs={12} sm={6} md={4} key={f.titre}>
              <Box sx={{ height: "100%", p: 3, border: "1px solid #e2e8f0", borderRadius: 3 }}>
                <Box sx={{ width: 44, height: 44, borderRadius: 2, mb: 1.5,
                  bgcolor: "rgba(37,99,235,0.1)", color: BLUE, display: "grid", placeItems: "center" }}>
                  {f.icon}
                </Box>
                <Typography fontWeight={700} gutterBottom>{f.titre}</Typography>
                <Typography variant="body2" color="text.secondary">{f.desc}</Typography>
              </Box>
            </Grid>
          ))}
        </Grid>
      </Container>

      {/* Comment ça marche */}
      <Box sx={{ bgcolor: "#F6F8FB", py: { xs: 6, md: 10 } }}>
        <Container maxWidth="lg">
          <Typography variant="h4" textAlign="center" sx={{ fontFamily: "'Playfair Display', serif", fontWeight: 700, mb: 5 }}>
            Comment ça marche
          </Typography>
          <Grid container spacing={3}>
            {ETAPES.map((e) => (
              <Grid item xs={12} md={4} key={e.n}>
                <Stack spacing={1.5} alignItems="flex-start">
                  <Box sx={{ width: 40, height: 40, borderRadius: "50%", bgcolor: INK, color: "#fff",
                    display: "grid", placeItems: "center", fontWeight: 700 }}>{e.n}</Box>
                  <Typography fontWeight={700}>{e.titre}</Typography>
                  <Typography variant="body2" color="text.secondary">{e.desc}</Typography>
                </Stack>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* Témoignages (affichés seulement quand il y en a) */}
      {TEMOIGNAGES.length > 0 && (
        <Box sx={{ bgcolor: "#F6F8FB", py: { xs: 6, md: 10 } }}>
          <Container maxWidth="lg">
            <Typography variant="h4" textAlign="center"
              sx={{ fontFamily: "'Playfair Display', serif", fontWeight: 700, mb: 5 }}>
              Ils nous font confiance
            </Typography>
            <Grid container spacing={3}>
              {TEMOIGNAGES.map((t, i) => (
                <Grid item xs={12} md={4} key={i}>
                  <Box sx={{ height: "100%", p: 3, bgcolor: "#fff", borderRadius: 3,
                    border: "1px solid #e2e8f0" }}>
                    <FormatQuoteIcon sx={{ color: BLUE, fontSize: 32 }} />
                    <Typography sx={{ fontStyle: "italic", my: 1 }}>« {t.texte} »</Typography>
                    <Typography variant="body2" fontWeight={700}>{t.auteur}</Typography>
                    <Typography variant="caption" color="text.secondary">{t.role}</Typography>
                  </Box>
                </Grid>
              ))}
            </Grid>
          </Container>
        </Box>
      )}

      {/* Tarifs */}
      <Container maxWidth="lg" sx={{ py: { xs: 6, md: 10 } }}>
        <Typography variant="h4" textAlign="center" sx={{ fontFamily: "'Playfair Display', serif", fontWeight: 700, mb: 1 }}>
          Des tarifs simples
        </Typography>
        <Typography textAlign="center" color="text.secondary" sx={{ mb: 1 }}>
          Commencez gratuitement. Payez seulement quand vous invitez plus de monde.
        </Typography>
        <Typography textAlign="center" variant="body2" color="text.secondary" sx={{ mb: 5 }}>
          Sans frais cachés : le prix affiché est le seul. Paiement unique par événement,
          sécurisé par Stripe (carte bancaire). Aucun abonnement imposé.
        </Typography>
        <Grid container spacing={3} justifyContent="center">
          {PLANS.map((p) => (
            <Grid item xs={12} sm={6} md={4} key={p.nom}>
              <Box sx={{ height: "100%", p: 3, borderRadius: 3,
                border: p.reco ? `2px solid ${BLUE}` : "1px solid #e2e8f0",
                position: "relative", boxShadow: p.reco ? "0 12px 32px rgba(37,99,235,0.15)" : "none" }}>
                {p.reco && <Chip label="Populaire" size="small" color="secondary"
                  sx={{ position: "absolute", top: -12, left: 24 }} />}
                <Typography variant="h6" fontWeight={700}>{p.nom}</Typography>
                <Stack direction="row" alignItems="baseline" spacing={0.5} sx={{ my: 1 }}>
                  <Typography variant="h4" fontWeight={800}>{p.prix}</Typography>
                  <Typography variant="body2" color="text.secondary">CAD</Typography>
                </Stack>
                <Typography variant="caption" color="text.secondary">{p.detail}</Typography>
                <Stack spacing={1} sx={{ my: 2 }}>
                  {p.pts.map((pt) => (
                    <Stack key={pt} direction="row" spacing={1} alignItems="center">
                      <CheckCircleIcon sx={{ fontSize: 18, color: "success.main" }} />
                      <Typography variant="body2">{pt}</Typography>
                    </Stack>
                  ))}
                </Stack>
                <Button component={RouterLink} to="/inscription" fullWidth
                  variant={p.reco ? "contained" : "outlined"}>
                  Commencer
                </Button>
              </Box>
            </Grid>
          ))}
        </Grid>
      </Container>

      {/* CTA final */}
      <Box sx={{ bgcolor: INK, color: "#fff", py: { xs: 6, md: 9 } }}>
        <Container maxWidth="sm" sx={{ textAlign: "center" }}>
          <Typography variant="h4" sx={{ fontFamily: "'Playfair Display', serif", fontWeight: 700, mb: 2 }}>
            Prêt à organiser votre événement ?
          </Typography>
          <Typography sx={{ opacity: 0.85, mb: 3 }}>
            Créez votre premier événement en quelques minutes, gratuitement.
          </Typography>
          <Button component={RouterLink} to="/inscription" size="large" variant="contained"
            sx={{ bgcolor: "#fff", color: INK, px: 4, "&:hover": { bgcolor: "#f1f5f9" } }}>
            Commencer maintenant
          </Button>
        </Container>
      </Box>

      {/* Pied de page */}
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Divider sx={{ mb: 2 }} />
        <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems="center" spacing={1}>
          <Typography variant="body2" color="text.secondary">© {new Date().getFullYear()} Convivio</Typography>
          <Stack direction="row" spacing={2}>
            <Link component={RouterLink} to="/confidentialite" variant="body2">Confidentialité</Link>
            <Link component={RouterLink} to="/conditions" variant="body2">Conditions</Link>
            <Link component={RouterLink} to="/connexion" variant="body2">Connexion</Link>
          </Stack>
        </Stack>
      </Container>
    </Box>
    </ThemeProvider>
  );
}
