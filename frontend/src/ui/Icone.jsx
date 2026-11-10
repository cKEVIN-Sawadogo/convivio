// Une icône de la refonte (tracés : ui/icones.js). Décorative par défaut
// (aria-hidden) ; avec `titre`, elle devient une image nommée pour les
// lecteurs d'écran (REFONTE.md §4 : images décoratives en aria-hidden).
import { createElement } from "react";
import { ICONES } from "./icones";

export default function Icone({ nom, taille = 20, epaisseur = 1.8, plein = false, titre, className = "", style }) {
  const elements = ICONES[nom];
  if (!elements) throw new Error(`Icône inconnue : ${nom}`);
  const nommee = Boolean(titre);
  return (
    <svg className={`cv-icone ${className}`.trim()} width={taille} height={taille} viewBox="0 0 24 24"
      fill={plein ? "currentColor" : "none"} stroke="currentColor" strokeWidth={epaisseur}
      strokeLinecap="round" strokeLinejoin="round" style={style}
      {...(nommee ? { role: "img", "aria-label": titre } : { "aria-hidden": "true", focusable: "false" })}>
      {elements.map(([balise, attributs], i) => createElement(balise, { key: i, ...attributs }))}
    </svg>
  );
}
