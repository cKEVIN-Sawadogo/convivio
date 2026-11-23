// Internationalisation — module maison, sans dépendance externe.
//
// Principe : un dictionnaire par langue (clé -> texte), un contexte React qui
// expose `t(clé, variables)`, la langue courante, le sens d'écriture (dir) et
// `setLangue`. La langue est persistée (localStorage) et détectée d'après le
// navigateur au premier passage. Fallback automatique vers le français puis la clé.
//
// Ajouter une langue = 1 entrée dans LANGUES + 1 fichier dans ./locales.
// Ajouter une chaîne = 1 clé dans chaque fichier de ./locales.

import { createContext, useContext, useState, useEffect, useMemo, useCallback } from "react";
import { cleSelonNombre } from "./pluriel.js";
// Les paquets par langue, leur chargement et le repli d'une clé :
// ./dictionnaires.js (testé tel quel par tests/textes.test.mjs).
import { CODES, chargerLangue, dictionnaire, langueChargee, texteDe } from "./dictionnaires.js";
export { chargerLangue, texteDe };

export const LANGUES = [
  { code: "fr", nom: "Français", dir: "ltr" },
  { code: "en", nom: "English", dir: "ltr" },
  { code: "es", nom: "Español", dir: "ltr" },
  { code: "pt", nom: "Português", dir: "ltr" },
  { code: "ar", nom: "العربية", dir: "rtl" },
  { code: "zh", nom: "中文", dir: "ltr" },
];

export function dirDe(code) {
  return (LANGUES.find((l) => l.code === code) || {}).dir || "ltr";
}

function detecter() {
  try {
    const sauv = localStorage.getItem("langue");
    if (sauv && CODES.has(sauv)) return sauv;
    const nav = (navigator.language || "fr").slice(0, 2).toLowerCase();
    return CODES.has(nav) ? nav : "fr";
  } catch {
    return "fr";
  }
}

const I18nCtx = createContext(null);

export function I18nProvider({ children }) {
  const [langue, setLangueState] = useState(detecter);
  // Un visiteur dans une autre langue que le français : on attend SON paquet
  // avant d'afficher, plutôt que de montrer le français puis de le changer.
  const [pret, setPret] = useState(() => langueChargee(langue));
  useEffect(() => {
    if (langueChargee(langue)) { setPret(true); return; }
    let vivant = true;
    chargerLangue(langue).then(() => { if (vivant) setPret(true); });
    return () => { vivant = false; };
  }, [langue]);
  const dir = dirDe(langue);

  useEffect(() => {
    // Niveau HTML : pilote la direction du texte (RTL pour l'arabe) et la langue.
    document.documentElement.lang = langue;
    document.documentElement.dir = dir;
    // L'arabe et le chinois : leur police seulement dans leur langue (la
    // police chinoise, ~120 Ko, partait sur chaque page française pour un
    // seul caractère du sélecteur de langue — vitesse, 2026-11-23).
    const FAMILLES = { ar: "Noto+Naskh+Arabic:wght@400;600", zh: "Noto+Sans+SC:wght@400;500" };
    if (FAMILLES[langue] && !document.getElementById(`police-${langue}`)) {
      const l = document.createElement("link");
      l.id = `police-${langue}`;
      l.rel = "stylesheet";
      l.href = `https://fonts.googleapis.com/css2?family=${FAMILLES[langue]}&display=swap`;
      document.head.appendChild(l);
    }
  }, [langue, dir]);

  const setLangue = useCallback((code) => {
    if (!CODES.has(code)) return;
    try { localStorage.setItem("langue", code); } catch { /* ignore */ }
    // Le paquet d'abord, puis la bascule : l'écran ne passe jamais par des clés.
    chargerLangue(code).then(() => setLangueState(code));
  }, []);

  const t = useCallback((cle, vars) => {
    const d = dictionnaire(langue);
    cle = cleSelonNombre(d, cle, vars, langue);
    let s = texteDe(langue, cle);
    if (vars) for (const k in vars) s = s.split(`{${k}}`).join(String(vars[k]));
    return s;
  }, [langue]);

  const value = useMemo(() => ({ langue, setLangue, t, dir }), [langue, setLangue, t, dir, pret]);
  return <I18nCtx.Provider value={value}>{pret ? children : null}</I18nCtx.Provider>;
}

export function useT() {
  const ctx = useContext(I18nCtx);
  if (!ctx) {
    // Repli sûr si un composant est monté hors du provider (ne casse jamais le rendu).
    return { langue: "fr", dir: "ltr", setLangue: () => {}, t: (c, vars) => {
      let s = texteDe("fr", c);
      if (vars) for (const k in vars) s = s.split(`{${k}}`).join(String(vars[k]));
      return s;
    } };
  }
  return ctx;
}
