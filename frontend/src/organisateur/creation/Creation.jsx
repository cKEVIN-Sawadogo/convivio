// LA CRÉATION D'UNE FÊTE EN QUATRE ÉTAPES (ADR-006, lot 6·e).
//
// /evenements/nouveau            → 1 La fête (rien n'existe encore)
// /evenements/:id/creer/:etape   → fete | carte | invites | envoi
//
// D'après les maquettes « Création · 1 à 4 » de la toile : un en-tête léger
// (la fête, « Enregistré »), le fil des quatre étapes, et en bas « Retour » /
// « Continuer ». Remplace pages/EventCreate.jsx (un formulaire d'un bloc qui
// menait ensuite à une page à treize onglets).
//
// Rien n'est perdu entre deux étapes : l'étape 1 crée la fête au premier
// « Continuer », les suivantes enregistrent au fil de l'eau. « Gratuit
// jusqu'à l'envoi » : on ne paie qu'à la dernière étape (ADR-006 §2.3).
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link as RouterLink, useLocation, useNavigate, useParams } from "react-router-dom";
import { Alert, Box, Button, CircularProgress, Stack, ThemeProvider, Typography } from "@mui/material";
import { api } from "../../api/client";
import { useT } from "../../i18n";
import { makeTheme } from "../../theme.js";
import { JOUR, NUIT, POLICE_TITRES, POLICE_TEXTE } from "../../identite";
import Monogramme from "../../components/Monogramme";
import { titreFete } from "../sections";
import { ETAPES, adresseEtape } from "./etapes";
import EtapeFete from "./EtapeFete";
import EtapeCarte from "./EtapeCarte";
import EtapeEnvoi from "./EtapeEnvoi";
import ListeInvites from "../ListeInvites";

function Fil({ id, actuelle, t }) {
  const k = ETAPES.indexOf(actuelle);
  return (
    <Box component="ol" aria-label={t("crea.etapes")} sx={{ listStyle: "none", m: 0, p: 0, display: "flex",
      gap: { xs: 0.75, sm: 1.5 }, flexWrap: "wrap" }}>
      {ETAPES.map((e, i) => {
        const fait = i < k;
        const ici = i === k;
        const contenu = (
          <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1, fontSize: 15,
            color: ici ? JOUR.encre : fait ? JOUR.or_profond : JOUR.encre_douce, fontWeight: ici ? 500 : 400 }}>
            <Box component="span" aria-hidden sx={{ width: 26, height: 26, borderRadius: "50%", display: "grid",
              placeItems: "center", fontSize: 13, bgcolor: ici ? JOUR.encre : fait ? NUIT.champagne : "transparent",
              color: ici ? JOUR.fond : JOUR.encre, border: ici || fait ? 0 : "1px solid rgba(28,20,36,0.25)" }}>
              {fait ? "✓" : i + 1}
            </Box>
            {t(`crea.etape.${e}`)}
          </Box>
        );
        return (
          <li key={e} aria-current={ici ? "step" : undefined}>
            {/* Une étape déjà faite se rouvre ; une étape à venir ne se saute pas. */}
            {fait && id ? <Box component={RouterLink} to={adresseEtape(id, e)} sx={{ textDecoration: "none" }}>{contenu}</Box> : contenu}
          </li>
        );
      })}
    </Box>
  );
}

