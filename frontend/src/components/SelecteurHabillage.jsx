// LA MÊME COMPOSITION, HUIT HABITS — jouable.
//
// L'idée centrale du produit, rendue manipulable
// -----------------------------------------------
// `STRUCTURES_ET_HABILLAGES.md` §1 : « une carte de mariage en or et une carte
// de gala en anthracite peuvent partager la même ossature. Ce qui les
// distingue n'est pas la composition, c'est la palette, l'appariement de
// polices et le jeu d'ornements. »
//
// C'est l'idée qui fait tenir tout le catalogue, et elle était jusqu'ici
// racontée en une phrase. Ici, le visiteur CLIQUE et voit la même carte
// changer d'habit sans bouger d'un millimètre. Aucune démonstration écrite
// n'égale ce moment : il comprend le mécanisme en une seconde, et il comprend
// du même coup pourquoi il y a soixante-quatre modèles et pas huit.
//
// Les images sont les vraies : `references_rendu/cat_croix_<habillage>_recto`,
// rendues par le moteur dans l'image Docker, avec les vraies polices. Le bloc
// du nom y a été repeint — aucune donnée personnelle sur la page publique.
//
// Trois égards
// ------------
//   · l'avance automatique S'ARRÊTE dès que le visiteur touche quoi que ce
//     soit. Un carrousel qui continue de tourner pendant qu'on regarde une
//     vignette est une bagarre, pas une animation ;
//   · `prefers-reduced-motion` supprime l'avance ET le fondu ;
//   · les pastilles sont de vrais boutons, atteignables au clavier, avec
//     `aria-pressed` — un sélecteur qui n'existe qu'à la souris exclut.
import { useCallback, useEffect, useRef, useState } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { PALETTES } from "./marque";
import { POLICE_TITRES } from "../identite/index.js";

// L'ordre raconte quelque chose : on part du code de la papeterie de mariage
// (l'or sur ivoire), on va vers le plus éloigné (l'affiche de concert), et on
// revient. Un ordre alphabétique n'aurait rien dit.
const HABILLAGES = [
  { id: "or_ivoire",      nom: "Or sur ivoire" },
  { id: "nuit_or",        nom: "Nuit et or" },
  { id: "feuille_tendre", nom: "Feuille tendre" },
  { id: "ciel_clair",     nom: "Ciel clair" },
  { id: "terre_brulee",   nom: "Terre brûlée" },
  { id: "affiche",        nom: "Affiche" },
  { id: "ardoise",        nom: "Ardoise" },
  { id: "encre_moderne",  nom: "Encre moderne" },
];

const DUREE = 3600;

export default function SelecteurHabillage({ t, palette }) {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  const minuterie = useRef(null);

  const doux = typeof window !== "undefined"
    && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (!auto || doux) return;
    minuterie.current = setTimeout(() => setI((n) => (n + 1) % HABILLAGES.length), DUREE);
    return () => clearTimeout(minuterie.current);
  }, [i, auto, doux]);

  // Dès qu'on touche, on rend la main : l'avance ne reprend pas.
  const choisir = useCallback((n) => { setAuto(false); setI(n); }, []);

  const clavier = (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); choisir((i + 1) % HABILLAGES.length); }
    if (e.key === "ArrowLeft") { e.preventDefault(); choisir((i - 1 + HABILLAGES.length) % HABILLAGES.length); }
  };

  const courant = HABILLAGES[i];

  return (
    <Box onKeyDown={clavier}>
      {/* La carte. Toutes les images sont empilées et seule l'active est
          opaque : le fondu est croisé, et aucune ne se recharge au clic. */}
      <Box sx={{ position: "relative", width: "100%", maxWidth: 300, mx: "auto",
                 aspectRatio: "105 / 148" }}>
        {HABILLAGES.map((h, n) => (
          <Box key={h.id} component="img"
               src={`/modeles/palettes/${h.id}.webp`}
               alt={n === i ? `${t("home.palette.alt")} ${h.nom}` : ""}
               aria-hidden={n !== i}
               loading={n < 2 ? "eager" : "lazy"} decoding="async"
               sx={{
                 position: "absolute", inset: 0, width: "100%", height: "100%",
                 objectFit: "contain",
                 opacity: n === i ? 1 : 0,
                 transition: doux ? "none" : "opacity .55s ease",
                 boxShadow: n === i ? "0 30px 70px -25px rgba(0,0,0,.65)" : "none",
               }} />
        ))}
      </Box>

      {/* Le nom de l'habillage, sur une ligne de hauteur fixe : sans ça, le
          bloc entier tressaute quand le nom change de longueur. */}
      <Box sx={{ height: 30, mt: 3, textAlign: "center" }}>
        <Typography aria-live="polite" sx={{
          fontFamily: POLICE_TITRES, fontSize: 21,
          color: palette.encre, transition: doux ? "none" : "opacity .3s ease",
        }}>
          {courant.nom}
        </Typography>
      </Box>

      {/* Les pastilles : chacune porte les VRAIES couleurs de son habillage —
          le fond, l'encre, le filet. On choisit une palette en la voyant, pas
          en lisant son nom. */}
      <Stack direction="row" spacing={1.2} justifyContent="center"
             flexWrap="wrap" useFlexGap sx={{ mt: 2.5 }}>
        {HABILLAGES.map((h, n) => {
          const p = PALETTES[h.id];
          const actif = n === i;
          return (
            <Box key={h.id} component="button" type="button"
                 onClick={() => choisir(n)}
                 aria-pressed={actif} aria-label={h.nom} title={h.nom}
                 sx={{
                   position: "relative", cursor: "pointer", p: 0,
                   width: 34, height: 34, borderRadius: "50%",
                   border: `1px solid ${actif ? palette.filet : `${palette.douce}55`}`,
                   background: `conic-gradient(${p.fond} 0 55%, ${p.filet} 55% 82%, ${p.encre} 82% 100%)`,
                   transform: actif ? "scale(1.16)" : "scale(1)",
                   transition: doux ? "none" : "transform .3s cubic-bezier(.2,.7,.3,1), border-color .3s",
                   "&:hover": { transform: "scale(1.16)" },
                   "&:focus-visible": { outline: `2px solid ${palette.filet}`, outlineOffset: 3 },
                 }} />
          );
        })}
      </Stack>

      <Typography sx={{ mt: 2.5, textAlign: "center", fontSize: 13,
                        color: palette.douce }}>
        {t("home.palette.aide")}
      </Typography>
    </Box>
  );
}
