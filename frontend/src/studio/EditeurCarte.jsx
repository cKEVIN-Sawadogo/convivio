// L'ÉDITEUR D'OBJETS — ADR-004 §12, étape 4.c.
//
// Ce fichier tient l'état ; `SurfaceEdition` tient les gestes ; `geometrie.js`
// tient les mathématiques. Le découpage n'est pas cosmétique : la géométrie se
// teste dans Node en quelques millisecondes, et ce qui reste ici est de
// l'enchaînement — chargement, annulation, enregistrement, conflit.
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
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert, AlertTitle, Box, Button, Chip, CircularProgress, Dialog,
  DialogActions, DialogContent, DialogContentText, DialogTitle, Divider,
  IconButton, Slider, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip,
  Typography,
} from "@mui/material";
import AddPhotoAlternateIcon from "@mui/icons-material/AddPhotoAlternate";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import UndoIcon from "@mui/icons-material/Undo";
import RedoIcon from "@mui/icons-material/Redo";
import SaveIcon from "@mui/icons-material/Save";
import CloseIcon from "@mui/icons-material/Close";
import { api, carteApercu } from "../api/client";
import { useT } from "../i18n";
import { useToast } from "../components/Toast";
import SurfaceEdition from "./SurfaceEdition";
import { arrondi, propre, chevauche, verifierCadrage } from "./geometrie";

const ATTENTE_MS = 400;
const PILE_MAX = 50;

const copie = (o) => JSON.parse(JSON.stringify(o));

