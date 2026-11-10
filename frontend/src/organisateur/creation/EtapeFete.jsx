// ÉTAPE 1 — LA FÊTE (ADR-006, lot 6·e ; maquette « Création · 1 La fête »).
//
// « Quelques réponses suffisent. Vous pourrez tout changer plus tard. »
// Le genre de fête, les prénoms (ou l'intitulé), la date, le lieu, le nombre
// d'invités à peu près, les moments, et un style pour commencer.
//
// Les prénoms ne sont PAS « du marié » et « de la mariée » : l'ancien
// formulaire le disait, la maquette dit « les prénoms à l'honneur ». Un couple
// de deux femmes ou de deux hommes doit pouvoir créer sa fête sans corriger
// le formulaire dans sa tête.
//
// Écart avec la maquette, assumé et noté : elle liste cinq moments (civile,
// religieuse, dot, vin d'honneur, dîner). Une fête Convivio n'en connaît
// encore que deux — la cérémonie et la réception —, et la carte, la page
// invité et le scan en dépendent. Les moments multiples (avec « qui est
// convié à quoi ») sont le lot 6·f.
import { useEffect, useState } from "react";
import { Box, Button, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { api } from "../../api/client";
import { useT } from "../../i18n";
import { track } from "../../analytics";
import { JOUR, POLICE_TITRES, UNIVERS } from "../../identite";
import LieuPicker from "../../components/LieuPicker";
import { FOURCHETTES, TYPES_AUTRES, TYPES_PRINCIPAUX, erreursFete, fourchetteDe, preRemplissage } from "./etapes";

const CARTE = { bgcolor: JOUR.papier, border: "1px solid rgba(28,20,36,0.1)", borderRadius: "22px", p: { xs: 2.25, md: 3.25 } };

function Tuile({ actif, onClick, titre, aide, accent }) {
  return (
    <Box component="button" type="button" aria-pressed={actif} onClick={onClick}
      sx={{ font: "inherit", textAlign: "start", cursor: "pointer", color: JOUR.encre, flex: "1 1 170px",
        bgcolor: actif ? "#fffcf6" : JOUR.papier, borderRadius: "16px", px: 2, py: 1.75,
        border: actif ? `2px solid ${JOUR.or_profond}` : "1px solid rgba(28,20,36,0.12)",
        borderTop: accent ? `4px solid ${accent}` : undefined,
        "&:focus-visible": { outline: `2px solid ${JOUR.or_profond}`, outlineOffset: 2 } }}>
      <Typography sx={{ fontWeight: 500 }}>{titre}</Typography>
      {aide && <Typography sx={{ fontSize: 13, color: JOUR.encre_douce }}>{aide}</Typography>}
    </Box>
  );
}

export default function EtapeFete({ ev, recherche, onCreee, onEnregistrer }) {
  const { t, langue } = useT();
  const [f, setF] = useState(() => {
    if (ev) return { ...ev, type: ev.type || "mariage" };
    return { type: "mariage", nom_marie: "", nom_mariee: "", titre: "", sous_titre: "", date_ceremonie: "",
      heure_ceremonie: "", lieu_ceremonie: "", heure_reception: "", lieu_reception: "", invites_prevus: 0,
      ...preRemplissage(new URLSearchParams(recherche || "")) };
  });
  const [erreurs, setErreurs] = useState({});
  const [modeles, setModeles] = useState(null);
  const [modele, setModele] = useState("");
  const [encours, setEncours] = useState(false);
  const [erreur, setErreur] = useState("");
  const maj = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const estMariage = f.type === "mariage";

  // Un style pour commencer : les modèles du studio, rangés selon le type
  // (le studio fermé répond 503 : on n'affiche simplement pas ce bloc).
  useEffect(() => {
    let vivant = true;
    api.studioModeles(f.type).then((c) => vivant && setModeles((c.modeles || []).slice(0, 6)))
      .catch(() => vivant && setModeles([]));
    return () => { vivant = false; };
  }, [f.type]);

  const continuer = async () => {
    const aujourdhui = new Date().toISOString().slice(0, 10);
    const er = erreursFete(f, ev ? "" : aujourdhui);
    setErreurs(er);
    if (Object.keys(er).length) return;
    setEncours(true); setErreur("");
    const champs = {
      type: f.type,
      nom_marie: estMariage ? f.nom_marie.trim() : "", nom_mariee: estMariage ? f.nom_mariee.trim() : "",
      titre: estMariage ? "" : f.titre.trim(), sous_titre: estMariage ? "" : (f.sous_titre || "").trim(),
      date_ceremonie: f.date_ceremonie, heure_ceremonie: f.heure_ceremonie || "", lieu_ceremonie: f.lieu_ceremonie || "",
      heure_reception: f.heure_reception || "", lieu_reception: f.lieu_reception || "",
      invites_prevus: f.invites_prevus || 0,
    };
    try {
      if (ev) {
        await onEnregistrer(champs);
      } else {
        const cree = await api.creerEvenement({
          ...champs, langue, devise: "CAD",
          // Le fuseau du navigateur de l'organisateur (repris de l'ancien
          // formulaire) : sans lui, « c'est le jour » et la veille du jour J
          // sonneraient à l'heure d'un autre continent (backend/fuseaux.py).
          fuseau: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
        });
        if (champs.invites_prevus) await api.modifierEvenement(cree.id, { invites_prevus: champs.invites_prevus });
        if (modele) { try { await api.carteDepuisModele(cree.id, modele, false); } catch { /* le studio reprendra */ } }
        track("evenement_cree", { type: f.type });   // N2 : départ du funnel d'activation
        onCreee(cree);
      }
    } catch (e) { setErreur(e.message); } finally { setEncours(false); }
  };

  const champ = (k, label, props = {}) => (
    <TextField label={label} value={f[k] || ""} onChange={maj(k)} fullWidth
      error={!!erreurs[k]} helperText={erreurs[k] ? t(erreurs[k]) : props.helperText} {...props} />
  );

  return (
    <Stack spacing={3}>
      <Stack spacing={0.5}>
        <Typography component="h1" sx={{ fontFamily: POLICE_TITRES, fontWeight: 400, fontSize: "clamp(32px, 3.4vw, 44px)" }}>
          {t("crea.fete.titre")}
        </Typography>
        <Typography sx={{ color: JOUR.encre_douce }}>{t("crea.fete.sous")}</Typography>
      </Stack>
      {erreur && <Typography role="alert" sx={{ color: "#c8323f" }}>{erreur}</Typography>}

      <Box component="section" aria-labelledby="t-genre" sx={CARTE}>
        <Typography id="t-genre" component="h2" sx={{ fontWeight: 500, mb: 1.5 }}>{t("crea.fete.genre")}</Typography>
        <Stack direction="row" gap={1.25} flexWrap="wrap">
          {TYPES_PRINCIPAUX.map((ty) => (
            <Tuile key={ty} actif={f.type === ty} onClick={() => setF((x) => ({ ...x, type: ty }))}
              titre={t(`type.${ty}`)} aide={t(`crea.fete.aide.${ty}`)} accent={UNIVERS[ty]} />
          ))}
          <TextField select size="small" label={t("crea.fete.etPlus")} sx={{ flex: "1 1 170px" }}
            value={TYPES_AUTRES.includes(f.type) ? f.type : ""} onChange={(e) => setF((x) => ({ ...x, type: e.target.value }))}>
            {TYPES_AUTRES.map((ty) => <MenuItem key={ty} value={ty}>{t(`type.${ty}`)}</MenuItem>)}
          </TextField>
        </Stack>
      </Box>

      <Box component="section" aria-labelledby="t-essentiel" sx={{ ...CARTE, display: "grid", gap: 2,
        gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
        <Typography id="t-essentiel" component="h2" sx={{ fontWeight: 500, gridColumn: "1 / -1" }}>
          {estMariage ? t("crea.fete.prenoms") : t("crea.fete.intitule")}
        </Typography>
        {estMariage ? (
          <>
            {champ("nom_marie", t("crea.fete.prenom1"), { required: true })}
            {champ("nom_mariee", t("crea.fete.prenom2"), { required: true })}
          </>
        ) : (
          <>
            {champ("titre", t("create.titleLabel"), { required: true })}
            {champ("sous_titre", t("create.subtitleOptional"))}
          </>
        )}
        {champ("date_ceremonie", t("create.date"), { type: "date", required: true, InputLabelProps: { shrink: true } })}
        <Box>
          <TextField select fullWidth label={t("crea.fete.combien")} value={fourchetteDe(f.invites_prevus)}
            onChange={(e) => setF((x) => ({ ...x, invites_prevus: FOURCHETTES.find((q) => q.cle === e.target.value)?.valeur || 0 }))}>
            {FOURCHETTES.map((q) => <MenuItem key={q.cle} value={q.cle}>{t(`crea.fete.fourchette.${q.cle}`)}</MenuItem>)}
          </TextField>
        </Box>
      </Box>

      <Box component="section" aria-labelledby="t-moments" sx={{ ...CARTE, display: "grid", gap: 2,
        gridTemplateColumns: { xs: "1fr", sm: "190px 1fr" }, alignItems: "start" }}>
        <Typography id="t-moments" component="h2" sx={{ fontWeight: 500, gridColumn: "1 / -1" }}>{t("crea.fete.moments")}</Typography>
        {champ("heure_ceremonie", t("crea.fete.heureCeremonie"), { type: "time", InputLabelProps: { shrink: true } })}
        <LieuPicker label={t("create.venueMain")} value={f.lieu_ceremonie || ""}
          onChange={(v) => setF((x) => ({ ...x, lieu_ceremonie: v }))} />
        {champ("heure_reception", t("crea.fete.heureReception"), { type: "time", InputLabelProps: { shrink: true } })}
        <LieuPicker label={t("crea.fete.lieuReception")} value={f.lieu_reception || ""}
          onChange={(v) => setF((x) => ({ ...x, lieu_reception: v }))} />
      </Box>

      {!ev && modeles && modeles.length > 0 && (
        <Box component="section" aria-labelledby="t-style" sx={CARTE}>
          <Typography id="t-style" component="h2" sx={{ fontWeight: 500, mb: 0.5 }}>{t("crea.fete.style")}</Typography>
          <Typography sx={{ fontSize: 14, color: JOUR.encre_douce, mb: 1.5 }}>{t("crea.fete.styleAide")}</Typography>
          <Stack direction="row" gap={1.25} flexWrap="wrap">
            {modeles.map((m) => (
              <Tuile key={m.id} actif={modele === m.id} onClick={() => setModele(modele === m.id ? "" : m.id)} titre={m.nom} />
            ))}
          </Stack>
        </Box>
      )}

      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap"
        sx={{ borderTop: `1px solid ${JOUR.filet}`, pt: 2.5 }}>
        <Typography sx={{ fontSize: 14, color: JOUR.encre_douce }}>{t("crea.fete.gratuit")}</Typography>
        <Button variant="contained" disabled={encours} onClick={continuer}
          sx={{ borderRadius: 999, bgcolor: JOUR.encre, "&:hover": { bgcolor: "#2c2236" } }}>
          {t("crea.continuer.carte")}
        </Button>
      </Stack>
    </Stack>
  );
}
