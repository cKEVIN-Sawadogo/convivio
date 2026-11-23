import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
// Référencement et vitesse (2026-11-23, outils/mesure-vitesse.mjs) : MUI,
// emotion, le sélecteur de date et dayjs étaient chargés sur CHAQUE page
// (le thème clair/sombre MUI, `LocalizationProvider`, `ToastProvider`)…
// pour des composants que plus aucun écran n'affiche depuis la refonte
// (`components/Layout`, jamais rendu ; aucun `useToast`, aucun DatePicker).
// Retirés de la racine : sur un téléphone en 4G lente, le contenu
// apparaissait au bout de 4 à 6 s.

// Analytics Umami (respectueux de la vie privée) — chargé seulement si configuré au build.
const _umamiSrc = import.meta.env.VITE_UMAMI_SRC;
const _umamiId = import.meta.env.VITE_UMAMI_WEBSITE_ID;
if (_umamiSrc && _umamiId) {
  const s = document.createElement("script");
  s.defer = true;
  s.src = _umamiSrc;
  s.setAttribute("data-website-id", _umamiId);
  document.head.appendChild(s);
}
import { AuthProvider } from "./auth/AuthContext";
import ErrorBoundary from "./components/ErrorBoundary";
import { I18nProvider } from "./i18n";
import App from "./App";
// La refonte (ADR-007) : jetons et composants, chargés une fois pour tout le site.
import "./ui/polices.css";
import "./ui/jetons.css";
import "./ui/convivio.css";
import "./ui/mises-en-page.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <I18nProvider>
      <ErrorBoundary>
        <BrowserRouter>
          <AuthProvider>
            <App />
          </AuthProvider>
        </BrowserRouter>
      </ErrorBoundary>
    </I18nProvider>
  </React.StrictMode>
);
