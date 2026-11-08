// LE CADRE DES PAGES DE COMPTE — et le formulaire EST une invitation.
//
// Pourquoi le partage gauche/droite a disparu
// --------------------------------------------
// Une moitié sombre à gauche, une moitié claire à droite : c'est la page de
// connexion de tout le monde. Vercel, Linear, Stripe, chaque produit du web.
// On peut l'habiller mieux — c'était la version précédente — mais on reste
// dans la carcasse de tout le monde, et elle a deux défauts propres :
//
//   · sur mobile, la moitié gauche disparaît. Le meilleur argument est jeté
//     là où arrive la majorité des organisateurs, par un lien WhatsApp ;
//   · deux blocs côte à côte se REGARDENT. Ils ne se parlent pas.
//
// L'IDÉE, ET ELLE VIENT DU PRODUIT
// ---------------------------------
// Convivio vend des faire-part. Le formulaire de création de compte n'a aucune
// raison de ressembler à un guichet de banque : il doit ressembler à ce qu'on
// vient y fabriquer.
//
// Alors le formulaire EST une carte. Papier ivoire, filet doré en retrait, les
// quatre équerres de la mire aux angles, le titre en Cormorant (ADR-006 §6). Elle est posée
// sur une table sombre où traînent deux autres cartes, à peine nettes, hors
// cadre — la pile dans laquelle la vôtre va prendre place.
//
// On ne remplit plus un formulaire. On répond à une invitation.
//
// Ce que ça règle au passage
// ---------------------------
// Il n'y a plus de moitié à cacher : la même composition tient de 360 px à
// 2560 px, elle se resserre, c'est tout. Aucun `display: none`, aucune
// décision à prendre sur ce qu'on sacrifie au petit écran.
import { Box, Container, Stack, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import LangSwitcher from "./LangSwitcher";
import Monogramme from "./Monogramme";
import { POLICE_TITRES, NUIT as MARQUE_NUIT, JOUR as MARQUE_JOUR } from "../identite/index.js";

// Les couleurs de la MARQUE (ADR-006 §6), plus celles d'un habillage de carte :
// l'écran de connexion est Convivio, pas la carte d'un couple.
const NUIT = { fond: MARQUE_NUIT.fond, encre: MARQUE_NUIT.texte, douce: MARQUE_NUIT.texte_doux,
               filet: MARQUE_NUIT.champagne };
const IVOIRE = { fond: MARQUE_JOUR.fond, encre: MARQUE_JOUR.encre, douce: MARQUE_JOUR.encre_douce,
                 filet: MARQUE_JOUR.or_profond };

/** Les deux cartes qui traînent sur la table, hors cadre. Décoratives, donc
 *  `aria-hidden` : un lecteur d'écran n'a rien à faire d'un décor. */
function CartesDeFond({ ecartees }) {
  return (
    <Box aria-hidden sx={{ position: "absolute", inset: 0, overflow: "hidden",
                           pointerEvents: "none" }}>
      {ecartees.map((c) => (
        <Box key={c.f} component="img" src={`/modeles/palettes/${c.f}.webp`} alt=""
             loading="lazy" decoding="async"
             sx={{
               position: "absolute", ...c.pos,
               height: { xs: 220, sm: 340, md: 520 }, width: "auto",
               transform: `rotate(${c.r}deg)`,
               opacity: { xs: .22, md: .38 },
               filter: "saturate(.85)",
             }} />
      ))}
      {/* Un voile qui assombrit les bords : les cartes s'éteignent en
          s'éloignant du centre, au lieu d'être coupées net par l'écran. */}
      <Box sx={{ position: "absolute", inset: 0,
                 background: `radial-gradient(120% 80% at 50% 45%, transparent 0%, ${NUIT.fond}CC 62%, ${NUIT.fond} 100%)` }} />
    </Box>
  );
}

export default function AuthLayout({ titre, sous_titre, carte = "or_ivoire",
                                     accroche, dessous, children }) {
  // La carte choisie par la page passe devant ; deux autres l'accompagnent,
  // pour qu'on voie une PILE et pas un objet unique.
  const autres = carte === "nuit_or" ? ["terre_brulee", "ciel_clair"]
    : carte === "ciel_clair" ? ["or_ivoire", "affiche"]
      : carte === "feuille_tendre" ? ["terre_brulee", "ardoise"]
        : ["nuit_or", "feuille_tendre"];

  return (
    <Box sx={{
      minHeight: "100vh", position: "relative", bgcolor: NUIT.fond,
      display: "flex", flexDirection: "column", alignItems: "center",
      px: 2, py: { xs: 4, md: 7 },
    }}>
      <CartesDeFond ecartees={[
        { f: autres[0], r: -13, pos: { top: "6%", left: "-6%" } },
        { f: autres[1], r: 11, pos: { bottom: "4%", right: "-7%" } },
      ]} />

      {/* L'en-tête flotte au-dessus de la table, discret. */}
      <Container maxWidth="lg" sx={{ position: "relative", mb: { xs: 4, md: 6 } }}>
        <Stack direction="row" alignItems="center">
          <Box component={RouterLink} to="/"
               sx={{ display: "flex", alignItems: "center", gap: 1.2,
                     textDecoration: "none", color: NUIT.encre, flexGrow: 1 }}>
            <Monogramme taille={30} />
            <Typography sx={{ fontFamily: POLICE_TITRES,
                              fontWeight: 700, fontSize: 20 }}>Convivio</Typography>
          </Box>
          <LangSwitcher />
        </Stack>
      </Container>

      {/* ── LA CARTE ──────────────────────────────────────────────────── */}
      <Box sx={{ position: "relative", width: "100%", maxWidth: 470,
                 flexGrow: 1, display: "flex", flexDirection: "column",
                 justifyContent: "center" }}>
        <Box sx={{
          position: "relative", bgcolor: IVOIRE.fond,
          px: { xs: 3, sm: 5.5 }, py: { xs: 4.5, sm: 6 },
          boxShadow: "0 50px 90px -40px rgba(0,0,0,.85)",
        }}>
          {/* Le filet en retrait — le cadre d'un faire-part, pas une bordure
              de composant. Il ne touche pas le bord du papier. */}
          <Box aria-hidden sx={{ position: "absolute", inset: { xs: 10, sm: 14 },
                                 border: `1px solid ${IVOIRE.filet}66`,
                                 pointerEvents: "none" }} />
          {/* Les quatre équerres de la mire, posées sur ce filet. */}
          {["tl", "tr", "bl", "br"].map((coin) => (
            <Box key={coin} aria-hidden sx={{
              position: "absolute", width: 16, height: 16,
              borderColor: IVOIRE.filet, borderStyle: "solid", borderWidth: 0,
              ...(coin[0] === "t" ? { top: { xs: 10, sm: 14 }, borderTopWidth: 2 }
                : { bottom: { xs: 10, sm: 14 }, borderBottomWidth: 2 }),
              ...(coin[1] === "l" ? { left: { xs: 10, sm: 14 }, borderLeftWidth: 2 }
                : { right: { xs: 10, sm: 14 }, borderRightWidth: 2 }),
            }} />
          ))}

          <Box sx={{ position: "relative" }}>
            {accroche && (
              <Typography sx={{ fontSize: 10.5, letterSpacing: ".26em",
                                textTransform: "uppercase", color: IVOIRE.filet,
                                fontWeight: 700, textAlign: "center", mb: 2.5 }}>
                {accroche}
              </Typography>
            )}
            <Typography component="h1" sx={{
              fontFamily: POLICE_TITRES, fontWeight: 700,
              fontSize: { xs: 30, sm: 36 }, lineHeight: 1.12, textAlign: "center",
              color: IVOIRE.encre,
            }}>{titre}</Typography>

            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5,
                       mt: 2.5, mb: sous_titre ? 2.5 : 4 }}>
              <Box sx={{ flex: 1, height: 0, borderTop: `1px solid ${IVOIRE.filet}`, opacity: .55 }} />
              <Box sx={{ width: 4, height: 4, transform: "rotate(45deg)",
                         bgcolor: IVOIRE.filet }} />
              <Box sx={{ flex: 1, height: 0, borderTop: `1px solid ${IVOIRE.filet}`, opacity: .55 }} />
            </Box>

            {sous_titre && (
              <Typography sx={{ mb: 4, color: IVOIRE.douce, fontSize: 15,
                                lineHeight: 1.6, textAlign: "center" }}>{sous_titre}</Typography>
            )}

            {children}
          </Box>
        </Box>

        {/* La ligne sous la carte, sur la table sombre — ce qu'on murmure en
            tendant le carton. */}
        {dessous && (
          <Typography sx={{ mt: 3.5, textAlign: "center", color: NUIT.douce,
                            fontSize: 14.5, lineHeight: 1.6, px: 2 }}>
            {dessous}
          </Typography>
        )}
      </Box>
    </Box>
  );
}

