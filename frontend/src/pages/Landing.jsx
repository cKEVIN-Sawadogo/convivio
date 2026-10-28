// PAGE D'ACCUEIL — « De l'invitation à l'entrée ».
//
// CE QUI A ÉTÉ REFAIT, ET LE REPROCHE QUI L'A DÉCLENCHÉ
// ------------------------------------------------------
// La version précédente était huit rectangles pleine largeur empilés, marine
// puis blanc puis marine, chacun avec un titre centré et une grille de cartes
// arrondies. Le reproche était juste, et plus dur qu'il n'y paraît : la page
// échouait au test que le produit impose à ses propres modèles.
//
//   « Une structure n'entre au socle que si elle apporte une COMPOSITION, pas
//     une variante. Le critère : posée à côté des autres en niveaux de gris,
//     se distingue-t-elle encore ? »   — STRUCTURES_ET_HABILLAGES §2.1
//
// Passée en niveaux de gris, l'ancienne page ne se distinguait pas d'elle-même
// d'une section à l'autre. Elle vendait un catalogue de compositions en étant
// un empilement de rectangles repeints.
//
// LES QUATRE DÉCISIONS
// --------------------
// 1. CHAQUE SECTION A SA SILHOUETTE. Une bande coupée en biais, une colonne
//    ferrée à gauche, un chapelet vertical, un plein cadre débordant, un
//    diptyque asymétrique. Pas deux fois la même grille.
//
// 2. LA PALETTE VIENT DES HABILLAGES. `nuit_or`, `or_ivoire`, `terre_brulee`,
//    `affiche`… La page est habillée par les palettes qu'elle vend — et leurs
//    contrastes sont MESURÉS, pas choisis à l'œil. Fini le marine/blanc qui
//    fait bégayer.
//
// 3. LE VOCABULAIRE EST CELUI DES CARTES. Le filet en fond perdu, les quatre
//    équerres de la mire, le chiffre entre deux traits, les blancs gradués
//    1 · 1,6 · 2,6. Voir `components/marque.jsx`.
//
// 4. LES BOUTONS SONT DES TRAITS, PAS DES PILULES. Le geste du produit est le
//    filet ; un rectangle qui se remplit au survol appartient à tout le monde.
//
// Toujours aucune dépendance ajoutée : CSS, IntersectionObserver, et
// `prefers-reduced-motion` respecté partout.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  Box, Container, Typography, Button, Grid, Stack, Link,
  ThemeProvider, CssBaseline,
} from "@mui/material";
import { makeTheme } from "../theme.js";
import { useT } from "../i18n";
import LangSwitcher from "../components/LangSwitcher";
import DemoPorte from "../components/DemoPorte";
import GalerieModeles from "../components/GalerieModeles";
import SectionContact from "../components/SectionContact";
import SelecteurHabillage from "../components/SelecteurHabillage";
import { PALETTES, Filet, Coins, Chiffre, TitreSection, boutonFilet } from "../components/marque";
import {
  grilleTarifaire, deviseDuVisiteur, formaterPrixEnParts, plan as planDe,
} from "../tarifs";
import QrCode2Icon from "@mui/icons-material/QrCode2";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import LockIcon from "@mui/icons-material/Lock";
import PublicIcon from "@mui/icons-material/Public";
import PriceCheckIcon from "@mui/icons-material/PriceCheck";
import AutoDeleteOutlinedIcon from "@mui/icons-material/AutoDeleteOutlined";
import BackupOutlinedIcon from "@mui/icons-material/BackupOutlined";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";

const P = PALETTES;

