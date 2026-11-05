// LE PANNEAU « TEXTES » DU STUDIO PLEIN ÉCRAN — ADR-005, P1.
//
// Tout ce qui se règle sur un texte, et seulement ce que le serveur
// acceptera. Trois règles tiennent ce panneau :
//
//   · LE PLANCHER D'IMPRESSION N'EST PAS PROPOSÉ. Un curseur de corps
//     commence au plancher de la police (`corps_min_pt`, mesuré) : on
//     n'apprend pas à quelqu'un un réglage que l'impression trahira. Une
//     carte qui serait DÉJÀ en dessous le dit, et propose de remonter.
//   · UN CHAMP INCONNU SE VOIT EN TAPANT. `{{surnom}}` serait refusé à
//     l'enregistrement, son travail fait : on le signale à la frappe.
//   · UNE FRAPPE N'EST PAS UN GESTE. Le contenu suit le clavier, mais le pas
//     d'annulation se pose quand on quitte le champ — sinon « Annuler »
//     retirerait une lettre à la fois.
import { useRef } from "react";
import {
  Alert, Box, Button, Chip, FormControl, InputLabel, MenuItem, Select, Slider,
  Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from "@mui/material";
import TextFieldsIcon from "@mui/icons-material/TextFields";
import FormatAlignLeftIcon from "@mui/icons-material/FormatAlignLeft";
import FormatAlignCenterIcon from "@mui/icons-material/FormatAlignCenter";
import FormatAlignRightIcon from "@mui/icons-material/FormatAlignRight";
import { useT } from "../i18n";
import { champsInconnus, insererChamp, plancherPolice } from "./operations";

// L'ordre dans lequel un organisateur cherche les champs : l'invité d'abord,
// puis la date, puis les lieux. Un champ du serveur absent de cette liste
// s'ajoute à la fin plutôt que de disparaître.
const ORDRE_CHAMPS = ["prenom", "nom", "table", "accompagnants", "cote", "code",
  "date", "jour_semaine", "jour", "mois", "annee", "heure",
  "lieu", "ville", "lieu_reception", "ville_reception", "heure_reception"];

const CORPS_MAX_CURSEUR = 120;

const arrondi = (v, pas = 0.1) => Math.round(v / pas) * pas;

export default function PanneauTextes({ doc, objet, palette, modifier, gesteFini, ajouterTexte, cible = null }) {
  const { t } = useT();
  const zoneRef = useRef(null);

  const marqueurs = [...ORDRE_CHAMPS.filter((m) => (palette.marqueurs || []).includes(m)),
                     ...(palette.marqueurs || []).filter((m) => !ORDRE_CHAMPS.includes(m))];

  const ajouter = (
    <Button variant="outlined" startIcon={<TextFieldsIcon />}
            onClick={() => ajouterTexte(palette, t("studio.texte.neuf"))}>
      {t("studio.texte.ajouter")}
    </Button>
  );

  if (objet?.t !== "texte") {
    return (
      <Stack spacing={2}>
        {ajouter}
        <Typography variant="body2" color="text.secondary">{t("studio.texte.aucun")}</Typography>
      </Stack>
    );
  }

  const plancher = plancherPolice(palette, objet.police);
  const inconnus = champsInconnus(objet.contenu, palette.marqueurs || []);
  const couleursCarte = [...new Set(Object.values(doc.faces || {})
    .flatMap((f) => f.objets).map((o) => o.couleur || o.remplissage || o.trait)
    .filter((c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c))
    .map((c) => c.toUpperCase()))].slice(0, 10);

  const inserer = (champ) => {
    // On écrit SUR LA CARTE (P1·a) : le champ va dans la zone de la carte,
    // à son curseur. La puce ne lui vole pas le focus (`onMouseDown`
    // ci-dessous) — sinon la zone se fermerait avant de recevoir le champ.
    const el = cible?.current || zoneRef.current;
    const r = insererChamp(objet.contenu, el?.selectionStart, el?.selectionEnd, champ);
    modifier({ contenu: r.contenu }, true);
    // Le curseur revient APRÈS le champ inséré : on enchaîne « {{prenom}} »
    // puis une espace puis « {{nom}} » sans reprendre la souris.
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(r.curseur, r.curseur); });
  };

  const changerPolice = (jeton) => {
    const p = plancherPolice(palette, jeton);
    // Une police plus exigeante remonte le corps à son plancher. Le contraire
    // (garder 12 pt en passant en calligraphie) poserait un texte que
    // l'impression rendrait illisible, sans que rien ne l'ait annoncé.
    modifier({
      police: jeton,
      corps: Math.max(objet.corps, p),
      ...(objet.ajustement === "retrecir"
        ? { corps_min: Math.min(Math.max(objet.corps_min ?? p, p), Math.max(objet.corps, p)) } : {}),
    }, true);
  };

  const curseur = (cle, fini) => (e, v) => {
    const patch = { [cle]: v };
    // Le minimum de rétrécissement ne peut dépasser le corps : le serveur le
    // refuserait (`corps_min ≤ corps`).
    if (cle === "corps" && objet.ajustement === "retrecir" && (objet.corps_min ?? v) > v) {
      patch.corps_min = v;
    }
    modifier(patch, fini);
  };

  return (
    <Stack spacing={2.25}>
      {ajouter}

      <TextField
        label={t("studio.texte.contenu")} multiline minRows={2} maxRows={8}
        inputRef={zoneRef} value={objet.contenu}
        inputProps={{ maxLength: palette.limites?.texte || 2000 }}
        onChange={(e) => modifier({ contenu: e.target.value }, false)}
        onBlur={gesteFini}
        error={inconnus.length > 0}
        helperText={inconnus.length
          ? t("studio.texte.inconnus", { champs: inconnus.map((c) => `{{${c}}}`).join(", ") })
          : t("studio.texte.champsAide")}
      />

      <Box>
        <Typography variant="caption" color="text.secondary">{t("studio.texte.champs")}</Typography>
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.75} sx={{ mt: 0.75 }}>
          {marqueurs.map((m) => (
            <Chip key={m} size="small" variant="outlined" label={t(`studio.champ.${m}`)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => inserer(m)} />
          ))}
        </Stack>
      </Box>

      <FormControl size="small" fullWidth>
        <InputLabel id="studio-police">{t("studio.texte.police")}</InputLabel>
        <Select labelId="studio-police" label={t("studio.texte.police")} value={objet.police}
                onChange={(e) => changerPolice(e.target.value)}>
          {(palette.polices || []).map((p) => (
            <MenuItem key={p.jeton} value={p.jeton}>
              {p.famille}
              {p.graisse === "bold" ? ` · ${t("studio.texte.gras")}` : ""}
              {p.style === "italic" ? ` · ${t("studio.texte.italique")}` : ""}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      <Box>
        <Typography variant="caption" id="studio-corps">
          {t("studio.texte.corps")} — {arrondi(objet.corps, 0.5)} pt
        </Typography>
        <Slider size="small" aria-labelledby="studio-corps"
                min={plancher} max={Math.max(CORPS_MAX_CURSEUR, objet.corps)} step={0.5}
                value={Math.max(objet.corps, plancher)}
                onChange={curseur("corps", false)} onChangeCommitted={curseur("corps", true)} />
        {objet.corps < plancher && (
          <Alert severity="warning" sx={{ mt: 1 }}
                 action={<Button color="inherit" size="small"
                                 onClick={() => changerPolice(objet.police)}>
                   {t("studio.texte.remonter", { plancher })}</Button>}>
            {t("studio.texte.plancher", { plancher })}
          </Alert>
        )}
      </Box>

      <Box>
        <Typography variant="caption" color="text.secondary">{t("studio.texte.ajustement")}</Typography>
        <ToggleButtonGroup size="small" exclusive fullWidth value={objet.ajustement}
                           sx={{ mt: 0.5 }}
                           onChange={(e, v) => v && modifier(v === "retrecir"
                             ? { ajustement: v, corps_min: Math.min(objet.corps, Math.max(plancher, objet.corps_min ?? plancher)) }
                             : { ajustement: v }, true)}>
          {["retrecir", "retour", "couper"].map((a) => (
            <ToggleButton key={a} value={a} sx={{ textTransform: "none" }}>
              <Tooltip title={t(`studio.texte.${a}Aide`)}><span>{t(`studio.texte.${a}`)}</span></Tooltip>
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
          {t(`studio.texte.${objet.ajustement}Aide`)}
        </Typography>
        {objet.ajustement === "retrecir" && objet.corps > plancher && (
          <>
            <Typography variant="caption" id="studio-corps-min">
              {t("studio.texte.corpsMin")} — {arrondi(objet.corps_min ?? plancher, 0.5)} pt
            </Typography>
            <Slider size="small" aria-labelledby="studio-corps-min"
                    min={plancher} max={objet.corps} step={0.5}
                    value={Math.min(objet.corps, Math.max(objet.corps_min ?? plancher, plancher))}
                    onChange={curseur("corps_min", false)}
                    onChangeCommitted={curseur("corps_min", true)} />
          </>
        )}
      </Box>

      <Box>
        <Typography variant="caption" color="text.secondary">{t("studio.texte.couleur")}</Typography>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }}>
          <Box component="input" type="color" value={objet.couleur}
               aria-label={t("studio.texte.couleur")}
               onChange={(e) => modifier({ couleur: e.target.value.toUpperCase() }, false)}
               onBlur={gesteFini}
               sx={{ width: 40, height: 32, p: 0, border: 1, borderColor: "divider",
                     borderRadius: 1, bgcolor: "transparent", cursor: "pointer" }} />
          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap
                 aria-label={t("studio.texte.couleursCarte")}>
            {couleursCarte.map((c) => (
              <Box key={c} component="button" type="button" title={c}
                   aria-label={`${t("studio.texte.couleur")} ${c}`}
                   onClick={() => modifier({ couleur: c }, true)}
                   sx={{ width: 22, height: 22, borderRadius: "50%", bgcolor: c, cursor: "pointer",
                         border: 2, borderColor: c === objet.couleur?.toUpperCase()
                           ? "primary.main" : "divider" }} />
            ))}
          </Stack>
        </Stack>
      </Box>

      <Box>
        <Typography variant="caption" color="text.secondary">{t("studio.texte.align")}</Typography>
        <ToggleButtonGroup size="small" exclusive value={objet.align || "centre"} sx={{ display: "flex", mt: 0.5 }}
                           onChange={(e, v) => v && modifier({ align: v }, true)}>
          <ToggleButton value="gauche" aria-label={t("studio.texte.gauche")}><FormatAlignLeftIcon fontSize="small" /></ToggleButton>
          <ToggleButton value="centre" aria-label={t("studio.texte.centre")}><FormatAlignCenterIcon fontSize="small" /></ToggleButton>
          <ToggleButton value="droite" aria-label={t("studio.texte.droite")}><FormatAlignRightIcon fontSize="small" /></ToggleButton>
        </ToggleButtonGroup>
      </Box>

      <Box>
        <Typography variant="caption" id="studio-interligne">
          {t("studio.texte.interligne")} — {(objet.interligne ?? 1.2).toFixed(2)}
        </Typography>
        <Slider size="small" aria-labelledby="studio-interligne" min={0.8} max={2.5} step={0.05}
                value={objet.interligne ?? 1.2}
                onChange={curseur("interligne", false)} onChangeCommitted={curseur("interligne", true)} />
      </Box>
      <Box>
        <Typography variant="caption" id="studio-interlettre">
          {t("studio.texte.interlettre")} — {(objet.interlettre ?? 0).toFixed(1)}
        </Typography>
        <Slider size="small" aria-labelledby="studio-interlettre" min={-1} max={10} step={0.1}
                value={objet.interlettre ?? 0}
                onChange={curseur("interlettre", false)} onChangeCommitted={curseur("interlettre", true)} />
      </Box>
    </Stack>
  );
}
