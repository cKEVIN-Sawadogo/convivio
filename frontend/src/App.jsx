import { lazy, Suspense, useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { Box, CircularProgress } from "@mui/material";
import { useAuth } from "./auth/AuthContext";
import Layout from "./components/Layout";
import {
  importeurs, importeursALaDemande, prechargerToutesLesRoutes, installerPrefetchAuSurvol,
} from "./routes/prefetch";

// Chargement à la demande (code-splitting). Les fonctions d'import vivent dans
// ./routes/prefetch.js (source unique), ce qui permet aussi de précharger les chunks.
const Login = lazy(importeurs.Login);
const Register = lazy(importeurs.Register);
const ForgotPassword = lazy(importeurs.ForgotPassword);
const ResetPassword = lazy(importeurs.ResetPassword);
const Dashboard = lazy(importeurs.Dashboard);
const Creation = lazy(importeurs.Creation);
const EspaceFete = lazy(importeurs.EspaceFete);
const Scanner = lazy(importeurs.Scanner);
const PaiementRetour = lazy(importeurs.PaiementRetour);
const Rsvp = lazy(importeurs.Rsvp);
const Galerie = lazy(importeurs.Galerie);
const EventPublic = lazy(importeurs.EventPublic);
const NotFound = lazy(importeurs.NotFound);
const Compte = lazy(importeurs.Compte);
const Confidentialite = lazy(importeurs.Confidentialite);
const Conditions = lazy(importeurs.Conditions);
const Landing = lazy(importeurs.Landing);
const Demo = lazy(importeurs.Demo);
const ScannerAcces = lazy(importeurs.ScannerAcces);
const Livraison = lazy(importeurs.Livraison);
const ATonTour = lazy(importeurs.ATonTour);
const ClePorte = lazy(importeurs.ClePorte);
const Studio = lazy(importeursALaDemande.Studio);
const Console = lazy(importeursALaDemande.Console);


function Protected({ children }) {
  const { estConnecte } = useAuth();
  return estConnecte ? children : <Navigate to="/connexion" replace />;
}

// Racine : page d'accueil marketing pour les visiteurs, app pour les connectés.
function Racine() {
  const { estConnecte } = useAuth();
  return estConnecte ? <Layout /> : <Landing />;
}

function Chargement() {
  return (
    <Box sx={{ minHeight: "60vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <CircularProgress />
    </Box>
  );
}

export default function App() {
  // Navigation instantanée : warm-up de tous les chunks à l'inactivité,
  // + préchargement au survol des liens (filet de sécurité).
  useEffect(() => {
    prechargerToutesLesRoutes();
    return installerPrefetchAuSurvol();
  }, []);
  return (
    <Suspense fallback={<Chargement />}>
      <Routes>
        <Route path="/connexion" element={<Login />} />
        <Route path="/inscription" element={<Register />} />
        <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
        <Route path="/reinitialiser" element={<ResetPassword />} />
        <Route path="/paiement/retour" element={<PaiementRetour />} />
        <Route path="/rsvp/:id/:code" element={<Rsvp />} />
        <Route path="/galerie/:id" element={<Galerie />} />
        <Route path="/demo" element={<Demo />} />
        <Route path="/e/:id" element={<EventPublic />} />
        <Route path="/e/:id/:code" element={<EventPublic />} />
        <Route path="/confidentialite" element={<Confidentialite />} />
        <Route path="/conditions" element={<Conditions />} />
        <Route path="/scan/:id" element={<ScannerAcces />} />
        {/* Le lien de livraison confié au photographe. */}
        <Route path="/livraison/:jeton" element={<Livraison />} />
        {/* « À ton tour » : le cadeau d'un couple à un proche. */}
        <Route path="/a-ton-tour/:jeton" element={<ATonTour />} />
        {/* Le trousseau : l'agent arrive ici en scannant le QR tendu. */}
        <Route path="/cle/:id" element={<ClePorte />} />
        <Route
          path="/evenements/:id/scanner"
          element={
            <Protected>
              <Scanner />
            </Protected>
          }
        />
        {/* Le studio plein écran (ADR-005) : hors du Layout, la page entière
            est l'espace de travail. */}
        <Route
          path="/evenements/:id/studio"
          element={
            <Protected>
              <Studio />
            </Protected>
          }
        />
        {/* La console de contrôle (ADR-006 §2.4) : hors du Layout, comme le
            studio. Réservée aux admins — le serveur en décide. */}
        <Route
          path="/console"
          element={
            <Protected>
              <Console />
            </Protected>
          }
        />
        {/* L'espace de la fête (ADR-006, lot 6·a) : hors du Layout, il a son
            propre menu latéral. Les routes fixes (/scanner, /studio, /nouveau)
            l'emportent sur `:section` : React Router classe le statique avant
            le dynamique. */}
        {/* La création en quatre étapes (lot 6·e) : hors du Layout aussi. */}
        <Route path="/evenements/nouveau" element={<Protected><Creation /></Protected>} />
        <Route path="/evenements/:id/creer" element={<Protected><Creation /></Protected>} />
        <Route path="/evenements/:id/creer/:etape" element={<Protected><Creation /></Protected>} />
        <Route path="/evenements/:id" element={<Protected><EspaceFete /></Protected>} />
        <Route path="/evenements/:id/:section" element={<Protected><EspaceFete /></Protected>} />
        {/* Racine : landing pour les visiteurs, tableau de bord pour les connectés */}
        <Route path="/" element={<Racine />}>
          <Route index element={<Dashboard />} />
        </Route>
        <Route
          element={
            <Protected>
              <Layout />
            </Protected>
          }
        >
          <Route path="/compte" element={<Compte />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
