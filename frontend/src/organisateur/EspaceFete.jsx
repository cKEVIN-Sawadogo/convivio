// L'ESPACE DE LA FÊTE (ADR-006, lot 6·a) — /evenements/:id[/:section].
//
// Remplace l'ancienne page à treize onglets (pages/EventDetail.jsx). D'après
// les maquettes de la page « Organisateur » de la toile : un menu latéral de
// nuit, le monogramme, la fête (prénoms, date, lieu), une entrée par geste ;
// le contenu sur l'ivoire du jour.
//
// Deux mondes dans un même écran, mais séparés par une frontière franche (le
// menu) et non par un dégradé : c'est la règle de Christian (« pas de
// changement brusque de couleur DANS une page »). Le contenu est TOUJOURS en
// jour, même si le compte a choisi le mode nuit : les panneaux reçoivent le
// thème clair, sinon ils peindraient du gris nuit sur l'ivoire.
//
// Sur téléphone, le menu passe en haut : la fête, puis les sections en une
// ligne qui défile — jamais un menu latéral qui mange l'écran.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link as RouterLink, useNavigate, useParams } from "react-router-dom";
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, Stack, ThemeProvider, Typography,
} from "@mui/material";
import QrCodeScannerIcon from "@mui/icons-material/QrCodeScanner";
import ShareIcon from "@mui/icons-material/Share";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useT } from "../i18n";
import { makeTheme } from "../theme.js";
import { JOUR, NUIT, POLICE_TITRES, POLICE_TEXTE } from "../identite";
import Monogramme from "../components/Monogramme";
import LangSwitcher from "../components/LangSwitcher";
import InvitationsTab from "../components/InvitationsTab";
import GaleriePanel from "../components/GaleriePanel";
import BenedictionsPanel from "../components/BenedictionsPanel";
import TrousseauPanel from "../components/TrousseauPanel";
import DonsPanel from "../components/DonsPanel";
import LivraisonPanel from "../components/LivraisonPanel";
import { formaterDateFete } from "../utils/dateFete";
import {
  CagnotteOrga, OngletInfos, OngletPaiement, QuestionsRsvp, OngletStats,
  PartageDialog,
} from "./panneauxFete";
import TableauDeBord, { CARTE_JOUR } from "./TableauDeBord";
import ListeInvites from "./ListeInvites";
import PlanDeTable from "./PlanDeTable";
import MessagesFete from "./MessagesFete";
import { SECTIONS, adresse, sectionDe, titreFete } from "./sections";

function Bloc({ titre, children }) {
  return (
    <Box component="section" sx={CARTE_JOUR}>
      {titre && <Typography component="h2" sx={{ fontSize: 18, fontWeight: 500 }}>{titre}</Typography>}
      {children}
    </Box>
  );
}

function AccesPorte({ id, onPartager }) {
  const { t } = useT();
  const nav = useNavigate();
  return (
    <Stack spacing={1.5}>
      <Typography sx={{ color: JOUR.encre_douce }}>{t("fete.porteAide")}</Typography>
      <Stack direction="row" gap={1.5} flexWrap="wrap">
        <Button variant="contained" startIcon={<QrCodeScannerIcon />}
          onClick={() => nav(`/evenements/${id}/scanner`)}>
          {t("ed.scannerMode")}
        </Button>
        <Button variant="outlined" startIcon={<ShareIcon />} onClick={onPartager}>
          {t("dash.publicPage")}
        </Button>
      </Stack>
    </Stack>
  );
}

