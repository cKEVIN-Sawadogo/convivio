// L'INVITATION DE DÉMONSTRATION — /demo (ADR-006, lot 4·c).
//
// Le moment « je vis ce que vivront mes invités ». Le visiteur reçoit
// l'invitation d'Awa & Kofi, adressée à un invité fictif : il répond, choisit
// son menu, découvre sa table, reçoit sa carte d'entrée, ouvre la cagnotte.
//
// C'est la VRAIE page invité (pages/EventPublic.jsx) alimentée par une source
// en mémoire (vitrine/sourceDemo.js) : rien n'est écrit, nulle part. Le bandeau du
// haut le dit, parce qu'un visiteur qui croit avoir envoyé une réponse à
// des inconnus perd confiance au lieu d'en gagner.
import { useEffect, useMemo, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, Button, Stack, Typography, Alert, CircularProgress } from "@mui/material";
import EventPublic from "../pages/EventPublic";
import Monogramme from "../components/Monogramme";
import { useT } from "../i18n";
import { track } from "../analytics";
import { NUIT, POLICE_TITRES } from "../identite";
import { demoPaquet, demoDecompte, demoCarteUrl } from "../api/client";
import { textesPour } from "./textes";
import { creerSourceDemo } from "./sourceDemo";

export default function Demo() {
  const { langue } = useT();
  const T = textesPour(langue);
  const [paquet, setPaquet] = useState(null);
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    let actif = true;
    setErreur(false);
    demoPaquet(langue)
      .then((p) => { if (actif) setPaquet(p); })
      .catch(() => { if (actif) setErreur(true); });
    return () => { actif = false; };
  }, [langue]);

  useEffect(() => { track("demo_ouverte", { langue }); }, [langue]);

  const source = useMemo(() => paquet && creerSourceDemo(paquet, {
    // La langue du PAQUET (fr, en ou es), pas celle de l'interface : un
    // visiteur arabophone reçoit l'invitation anglaise, carte comprise.
    decompte: (m) => demoDecompte(paquet.langue, m),
    carteUrl: demoCarteUrl(paquet.langue),
  }), [paquet]);

  const bandeau = (
    <Box component="aside" aria-label={T.demo_bandeau}
      sx={{ bgcolor: NUIT.fond, color: NUIT.texte, px: 2, py: 1.5,
        borderBottom: `1px solid ${NUIT.fond_3}` }}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}
        alignItems={{ xs: "flex-start", sm: "center" }} sx={{ maxWidth: 960, mx: "auto" }}>
        <Box component={RouterLink} to="/" aria-label={T.demo_retour}
          sx={{ display: "flex", flexShrink: 0 }}>
          <Monogramme taille={34} trait={NUIT.champagne} titre={T.demo_retour} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontFamily: POLICE_TITRES, fontSize: 18, lineHeight: 1.25,
            color: NUIT.champagne_clair }}>
            {T.demo_bandeau}
          </Typography>
          <Typography variant="body2" sx={{ color: NUIT.texte_doux }}>
            {T.demo_rien_envoye}
          </Typography>
        </Box>
        <Button component={RouterLink} to="/inscription?ref=demo" variant="contained"
          onClick={() => track("demo_creer", { langue })}
          sx={{ flexShrink: 0, bgcolor: NUIT.champagne, color: NUIT.sur_champagne,
            "&:hover": { bgcolor: NUIT.champagne_clair } }}>
          {T.demo_creer}
        </Button>
      </Stack>
    </Box>
  );

  if (erreur) {
    return (
      <Box sx={{ minHeight: "100vh", bgcolor: NUIT.fond, display: "grid", placeItems: "center", p: 2 }}>
        <Stack spacing={2} alignItems="center">
          <Alert severity="warning">{T.demo_indisponible}</Alert>
          <Button component={RouterLink} to="/" sx={{ color: NUIT.champagne }}>{T.demo_retour}</Button>
        </Stack>
      </Box>
    );
  }
  if (!source) {
    return (
      <Box sx={{ minHeight: "100vh", bgcolor: NUIT.fond, display: "grid", placeItems: "center" }}>
        <CircularProgress sx={{ color: NUIT.champagne }} />
      </Box>
    );
  }
  return (
    <EventPublic key={paquet.langue} demo={{
      id: paquet.evenement.id, code: paquet.invite.code, source, bandeau,
      messageCagnotte: T.demo_cagnotte,
    }} />
  );
}
