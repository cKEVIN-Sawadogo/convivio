// Le monogramme et le nom Convivio, tels que les maquettes les posent dans
// chaque navigation : le C ouvert, la flamme dans l'ouverture, et sur les
// pages publiques un second anneau plus fin.
//
// Les tracés viennent de src/identite (MONOGRAMME), la source unique déjà
// utilisée par le favicon et la page d'attente. La flamme prend la couleur de
// l'univers sur les pages d'univers (Univers-*.dc.html).
import { useId } from "react";
import { MONOGRAMME } from "../identite";

// La flamme prend ses trois teintes dans jetons.css (--flamme-<univers>-1..3).
export const FLAMMES = ["or", "anniversaire", "bapteme", "gala"];

/**
 * @param trait   "or" (sur la nuit) | "prune" (sur l'ivoire) | "creme" | "gala" | "bapteme"
 * @param anneau  le second anneau fin des pages publiques
 * @param flamme  clé de FLAMMES
 * @param nom     afficher « Convivio » à côté
 */
export default function Logo({ trait = "or", anneau = false, flamme = "or", taille = 30, nom = true, tailleNom = 22, titre = "Convivio" }) {
  const id = useId().replace(/:/g, "");
  const couleur = { creme: "var(--creme)", prune: "var(--prune)", or: "var(--or)", gala: "var(--gala)", bapteme: "var(--trait-bapteme)" }[trait];
  if (!couleur) throw new Error(`Trait de logo inconnu : ${trait}`);
  const f = FLAMMES.includes(flamme) ? flamme : "or";
  const teinte = (n) => ({ stopColor: `var(--flamme-${f}-${n})` });
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      {/* titre="" : le lien qui entoure le logo le nomme déjà ; le dessin se tait. */}
      <svg width={taille} height={taille} viewBox="0 0 64 64" {...(titre ? { role: "img", "aria-label": titre } : { "aria-hidden": "true", focusable: "false" })}>
        <defs>
          <radialGradient id={`fl-${id}`} cx="50%" cy="42%" r="60%">
            <stop offset="0" style={teinte(1)} />
            <stop offset="0.45" style={teinte(2)} />
            <stop offset="1" style={teinte(3)} />
          </radialGradient>
        </defs>
        <path d={MONOGRAMME.arc} fill="none" stroke={couleur} strokeWidth="4.2" strokeLinecap="round" />
        {anneau && <path d="M41 23.5A13 13 0 1 0 41 40.5" fill="none" stroke={couleur} strokeWidth="1.4" strokeLinecap="round" opacity="0.5" />}
        <ellipse cx="48.5" cy="32" rx="4.6" ry="5.8" fill={`url(#fl-${id})`} />
      </svg>
      {nom && (
        <span aria-hidden="true" style={{ fontFamily: "var(--police-titres)", fontWeight: 600, fontSize: tailleNom, letterSpacing: "0.03em", color: "inherit" }}>
          Convivio
        </span>
      )}
    </span>
  );
}
