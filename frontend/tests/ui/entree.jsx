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

export { React, ReactDOM, renderToStaticMarkup, act, MemoryRouter, UI, Connexion, AuthProvider, viderCacheApi };