export default function Creation() {
  const { id, etape: etapeUrl } = useParams();
  const { search } = useLocation();
  const { t, dir } = useT();
  const nav = useNavigate();
  const etape = id ? (ETAPES.includes(etapeUrl) ? etapeUrl : "fete") : "fete";
  const [ev, setEv] = useState(null);
  const [invites, setInvites] = useState([]);
  const [erreur, setErreur] = useState("");
  const [etat, setEtat] = useState("");   // "" | "enregistrement" | "enregistre"
  const theme = useMemo(() => makeTheme("light", dir), [dir]);

  const recharger = useCallback(async () => {
    if (!id) return;
    try {
      const [e, inv] = await Promise.all([api.voirEvenement(id), api.listerInvites(id)]);
      setEv(e); setInvites(inv);
    } catch (err) { setErreur(err.message); }
  }, [id]);
  useEffect(() => { recharger(); }, [recharger]);
  useEffect(() => { window.scrollTo?.(0, 0); }, [etape]);

  // Enregistrer un morceau de la fête, en disant à l'organisateur que c'est fait.
  const enregistrer = useCallback(async (champs) => {
    setEtat("enregistrement");
    try {
      const e = await api.modifierEvenement(id, champs);
      setEv((x) => ({ ...x, ...(e && e.id ? e : champs) }));
      setEtat("enregistre");
      return true;
    } catch (err) { setErreur(err.message); setEtat(""); return false; }
  }, [id]);

  const aller = (e) => nav(adresseEtape(id, e));
  const k = ETAPES.indexOf(etape);

  return (
    <ThemeProvider theme={theme}>
      <Box sx={{ minHeight: "100vh", bgcolor: JOUR.fond, color: JOUR.encre, fontFamily: POLICE_TEXTE }}>
        <Box component="header" sx={{ display: "flex", alignItems: "center", gap: 2, px: { xs: 2, md: 4 }, py: 2,
          borderBottom: `1px solid ${JOUR.filet}`, bgcolor: JOUR.papier }}>
          <Box component={RouterLink} to={id ? `/evenements/${id}` : "/"} sx={{ display: "flex", alignItems: "center",
            gap: 1.25, color: JOUR.encre, textDecoration: "none" }}>
            <Monogramme taille={30} trait={JOUR.or_profond} titre={t("fete.mesFetes")} />
            <Typography component="span" sx={{ fontFamily: POLICE_TITRES, fontWeight: 600, fontSize: 22 }}>Convivio</Typography>
          </Box>
          <Typography sx={{ flex: 1, minWidth: 0, fontSize: 15, color: JOUR.encre_douce, overflow: "hidden",
            textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {ev ? titreFete(ev) : t("crea.nouvelle")}
          </Typography>
          <Typography role="status" sx={{ fontSize: 13, color: JOUR.encre_douce, whiteSpace: "nowrap" }}>
            {etat === "enregistrement" ? t("crea.enregistrement") : etat === "enregistre" ? t("crea.enregistre") : ""}
          </Typography>
        </Box>

        <Box component="main" sx={{ maxWidth: 1180, mx: "auto", px: { xs: 2, md: 4 }, py: { xs: 3, md: 4.5 } }}>
          <Stack spacing={3.5}>
            <Fil id={id} actuelle={etape} t={t} />
            {erreur && <Alert severity="error" onClose={() => setErreur("")}>{erreur}</Alert>}
            {id && !ev ? <Box sx={{ display: "grid", placeItems: "center", minHeight: "40vh" }}><CircularProgress /></Box> : (
              <>
                {etape === "fete" && (
                  <EtapeFete ev={ev} recherche={search} onCreee={(nouvel) => nav(adresseEtape(nouvel.id, "carte"))}
                    onEnregistrer={async (champs) => (await enregistrer(champs)) && aller("carte")} />
                )}
                {etape === "carte" && <EtapeCarte ev={ev} onEnregistrer={enregistrer} />}
                {etape === "invites" && (
                  <Stack spacing={2}>
                    <Typography component="h1" sx={{ fontFamily: POLICE_TITRES, fontWeight: 400, fontSize: "clamp(32px, 3.4vw, 44px)" }}>
                      {t("crea.invites.titre")}
                    </Typography>
                    <ListeInvites id={id} ev={ev} invites={invites} onChange={recharger} />
                  </Stack>
                )}
                {etape === "envoi" && <EtapeEnvoi ev={ev} invites={invites} onChange={recharger} />}
              </>
            )}
            {id && etape !== "fete" && (
              <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap"
                sx={{ borderTop: `1px solid ${JOUR.filet}`, pt: 2.5 }}>
                <Button onClick={() => aller(ETAPES[k - 1])} sx={{ color: JOUR.encre }}>{t("crea.retour")}</Button>
                <Typography sx={{ fontSize: 14, color: JOUR.encre_douce }}>
                  {t("crea.etapeSur", { n: k + 1 })}
                </Typography>
                {k < ETAPES.length - 1 ? (
                  <Button variant="contained" onClick={() => aller(ETAPES[k + 1])}
                    sx={{ borderRadius: 999, bgcolor: JOUR.encre, "&:hover": { bgcolor: "#2c2236" } }}>
                    {t(`crea.continuer.${ETAPES[k + 1]}`)}
                  </Button>
                ) : (
                  <Button component={RouterLink} to={`/evenements/${id}`} variant="outlined" sx={{ borderRadius: 999 }}>
                    {t("crea.versTableau")}
                  </Button>
                )}
              </Stack>
            )}
          </Stack>
        </Box>
      </Box>
    </ThemeProvider>
  );
}
