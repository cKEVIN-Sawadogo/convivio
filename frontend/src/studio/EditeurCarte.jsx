// L'ÉDITEUR D'OBJETS — ADR-004 §12, étape 4.c.
//
// `useEditionCarte` tient l'état ; `SurfaceEdition` tient les gestes ;
// `geometrie.js` tient les mathématiques ; ce fichier tient l'aperçu SERVEUR.
// Le découpage n'est pas cosmétique : la géométrie se teste dans Node en
// quelques millisecondes, et l'enchaînement — annulation, enregistrement,
// conflit — se rejoue dans `tests/editeur`.
//
// LES QUATRE POINTS DE LA CHECKLIST QUI ONT DEMANDÉ DU TRAVAIL
// (EXCELLENCE.md §2)
// -------------------------------------------------------------
// 1. LA RÉVERSIBILITÉ. Une pile d'annulation, et un garde-fou avant de fermer
//    l'onglet avec du travail non enregistré. Déplacer un bloc de trois
//    millimètres et ne pas savoir le défaire, c'est ce qui fait qu'on n'ose
//    plus rien toucher.
//
// 2. LA FIABILITÉ DÉGRADÉE. Quand l'aperçu échoue — réseau coupé, service de
//    rendu à terre — on GARDE la dernière image valable et le travail en
//    cours. On le dit, et on n'efface rien. Un éditeur qui vide l'écran parce
//    qu'un rendu a raté fait croire à la perte de tout.
//
// 3. LE RENDU N'EST PAS DEMANDÉ DIX FOIS PAR SECONDE. Un aperçu = un rendu
//    Node complet, l'appel le plus cher du produit. Une seule requête en vol,
//    400 ms d'attente après le dernier geste, et la dernière demande gagne.
//    La limite de débit reste le filet, pas le rythme de travail.
//
// 4. LE CONFLIT. Deux onglets ouverts sur la même carte est un cas NORMAL. Le
//    serveur répond 409 avec `maj_le` périmé ; on ne réessaie pas en écrasant,
//    on le dit et on laisse choisir.
//
// Les points 1 et 4 vivent depuis le 2026-10-29 dans `useEditionCarte`,
// partagé avec le studio plein écran (ADR-005) : un défaut corrigé l'est
// pour les deux éditeurs à la fois.
import { useCallback, useState } from "react";
import {
  Alert, AlertTitle, Box, Button, Chip, CircularProgress, Divider,
  IconButton, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip,
  Typography,
} from "@mui/material";
import AddPhotoAlternateIcon from "@mui/icons-material/AddPhotoAlternate";
import UndoIcon from "@mui/icons-material/Undo";
import RedoIcon from "@mui/icons-material/Redo";
import SaveIcon from "@mui/icons-material/Save";
import CloseIcon from "@mui/icons-material/Close";
import { useT } from "../i18n";
import { useToast } from "../components/Toast";
import SurfaceEdition from "./SurfaceEdition";
import useEditionCarte from "./useEditionCarte";
import useApercuServeur from "./useApercuServeur";
import ReglagesPhoto from "./ReglagesPhoto";
import { DialogueConflit, DialogueQuitter } from "./Dialogues";
import { verifierCadrage } from "./geometrie";
import { couvreLeQr } from "./couvre";

