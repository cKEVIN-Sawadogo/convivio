// Ce que le banc des composants de la refonte charge : les VRAIS composants
// (src/ui), avec React et le routeur, empaquetés comme Vite le ferait.
import React from "react";
import ReactDOM from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import * as UI from "../../src/ui";

export { React, ReactDOM, renderToStaticMarkup, act, MemoryRouter, UI };
