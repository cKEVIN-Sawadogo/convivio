// LA PREUVE VISIBLE — de vraies cartes, pas des icônes.
//
// Le défaut le plus coûteux de l'ancienne page d'accueil : elle ne montrait
// RIEN. Pas une carte, pas un écran, pas une photo. Pour un produit dont la
// valeur est visuelle, demander au visiteur de croire sur parole est le plus
// sûr moyen de le perdre.
//
// Ces images ne sont pas des maquettes. Ce sont les fichiers de
// `references_rendu/`, produits par le vrai moteur dans l'image Docker, avec
// les vraies polices installées par fontconfig et la mise en forme arabe
// réelle. Ce que le visiteur voit ici est exactement ce qu'un imprimeur
// recevrait.
//
// Une par STRUCTURE, et les huit habillages représentés : la bande démontre
// d'elle-même « huit compositions × huit habillages » sans avoir à l'écrire.
import { Box } from "@mui/material";
import { keyframes } from "@mui/system";

const defilement = keyframes`
  from { transform: translateX(0); }
  to   { transform: translateX(-50%); }
`;

// AUCUN NOM DE PERSONNE SUR CES CARTES.
//
// Elles viennent du test de fumée, qui les rend avec ses données d'essai —
// « Awa Ouédraogo », « Marie-Christine Ouédraogo-Kaboré ». Des noms qui
// ressemblent à de vrais invités, sur la page publique d'un produit qui vend
// l'effacement automatique des données personnelles. La contradiction se
// serait vue.
//
// Le bloc du nom a donc été repeint dans chaque carte, à la position exacte
// que la structure déclare (millimètres × échelle de l'image), dans la police
// que l'habillage résout, et remplacé par « Votre nom ». Ce n'est pas une
// donnée personnelle, ça montre la calligraphie — qui est l'argument — et ça
// invite le visiteur à se projeter : le procédé classique de la papeterie
// d'échantillon.
//
// Le nom du LIEU reste (« Salle Le Baobab, Ouagadougou ») : ce n'est pas une
// personne, et il ancre le produit là où sont ses premiers organisateurs.
export const MODELES = [
  { f: "croix-or_ivoire",            nom: "La croix — Or sur ivoire" },
  { f: "bandeau-nuit_or",            nom: "Le bandeau — Nuit et or" },
  { f: "talon-affiche",              nom: "Le talon — Affiche" },
  { f: "laterale-encre_moderne",     nom: "La latérale — Encre moderne" },
  { f: "carre-feuille_tendre",       nom: "Le carré — Feuille tendre" },
  { f: "deux_colonnes-terre_brulee", nom: "Les deux colonnes — Terre brûlée" },
  { f: "ample-ardoise",              nom: "L'ample — Ardoise" },
  { f: "paysage-ciel_clair",         nom: "La paysage — Ciel clair" },
];

/**
 * Bande défilante. Deux copies de la liste bout à bout et une translation de
 * -50 % : la boucle est invisible parce que la seconde copie prend exactement
 * la place de la première.
 *
 * `prefers-reduced-motion` arrête le défilement — une bande qui bouge sans fin
 * est pénible pour qui a le mal des transports, et illisible pour qui lit
 * lentement. Le contenu reste entièrement accessible, il ne bouge plus.
 */
export default function GalerieModeles({ hauteur = 260, vitesse = 60, opacite = 1 }) {
  const liste = [...MODELES, ...MODELES];
  return (
    <Box sx={{
      position: "relative", overflow: "hidden", py: 1,
      // Les bords s'estompent : la bande semble continuer au-delà de l'écran
      // au lieu d'être coupée net.
      maskImage: "linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)",
      WebkitMaskImage: "linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)",
    }}>
      <Box sx={{
        display: "flex", gap: 2.5, width: "max-content",
        animation: `${defilement} ${vitesse}s linear infinite`,
        "&:hover": { animationPlayState: "paused" },
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      }}>
        {liste.map((m, i) => (
          <Box key={`${m.f}-${i}`} component="figure" sx={{ m: 0, flex: "0 0 auto" }}>
            <Box
              component="img"
              src={`/modeles/${m.f}.webp`}
              alt={m.nom}
              loading={i < 4 ? "eager" : "lazy"}
              decoding="async"
              sx={{
                height: hauteur, width: "auto", display: "block", opacity: opacite,
                borderRadius: 1.5, boxShadow: "0 18px 40px -18px rgba(0,0,0,.55)",
                transition: "transform .35s ease",
                "&:hover": { transform: "translateY(-6px)" },
              }}
            />
          </Box>
        ))}
      </Box>
    </Box>
  );
}
