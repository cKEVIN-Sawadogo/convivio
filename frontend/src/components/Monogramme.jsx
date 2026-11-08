// Le monogramme Convivio : un C ouvert comme une porte entrebâillée, et dans
// l'ouverture la lumière de l'invité qui arrive (ADR-006 §6, choisi par
// Christian le 2026-11-08). Les tracés viennent de identite/index.js, la seule
// définition ; ce composant ne fait que les dessiner.
import { useId } from "react";
import { MONOGRAMME, NUIT } from "../identite/index.js";

/**
 * @param {number} taille   côté en pixels
 * @param {string} trait    couleur du C (par défaut : la couleur du texte)
 * @param {boolean} fin     ajoute le second arc, plus fin (grandes tailles)
 * @param {string} titre    texte pour les lecteurs d'écran ; vide = décoratif
 */
export default function Monogramme({ taille = 32, trait = "currentColor", fin = true, titre = "" }) {
  // Un identifiant de dégradé par instance : deux monogrammes sur une même
  // page partageraient sinon le même `id`, et le second perdrait sa lumière.
  const id = `lumiere-${useId().replace(/:/g, "")}`;
  const l = MONOGRAMME.lumiere;
  return (
    <svg width={taille} height={taille} viewBox={MONOGRAMME.viewBox}
      role={titre ? "img" : undefined} aria-label={titre || undefined}
      aria-hidden={titre ? undefined : true} focusable="false" style={{ flex: "none" }}>
      <defs>
        <radialGradient id={id} cx="50%" cy="42%" r="60%">
          <stop offset="0" stopColor="#fff6dc" />
          <stop offset="0.45" stopColor={NUIT.champagne} />
          <stop offset="1" stopColor="#b8862c" />
        </radialGradient>
      </defs>
      <path d={MONOGRAMME.arc} fill="none" stroke={trait} strokeWidth="4.2" strokeLinecap="round" />
      {fin && taille >= 24 && (
        <path d={MONOGRAMME.arcInterieur} fill="none" stroke={trait} strokeWidth="1.4"
          strokeLinecap="round" opacity="0.5" />
      )}
      <ellipse cx={l.cx} cy={l.cy} rx={l.rx} ry={l.ry} fill={`url(#${id})`} />
    </svg>
  );
}
