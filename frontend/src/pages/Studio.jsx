// /evenements/:id/studio — le studio plein écran (ADR-005).
//
// Hors du `Layout` de l'application : pas de barre de navigation, pas de
// marge — la page entière est l'espace de travail. Ce module est chargé à la
// demande et N'EST PAS dans le préchargement à l'inactivité
// (`routes/prefetch.js`) : il tire fabric, et un invité qui ouvre son RSVP
// n'a pas à télécharger un moteur de composition.
import { useEffect, useState } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import { Alert, Box, Button, CircularProgress, Stack, Typography } from "@mui/material";
import { api } from "../api/client";
import { useT } from "../i18n";
import StudioPleinEcran from "../studio/StudioPleinEcran";

export default function Studio() {
  const { id } = useParams();
  const { t } = useT();
  const [donnees, setDonnees] = useState(null);
  const [etat, setEtat] = useState("chargement");   // chargement | pret | sansCarte | erreur
  const [message, setMessage] = useState("");

  useEffect(() => {
    let vivant = true;
    (async () => {
      try {
        const [carte, palette, ev] = await Promise.all([
          api.carteLire(id).catch((e) => {
            // 404 : l'événement n'a pas encore de carte. Ce n'est pas une panne.
            if (e.statut === 404) return null;
            throw e;
          }),
          api.studioPalette(),
          api.voirEvenement(id).catch(() => null),
        ]);
        if (!vivant) return;
        if (!carte) { setEtat("sansCarte"); return; }
        setDonnees({ carte, palette, titre: ev?.titre || ev?.nom || "" });
        setEtat("pret");
      } catch (e) {
        if (vivant) { setMessage(e.message); setEtat("erreur"); }
      }
    })();
    return () => { vivant = false; };
  }, [id]);

  if (etat === "pret") {
    return (
      <StudioPleinEcran id={id} etat={donnees.carte} palette={donnees.palette}
                        titre={donnees.titre} />
    );
  }

  return (
    <Box sx={{ minHeight: "100dvh", display: "flex", alignItems: "center",
               justifyContent: "center", p: 3 }}>
      {etat === "chargement" ? (
        <Stack alignItems="center" spacing={2}>
          <CircularProgress />
          <Typography color="text.secondary">{t("studio.page.chargement")}</Typography>
        </Stack>
      ) : (
        <Stack spacing={2} sx={{ maxWidth: 520 }}>
          <Alert severity={etat === "sansCarte" ? "info" : "warning"}>
            {etat === "sansCarte" ? t("studio.page.sansCarte") : `${t("studio.page.erreur")} ${message}`}
          </Alert>
          <Button component={RouterLink} to={`/evenements/${id}`} variant="contained">
            {t("studio.page.retour")}
          </Button>
        </Stack>
      )}
    </Box>
  );
}
