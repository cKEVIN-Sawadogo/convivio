// LE VOCABULAIRE VISUEL DE LA PAGE — tiré du produit lui-même.
//
// Le défaut qu'il répare
// -----------------------
// La première version de la page d'accueil était huit rectangles pleine
// largeur empilés, alternant marine et blanc, chacun avec un titre centré et
// une grille de cartes arrondies. Passée en niveaux de gris, aucune section ne
// se distinguait d'une autre.
//
// C'est précisément le test que `STRUCTURES_ET_HABILLAGES.md` §2.1 impose aux
// structures du socle — « posée à côté des autres en niveaux de gris, se
// distingue-t-elle encore ? » — et la page qui vend ce catalogue y échouait.
//
// D'où ce fichier : une grammaire, pas une collection d'effets.
//
// LES TROIS SIGNES
// ----------------
//   `Filet`  un trait qui SORT de la carte, en fond perdu. C'est le geste de
//            `carre` et de `talon` (modeles/structures.json). Un trait qui
//            s'arrête dans la marge borde ; un trait qui sort dit que la
//            composition continue au-delà.
//   `Coins`  les quatre équerres de la mire de scan. Le seul signe que ce
//            produit possède en propre, et personne d'autre.
//   `Chiffre` le quantième de la « date en croix » (docs/DATES_ET_LIEUX §3) :
//            un nombre qui domine, encadré de deux lignes de contexte.
//
// LES BLANCS SE HIÉRARCHISENT
// ----------------------------
// `RESPIRE` reprend le rapport 1 · 1,6 · 2,6 de DATES_ET_LIEUX §5. Des écarts
// égaux donnent une liste ; des écarts gradués donnent une composition. C'est
// vrai sur une carte de 105 mm comme sur une page de 1440 px.
import { Box, Typography } from "@mui/material";
import { POLICE_TITRES } from "../identite/index.js";

// Recopié de `modeles/habillages.json`. DEUX SOURCES POUR UNE MÊME DÉCISION,
// et c'est assumé plutôt que caché : le front ne peut pas lire un fichier du
// backend, et publier une route pour habiller une page d'accueil coûterait
// plus cher que la dérive qu'on évite. Si un habillage change de teinte, cette
// liste doit suivre — elle est courte et elle est ici, pas éparpillée.
//
// Les contrastes de ces palettes sont MESURÉS (carte_document.CONTRASTE_MIN),
// pas choisis à l'œil : les employer ici, c'est hériter de cette garantie.
export const PALETTES = {
  or_ivoire:      { fond: "#FBF7F0", encre: "#2B2118", douce: "#7F7057", filet: "#B08D57" },
  nuit_or:        { fond: "#10141A", encre: "#F2E7D0", douce: "#B9A98A", filet: "#C8A24B" },
  ciel_clair:     { fond: "#F7FAFD", encre: "#1F2D3D", douce: "#5D768D", filet: "#6FA8DC" },
  encre_moderne:  { fond: "#FFFFFF", encre: "#0F172A", douce: "#64748B", filet: "#2563EB" },
  terre_brulee:   { fond: "#FDF6EE", encre: "#3B2314", douce: "#886C54", filet: "#C2703D" },
  affiche:        { fond: "#F2F0EB", encre: "#14110F", douce: "#6B625A", filet: "#D6452B" },
  ardoise:        { fond: "#1C1F24", encre: "#EDEFF2", douce: "#A6ADB8", filet: "#7C8B9E" },
  feuille_tendre: { fond: "#F6F8F4", encre: "#22301F", douce: "#5E7358", filet: "#8FA98A" },
};

// 1 · 1,6 · 2,6 — Fibonacci, non par superstition mais parce que deux écarts
// ne s'y confondent jamais.
export const RESPIRE = { serre: 2, moyen: 3.2, large: 5.2 };

/** Un trait qui sort de la page des deux côtés. Le geste de `carre`. */
export function Filet({ couleur = "currentColor", epaisseur = 1, opacite = 1, sx }) {
  return (
    <Box aria-hidden sx={{
      height: 0, borderTop: `${epaisseur}px solid ${couleur}`, opacity: opacite,
      // Déborde de la colonne : le trait quitte la page au lieu de s'y arrêter.
      mx: "calc(50% - 50vw)", ...sx,
    }} />
  );
}

