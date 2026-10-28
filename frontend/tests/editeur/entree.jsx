// Monte l'éditeur RÉEL, avec ses fournisseurs, pour le test du geste complet.
import React from "react";
import ReactDOM from "react-dom/client";
import ColorModeProvider from "../../src/theme/ColorMode";
import { ToastProvider } from "../../src/components/Toast";
import { I18nProvider } from "../../src/i18n";
import EditeurCarte from "../../src/studio/EditeurCarte";

export function monter(el, etat) {
  ReactDOM.createRoot(el).render(
    <I18nProvider><ColorModeProvider><ToastProvider>
      <EditeurCarte id="ev1" etat={etat} onFerme={() => {}} onEnregistre={() => {}} />
    </ToastProvider></ColorModeProvider></I18nProvider>);
}
