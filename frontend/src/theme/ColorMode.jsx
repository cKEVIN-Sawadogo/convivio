import { createContext, useContext, useMemo, useState, useCallback } from "react";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { makeTheme } from "../theme.js";

const ColorModeContext = createContext({ mode: "light", basculer: () => {} });
export const useColorMode = () => useContext(ColorModeContext);

function modeInitial() {
  try {
    const enregistre = localStorage.getItem("convivio_theme");
    if (enregistre === "light" || enregistre === "dark") return enregistre;
  } catch { /* ignore */ }
  // Défaut : préférence système.
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export default function ColorModeProvider({ children }) {
  const [mode, setMode] = useState(modeInitial);

  const basculer = useCallback(() => {
    setMode((m) => {
      const suivant = m === "light" ? "dark" : "light";
      try { localStorage.setItem("convivio_theme", suivant); } catch { /* ignore */ }
      return suivant;
    });
  }, []);

  const theme = useMemo(() => makeTheme(mode), [mode]);
  const valeur = useMemo(() => ({ mode, basculer }), [mode, basculer]);

  return (
    <ColorModeContext.Provider value={valeur}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ColorModeContext.Provider>
  );
}