function Apparait({ children, delai = 0, sx }) {
  const ref = useRef(null);
  const [vu, setVu] = useState(false);
  useEffect(() => {
    const doux = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (doux || !("IntersectionObserver" in window)) { setVu(true); return; }
    const o = new IntersectionObserver(([e]) => e.isIntersecting && setVu(true), { rootMargin: "-50px" });
    if (ref.current) o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return (
    <Box ref={ref} sx={{
      opacity: vu ? 1 : 0, transform: vu ? "none" : "translateY(20px)",
      transition: `opacity .65s ease ${delai}ms, transform .65s cubic-bezier(.2,.7,.3,1) ${delai}ms`,
      ...sx,
    }}>{children}</Box>
  );
}

export default function Landing() {
  const { t, dir, langue } = useT();
  const themeClair = useMemo(() => makeTheme("light", dir), [dir]);

  // --- Les tarifs viennent du SERVEUR -------------------------------------
  //
  // Ils étaient écrits en dur ici : « 39 », « 99 », mention « CAD ». Le
  // serveur, lui, facture 20 000 FCFA à un événement en XOF — et la
  // production tourne en XOF par défaut. Un visiteur de Ouagadougou lisait
  // donc un prix qu'il n'aurait jamais payé. Voir src/tarifs.js.
  const [grille, setGrille] = useState(null);
  const [devise, setDevise] = useState(null);
  useEffect(() => {
    let vivant = true;
    grilleTarifaire().then((g) => {
      if (!vivant) return;
      setGrille(g);
      // Devinée au fuseau horaire, pas à la langue : on peut lire en français
      // depuis Chicoutimi comme depuis Ouagadougou. Le visiteur peut changer.
      setDevise((d) => d || deviseDuVisiteur(g));
    });
    return () => { vivant = false; };
  }, []);

  const REASSURANCE = [
    { icon: <LockIcon />, texte: t("landing.reassure.pay") },
    { icon: <PublicIcon />, texte: t("landing.reassure.data") },
    { icon: <PriceCheckIcon />, texte: t("landing.reassure.nofees") },
    { icon: <CheckCircleIcon />, texte: t("landing.reassure.law") },
  ];
  // Les trois plans, prix et quotas venus de l'API. Tant qu'elle n'a pas
  // répondu, `grille` est nul et la colonne du prix reste vide plutôt que
  // d'afficher un chiffre qu'il faudrait ensuite corriger sous les yeux du
  // visiteur — voir le trait d'attente dans le rendu.
  const PLANS = [
    { id: "gratuit", nom: t("plan.free.name"), cle: "plan.free", reco: false, pts: t("plan.free.pts") },
    { id: "essentiel", nom: t("plan.essential.name"), cle: "plan.essential", reco: true, pts: t("plan.essential.pts") },
    { id: "prestige", nom: t("plan.prestige.name"), cle: "plan.prestige", reco: false, pts: t("plan.prestige.pts") },
  ].map((p) => {
    const d = grille && devise ? planDe(grille, p.id) : null;
    return {
      ...p,
      quota: d?.quota,
      montant: d ? formaterPrixEnParts(d.prix[devise], devise, langue) : null,
      detail: t(`${p.cle}.detail`, d ? { n: d.quota.toLocaleString(langue) } : undefined),
      // `pts` est un TABLEAU dans les six dictionnaires. Le code faisait
      // `String(pts).split("|")` : un tableau converti en chaîne donne
      // « a,b,c », que le découpage sur « | » ne coupe pas — les quatre
      // avantages s'affichaient sur une seule ligne, séparés par des
      // virgules. On accepte les deux formes, pour qu'un dictionnaire
      // écrit avec des barres verticales ne casse rien non plus.
      pts: (Array.isArray(p.pts) ? p.pts : String(p.pts).split("|"))
        .map((x) => (d ? String(x).split("{n}").join(d.quota.toLocaleString(langue)) : String(x))),
    };
  });
  const ETAPES = ["1", "2", "3", "4"].map((n) => ({
    n: `0${n}`, t: t(`home.trip.${n}.t`), d: t(`home.trip.${n}.d`),
  }));
  const PEURS = [1, 2, 3, 4, 5].map((i) => ({ q: t(`home.fear.${i}.q`), r: t(`home.fear.${i}.r`) }));
  const SECURITE = [
    { icon: <ShieldOutlinedIcon />, t: t("home.sec.1.t"), d: t("home.sec.1.d") },
    { icon: <PublicIcon />, t: t("home.sec.2.t"), d: t("home.sec.2.d") },
    { icon: <AutoDeleteOutlinedIcon />, t: t("home.sec.3.t"), d: t("home.sec.3.d") },
    { icon: <BackupOutlinedIcon />, t: t("home.sec.4.t"), d: t("home.sec.4.d") },
  ];

  return (
    <ThemeProvider theme={themeClair}>
    <CssBaseline />
    <Box sx={{ bgcolor: P.affiche.fond, overflowX: "hidden" }}>

      {/* ── Barre ─────────────────────────────────────────────────────── */}
      <Box sx={{ position: "sticky", top: 0, zIndex: 30,
                 bgcolor: `${P.nuit_or.fond}F2`, backdropFilter: "blur(10px)" }}>
        <Container maxWidth="lg" sx={{ py: 1.6, display: "flex", alignItems: "center", gap: 1.5 }}>
          <Coins couleur={P.nuit_or.filet} taille={12} epaisseur={1.5}>
            <Box sx={{ width: 30, height: 30, display: "grid", placeItems: "center",
                       color: P.nuit_or.filet }}><QrCode2Icon fontSize="small" /></Box>
          </Coins>
          <Typography sx={{ fontFamily: "'Playfair Display', serif", fontWeight: 700,
                            fontSize: 21, flexGrow: 1, color: P.nuit_or.encre, ml: .5 }}>
            Convivio
          </Typography>
          <LangSwitcher />
          <Button component={RouterLink} to="/connexion" size="small"
                  sx={{ color: P.nuit_or.douce }}>{t("nav.login")}</Button>
          <Button component={RouterLink} to="/inscription" size="small"
                  sx={{ ...boutonFilet(P.nuit_or, true), fontSize: 14, color: P.nuit_or.encre, ml: 1 }}>
            {t("nav.start")}
          </Button>
        </Container>
      </Box>

      {/* ══ HERO — diptyque asymétrique, ferré à gauche ═════════════════
          Rien n'est centré : c'est la discipline de la structure `laterale`.
          Un titre centré au-dessus d'un contenu ferré à gauche est le défaut
          le plus fréquent des pages faites à la main. */}
      <Box sx={{ bgcolor: P.nuit_or.fond, color: P.nuit_or.encre,
                 pt: { xs: 7, md: 12 }, pb: { xs: 0, md: 0 }, position: "relative" }}>
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 5, md: 4 }} alignItems="center">
            <Grid item xs={12} md={7}>
              <Apparait>
                <Typography sx={{ fontSize: 11, letterSpacing: ".26em", textTransform: "uppercase",
                                  color: P.nuit_or.filet, fontWeight: 700, mb: 3 }}>
                  {t("home.hero.types")}
                </Typography>
                <Typography component="h1" sx={{
                  fontFamily: "'Playfair Display', serif", fontWeight: 700,
                  fontSize: { xs: 44, sm: 60, md: 76 }, lineHeight: .98, letterSpacing: "-.03em",
                }}>
                  {t("home.hero.h1")}
                </Typography>
                <Box sx={{ width: 72, height: 0, borderTop: `2px solid ${P.nuit_or.filet}`, my: 3.5 }} />
                <Typography sx={{ fontSize: { xs: 17, md: 19 }, color: P.nuit_or.douce,
                                  maxWidth: 520, lineHeight: 1.6 }}>
                  {t("home.hero.sub")}
                </Typography>
                <Stack direction="row" spacing={4} alignItems="center" sx={{ mt: 5 }} flexWrap="wrap" useFlexGap>
                  <Button component={RouterLink} to="/inscription"
                          endIcon={<ArrowForwardIcon />} sx={boutonFilet(P.nuit_or, true)}>
                    {t("home.hero.cta")}
                  </Button>
                  <Link component={RouterLink} to="/connexion" underline="hover"
                        sx={{ color: P.nuit_or.douce, fontSize: 15 }}>
                    {t("home.hero.cta2")}
                  </Link>
                </Stack>
                <Typography variant="body2" sx={{ mt: 2.5, color: P.nuit_or.douce, opacity: .75 }}>
                  {t("home.hero.free")}
                </Typography>
              </Apparait>
            </Grid>

            {/* Trois cartes en éventail, débordant à droite : ce n'est pas une
                vignette dans une grille, c'est une pile qu'on vient de poser. */}
            <Grid item xs={12} md={5}>
              <Apparait delai={140}>
                <Box sx={{ position: "relative", height: { xs: 340, md: 460 },
                           mr: { md: "-14vw" } }}>
                  {[
                    { f: "croix-or_ivoire", r: -8, x: 0, y: 30, z: 1, s: .92 },
                    { f: "talon-affiche", r: 5, x: 130, y: 0, z: 3, s: 1 },
                    { f: "bandeau-nuit_or", r: 12, x: 260, y: 55, z: 2, s: .88 },
                  ].map((c) => (
                    <Box key={c.f} component="img" src={`/modeles/${c.f}.webp`} alt=""
                         loading="eager" decoding="async"
                         sx={{
                           position: "absolute", left: c.x, top: c.y, zIndex: c.z,
                           height: { xs: 250, md: 370 }, width: "auto",
                           transform: `rotate(${c.r}deg) scale(${c.s})`,
                           boxShadow: "0 30px 60px -20px rgba(0,0,0,.6)",
                           transition: "transform .5s cubic-bezier(.2,.7,.3,1)",
                           "&:hover": { transform: `rotate(0deg) scale(${c.s + .04})`, zIndex: 5 },
                           "@media (prefers-reduced-motion: reduce)": { transition: "none" },
                         }} />
                  ))}
                </Box>
              </Apparait>
            </Grid>
          </Grid>
        </Container>

        {/* Réassurance : une ligne fine, pas quatre cartes. */}
        <Container maxWidth="lg" sx={{ mt: { xs: 6, md: 8 } }}>
          <Filet couleur={P.nuit_or.filet} opacite={.25} />
          <Stack direction="row" spacing={{ xs: 2.5, md: 5 }} justifyContent="space-between"
                 flexWrap="wrap" useFlexGap sx={{ py: 2.5, color: P.nuit_or.douce }}>
            {REASSURANCE.map((r, i) => (
              <Stack key={i} direction="row" spacing={1} alignItems="center">
                <Box sx={{ display: "grid", placeItems: "center", color: P.nuit_or.filet,
                           "& svg": { fontSize: 16 } }}>{r.icon}</Box>
                <Typography sx={{ fontSize: 13 }}>{r.texte}</Typography>
              </Stack>
            ))}
          </Stack>
          <Filet couleur={P.nuit_or.filet} opacite={.25} />
        </Container>
        <Box sx={{ height: { xs: 40, md: 64 } }} />
      </Box>

      {/* ══ LA PORTE — bande coupée en BIAIS ════════════════════════════
          La seule section de la page dont le bord supérieur n'est pas
          horizontal. En niveaux de gris, on la reconnaît à sa silhouette. */}
      <Box sx={{
        bgcolor: P.ardoise.fond, color: P.ardoise.encre,
        clipPath: { md: "polygon(0 3.5vw, 100% 0, 100% 100%, 0 100%)" },
        mt: { md: "-3.5vw" }, pt: { xs: 8, md: 18 }, pb: { xs: 8, md: 12 },
      }}>
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 6, md: 10 }} alignItems="center">
            <Grid item xs={12} md={6}>
              <Apparait>
                <TitreSection sur={t("home.door.eyebrow")} palette={P.ardoise}>
                  {t("home.door.h2")}
                </TitreSection>
                <Typography sx={{ mt: 3, fontSize: 17, color: P.ardoise.douce, lineHeight: 1.7 }}>
                  {t("home.door.p")}
                </Typography>
                <Stack spacing={0} sx={{ mt: 4 }}>
                  {["a", "b", "c"].map((k, i) => (
                    <Box key={k} sx={{ py: 2.4,
                                       borderTop: i ? `1px solid ${P.ardoise.filet}44` : "none" }}>
                      <Typography fontWeight={800} sx={{ mb: .6 }}>{t(`home.door.${k}.t`)}</Typography>
                      <Typography sx={{ fontSize: 14.5, color: P.ardoise.douce, lineHeight: 1.6 }}>
                        {t(`home.door.${k}.d`)}
                      </Typography>
                    </Box>
                  ))}
                </Stack>
              </Apparait>
            </Grid>
            <Grid item xs={12} md={6}>
              <Apparait delai={120}>
                <DemoPorte t={t} />
                <Typography sx={{ mt: 2.5, textAlign: "center", fontSize: 13,
                                  color: P.ardoise.douce }}>
                  {t("home.door.hint")}
                </Typography>
              </Apparait>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* ══ LES CHIFFRES — la date en croix, appliquée aux faits ═════════ */}
      <Box sx={{ bgcolor: P.or_ivoire.fond, py: { xs: 7, md: 10 } }}>
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 5, md: 3 }}>
            {[
              { v: "64", a: t("home.stats.modeles") },
              { v: "6", a: t("home.stats.langues") },
              { v: "0", a: t("home.stats.reseau") },
              { v: "300", a: t("home.stats.impression") },
            ].map((c, i) => (
              <Grid item xs={6} md={3} key={i}>
                <Apparait delai={i * 80}>
                  <Chiffre valeur={c.v} apres={c.a} palette={P.or_ivoire} />
                </Apparait>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* ══ LE STUDIO — L'IDÉE DU PRODUIT, JOUABLE ══════════════════════
          La galerie défile au fond ; au premier plan, LA MÊME carte change
          d'habit quand on clique une pastille.

          C'est le cœur de `STRUCTURES_ET_HABILLAGES` §1 — « ce qui distingue
          deux cartes n'est pas la composition, c'est la palette » — rendu
          manipulable. Le visiteur comprend le mécanisme en une seconde, et
          comprend du même coup pourquoi il y a soixante-quatre modèles et
          pas huit. Aucune phrase n'y arriverait. */}
      <Box sx={{ bgcolor: P.nuit_or.fond, color: P.nuit_or.encre,
                 py: { xs: 8, md: 12 }, position: "relative", overflow: "hidden" }}>
        <Box aria-hidden sx={{ position: "absolute", inset: 0, display: "grid",
                               alignContent: "center", opacity: .16 }}>
          <GalerieModeles hauteur={340} vitesse={120} />
        </Box>
        <Container maxWidth="lg" sx={{ position: "relative" }}>
          <Grid container spacing={{ xs: 6, md: 8 }} alignItems="center">
            <Grid item xs={12} md={6}>
              <Apparait>
                <TitreSection palette={P.nuit_or}>{t("home.studio.h2")}</TitreSection>
                <Typography sx={{ mt: 3, fontSize: 17, color: P.nuit_or.douce, lineHeight: 1.7 }}>
                  {t("home.studio.p")}
                </Typography>
                <Stack spacing={0} sx={{ mt: 4 }}>
                  {["c1", "c2", "c3"].map((k, n) => (
                    <Box key={k} sx={{ py: 1.8,
                                       borderTop: n ? `1px solid ${P.nuit_or.filet}33` : "none" }}>
                      <Typography sx={{ fontSize: 14.5, color: P.nuit_or.encre,
                                        letterSpacing: ".01em" }}>
                        {t(`home.studio.${k}`)}
                      </Typography>
                    </Box>
                  ))}
                </Stack>
              </Apparait>
            </Grid>
            <Grid item xs={12} md={6}>
              <Apparait delai={120}>
                <Coins couleur={`${P.nuit_or.filet}66`} taille={30} sx={{ display: "block", width: "100%" }}>
                  <Box sx={{ px: { xs: 2, md: 4 }, py: { xs: 3.5, md: 5 } }}>
                    <SelecteurHabillage t={t} palette={P.nuit_or} />
                  </Box>
                </Coins>
              </Apparait>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* ══ LE TRAJET — chapelet VERTICAL, pas quatre boîtes ═════════════ */}
      <Box sx={{ bgcolor: P.terre_brulee.fond, py: { xs: 8, md: 12 } }}>
        <Container maxWidth="md">
          <Apparait><TitreSection palette={P.terre_brulee}>{t("home.trip.h2")}</TitreSection></Apparait>
          <Box sx={{ mt: 6, position: "relative", pl: { xs: 5, md: 9 } }}>
            {/* Le fil qui relie les quatre moments. */}
            <Box aria-hidden sx={{ position: "absolute", left: { xs: 12, md: 24 }, top: 8, bottom: 8,
                                   width: 0, borderLeft: `1px solid ${P.terre_brulee.filet}66` }} />
            {ETAPES.map((e, i) => (
              <Apparait key={i} delai={i * 90}>
                <Box sx={{ position: "relative", pb: i === ETAPES.length - 1 ? 0 : 5 }}>
                  <Box sx={{ position: "absolute", left: { xs: -40, md: -72 }, top: 2,
                             width: { xs: 26, md: 48 }, textAlign: "center" }}>
                    <Typography sx={{ fontFamily: "'Playfair Display', serif", fontWeight: 700,
                                      fontSize: { xs: 16, md: 22 }, color: P.terre_brulee.filet,
                                      bgcolor: P.terre_brulee.fond, py: .4 }}>{e.n}</Typography>
                  </Box>
                  <Typography sx={{ fontFamily: "'Playfair Display', serif", fontWeight: 700,
                                    fontSize: { xs: 22, md: 27 }, color: P.terre_brulee.encre, mb: .8 }}>
                    {e.t}
                  </Typography>
                  <Typography sx={{ fontSize: 16, color: P.terre_brulee.douce, lineHeight: 1.65,
                                    maxWidth: 560 }}>{e.d}</Typography>
                </Box>
              </Apparait>
            ))}
          </Box>
        </Container>
      </Box>

      {/* ══ ET SI… — deux colonnes décalées, aucune boîte ════════════════ */}
      <Box sx={{ bgcolor: P.affiche.fond, py: { xs: 8, md: 12 } }}>
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 4, md: 8 }}>
            <Grid item xs={12} md={4}>
              <Apparait sx={{ position: { md: "sticky" }, top: 100 }}>
                <TitreSection sur={t("home.fear.h2")} palette={P.affiche}>
                  {t("home.fear.p")}
                </TitreSection>
              </Apparait>
            </Grid>
            <Grid item xs={12} md={8}>
              {PEURS.map((p, i) => (
                <Apparait key={i} delai={i * 50}>
                  <Box sx={{ py: 3, borderTop: `1px solid ${P.affiche.encre}1A` }}>
                    <Typography sx={{ fontWeight: 800, fontSize: 17, mb: .8,
                                      color: P.affiche.encre }}>{p.q}</Typography>
                    <Typography sx={{ fontSize: 15.5, color: P.affiche.douce, lineHeight: 1.7 }}>
                      {p.r}
                    </Typography>
                  </Box>
                </Apparait>
              ))}
              <Filet couleur={`${P.affiche.encre}1A`} sx={{ mx: 0 }} />
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* ══ SÉCURITÉ — une frise horizontale sur fond profond ════════════ */}
      <Box sx={{ bgcolor: P.ardoise.fond, color: P.ardoise.encre, py: { xs: 8, md: 11 } }}>
        <Container maxWidth="lg">
          <Apparait><TitreSection sur={t("home.sec.h2")} palette={P.ardoise}>
            {t("home.sec.p")}
          </TitreSection></Apparait>
          <Grid container spacing={0} sx={{ mt: 5 }}>
            {SECURITE.map((s, i) => (
              <Grid item xs={12} sm={6} md={3} key={i}
                    sx={{ borderLeft: { md: i ? `1px solid ${P.ardoise.filet}33` : "none" },
                          borderTop: { xs: i ? `1px solid ${P.ardoise.filet}33` : "none", md: "none" },
                          px: { md: 3 }, py: { xs: 3, md: 0 } }}>
                <Apparait delai={i * 70}>
                  <Box sx={{ color: P.ardoise.filet, mb: 1.8, "& svg": { fontSize: 24 } }}>{s.icon}</Box>
                  <Typography fontWeight={800} sx={{ mb: 1 }}>{s.t}</Typography>
                  <Typography sx={{ fontSize: 14.5, color: P.ardoise.douce, lineHeight: 1.6 }}>
                    {s.d}
                  </Typography>
                </Apparait>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* ══ TARIFS — trois colonnes, celle du milieu SORT du rang ════════ */}
      <Box sx={{ bgcolor: P.feuille_tendre.fond, py: { xs: 8, md: 12 } }}>
        <Container maxWidth="lg">
          <Apparait sx={{ mb: 1 }}>
            <TitreSection palette={P.feuille_tendre} centre>{t("home.price.h2")}</TitreSection>
          </Apparait>
          <Typography sx={{ textAlign: "center", color: P.feuille_tendre.douce, mt: 2.5,
                            maxWidth: 620, mx: "auto", fontSize: 15 }}>
            {t("landing.pricing.note")}
          </Typography>

          {/* LE CHOIX DE LA DEVISE.
              Deviné au fuseau horaire, mais une devinette n'est pas une
              certitude : quelqu'un en voyage, ou derrière un VPN, doit
              pouvoir rétablir la vérité d'un clic. Deux mots séparés d'un
              filet vertical — le geste du produit, pas un menu déroulant.
              Les libellés sortent d'`Intl` : aucune chaîne à traduire. */}
          {grille && devise && grille.devises.length > 1 && (
            <Stack direction="row" justifyContent="center" alignItems="center"
                   spacing={2} sx={{ mt: 3.5 }}>
              {grille.devises.map((d, i) => (
                <Stack key={d} direction="row" alignItems="center" spacing={2}>
                  {i > 0 && <Box aria-hidden sx={{ width: "1px", height: 14,
                                                   bgcolor: `${P.feuille_tendre.encre}33` }} />}
                  <Box component="button" type="button" onClick={() => setDevise(d)}
                       aria-pressed={d === devise}
                       sx={{
                         border: 0, background: "none", cursor: "pointer", p: 0,
                         font: "inherit", fontSize: 13.5, letterSpacing: ".04em",
                         color: d === devise ? P.feuille_tendre.encre : P.feuille_tendre.douce,
                         fontWeight: d === devise ? 700 : 500,
                         borderBottom: `1px solid ${d === devise
                           ? P.feuille_tendre.filet : "transparent"}`,
                         pb: .4, transition: "color .2s, border-color .2s",
                         "&:hover": { color: P.feuille_tendre.encre },
                       }}>
                    {formaterPrixEnParts(0, d, langue).symbole}
                  </Box>
                </Stack>
              ))}
            </Stack>
          )}

          <Grid container spacing={0} sx={{ mt: 6 }} alignItems="center">
            {PLANS.map((p, i) => (
              <Grid item xs={12} md={4} key={i}>
                <Apparait delai={i * 90}>
                  <Box sx={{
                    p: { xs: 3.5, md: 4 },
                    // Le plan conseillé est plus HAUT et opaque : il sort du
                    // rang par la géométrie, pas par une pastille « populaire ».
                    py: p.reco ? { md: 7 } : { md: 4.5 },
                    bgcolor: p.reco ? P.feuille_tendre.encre : "transparent",
                    color: p.reco ? P.feuille_tendre.fond : P.feuille_tendre.encre,
                    borderTop: p.reco ? "none" : `1px solid ${P.feuille_tendre.encre}22`,
                    boxShadow: p.reco ? "0 40px 80px -40px rgba(34,48,31,.6)" : "none",
                  }}>
                    <Typography sx={{ fontSize: 12, letterSpacing: ".2em", textTransform: "uppercase",
                                      color: p.reco ? P.feuille_tendre.filet : P.feuille_tendre.douce,
                                      fontWeight: 700, mb: 2 }}>{p.nom}</Typography>
                    {/* Le prix. Tant que l'API n'a pas répondu, un simple
                        filet tient la place : afficher un chiffre provisoire
                        puis le corriger sous les yeux du visiteur, à
                        l'endroit précis où il décide, serait pire que
                        d'attendre une demi-seconde. */}
                    <Stack direction="row" alignItems="baseline" spacing={.8}
                           sx={{ minHeight: 52 }}>
                      {p.montant ? (
                        <>
                          <Typography sx={{ fontFamily: "'Playfair Display', serif",
                                            fontWeight: 700, fontSize: 52, lineHeight: 1 }}>
                            {p.montant.nombre}
                          </Typography>
                          <Typography sx={{ fontSize: 14, opacity: .7 }}>
                            {p.montant.symbole}
                          </Typography>
                        </>
                      ) : (
                        <Box aria-hidden sx={{ width: 64, height: 2, alignSelf: "center",
                                               bgcolor: "currentColor", opacity: .18 }} />
                      )}
                    </Stack>
                    <Typography sx={{ fontSize: 14, opacity: .75, mt: 1, mb: 3 }}>{p.detail}</Typography>
                    <Stack spacing={1.2} sx={{ mb: 4 }}>
                      {p.pts.map((pt, j) => (
                        <Typography key={j} sx={{ fontSize: 14.5, opacity: .9 }}>— {pt}</Typography>
                      ))}
                    </Stack>
                    <Button component={RouterLink} to="/inscription" endIcon={<ArrowForwardIcon />}
                            sx={boutonFilet(p.reco
                              ? { ...P.feuille_tendre, encre: P.feuille_tendre.fond }
                              : P.feuille_tendre)}>
                      {t("plan.cta")}
                    </Button>
                  </Box>
                </Apparait>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* ══ CONTACT ═════════════════════════════════════════════════════ */}
      <Apparait><SectionContact t={t} /></Apparait>

      {/* ══ CTA FINAL — plein cadre, encadré par les quatre équerres ═════ */}
      <Box sx={{ bgcolor: P.nuit_or.fond, color: P.nuit_or.encre, py: { xs: 9, md: 14 } }}>
        <Container maxWidth="sm" sx={{ textAlign: "center" }}>
          <Apparait>
            <Coins couleur={P.nuit_or.filet} taille={40} sx={{ display: "block" }}>
              <Box sx={{ px: { xs: 3, md: 6 }, py: { xs: 5, md: 7 } }}>
                <Typography sx={{ fontFamily: "'Playfair Display', serif", fontWeight: 700,
                                  fontSize: { xs: 30, md: 44 }, lineHeight: 1.1 }}>
                  {t("home.final.h2")}
                </Typography>
                <Typography sx={{ mt: 2.5, mb: 4, color: P.nuit_or.douce, fontSize: 16.5 }}>
                  {t("home.final.p")}
                </Typography>
                <Button component={RouterLink} to="/inscription" endIcon={<ArrowForwardIcon />}
                        sx={boutonFilet(P.nuit_or, true)}>
                  {t("home.final.cta")}
                </Button>
              </Box>
            </Coins>
          </Apparait>
        </Container>
      </Box>

      {/* ══ PIED ════════════════════════════════════════════════════════ */}
      <Box sx={{ bgcolor: P.nuit_or.fond, color: P.nuit_or.douce, pb: 5 }}>
        <Container maxWidth="lg">
          <Filet couleur={P.nuit_or.filet} opacite={.2} sx={{ mb: 3 }} />
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems="center"
                 justifyContent="space-between">
            <Typography sx={{ fontSize: 13 }}>© 2026 Convivio · Chicoutimi, Québec</Typography>
            <Stack direction="row" spacing={3}>
              <Link component={RouterLink} to="/confidentialite" underline="hover"
                    sx={{ color: "inherit", fontSize: 13 }}>{t("footer.privacy")}</Link>
              <Link component={RouterLink} to="/conditions" underline="hover"
                    sx={{ color: "inherit", fontSize: 13 }}>{t("footer.terms")}</Link>
              <Link component={RouterLink} to="/connexion" underline="hover"
                    sx={{ color: "inherit", fontSize: 13 }}>{t("footer.login")}</Link>
            </Stack>
          </Stack>
        </Container>
      </Box>
    </Box>
    </ThemeProvider>
  );
}