function SupprimerFete({ id, ev }) {
  const { t } = useT();
  const nav = useNavigate();
  const [ouvert, setOuvert] = useState(false);
  const [encours, setEncours] = useState(false);
  const [err, setErr] = useState("");
  const supprimer = async () => {
    setEncours(true);
    try { await api.supprimerEvenement(id); nav("/"); }
    catch (e) { setErr(e.message); setEncours(false); setOuvert(false); }
  };
  return (
    <>
      {err && <Alert severity="error">{err}</Alert>}
      <Box><Button color="error" variant="outlined" onClick={() => setOuvert(true)}>{t("ed.deleteEvent")}</Button></Box>
      <Dialog open={ouvert} onClose={() => !encours && setOuvert(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{t("ed.deleteEventQ")}</DialogTitle>
        <DialogContent>
          <Typography>{t("ed.deleteEventBody", { name: titreFete(ev) || t("ed.thisEvent") })}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOuvert(false)} disabled={encours}>{t("ed.cancel")}</Button>
          <Button color="error" variant="contained" onClick={supprimer} disabled={encours}>
            {encours ? t("ed.deleting") : t("ed.deletePermanent")}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

function Menu({ id, ev, nbInvites, actuelle }) {
  const { t, langue } = useT();
  const date = ev?.date_ceremonie ? formaterDateFete(ev.date_ceremonie, langue) : "";
  const lien = (actif) => ({
    display: "flex", justifyContent: "space-between", gap: 1, textDecoration: "none",
    borderRadius: "10px", px: 1.75, py: 1.375, fontSize: 15, whiteSpace: "nowrap",
    color: actif ? NUIT.sur_champagne : "rgba(246,241,234,0.85)",
    bgcolor: actif ? NUIT.champagne : "transparent", fontWeight: actif ? 500 : 400,
    "&:hover": { bgcolor: actif ? NUIT.champagne : "rgba(255,255,255,0.06)" },
    "&:focus-visible": { outline: `2px solid ${NUIT.champagne}`, outlineOffset: 2 },
  });
  return (
    <Box component="nav" aria-label={t("fete.menu")}
      sx={{ bgcolor: JOUR.encre, color: NUIT.texte, boxSizing: "border-box", displayPrint: "none",
        width: { xs: "100%", md: 260 }, flex: "none",
        position: { md: "sticky" }, top: 0, height: { md: "100vh" }, overflowY: { md: "auto" },
        p: { xs: 2, md: "24px 18px" }, display: "flex", flexDirection: "column", gap: { xs: 1.5, md: 3.25 } }}>
      <Box component={RouterLink} to="/" sx={{ display: "flex", alignItems: "center", gap: 1.25,
        textDecoration: "none", color: NUIT.texte, px: 1 }}>
        <Monogramme taille={30} trait={NUIT.champagne} titre={t("fete.mesFetes")} />
        <Typography component="span" sx={{ fontFamily: POLICE_TITRES, fontWeight: 600, fontSize: 22 }}>
          Convivio
        </Typography>
      </Box>
      <Box sx={{ bgcolor: "rgba(255,255,255,0.06)", borderRadius: "14px", p: 1.75, lineHeight: 1.3 }}>
        <Typography component="p" sx={{ fontFamily: POLICE_TITRES, fontSize: 22, lineHeight: 1.2,
          overflowWrap: "anywhere" }}>
          {titreFete(ev) || t("type.event")}
        </Typography>
        {(date || ev?.lieu_ceremonie) && (
          <Typography component="p" sx={{ fontSize: 13, color: NUIT.texte_doux, overflowWrap: "anywhere" }}>
            {[date, ev?.lieu_ceremonie].filter(Boolean).join(" · ")}
          </Typography>
        )}
      </Box>
      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", gap: 0.5,
        flexDirection: { xs: "row", md: "column" }, overflowX: { xs: "auto", md: "visible" },
        mx: { xs: -2, md: 0 }, px: { xs: 2, md: 0 }, pb: { xs: 0.5, md: 0 } }}>
        {SECTIONS.map((s) => {
          const actif = s.cle === actuelle;
          return (
            <li key={s.cle}>
              <Box component={RouterLink} to={adresse(id, s.cle)} aria-current={actif ? "page" : undefined}
                sx={lien(actif)}>
                {t(s.texte)}
                {s.cle === "invites" && nbInvites > 0 && (
                  <Box component="span" sx={{ fontSize: 13, opacity: 0.7 }}>{nbInvites}</Box>
                )}
              </Box>
            </li>
          );
        })}
      </Box>
      <Stack spacing={1} sx={{ mt: { md: "auto" }, px: 1, display: { xs: "none", md: "flex" } }}>
        <Box component={RouterLink} to="/" sx={{ fontSize: 14, color: NUIT.texte_doux, textDecoration: "none",
          "&:hover": { color: NUIT.texte } }}>
          {t("fete.mesFetes")}
        </Box>
        <Box component={RouterLink} to="/compte" sx={{ fontSize: 14, color: NUIT.texte_doux, textDecoration: "none",
          "&:hover": { color: NUIT.texte } }}>
          {t("nav.myAccount")}
        </Box>
        <Box><LangSwitcher couleur={NUIT.texte_doux} /></Box>
      </Stack>
    </Box>
  );
}

export default function EspaceFete() {
  const params = useParams();
  const { id } = params;
  // Depuis la refonte, seule « /evenements/:id/carte » mène encore ici (route
  // littérale, sans « :section ») : on la reconnaît à l'adresse.
  const section = params.section ?? (typeof window !== "undefined" && window.location.pathname.endsWith("/carte") ? "carte" : undefined);
  const { t, dir } = useT();
  const { compte } = useAuth();
  const nav = useNavigate();
  const [ev, setEv] = useState(null);
  const [invites, setInvites] = useState([]);
  const [stats, setStats] = useState(null);
  const [erreur, setErreur] = useState("");
  const [partage, setPartage] = useState(false);
  const themeJour = useMemo(() => makeTheme("light", dir), [dir]);
  const s = sectionDe(section);

  const recharger = useCallback(async () => {
    try {
      const [e, inv, st] = await Promise.all([
        api.voirEvenement(id), api.listerInvites(id), api.statistiques(id),
      ]);
      setEv(e); setInvites(inv); setStats(st);
    } catch (err) { setErreur(err.message); }
  }, [id]);

  useEffect(() => { recharger(); }, [recharger]);
  useEffect(() => { window.scrollTo?.(0, 0); }, [section]);

  const aller = (cle) => () => nav(adresse(id, cle));

  const contenu = () => {
    if (!s) return <Alert severity="warning">{t("fete.sectionInconnue")}</Alert>;
    switch (s.cle) {
      case "tableau":
        return <TableauDeBord id={id} ev={ev} invites={invites} compte={compte} />;
      case "invites":
        return (<>
          <ListeInvites id={id} ev={ev} invites={invites} onChange={recharger} />
        </>);
      case "carte":
        return <Bloc><InvitationsTab id={id} ev={ev} invites={invites} onChange={recharger} onNext={aller("reglages")} /></Bloc>;
      case "plan":
        return <PlanDeTable id={id} ev={ev} />;
      case "messages":
        return (<>
          <MessagesFete id={id} ev={ev} onChange={recharger} />
          <Bloc><QuestionsRsvp id={id} ev={ev} onChange={recharger} /></Bloc>
        </>);
      case "cagnotte":
        return (<>
          <Bloc><CagnotteOrga id={id} ev={ev} onChange={recharger} /></Bloc>
          <Bloc titre={t("ed.tabGift")}><DonsPanel id={id} /></Bloc>
        </>);
      case "souvenirs":
        return (<>
          <Bloc titre={t("ed.tabGallery")}><GaleriePanel id={id} ev={ev} onChange={recharger} /></Bloc>
          <Bloc titre={t("ed.tabBlessings")}><BenedictionsPanel id={id} /></Bloc>
          {/* La livraison des photos par un professionnel (photographe). */}
          <Bloc titre={t("ed.tabDelivery")}><LivraisonPanel id={id} /></Bloc>
        </>);
      case "jourj":
        return (<>
          <Bloc><AccesPorte id={id} onPartager={() => setPartage(true)} /></Bloc>
          <Bloc titre={t("ed.tabKeys")}><TrousseauPanel id={id} /></Bloc>
          <Bloc titre={t("ed.tabStats")}><OngletStats stats={stats} id={id} ev={ev} /></Bloc>
        </>);
      case "reglages":
        return (<>
          <Bloc titre={t("ed.tabInfo")}><OngletInfos ev={ev} onSave={recharger} onNext={aller("invites")} /></Bloc>
          <Bloc titre={t("ed.tabPayment")}><OngletPaiement id={id} ev={ev} onChange={recharger} onNext={aller("tableau")} /></Bloc>
          <Bloc><SupprimerFete id={id} ev={ev} /></Bloc>
        </>);
      default:
        return null;
    }
  };

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: { xs: "column", md: "row" },
      bgcolor: JOUR.fond, color: JOUR.encre, fontFamily: POLICE_TEXTE }}>
      <Menu id={id} ev={ev} nbInvites={invites.length} actuelle={s?.cle} />
      <ThemeProvider theme={themeJour}>
        <Box component="main" sx={{ flex: 1, minWidth: 0, bgcolor: JOUR.fond, color: JOUR.encre,
          px: { xs: 2, md: "max(16px, 3vw)" }, pt: { xs: 3, md: 4.5 }, pb: 7 }}>
          {erreur && !ev ? <Alert severity="error">{erreur}</Alert>
            : !ev ? <Box sx={{ display: "grid", placeItems: "center", minHeight: "50vh" }}><CircularProgress /></Box>
            : (
              <Stack spacing={3} sx={{ maxWidth: 1180, mx: "auto" }}>
                {s && s.cle !== "tableau" && (
                  <Typography component="h1" sx={{ fontFamily: POLICE_TITRES, fontWeight: 400, displayPrint: "none",
                    fontSize: "clamp(34px, 3.6vw, 48px)", lineHeight: 1.05 }}>
                    {t(s.texte)}
                  </Typography>
                )}
                {contenu()}
              </Stack>
            )}
        </Box>
        <PartageDialog id={id} ev={ev} ouvert={partage} onClose={() => setPartage(false)} />
      </ThemeProvider>
    </Box>
  );
}