export default function EditeurCarte({ id, etat, onFerme, onEnregistre }) {
  const { t } = useT();
  const toast = useToast();

  const [doc, setDoc] = useState(() => copie(etat.document));
  const [majLe, setMajLe] = useState(etat.maj_le);
  const [zone, setZone] = useState(etat.zone_interdite || null);
  const [face, setFace] = useState(etat.zone_interdite?.face || "recto");
  const [selection, setSelection] = useState(null);

  const [apercu, setApercu] = useState(null);
  const [ajustements, setAjustements] = useState([]);
  const [avertissements, setAvertissements] = useState(etat.avertissements || []);
  const [rendEnCours, setRendEnCours] = useState(false);
  const [erreurApercu, setErreurApercu] = useState("");
  const [cadrage, setCadrage] = useState(null);

  const [sale, setSale] = useState(false);
  const [enregistre, setEnregistre] = useState(false);
  const [conflit, setConflit] = useState("");
  const [aFermer, setAFermer] = useState(false);

  const [pile, setPile] = useState([]);
  const [refait, setRefait] = useState([]);
  const baseRef = useRef(null);        // le document AVANT le geste en cours

  const urlRef = useRef(null);
  const minuterieRef = useRef(null);
  const enVolRef = useRef(false);
  const encoreRef = useRef(false);
  const docRef = useRef(doc);
  docRef.current = doc;

  const faces = Object.keys(doc.faces || {});
  const objets = doc.faces?.[face]?.objets || [];
  const objet = selection !== null ? objets[selection] : null;

  // --- L'aperçu -------------------------------------------------------------

  const poserApercu = useCallback((url) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = url;
    setApercu(url);
  }, []);

  const rendre = useCallback(async () => {
    // Une seule requête en vol. Si un geste arrive pendant, on note qu'il
    // faudra recommencer — la DERNIÈRE demande gagne, les intermédiaires ne
    // valent rien puisque personne ne les verra.
    if (enVolRef.current) { encoreRef.current = true; return; }
    enVolRef.current = true;
    setRendEnCours(true);
    try {
      const r = await carteApercu(id, { document: docRef.current, face });
      poserApercu(r.url);
      setAjustements(r.ajustements || []);
      setAvertissements(r.avertissements || []);
      setErreurApercu("");
    } catch (e) {
      // ON N'EFFACE RIEN. La dernière image valable reste à l'écran et le
      // travail en cours est intact — c'est le point 2 de la checklist.
      // Un refus de registre A (« un élément recouvre le QR ») arrive ici :
      // il est déjà écrit en langage humain par le serveur.
      setErreurApercu(e.message);
    } finally {
      enVolRef.current = false;
      setRendEnCours(false);
      if (encoreRef.current) { encoreRef.current = false; rendre(); }
    }
  }, [id, face, poserApercu]);

  const programmerRendu = useCallback(() => {
    clearTimeout(minuterieRef.current);
    minuterieRef.current = setTimeout(rendre, ATTENTE_MS);
  }, [rendre]);

  useEffect(() => { rendre(); /* au montage et à chaque changement de face */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face]);

  useEffect(() => () => {
    clearTimeout(minuterieRef.current);
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);

  // Le garde-fou du cadrage : l'image reçue couvre-t-elle bien le format
  // ROGNÉ ? Si le service de rendu se mettait à inclure le fond perdu, toutes
  // les boîtes se décaleraient ENSEMBLE — cohérentes entre elles, fausses par
  // rapport au papier, et personne ne le verrait avant l'impression.
  const mesurerImage = useCallback((e) => {
    setCadrage(verifierCadrage(e.target.naturalWidth, e.target.naturalHeight, doc.format));
  }, [doc.format]);

  // --- Les modifications ----------------------------------------------------

  const changer = useCallback((index, neuf) => {
    if (baseRef.current === null) baseRef.current = copie(docRef.current);
    setDoc((d) => {
      const n = copie(d);
      n.faces[face].objets[index] = neuf;
      return n;
    });
    setSale(true);
    setEnregistre(false);
  }, [face]);

  const gesteFini = useCallback(() => {
    // LA VALEUR EST LUE ICI, PAS DANS LA FONCTION DE MISE À JOUR.
    //
    // C'était `setPile((p) => [...p, baseRef.current])` suivi de
    // `baseRef.current = null`. React n'exécute la fonction de mise à jour
    // qu'au rendu suivant — APRÈS la remise à `null`. Chaque geste empilait
    // donc `null`, et la première annulation remplaçait la carte par `null` :
    // l'éditeur entier s'effondrait. L'annulation n'a jamais fonctionné entre
    // son déploiement et le 2026-10-28, où un test du geste complet l'a
    // trouvée. Même famille de piège que celui documenté sous `annuler`.
    const base = baseRef.current;
    if (base) {
      baseRef.current = null;
      setPile((p) => [...p, base].slice(-PILE_MAX));
      setRefait([]);
    }
    programmerRendu();
  }, [programmerRendu]);

  // AUCUN EFFET DE BORD DANS UN `setState(fn)`.
  //
  // Première écriture : `setPile(p => { setRefait(...); setDoc(...); ... })`.
  // Ça marche — jusqu'au mode strict de React 18, qui appelle DEUX FOIS les
  // fonctions de mise à jour pour débusquer exactement ce genre de code. La
  // pile de rétablissement aurait reçu deux entrées par annulation, et le
  // rendu aurait été programmé deux fois. Un défaut qui n'existe qu'en
  // développement se répare mal : on finit par croire à un caprice de React.
  const annuler = useCallback(() => {
    if (!pile.length) return;
    setDoc(pile[pile.length - 1]);
    setPile(pile.slice(0, -1));
    setRefait([...refait, copie(docRef.current)].slice(-PILE_MAX));
    setSale(true);
    setEnregistre(false);
    programmerRendu();
  }, [pile, refait, programmerRendu]);

  const refaire = useCallback(() => {
    if (!refait.length) return;
    setDoc(refait[refait.length - 1]);
    setRefait(refait.slice(0, -1));
    setPile([...pile, copie(docRef.current)].slice(-PILE_MAX));
    setSale(true);
    setEnregistre(false);
    programmerRendu();
  }, [pile, refait, programmerRendu]);

  // --- L'enregistrement -----------------------------------------------------

  const enregistrer = useCallback(async () => {
    try {
      const neuf = await api.carteEnregistrer(id, docRef.current, majLe);
      setMajLe(neuf.maj_le);
      setZone(neuf.zone_interdite || null);
      setAvertissements(neuf.avertissements || []);
      setSale(false);
      setEnregistre(true);
      onEnregistre && onEnregistre(neuf);
      toast(t("studio.enregistre"));
    } catch (e) {
      // 409 : quelqu'un d'autre a écrit. On ne réessaie PAS en écrasant.
      if (/409|conflit|modifi/i.test(e.message)) setConflit(e.message);
      else setErreurApercu(e.message);
    }
  }, [id, majLe, onEnregistre, t, toast]);

  // Ctrl/Cmd+Z, Ctrl/Cmd+Maj+Z, Ctrl/Cmd+S — ce que la main fait sans y
  // penser. Un éditeur où le raccourci universel ne répond pas donne
  // l'impression d'un jouet.
  //
  // Déclaré APRÈS `enregistrer`, avec ses dépendances : la première version
  // n'avait pas de tableau de dépendances et réinstallait l'écouteur à chaque
  // rendu — c'est-à-dire à chaque millimètre parcouru pendant un glisser.
  useEffect(() => {
    const auClavier = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === "z") { e.preventDefault(); if (e.shiftKey) refaire(); else annuler(); }
      else if (k === "y") { e.preventDefault(); refaire(); }
      else if (k === "s") { e.preventDefault(); if (sale) enregistrer(); }
    };
    window.addEventListener("keydown", auClavier);
    return () => window.removeEventListener("keydown", auClavier);
  }, [annuler, refaire, enregistrer, sale]);

  // On ne surprend jamais l'utilisateur avec une perte (EXCELLENCE.md §2).
  useEffect(() => {
    if (!sale) return undefined;
    const avant = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", avant);
    return () => window.removeEventListener("beforeunload", avant);
  }, [sale]);

  const fermer = () => (sale ? setAFermer(true) : onFerme());

  // --- La photo (lot 2.1, 2026-10-28) ----------------------------------------
  //
  // Aucun des 64 modèles du socle ne contient d'emplacement photo. Sans
  // « Ajouter une photo », le dépôt serait du code qu'aucun organisateur ne
  // peut atteindre.
  //
  // L'emplacement est inséré AU FOND de la pile (indice 0), pas au-dessus :
  // posé au-dessus, il masquerait le texte qu'il recouvre, sans bruit. Au
  // fond, il ne cache rien, et le serveur signale tout texte posé dessus
  // (registre B, `_textes_sur_photos`).
  const [depot, setDepot] = useState(false);
  const fichierRef = useRef(null);

  const ajouterPhoto = useCallback(() => {
    const f = doc.format;
    const m = f.marge ?? 6;
    baseRef.current = copie(docRef.current);
    setDoc((d) => {
      const n = copie(d);
      n.faces[face].objets.unshift({
        t: "image", cle: "", x: m, y: m,
        largeur: propre(arrondi(f.largeur - 2 * m)),
        hauteur: propre(arrondi(f.hauteur * 0.35)),
        cadrage: "couvrir", zoom: 1, decalage_x: 50, decalage_y: 50, opacite: 1,
      });
      return n;
    });
    setSelection(0);
    setSale(true);
    setEnregistre(false);
    gesteFini();
  }, [doc.format, face, gesteFini]);

  const deposer = useCallback(async (fichier) => {
    if (!fichier || selection === null) return;
    setDepot(true);
    try {
      // Le serveur renvoie une CLÉ, il ne touche pas au document : la clé
      // entre dans la copie de travail comme n'importe quel geste, et repart
      // au serveur à l'enregistrement, par `valider`.
      const r = await api.carteImage(id, fichier);
      if (baseRef.current === null) baseRef.current = copie(docRef.current);
      changer(selection, { ...docRef.current.faces[face].objets[selection], cle: r.cle });
      gesteFini();
    } catch (e) {
      setErreurApercu(e.message);
    } finally {
      setDepot(false);
      if (fichierRef.current) fichierRef.current.value = "";   // redéposer le même fichier
    }
  }, [id, selection, face, changer, gesteFini]);

  // On ne retire que les PHOTOS : ce sont les seuls éléments que l'éditeur
  // sait ajouter. Supprimer un texte d'une structure est un autre chantier
  // (lot 4), et l'annulation reste là si on se trompe.
  const retirer = useCallback(() => {
    if (selection === null || objets[selection]?.t !== "image") return;
    baseRef.current = copie(docRef.current);
    setDoc((d) => {
      const n = copie(d);
      n.faces[face].objets.splice(selection, 1);
      return n;
    });
    setSelection(null);
    setSale(true);
    setEnregistre(false);
    gesteFini();
  }, [selection, objets, face, gesteFini]);

  // Un réglage de cadrage : la valeur suit le doigt, le rendu attend le
  // relâchement (`gesteFini` sur onChangeCommitted) — sinon un glisser de
  // curseur demanderait un rendu par pixel.
  const regler = (cle, fini) => (e, v) => {
    if (baseRef.current === null) baseRef.current = copie(docRef.current);
    changer(selection, { ...objets[selection], [cle]: v });
    if (fini) gesteFini();
  };

  const vides = Object.values(doc.faces || {})
    .reduce((n, f) => n + f.objets.filter((o) => o.t === "image" && !o.cle).length, 0);

  // --- Le champ numérique ---------------------------------------------------
  //
  // Les poignées vont au dixième de millimètre au clavier, mais taper « 12,5 »
  // reste plus rapide que quinze flèches — et c'est le seul moyen d'atteindre
  // une hauteur de ZÉRO, que les filets des structures utilisent et que les
  // poignées s'interdisent volontairement.
  const champ = (cle) => ({
    size: "small", type: "number", inputProps: { step: 0.1 },
    value: objet ? objet[cle] : "",
    onChange: (e) => {
      const v = Number(e.target.value);
      if (!Number.isFinite(v)) return;
      if (baseRef.current === null) baseRef.current = copie(docRef.current);
      changer(selection, { ...objet, [cle]: propre(arrondi(v)) });
      gesteFini();
    },
    sx: { width: 96 },
  });

  const coupes = ajustements.filter((a) => a.action === "couper");
  const enFaute = zone && zone.face === face
    && objets.some((o) => chevauche(o, zone));

  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}
             flexWrap="wrap" useFlexGap>
        <Typography variant="subtitle1" sx={{ flexGrow: 1 }}>
          {t("studio.editeur.titre")}
        </Typography>

        {faces.length > 1 && (
          <ToggleButtonGroup size="small" exclusive value={face}
                             onChange={(e, v) => v && (setSelection(null), setFace(v))}
                             aria-label={t("studio.face.aria")}>
            {faces.map((f) => (
              <ToggleButton key={f} value={f}>{t(`studio.face.${f}`)}</ToggleButton>
            ))}
          </ToggleButtonGroup>
        )}

        <Tooltip title={t("studio.annuler")}>
          <span>
            <IconButton size="small" onClick={annuler} disabled={!pile.length}
                        aria-label={t("studio.annuler")}>
              <UndoIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title={t("studio.refaire")}>
          <span>
            <IconButton size="small" onClick={refaire} disabled={!refait.length}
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
      {erreurApercu && (
        <Alert severity="warning" sx={{ mb: 2 }} onClose={() => setErreurApercu("")}>
          <AlertTitle>{t("studio.apercu.erreurTitre")}</AlertTitle>
          {erreurApercu}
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
            onGesteFini={gesteFini}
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
                <Stack spacing={1.5}>
                  <input ref={fichierRef} type="file" hidden
                         accept="image/jpeg,image/png,image/webp"
                         onChange={(e) => deposer(e.target.files?.[0])} />
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Button size="small" variant="contained" disabled={depot}
                            startIcon={depot ? <CircularProgress size={14} /> : <AddPhotoAlternateIcon />}
                            onClick={() => fichierRef.current?.click()}>
                      {objet.cle ? t("studio.photo.remplacer") : t("studio.photo.deposer")}
                    </Button>
                    <Button size="small" color="inherit" startIcon={<DeleteOutlineIcon />}
                            onClick={retirer}>
                      {t("studio.photo.retirer")}
                    </Button>
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    {t("studio.photo.formats")}
                  </Typography>
                  <ToggleButtonGroup size="small" exclusive value={objet.cadrage || "couvrir"}
                                     onChange={(e, v) => v && regler("cadrage", true)(e, v)}
                                     aria-label={t("studio.photo.cadrage")}>
                    <ToggleButton value="couvrir">{t("studio.photo.couvrir")}</ToggleButton>
                    <ToggleButton value="contenir">{t("studio.photo.contenir")}</ToggleButton>
                  </ToggleButtonGroup>
                  <Box>
                    <Typography variant="caption" id="reglage-zoom">{t("studio.photo.zoom")}</Typography>
                    <Slider size="small" min={1} max={3} step={0.05} value={objet.zoom ?? 1}
                            aria-labelledby="reglage-zoom"
                            onChange={regler("zoom", false)} onChangeCommitted={regler("zoom", true)} />
                  </Box>
                  {/* Le décalage n'a de sens que si l'image déborde de son
                      cadre — en « couvrir », ou zoomée. En « contenir » sans
                      zoom, il ne bougerait rien : on ne propose pas un réglage
                      sans effet. */}
                  {((objet.cadrage || "couvrir") === "couvrir" || (objet.zoom ?? 1) > 1) && (
                    <>
                      <Box>
                        <Typography variant="caption" id="reglage-x">{t("studio.photo.horizontal")}</Typography>
                        <Slider size="small" min={0} max={100} value={objet.decalage_x ?? 50}
                                aria-labelledby="reglage-x"
                                onChange={regler("decalage_x", false)}
                                onChangeCommitted={regler("decalage_x", true)} />
                      </Box>
                      <Box>
                        <Typography variant="caption" id="reglage-y">{t("studio.photo.vertical")}</Typography>
                        <Slider size="small" min={0} max={100} value={objet.decalage_y ?? 50}
                                aria-labelledby="reglage-y"
                                onChange={regler("decalage_y", false)}
                                onChangeCommitted={regler("decalage_y", true)} />
                      </Box>
                    </>
                  )}
                </Stack>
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

      <Dialog open={!!conflit} onClose={() => setConflit("")}>
        <DialogTitle>{t("studio.conflit.titre")}</DialogTitle>
        <DialogContent>
          <DialogContentText>{conflit}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConflit("")}>{t("studio.conflit.garder")}</Button>
          <Button variant="contained" onClick={() => window.location.reload()}>
            {t("studio.conflit.recharger")}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={aFermer} onClose={() => setAFermer(false)}>
        <DialogTitle>{t("studio.quitter.titre")}</DialogTitle>
        <DialogContent>
          <DialogContentText>{t("studio.quitter.texte")}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAFermer(false)}>{t("studio.quitter.rester")}</Button>
          <Button color="error" onClick={() => { setAFermer(false); onFerme(); }}>
            {t("studio.quitter.partir")}
          </Button>
          <Button variant="contained"
                  onClick={async () => { await enregistrer(); setAFermer(false); onFerme(); }}>
            {t("studio.quitter.enregistrer")}
          </Button>
        </DialogActions>
      </Dialog>

      {enregistre && <Divider sx={{ mt: 2 }} />}
    </Box>
  );
}
