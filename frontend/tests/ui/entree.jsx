// Ce que le banc des composants de la refonte charge : les VRAIS composants
// (src/ui), avec React et le routeur, empaquetés comme Vite le ferait.
import React from "react";
import ReactDOM from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import * as UI from "../../src/ui";

// La page de connexion (2026-11-13) : le bouton Google ne paraît que si le
// serveur le dit configuré, et le retour en échec s'affiche.
import Connexion from "../../src/public/Connexion";
import { AuthProvider } from "../../src/auth/AuthContext";
import { viderCacheApi } from "../../src/api/client";

// La porte de l'ADR-009 (2026-11-17) : l'écran du scanner (règle, entrée,
// passage forcé, hors ligne) et la carte d'entrée de l'invité.
import VueScan from "../../src/jourj/Scan";
import { EspaceInviteAvec } from "../../src/invite/EspaceInvite";

// Les notifications du téléphone (ADR-011, 2026-11-24) : la carte « Être
// prévenu sur ce téléphone », selon ce que le navigateur sait faire.
import Notifications from "../../src/orga/fete/Notifications";
import NotificationsInvite from "../../src/fil/NotificationsInvite";
// Le menu des messages (ADR-013, 2026-11-24).
import MenuMessage, { useAppuiLong } from "../../src/fil/MenuMessage";
import { Conversation } from "../../src/fil/Salons";

export { React, ReactDOM, renderToStaticMarkup, act, MemoryRouter, UI, Connexion, AuthProvider, viderCacheApi, VueScan, EspaceInviteAvec, Notifications, NotificationsInvite, MenuMessage, useAppuiLong, Conversation };
