import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import dayjs from "dayjs";
import "dayjs/locale/fr";
import ColorModeProvider from "./theme/ColorMode";

dayjs.locale("fr");
import { AuthProvider } from "./auth/AuthContext";
import { ToastProvider } from "./components/Toast";
import ErrorBoundary from "./components/ErrorBoundary";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ColorModeProvider>
      <ErrorBoundary>
        <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="fr">
          <BrowserRouter>
            <AuthProvider>
              <ToastProvider>
                <App />
              </ToastProvider>
            </AuthProvider>
          </BrowserRouter>
        </LocalizationProvider>
      </ErrorBoundary>
    </ColorModeProvider>
  </React.StrictMode>
);
