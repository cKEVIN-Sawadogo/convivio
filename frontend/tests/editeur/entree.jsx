// Monte l'éditeur RÉEL, avec ses fournisseurs, pour le test du geste complet.
import React from "react";
import ReactDOM from "react-dom/client";
import ColorModeProvider from "../../src/theme/ColorMode";
import { ToastProvider } from "../../src/components/Toast";
import { I18nProvider } from "../../src/i18n";
import { MemoryRouter } from "react-router-dom";
import EditeurCarte from "../../src/studio/EditeurCarte";
import StudioPleinEcran from "../../src/studio/StudioPleinEcran";

export function monter(el, etat) {
  ReactDOM.createRoot(el).render(
    <I18nProvider><ColorModeProvider><ToastProvider>
      <EditeurCarte id="ev1" etat={etat} onFerme={() => {}} onEnregistre={() => {}} />
    </ToastProvider></ColorModeProvider></I18nProvider>);
}

// Le studio plein écran, dans un routeur en mémoire (il navigue au retour).
// jsdom n'a ni `FontFace` ni canevas : le studio doit le CONSTATER et
// retomber sur l'aperçu serveur — c'est précisément ce que le banc vérifie.
export function monterStudio(el, etat, palette) {
  ReactDOM.createRoot(el).render(
    <I18nProvider><ColorModeProvider><ToastProvider>
      <MemoryRouter initialEntries={["/evenements/ev1/studio"]}>
        <StudioPleinEcran id="ev1" etat={etat} palette={palette} titre="Mariage d'Awa" />
      </MemoryRouter>
    </ToastProvider></ColorModeProvider></I18nProvider>);
}
