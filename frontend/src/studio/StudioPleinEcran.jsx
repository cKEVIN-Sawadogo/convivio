// LE STUDIO PLEIN ÉCRAN — ADR-005 §3.
//
//   ┌──────────────────────── barre du haut ────────────────────────┐
//   │ ← événement   Studio · titre      ↶ ↷   Enregistrer  Épreuve   │
//   ├────┬──────────────┬────────── barre contextuelle ─────────────┤
//   │rail│   panneau    │                                            │
//   │    │  (Calques,   │               la carte, à l'échelle        │
//   │    │   Photos…)   │                                            │
//   ├────┴──────────────┴──────────── barre du bas ──────────────────┤
//   │ Recto | Verso          Vérifications (n)          − 100 % +    │
//   └────────────────────────────────────────────────────────────────┘
//
// LE RAIL NE MONTRE QUE CE QUI FONCTIONNE. L'ADR annonce six entrées
// (Modèles · Textes · Photos · Éléments · Habillage · Calques) ; elles
// apparaissent avec l'étape qui les rend utiles (P1, P2). Une entrée qui
// ouvre « bientôt disponible » apprend à l'organisateur que le rail ment.
//
// L'état d'édition vient de `useEditionCarte`, le même que l'éditeur en
// panneau ; la carte vient de `useRenduLocal`, ou de l'aperçu serveur quand
// le rendu local est indisponible. Le serveur garde le dernier mot :
// « Épreuve » montre SON rendu du document en cours.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert, AlertTitle, Badge, Box, Button, Chip, CircularProgress, Dialog,
  DialogActions, DialogContent, DialogContentText, DialogTitle, Divider,
  IconButton, List, ListItemButton, ListItemIcon, ListItemText, Popover,
  Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import UndoIcon from "@mui/icons-material/Undo";
import RedoIcon from "@mui/icons-material/Redo";
import SaveIcon from "@mui/icons-material/Save";
import VisibilityIcon from "@mui/icons-material/Visibility";
import LayersIcon from "@mui/icons-material/Layers";
import PhotoLibraryIcon from "@mui/icons-material/PhotoLibrary";
import AddPhotoAlternateIcon from "@mui/icons-material/AddPhotoAlternate";
import LockIcon from "@mui/icons-material/Lock";
import QrCode2Icon from "@mui/icons-material/QrCode2";
import TextFieldsIcon from "@mui/icons-material/TextFields";
import ImageIcon from "@mui/icons-material/Image";
import CropSquareIcon from "@mui/icons-material/CropSquare";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import ChecklistIcon from "@mui/icons-material/Checklist";
import ZoomInIcon from "@mui/icons-material/ZoomIn";
import ZoomOutIcon from "@mui/icons-material/ZoomOut";
import { carteApercu } from "../api/client";
import { useT } from "../i18n";
import { useToast } from "../components/Toast";
import SurfaceEdition from "./SurfaceEdition";
import ReglagesPhoto from "./ReglagesPhoto";
import { DialogueConflit, DialogueQuitter } from "./Dialogues";
import useEditionCarte from "./useEditionCarte";
import useApercuServeur from "./useApercuServeur";
import useRenduLocal from "./useRenduLocal";
import { chevauche, styleDe } from "./geometrie";

const RAIL_PX = 76;
const PANNEAU_PX = 300;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 3;
// Ce que la surface garde autour de la carte, pour l'ombre et les poignées.
const MARGE_PX = 48;

const ICONES = { texte: TextFieldsIcon, image: ImageIcon, forme: CropSquareIcon,
                 ornement: AutoAwesomeIcon };

