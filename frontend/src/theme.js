import { createTheme } from "@mui/material/styles";
import { NUIT, JOUR, ETATS, POLICE_TITRES, POLICE_TEXTE } from "./identite/index.js";

// L'identité « Minuit & Champagne » le soir, « Ivoire » le jour (ADR-006 §6,
// validée le 2026-11-08). Les valeurs viennent de identite/jetons.json, leur
// SOURCE UNIQUE — pas de couleur écrite ici. Remplace la palette ardoise et
// bleue d'origine (inspirée de SignatureCrafter) et Playfair/Inter.
const SERIF = POLICE_TITRES;
const SANS = POLICE_TEXTE;

// Jetons par mode (clair = jour, sombre = nuit).
const TOKENS = {
  light: {
    primary: { main: JOUR.encre, dark: "#0f0a14", light: JOUR.encre_douce, contrastText: JOUR.fond },
    secondary: { main: JOUR.or_profond, dark: "#6b4d10", light: NUIT.champagne, contrastText: "#ffffff" },
    bgDefault: JOUR.fond, bgPaper: JOUR.papier,
    textPrimary: JOUR.encre, textSecondary: JOUR.encre_douce, line: JOUR.filet,
    appBar: "rgba(250,246,239,0.88)", appBarText: JOUR.encre,
    cardShadow: "0 10px 30px rgba(28,20,36,0.06)",
    focus: JOUR.or_profond, lien: JOUR.or_profond,
    etats: { success: ETATS.ok, warning: ETATS.alerte, error: ETATS.danger, info: ETATS.info },
  },
  dark: {
    primary: { main: NUIT.champagne, dark: "#c9a24b", light: NUIT.champagne_clair, contrastText: NUIT.sur_champagne },
    secondary: { main: NUIT.rose, dark: "#c96a7e", light: "#f1b3c0", contrastText: NUIT.sur_champagne },
    bgDefault: NUIT.fond, bgPaper: NUIT.fond_2,
    textPrimary: NUIT.texte, textSecondary: NUIT.texte_doux, line: "#2c2238",
    appBar: "rgba(13,10,18,0.88)", appBarText: NUIT.texte,
    cardShadow: "0 10px 30px rgba(0,0,0,0.4)",
    focus: NUIT.champagne, lien: NUIT.champagne,
    etats: { success: ETATS.ok_nuit, warning: ETATS.alerte_nuit, error: ETATS.danger_nuit, info: ETATS.info_nuit },
  },
};

export function makeTheme(mode = "light", dir = "ltr") {
  const t = TOKENS[mode] || TOKENS.light;
  return createTheme({
    direction: dir,
    palette: {
      mode,
      primary: t.primary,
      secondary: t.secondary,
      background: { default: t.bgDefault, paper: t.bgPaper },
      text: { primary: t.textPrimary, secondary: t.textSecondary },
      success: { main: t.etats.success },
      warning: { main: t.etats.warning },
      error: { main: t.etats.error },
      info: { main: t.etats.info },
      divider: t.line,
    },
    shape: { borderRadius: 14 },
    typography: {
      fontFamily: SANS,
      // Cormorant est fine et petite à taille égale : un cran de graisse et de
      // corps de plus que Playfair pour garder la même présence.
      h1: { fontFamily: SERIF, fontWeight: 500, lineHeight: 1.05 },
      h2: { fontFamily: SERIF, fontWeight: 500, lineHeight: 1.08 },
      h3: { fontFamily: SERIF, fontWeight: 500, lineHeight: 1.1 },
      h4: { fontFamily: SERIF, fontWeight: 600, letterSpacing: "0.2px" },
      h5: { fontFamily: SERIF, fontWeight: 600, fontSize: "1.6rem" },
      h6: { fontFamily: SANS, fontWeight: 600 },
      body1: { fontWeight: 400 },
      button: { textTransform: "none", fontWeight: 500, letterSpacing: "0.2px" },
      subtitle2: { fontWeight: 600 },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          html: { WebkitFontSmoothing: "antialiased", scrollBehavior: "smooth" },
          body: { textRendering: "optimizeLegibility" },
          "::selection": { background: "rgba(233,199,123,0.35)" },
          "*:focus-visible": {
            outline: `2px solid ${t.focus}`,
            outlineOffset: "2px",
            borderRadius: "6px",
          },
          "@media (prefers-reduced-motion: reduce)": {
            "*, *::before, *::after": {
              animationDuration: "0.001ms !important",
              animationIterationCount: "1 !important",
              transitionDuration: "0.001ms !important",
              scrollBehavior: "auto !important",
            },
          },
        },
      },
      MuiLink: {
        styleOverrides: {
          root: { color: t.lien, textDecorationColor: "currentColor", fontWeight: 500 },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          // Les boutons de la marque sont des pilules (maquettes validées).
          root: { borderRadius: 999, paddingInline: 22, paddingBlock: 10 },
          containedPrimary: {
            boxShadow: "0 6px 18px rgba(28,20,36,0.18)",
            "&:hover": { boxShadow: "0 8px 22px rgba(28,20,36,0.24)" },
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          rounded: { borderRadius: 18 },
          outlined: { borderColor: t.line },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: { borderRadius: 18, border: `1px solid ${t.line}`, boxShadow: t.cardShadow },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundColor: t.appBar,
            backdropFilter: "blur(10px)",
            color: t.appBarText,
            borderBottom: `1px solid ${t.line}`,
          },
        },
        defaultProps: { elevation: 0, color: "default" },
      },
      MuiChip: { styleOverrides: { root: { borderRadius: 9, fontWeight: 600 } } },
      MuiTab: { styleOverrides: { root: { textTransform: "none", fontWeight: 600, fontSize: 15 } } },
      MuiTextField: { defaultProps: { variant: "outlined" } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: t.focus },
          },
        },
      },
      MuiTooltip: { styleOverrides: { tooltip: { backgroundColor: JOUR.encre, fontSize: 12 } } },
    },
  });
}

// Thème par défaut (clair) — compatibilité avec les imports existants.
const theme = makeTheme("light");
export default theme;