/** Le bouton d'un formulaire : PLEIN, large, sans coins arrondis.
 *
 *  C'est l'endroit où la grammaire de la page d'accueil ne s'applique pas.
 *  Là-bas, un mot souligné d'un filet est élégant ; ici, l'action principale
 *  doit être une cible large et évidente, atteignable au pouce. Appliquer le
 *  bouton-trait sur un formulaire, ce serait appliquer un style contre son
 *  usage. */
export const boutonPlein = {
  bgcolor: IVOIRE.encre, color: IVOIRE.fond, borderRadius: 0,
  py: 1.6, fontSize: 16, fontWeight: 800, letterSpacing: ".01em",
  boxShadow: "none",
  "&:hover": { bgcolor: "#43362A", boxShadow: "none" },
  "&.Mui-disabled": { bgcolor: `${IVOIRE.encre}55`, color: IVOIRE.fond },
};

/** Les champs, en papeterie : coins droits, filet à la ligne, fond blanc pour
 *  que la zone de saisie se distingue du papier ivoire de la carte. */
export const champ = {
  "& .MuiOutlinedInput-root": {
    borderRadius: 0, bgcolor: "#FFFFFF",
    "& fieldset": { borderColor: `${IVOIRE.encre}26` },
    "&:hover fieldset": { borderColor: IVOIRE.filet },
    "&.Mui-focused fieldset": { borderColor: IVOIRE.filet, borderWidth: 2 },
  },
  "& label.Mui-focused": { color: IVOIRE.encre },
};