export default function StudioPleinEcran({ id, etat, palette, titre }) {
  const { t } = useT();
  const toast = useToast();
  const navigate = useNavigate();

  const e = useEditionCarte({ id, etat, onEnregistre: () => toast(t("studio.enregistre")) });
  const {
    doc, face, setFace, objets, selection, setSelection, objet, zone,
    avertissements, setAvertissements, vides, sale, conflit, setConflit,
    erreur, setErreur, version, changer, gesteFini, annuler, refaire, enregistrer,
    depot, ajouterPhoto, deposer, retirer, regler, saisir,
  } = e;

  const [panneau, setPanneau] = useState("calques");
  const [zoom, setZoom] = useState(1);
  const [aire, setAire] = useState({ largeur: 0, hauteur: 0 });
  const [aQuitter, setAQuitter] = useState(false);
  const [epreuve, setEpreuve] = useState(false);
  const [verifs, setVerifs] = useState(null);

  const aireRef = useRef(null);
  const canvasRef = useRef(null);

  // --- La place de la carte -------------------------------------------------
  //
  // « Ajuster » = la carte entière visible, quelle que soit la fenêtre. Le
  // zoom multiplie cette taille ; au-delà, l'aire défile.
  useEffect(() => {
    const el = aireRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([entree]) => {
      const r = entree.contentRect;
      setAire({ largeur: r.width, hauteur: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const format = doc.format;
  const ajustee = aire.largeur
    ? Math.max(160, Math.min(aire.largeur - 2 * MARGE_PX,
                             (aire.hauteur - 2 * MARGE_PX) * format.largeur / format.hauteur))
    : 420;
  const largeurCarte = Math.round(ajustee * zoom);
  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;

  // --- La carte : rendu local, ou serveur en secours --------------------------
  const local = useRenduLocal({
    id, doc, face, palette, personnalisation: etat.personnalisation,
    largeurPx: Math.round(largeurCarte * dpr), canvasRef,
  });
  const secours = local.etat === "indisponible";
  const serveur = useApercuServeur({
    id, doc, face, version, actif: secours,
    onAvertissements: setAvertissements, onErreur: setErreur,
  });
  const ajustements = secours ? serveur.ajustements : local.ajustements;

  // --- Les vérifications (ADR-005 §5) ---------------------------------------
  //
  // Ce qui reste à régler, compté et nommé, au même endroit. Registre A
  // d'abord : c'est le seul défaut qui empêche quelqu'un d'entrer.
  const verifications = useMemo(() => {
    const v = [];
    const surAcces = zone ? doc.faces?.[zone.face]?.objets || [] : [];
    if (zone && surAcces.some((o) => chevauche(o, zone))) {
      v.push({ gravite: "error", titre: t("studio.qr.titre"), texte: t("studio.qr.texte") });
    }
    const coupes = ajustements.filter((a) => a.action === "couper").length;
    if (coupes) v.push({ gravite: "error", texte: t("studio.coupes", { n: coupes }) });
    if (vides) v.push({ gravite: "warning", texte: t("studio.photo.vides", { n: vides }) });
    for (const a of avertissements) v.push({ gravite: "info", texte: a.message });
    return v;
  }, [zone, doc, ajustements, vides, avertissements, t]);
  const bloquantes = verifications.filter((v) => v.gravite === "error").length;

  // --- Partir ---------------------------------------------------------------
  const retour = `/evenements/${id}`;
  const partir = () => (sale ? setAQuitter(true) : navigate(retour));

  // --- Zoom -----------------------------------------------------------------
  const zoomer = useCallback((f) => setZoom((z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN,
    Math.round(z * f * 100) / 100))), []);

  const faces = Object.keys(doc.faces || {});
  const champ = (cle) => ({
    size: "small", type: "number", inputProps: { step: 0.1 },
    value: objet ? objet[cle] : "",
    onChange: (ev) => saisir(cle, ev.target.value),
    sx: { width: 104 },
  });

  // Le fond de la carte : le canevas local, ou l'image du serveur en secours.
  // Couleur du fond pendant le premier dessin, pour ne pas montrer un trou.
  const fond = secours ? null : (
    <Box component="canvas" ref={canvasRef} aria-hidden
         sx={{ position: "absolute", inset: 0, width: "100%", height: "100%",
               pointerEvents: "none", bgcolor: doc.fond?.couleur || "#fff" }} />
  );

  // LE BLOC D'ACCÈS, CALQUE CADENASSÉ (ADR-005 §4). Le serveur le compose
  // pour chaque invité, après le rendu ; le navigateur ne le dessine pas,
  // il en montre la PLACE — exactement celle que le serveur réserve.
  const dessus = zone && zone.face === face && !secours ? (
    <Box aria-hidden sx={{
      position: "absolute", ...styleDe(zone, format), pointerEvents: "none",
      border: "1px dashed", borderColor: "text.secondary", borderRadius: 0.5,
      bgcolor: "rgba(255,255,255,.72)", display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center", gap: 0.25, color: "text.secondary",
      overflow: "hidden",
    }}>
      <QrCode2Icon sx={{ fontSize: "clamp(14px, 40%, 64px)" }} />
      <Stack direction="row" spacing={0.25} alignItems="center">
        <LockIcon sx={{ fontSize: 11 }} />
        <Typography variant="caption" sx={{ fontSize: 10, lineHeight: 1 }}>
          {t("studio.acces.calque")}
        </Typography>
      </Stack>
    </Box>
  ) : null;

  return (
    <Box sx={{
      height: "100dvh", display: "grid", bgcolor: "background.default",
      gridTemplateRows: "56px minmax(0, 1fr) 52px",
      gridTemplateColumns: `${RAIL_PX}px ${panneau ? `${PANNEAU_PX}px` : "0px"} minmax(0, 1fr)`,
      gridTemplateAreas: `"haut haut haut" "rail panneau centre" "bas bas bas"`,
    }}>
      {/* --- La barre du haut ------------------------------------------- */}
      <Stack component="header" direction="row" alignItems="center" spacing={1}
             sx={{ gridArea: "haut", px: 1.5, borderBottom: 1, borderColor: "divider",
                   bgcolor: "background.paper" }}>
        <Tooltip title={t("studio.page.retour")}>
          <IconButton onClick={partir} aria-label={t("studio.page.retour")}>
            <ArrowBackIcon />
          </IconButton>
        </Tooltip>
        <Typography variant="subtitle1" noWrap sx={{ fontWeight: 600 }}>
          {t("studio.page.titre")}
        </Typography>
        {titre && (
          <Typography variant="body2" color="text.secondary" noWrap sx={{ minWidth: 0 }}>
            · {titre}
          </Typography>
        )}
        <Box sx={{ flexGrow: 1 }} />
        <Tooltip title={t("studio.annuler")}>
          <span>
            <IconButton onClick={annuler} disabled={!e.peutAnnuler} aria-label={t("studio.annuler")}>
              <UndoIcon />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title={t("studio.refaire")}>
          <span>
            <IconButton onClick={refaire} disabled={!e.peutRefaire} aria-label={t("studio.refaire")}>
              <RedoIcon />
            </IconButton>
          </span>
        </Tooltip>
        <Button variant="contained" startIcon={<SaveIcon />} onClick={enregistrer} disabled={!sale}>
          {sale ? t("studio.enregistrer") : t("studio.aJour")}
        </Button>
        <Button variant="outlined" startIcon={<VisibilityIcon />} onClick={() => setEpreuve(true)}>
          {t("studio.epreuve")}
        </Button>
      </Stack>

      {/* --- Le rail ------------------------------------------------------ */}
      <Stack component="nav" aria-label={t("studio.rail.aria")} spacing={0.5}
             sx={{ gridArea: "rail", py: 1, alignItems: "center", borderRight: 1,
                   borderColor: "divider", bgcolor: "background.paper" }}>
        {[["calques", LayersIcon], ["photos", PhotoLibraryIcon]].map(([cle, Icone]) => (
          <Button key={cle} onClick={() => setPanneau(panneau === cle ? null : cle)}
                  aria-pressed={panneau === cle} color={panneau === cle ? "primary" : "inherit"}
                  sx={{ flexDirection: "column", minWidth: 0, width: RAIL_PX - 12, py: 1,
                        fontSize: 11, textTransform: "none", gap: 0.5,
                        bgcolor: panneau === cle ? "action.selected" : "transparent" }}>
            <Icone fontSize="small" />
            {t(`studio.rail.${cle}`)}
          </Button>
        ))}
      </Stack>

      {/* --- Le panneau ----------------------------------------------------- */}
      <Box sx={{ gridArea: "panneau", overflowY: "auto", borderRight: panneau ? 1 : 0,
                 borderColor: "divider", bgcolor: "background.paper",
                 visibility: panneau ? "visible" : "hidden" }}>
        {panneau === "calques" && (
          <Box sx={{ p: 1.5 }}>
            <Typography variant="overline" color="text.secondary">{t("studio.rail.calques")}</Typography>
            <List dense disablePadding>
              {/* Le bloc d'accès, au-dessus de tout, et intouchable. */}
              {zone && zone.face === face && (
                <ListItemButton disabled sx={{ opacity: "1 !important" }}>
                  <ListItemIcon sx={{ minWidth: 34 }}><LockIcon fontSize="small" /></ListItemIcon>
                  <ListItemText primary={t("studio.calques.acces")}
                                secondary={t("studio.calques.accesAide")} />
                </ListItemButton>
              )}
              {/* Le haut de la liste est le haut de la pile : l'ordre du
                  document est l'ordre d'empilement, le dernier est dessus. */}
              {objets.map((o, i) => ({ o, i })).reverse().map(({ o, i }) => {
                const Icone = ICONES[o.t] || CropSquareIcon;
                return (
                  <ListItemButton key={i} selected={selection === i} onClick={() => setSelection(i)}>
                    <ListItemIcon sx={{ minWidth: 34 }}><Icone fontSize="small" /></ListItemIcon>
                    <ListItemText primary={libelle(o, t)} primaryTypographyProps={{ noWrap: true }}
                                  secondary={t(`studio.type.${o.t}`)} />
                  </ListItemButton>
                );
              })}
            </List>
          </Box>
        )}
        {panneau === "photos" && (
          <Stack spacing={2} sx={{ p: 1.5 }}>
            <Typography variant="overline" color="text.secondary">{t("studio.rail.photos")}</Typography>
            <Button variant="outlined" startIcon={<AddPhotoAlternateIcon />} onClick={ajouterPhoto}>
              {t("studio.photo.ajouter")}
            </Button>
            <Divider />
            {objet?.t === "image" ? (
              <ReglagesPhoto objet={objet} depot={depot} onDeposer={deposer}
                             onRetirer={retirer} regler={regler} />
            ) : (
              <Typography variant="body2" color="text.secondary">{t("studio.photo.aucune")}</Typography>
            )}
          </Stack>
        )}
      </Box>

      {/* --- Le centre ------------------------------------------------------- */}
      <Box sx={{ gridArea: "centre", display: "flex", flexDirection: "column", minWidth: 0 }}>
        <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap
               sx={{ minHeight: 52, px: 2, py: 0.75, borderBottom: 1, borderColor: "divider",
                     bgcolor: "background.paper" }}>
          {objet ? (
            <>
              <Chip size="small" label={t(`studio.type.${objet.t}`)} />
              <TextField label={t("studio.x")} {...champ("x")} />
              <TextField label={t("studio.y")} {...champ("y")} />
              <TextField label={t("studio.largeur")} {...champ("largeur")} />
              <TextField label={t("studio.hauteur")} {...champ("hauteur")} />
              <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                {t("studio.aide.clavier")}
              </Typography>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">{t("studio.vide.titre")}</Typography>
          )}
        </Stack>

        <Box ref={aireRef} sx={{ flex: 1, overflow: "auto",
                                 bgcolor: (th) => (th.palette.mode === "dark" ? "grey.900" : "grey.200") }}>
          {/* Dans le flux, au-dessus de la carte : un message posé SUR la
              carte en cacherait justement le haut — titre, prénoms. */}
          <Stack spacing={1} sx={{ px: 1.5, pt: 1.5, "&:empty": { display: "none" } }}>
            {local.etat === "chargement" && (
              <Chip size="small" icon={<CircularProgress size={12} />}
                    label={t("studio.moteur.preparation")} sx={{ alignSelf: "flex-start" }} />
            )}
            {secours && (
              <Alert severity="info"
                     action={<Button color="inherit" size="small" onClick={local.reessayer}>
                       {t("studio.moteur.reessayer")}</Button>}>
                <AlertTitle>{t("studio.moteur.indisponibleTitre")}</AlertTitle>
                {t("studio.moteur.indisponible", { raison: local.raison })}
              </Alert>
            )}
            {(local.erreur && !secours) && (
              <Alert severity="warning">
                <AlertTitle>{t("studio.moteur.erreurTitre")}</AlertTitle>
                {local.erreur}
                <Box component="span" sx={{ display: "block", mt: .5, fontSize: 13 }}>
                  {t("studio.apercu.rienPerdu")}
                </Box>
              </Alert>
            )}
            {erreur && (
              <Alert severity="warning" onClose={() => setErreur("")}>{erreur}</Alert>
            )}
          </Stack>

          <Box sx={{ minWidth: "100%", display: "flex",
                     alignItems: "center", justifyContent: "center", p: `${MARGE_PX}px`,
                     boxSizing: "border-box", width: largeurCarte + 2 * MARGE_PX,
                     minHeight: aire.hauteur || "100%" }}>
            <Box sx={{ width: largeurCarte, flex: "none" }}>
              <SurfaceEdition
                document={doc} face={face} apercu={serveur.apercu}
                zoneInterdite={zone} selection={selection}
                onSelection={setSelection} onChangement={changer}
                onGesteFini={gesteFini} fond={fond} dessus={dessus}
              />
            </Box>
          </Box>
        </Box>
      </Box>

      {/* --- La barre du bas ------------------------------------------------ */}
      <Stack component="footer" direction="row" alignItems="center" spacing={1.5}
             sx={{ gridArea: "bas", px: 1.5, borderTop: 1, borderColor: "divider",
                   bgcolor: "background.paper" }}>
        {faces.length > 1 && (
          <ToggleButtonGroup size="small" exclusive value={face}
                             onChange={(ev, v) => v && setFace(v)} aria-label={t("studio.face.aria")}>
            {faces.map((f) => <ToggleButton key={f} value={f}>{t(`studio.face.${f}`)}</ToggleButton>)}
          </ToggleButtonGroup>
        )}
        <Box sx={{ flexGrow: 1 }} />
        <Button size="small" color={bloquantes ? "error" : "inherit"}
                onClick={(ev) => setVerifs(ev.currentTarget)}
                startIcon={<Badge badgeContent={verifications.length}
                                  color={bloquantes ? "error" : "warning"}>
                  <ChecklistIcon fontSize="small" /></Badge>}>
          {t("studio.verifications")}
        </Button>
        <Box sx={{ flexGrow: 1 }} />
        <Tooltip title={t("studio.zoom.moins")}>
          <IconButton size="small" onClick={() => zoomer(1 / 1.25)} aria-label={t("studio.zoom.moins")}
                      disabled={zoom <= ZOOM_MIN}><ZoomOutIcon fontSize="small" /></IconButton>
        </Tooltip>
        <Typography variant="body2" sx={{ width: 48, textAlign: "center" }}>
          {Math.round(zoom * 100)} %
        </Typography>
        <Tooltip title={t("studio.zoom.plus")}>
          <IconButton size="small" onClick={() => zoomer(1.25)} aria-label={t("studio.zoom.plus")}
                      disabled={zoom >= ZOOM_MAX}><ZoomInIcon fontSize="small" /></IconButton>
        </Tooltip>
        <Button size="small" onClick={() => setZoom(1)} disabled={zoom === 1}>
          {t("studio.zoom.ajuster")}
        </Button>
      </Stack>

      <Popover open={!!verifs} anchorEl={verifs} onClose={() => setVerifs(null)}
               anchorOrigin={{ vertical: "top", horizontal: "center" }}
               transformOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Stack spacing={1} sx={{ p: 2, maxWidth: 420 }}>
          {verifications.length === 0 ? (
            <Typography variant="body2">{t("studio.verifications.aucune")}</Typography>
          ) : verifications.map((v, i) => (
            <Alert key={i} severity={v.gravite}>
              {v.titre && <AlertTitle>{v.titre}</AlertTitle>}
              {v.texte}
            </Alert>
          ))}
        </Stack>
      </Popover>

      {epreuve && <Epreuve id={id} doc={doc} face={face} onFermer={() => setEpreuve(false)} />}

      <DialogueConflit conflit={conflit} onFermer={() => setConflit("")} />
      <DialogueQuitter ouvert={aQuitter} onRester={() => setAQuitter(false)}
                       onPartir={() => { setAQuitter(false); navigate(retour); }}
                       enregistrer={enregistrer} />
    </Box>
  );
}

function libelle(o, t) {
  if (o.t === "texte") return (o.contenu || "").split("\n")[0] || t("studio.type.texte");
  if (o.t === "image") return o.cle ? t("studio.calques.photo") : t("studio.calques.vide");
  if (o.t === "ornement") return o.id;
  return o.forme || t(`studio.type.${o.t}`);
}

// L'ÉPREUVE (P0) : le rendu SERVEUR du document en cours, celui qui fait foi.
// Les trois invités réels, WhatsApp et l'imprimeur arrivent avec P4.
function Epreuve({ id, doc, face, onFermer }) {
  const { t } = useT();
  const [image, setImage] = useState(null);
  const [rapport, setRapport] = useState(null);
  const [echec, setEchec] = useState("");

  useEffect(() => {
    let vivant = true;
    let url = null;
    carteApercu(id, { document: doc, face })
      .then((r) => {
        url = r.url;
        if (!vivant) { URL.revokeObjectURL(url); return; }
        setImage(r.url);
        setRapport(r);
      })
      .catch((err) => vivant && setEchec(err.message));
    return () => { vivant = false; if (url) URL.revokeObjectURL(url); };
    // Le document est figé à l'ouverture : une épreuve ne bouge pas sous les yeux.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const coupes = (rapport?.ajustements || []).filter((a) => a.action === "couper").length;
  return (
    <Dialog open onClose={onFermer} maxWidth="md" fullWidth>
      <DialogTitle>{t("studio.epreuve.titre")}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>{t("studio.epreuve.texte")}</DialogContentText>
        {echec && <Alert severity="warning">{echec}</Alert>}
        {coupes > 0 && <Alert severity="error" sx={{ mb: 1 }}>{t("studio.coupes", { n: coupes })}</Alert>}
        {(rapport?.avertissements || []).map((a, i) => (
          <Alert key={i} severity="info" sx={{ mb: 1 }}>{a.message}</Alert>
        ))}
        {!image && !echec && (
          <Stack alignItems="center" sx={{ py: 6 }}><CircularProgress /></Stack>
        )}
        {image && (
          <Box component="img" src={image} alt={t("studio.epreuve.titre")}
               sx={{ display: "block", mx: "auto", maxWidth: "100%", maxHeight: "65vh", boxShadow: 3 }} />
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onFermer}>{t("studio.epreuve.fermer")}</Button>
      </DialogActions>
    </Dialog>
  );
}