/** Les quatre équerres de la mire. Encadre sans enfermer. */
export function Coins({ couleur, taille = 26, epaisseur = 2, children, sx }) {
  const commun = {
    position: "absolute", width: taille, height: taille,
    borderColor: couleur, borderStyle: "solid", borderWidth: 0,
    pointerEvents: "none",
  };
  return (
    <Box sx={{ position: "relative", display: "inline-block", ...sx }}>
      {children}
      <Box aria-hidden sx={{ ...commun, top: 0, left: 0, borderTopWidth: epaisseur, borderLeftWidth: epaisseur }} />
      <Box aria-hidden sx={{ ...commun, top: 0, right: 0, borderTopWidth: epaisseur, borderRightWidth: epaisseur }} />
      <Box aria-hidden sx={{ ...commun, bottom: 0, left: 0, borderBottomWidth: epaisseur, borderLeftWidth: epaisseur }} />
      <Box aria-hidden sx={{ ...commun, bottom: 0, right: 0, borderBottomWidth: epaisseur, borderRightWidth: epaisseur }} />
    </Box>
  );
}

/** La date en croix, appliquée à un chiffre : contexte, ANCRE, contexte. */
export function Chiffre({ avant, valeur, apres, palette, sx }) {
  return (
    <Box sx={{ textAlign: "center", ...sx }}>
      {avant && (
        <Typography sx={{ fontSize: 11, letterSpacing: ".22em", textTransform: "uppercase",
                          color: palette.douce, mb: 1 }}>{avant}</Typography>
      )}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
        <Box sx={{ flex: 1, height: 0, borderTop: `1px solid ${palette.filet}`, opacity: .5 }} />
        <Typography component="span" sx={{
          fontFamily: POLICE_TITRES, fontWeight: 700, lineHeight: .9,
          fontSize: { xs: 40, md: 54 }, color: palette.encre,
        }}>{valeur}</Typography>
        <Box sx={{ flex: 1, height: 0, borderTop: `1px solid ${palette.filet}`, opacity: .5 }} />
      </Box>
      {apres && (
        <Typography sx={{ fontSize: 13, color: palette.douce, mt: 1.2, lineHeight: 1.4 }}>
          {apres}
        </Typography>
      )}
    </Box>
  );
}

/**
 * Un titre de section ferré à gauche, avec son filet court — la discipline de
 * la structure `laterale` : un seul axe, et tout y pend. Centrer un titre
 * au-dessus d'un contenu ferré à gauche est le défaut le plus fréquent des
 * pages faites à la main, exactement comme sur les cartes.
 */
export function TitreSection({ sur, children, palette, centre = false, sx }) {
  return (
    <Box sx={{ textAlign: centre ? "center" : "start", ...sx }}>
      {sur && (
        <Typography sx={{ fontSize: 11, letterSpacing: ".24em", textTransform: "uppercase",
                          color: palette.filet, fontWeight: 700, mb: 1.5 }}>{sur}</Typography>
      )}
      <Typography component="h2" sx={{
        fontFamily: POLICE_TITRES, fontWeight: 700,
        fontSize: { xs: 30, md: 44 }, lineHeight: 1.08, letterSpacing: "-.015em",
        color: palette.encre, maxWidth: centre ? 760 : 620, mx: centre ? "auto" : 0,
      }}>{children}</Typography>
      <Box sx={{ width: 54, height: 0, borderTop: `2px solid ${palette.filet}`,
                 mt: 2.5, mx: centre ? "auto" : 0 }} />
    </Box>
  );
}

/**
 * Bouton principal. Pas un rectangle qui se remplit au survol : un mot souligné
 * d'un filet qui s'étend — le vocabulaire du produit est le TRAIT, pas l'ombre.
 */
export function boutonFilet(palette, inverse = false) {
  const encre = inverse ? palette.fond : palette.encre;
  return {
    position: "relative", borderRadius: 0, px: 0, py: 1.2, minWidth: 0,
    color: encre, fontWeight: 800, fontSize: 16, letterSpacing: ".01em",
    bgcolor: "transparent", "&:hover": { bgcolor: "transparent" },
    "&::after": {
      content: '""', position: "absolute", left: 0, bottom: 6, height: 2,
      width: "100%", bgcolor: palette.filet, transformOrigin: "left",
      transform: "scaleX(1)", transition: "transform .35s cubic-bezier(.2,.7,.3,1)",
    },
    "&:hover::after": { transform: "scaleX(.35)" },
    "@media (prefers-reduced-motion: reduce)": {
      "&::after": { transition: "none" }, "&:hover::after": { transform: "scaleX(1)" },
    },
  };
}
