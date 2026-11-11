import { lazy, Suspense, useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Box, CircularProgress } from "@mui/material";
import { useAuth } from "./auth/AuthContext";
// Les écrans d'état sont déjà dans le paquet principal (ErrorBoundary) : la
// 404 n'a pas besoin de son propre morceau.
import { Introuvable } from "./etats/Etats";
import Layout from "./components/Layout";
import {
  importeurs, importeursALaDemande, prechargerToutesLesRoutes, installerPrefetchAuSurvol,
} from "./routes/prefetch";

// Chargement à la demande (code-splitting). Les fonctions d'import vivent dans
// ./routes/prefetch.js (source unique), ce qui permet aussi de précharger les chunks.
const Connexion = lazy(importeurs.Connexion);
const ConnexionLien = lazy(importeurs.ConnexionLien);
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
const Compte = lazy(importeurs.Compte);
const Accueil = lazy(importeurs.Accueil);
const UniversGala = lazy(importeurs.UniversGala);
const UniversBapteme = lazy(importeurs.UniversBapteme);
const UniversAnniversaire = lazy(importeurs.UniversAnniversaire);
const UniversMariage = lazy(importeurs.UniversMariage);
const Modeles = lazy(importeurs.Modeles);
const AutresFetes = lazy(importeurs.AutresFetes);
const Legal = lazy(importeurs.Legal);
const Aide = lazy(importeurs.Aide);
const LeFil = lazy(importeurs.LeFil);
const CommentCaMarche = lazy(importeurs.CommentCaMarche);
const Tarifs = lazy(importeurs.Tarifs);
const Demo = lazy(importeurs.Demo);
const ScannerAcces = lazy(importeurs.ScannerAcces);
const Livraison = lazy(importeurs.Livraison);
const ATonTour = lazy(importeurs.ATonTour);
const ClePorte = lazy(importeurs.ClePorte);
const Studio = lazy(importeursALaDemande.Studio);
// Aperçu des mises en page : en développement seulement ; absent du paquet de production.
const Apercu = import.meta.env.DEV ? lazy(() => import("./etats/Apercu")) : null;
const Console = lazy(importeursALaDemande.Console);


// L'ancienne adresse d'inscription garde ses paramètres (l'essai de
// l'accueil : prénoms, date, fête) et ouvre l'onglet « Créer un compte ».
function VersInscription() {
  const { search } = useLocation();
  const p = new URLSearchParams(search);
  p.set("onglet", "creer");
  return <Navigate to={`/connexion?${p}`} replace />;
}

function Protected({ children }) {
  const { estConnecte } = useAuth();
  const { pathname, search } = useLocation();
  // On revient là où on allait, une fois connecté (la suite voyage dans le lien).
  return estConnecte ? children : <Navigate to={`/connexion?suite=${encodeURIComponent(pathname + search)}`} replace />;
}

// Refonte (phase 2) : « / » est l'accueil public pour tout le monde ; la
// navigation propose « Mes fêtes » à qui est connecté. L'ancien tableau de
// bord vit à /mes-fetes jusqu'à sa remplaçante (phase 3).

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
        {/* Connexion par lien (refonte 1·c). /inscription mène à l'onglet
            « Créer un compte » en gardant l'essai de l'accueil (prénoms, date). */}
        <Route path="/connexion" element={<Connexion />} />
        <Route path="/connexion/lien" element={<ConnexionLien />} />
        <Route path="/inscription" element={<VersInscription />} />
        <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
        <Route path="/reinitialiser" element={<ResetPassword />} />
        <Route path="/paiement/retour" element={<PaiementRetour />} />
        <Route path="/rsvp/:id/:code" element={<Rsvp />} />
        <Route path="/galerie/:id" element={<Galerie />} />
        <Route path="/demo" element={<Demo />} />
        <Route path="/e/:id" element={<EventPublic />} />
        <Route path="/e/:id/:code" element={<EventPublic />} />
        <Route path="/conditions" element={<Navigate to="/confidentialite?onglet=conditions" replace />} />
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
        {/* L'accueil public, pour tout le monde (refonte, phase 2). */}
        <Route path="/" element={<Accueil />} />
        <Route path="/fetes/gala" element={<UniversGala />} />
        <Route path="/fetes/bapteme" element={<UniversBapteme />} />
        <Route path="/fetes/anniversaire" element={<UniversAnniversaire />} />
        <Route path="/fetes/mariage" element={<UniversMariage />} />
        <Route path="/modeles" element={<Modeles />} />
        <Route path="/fetes/autres" element={<AutresFetes />} />
        <Route path="/confidentialite" element={<Legal />} />
        <Route path="/aide" element={<Aide />} />
        <Route path="/le-fil" element={<LeFil />} />
        <Route path="/comment-ca-marche" element={<CommentCaMarche />} />
        <Route path="/tarifs" element={<Tarifs />} />
        <Route
          element={
            <Protected>
              <Layout />
            </Protected>
          }
        >
          <Route path="/compte" element={<Compte />} />
          <Route path="/mes-fetes" element={<Dashboard />} />
        </Route>
        {Apercu && <Route path="/_apercu/:quoi" element={<Apercu />} />}
        <Route path="*" element={<Introuvable />} />
      </Routes>
    </Suspense>
  );
}
