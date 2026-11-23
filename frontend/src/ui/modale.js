// UN PANNEAU QUI COUVRE TOUT L'ÉCRAN EST UNE BOÎTE DE DIALOGUE (accessibilité,
// 2026-11-23).
//
// Défaut trouvé par outils/audit-acces.mjs : l'enveloppe d'ouverture de la
// page invité et le résultat du scanner couvrent l'écran (position: fixed),
// mais Tab atteignait les onglets et les boutons CACHÉS derrière eux — on
// naviguait à l'aveugle (WCAG 2.4.3, 2.4.11). Tant que le panneau est là, tout
// le reste de la page devient `inert` : ni atteignable au clavier, ni lu par
// un lecteur d'écran, ni cliquable. Rendu tel quel à la fermeture.
import { useEffect } from "react";

/** Rend inerte tout ce qui n'est pas `el` ni l'un de ses ancêtres. Renvoie la
 *  fonction qui rétablit la page. Ce qui était DÉJÀ inerte n'est pas touché. */
export function rendreLeResteInerte(el) {
  const touches = [];
  if (!el || typeof document === "undefined") return () => {};
  for (let n = el; n && n.parentElement && n !== document.body; n = n.parentElement) {
    for (const frere of n.parentElement.children) {
      if (frere === n || frere.hasAttribute("inert") || /^(SCRIPT|STYLE|LINK)$/.test(frere.tagName)) continue;
      frere.setAttribute("inert", "");
      touches.push(frere);
    }
  }
  return () => touches.forEach((f) => f.removeAttribute("inert"));
}

/** Tant que `actif`, le panneau `ref` est seul atteignable. */
export function useModale(ref, actif = true) {
  useEffect(() => {
    if (!actif || !ref.current) return undefined;
    return rendreLeResteInerte(ref.current);
  }, [ref, actif]);
}