export default function EditeurCarte({ id, etat, palette = null, onFerme, onEnregistre }) {
  const { t } = useT();
  const toast = useToast();

  const e = useEditionCarte({
    id, etat,
    onEnregistre: (neuf) => { toast(t("studio.enregistre")); onEnregistre && onEnregistre(neuf); },
  });
  const {
    doc, face, setFace, objets, selection, setSelection, objet, zone,
    avertissements, setAvertissements, vides, sale, enregistre, conflit, setConflit,
    erreur, setErreur, version, changer, gesteFini, annuler, refaire, enregistrer,
    depot, ajouterPhoto, retirer, regler, saisir,
  } = e;

  const { apercu, ajustements, rendEnCours } = useApercuServeur({
    id, doc, face, version, onAvertissements: setAvertissements, onErreur: setErreur,
  });
  const [cadrage, setCadrage] = useState(null);
  const [aFermer, setAFermer] = useState(false);

  const faces = Object.keys(doc.faces || {});

  // Le garde-fou du cadrage : l'image reçue couvre-t-elle bien le format
  // ROGNÉ ? Si le service de rendu se mettait à inclure le fond perdu, toutes
  // les boîtes se décaleraient ENSEMBLE — cohérentes entre elles, fausses par
  // rapport au papier, et personne ne le verrait avant l'impression.
  const mesurerImage = useCallback((ev) => {
    setCadrage(verifierCadrage(ev.target.naturalWidth, ev.target.naturalHeight, doc.format));
  }, [doc.format]);

  const fermer = () => (sale ? setAFermer(true) : onFerme());


  // --- Le champ numérique ---------------------------------------------------
  const champ = (cle) => ({
    size: "small", type: "number", inputProps: { step: 0.1 },
    value: objet ? objet[cle] : "",
    onChange: (ev) => saisir(cle, ev.target.value),
    sx: { width: 96 },
  });

  const coupes = ajustements.filter((a) => a.action === "couper");
  // L'ENCRE, pas la boîte : la même règle que le serveur (`couvre.js`).
  const couvreQr = couvreLeQr(zone, palette);
  const enFaute = zone && zone.face === face && objets.some(couvreQr);

  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}
             flexWrap="wrap" useFlexGap>
        <Typography variant="subtitle1" sx={{ flexGrow: 1 }}>
          {t("studio.editeur.titre")}
        </Typography>

        {faces.length > 1 && (
          <ToggleButtonGroup size="small" exclusive value={face}
                             onChange={(ev, v) => v && setFace(v)}
                             aria-label={t("studio.face.aria")}>
            {faces.map((f) => (
              <ToggleButton key={f} value={f}>{t(`studio.face.${f}`)}</ToggleButton>
            ))}
          </ToggleButtonGroup>
        )}

        <Tooltip title={t("studio.annuler")}>
          <span>
            <IconButton size="small" onClick={annuler} disabled={!e.peutAnnuler}
                        aria-label={t("studio.annuler")}>
              <UndoIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title={t("studio.refaire")}>
          <span>
            <IconButton size="small" onClick={refaire} disabled={!e.peutRefaire}
                        aria-label={t("studio.refaire")}>
              <RedoIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>

        <Button size="small" variant="contained" startIcon={<SaveIcon />}
                onClick={enregistrer} disabled={!sale}>
          {sale ? t("studio.enregistrer") : t("studio.aJour")}
        </Button>
        <IconButton size="small" onClick={fermer} aria-label={t("studio.fermer")}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>

      {/* Registre A d'abord : c'est le seul défaut qui empêche quelqu'un
          d'entrer, et il ne se rattrape pas le soir de la fête. */}
      {enFaute && (
        <Alert severity="error" sx={{ mb: 2 }}>
          <AlertTitle>{t("studio.qr.titre")}</AlertTitle>
          {t("studio.qr.texte")}
        </Alert>
      )}
      {erreur && (
        <Alert severity="warning" sx={{ mb: 2 }} onClose={() => setErreur("")}>
          <AlertTitle>{t("studio.apercu.erreurTitre")}</AlertTitle>
          {erreur}
          <Box component="span" sx={{ display: "block", mt: .5, fontSize: 13 }}>
            {t("studio.apercu.rienPerdu")}
          </Box>
        </Alert>
      )}
      {cadrage && (
        <Alert severity="error" sx={{ mb: 2 }}>
          <AlertTitle>{t("studio.cadrage.titre")}</AlertTitle>
          {t("studio.cadrage.texte")}
        </Alert>
      )}
      {coupes.length > 0 && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {t("studio.coupes", { n: coupes.length })}
        </Alert>
      )}
      {/* L'état INCOMPLET : ça s'enregistre, ça se montre, et ça bloque la
          génération (STRUCTURES §5.5). On le dit ici, AVANT qu'on clique sur
          « générer » trois cents cartes. */}
      {vides > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {t("studio.photo.vides", { n: vides })}
        </Alert>
      )}
      {avertissements.map((a, i) => (
        <Alert key={i} severity="info" sx={{ mb: 1 }}>{a.message}</Alert>
      ))}

      <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
        <Box sx={{ flex: "1 1 auto", maxWidth: { md: 460 }, position: "relative" }}>
          <SurfaceEdition
            document={doc} face={face} apercu={apercu}
            zoneInterdite={zone} selection={selection}
            onSelection={setSelection} onChangement={changer}
            onGesteFini={gesteFini} couvreZone={couvreQr}
          />
          {/* Mesure du cadrage : hors flux, jamais visible. */}
          {apercu && <Box component="img" src={apercu} alt="" onLoad={mesurerImage}
                          sx={{ display: "none" }} />}
          <Button size="small" startIcon={<AddPhotoAlternateIcon />} sx={{ mt: 1 }}
                  onClick={ajouterPhoto}>
            {t("studio.photo.ajouter")}
          </Button>
          {rendEnCours && (
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
              <CircularProgress size={14} />
              <Typography variant="caption" color="text.secondary">
                {t("studio.rendu")}
              </Typography>
            </Stack>
          )}
        </Box>

        <Box sx={{ flex: "1 1 auto", minWidth: 0 }}>
          {objet ? (
            <Stack spacing={2}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Chip size="small" label={t(`studio.type.${objet.t}`)} />
                <Typography variant="body2" color="text.secondary" noWrap>
                  {objet.t === "texte" ? objet.contenu : ""}
                </Typography>
              </Stack>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <TextField label={t("studio.x")} {...champ("x")} />
                <TextField label={t("studio.y")} {...champ("y")} />
                <TextField label={t("studio.largeur")} {...champ("largeur")} />
                <TextField label={t("studio.hauteur")} {...champ("hauteur")} />
              </Stack>
              {objet.t === "image" && (
                <ReglagesPhoto objet={objet} depot={depot} onDeposer={e.deposer}
                               onRetirer={retirer} regler={regler} />
              )}
              <Typography variant="caption" color="text.secondary">
                {t("studio.aide.clavier")}
              </Typography>
            </Stack>
          ) : (
            // L'ÉTAT VIDE A UN ÉTAT PENSÉ (EXCELLENCE.md §2). Et il porte
            // l'explication de la seule chose qu'on ne devine pas : les blocs
            // sont invisibles tant qu'on ne les touche pas.
            <Box sx={{ p: 3, border: "1px dashed", borderColor: "divider",
                       borderRadius: 1 }}>
              <Typography variant="body2" color="text.secondary">
                {t("studio.vide.titre")}
              </Typography>
              <Typography variant="caption" color="text.secondary"
                          sx={{ display: "block", mt: 1 }}>
                {t("studio.vide.aide")}
              </Typography>
            </Box>
          )}
        </Box>
      </Stack>

      <DialogueConflit conflit={conflit} onFermer={() => setConflit("")} />
      <DialogueQuitter ouvert={aFermer} onRester={() => setAFermer(false)}
                       onPartir={() => { setAFermer(false); onFerme(); }}
                       enregistrer={enregistrer} />

      {enregistre && <Divider sx={{ mt: 2 }} />}
    </Box>
  );
}
