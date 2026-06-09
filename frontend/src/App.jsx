import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { Box, CircularProgress } from "@mui/material";
import { useAuth } from "./auth/AuthContext";
import Layout from "./components/Layout";

// Chargement à la demande (code-splitting) : allège le bundle initial.
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const EventCreate = lazy(() => import("./pages/EventCreate"));
const EventDetail = lazy(() => import("./pages/EventDetail"));
const Scanner = lazy(() => import("./pages/Scanner"));
const PaiementRetour = lazy(() => import("./pages/PaiementRetour"));
const Rsvp = lazy(() => import("./pages/Rsvp"));
const Galerie = lazy(() => import("./pages/Galerie"));
const EventPublic = lazy(() => import("./pages/EventPublic"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Compte = lazy(() => import("./pages/Compte"));
const Confidentialite = lazy(() => import("./pages/Confidentialite"));
const Conditions = lazy(() => import("./pages/Conditions"));
const Landing = lazy(() => import("./pages/Landing"));
const ScannerAcces = lazy(() => import("./pages/ScannerAcces"));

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
        <Route path="/e/:id" element={<EventPublic />} />
        <Route path="/e/:id/:code" element={<EventPublic />} />
        <Route path="/confidentialite" element={<Confidentialite />} />
        <Route path="/conditions" element={<Conditions />} />
        <Route path="/scan/:id" element={<ScannerAcces />} />
        <Route
          path="/evenements/:id/scanner"
          element={
            <Protected>
              <Scanner />
            </Protected>
          }
        />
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
          <Route path="/evenements/nouveau" element={<EventCreate />} />
          <Route path="/evenements/:id" element={<EventDetail />} />
          <Route path="/compte" element={<Compte />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