/**
 * La robustesse du mot de passe, en FILET qui s'étend.
 *
 * Elle s'écrivait « Robustesse : Fort » — une phrase qu'on lit, ou pas. Un
 * trait qui s'allonge se voit sans être lu, et c'est le geste du produit.
 * Le mot reste à côté : une couleur seule ne dit rien à qui ne la distingue
 * pas, et le vert et l'ambre sont exactement la paire que la plupart des
 * daltonismes confondent.
 */
export function JaugeMotDePasse({ niveau, libelle }) {
  const teintes = { faible: "#B45309", moyen: "#B08D57", fort: "#15803D" };
  const parts = { faible: .33, moyen: .66, fort: 1 };
  if (!niveau) return null;
  return (
    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mt: 1.2 }}>
      <Box sx={{ flex: 1, height: 3, bgcolor: `${IVOIRE.encre}14`, position: "relative" }}>
        <Box sx={{
          position: "absolute", inset: 0, transformOrigin: "left",
          transform: `scaleX(${parts[niveau]})`, bgcolor: teintes[niveau],
          transition: "transform .3s cubic-bezier(.2,.7,.3,1), background-color .3s",
          "@media (prefers-reduced-motion: reduce)": { transition: "none" },
        }} />
      </Box>
      <Typography sx={{ fontSize: 12.5, color: teintes[niveau], fontWeight: 700,
                        minWidth: 52, textAlign: "end" }}>{libelle}</Typography>
    </Stack>
  );
}
