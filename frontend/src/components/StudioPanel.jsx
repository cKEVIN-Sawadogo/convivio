// Le studio, côté organisateur — le CHOIX du modèle (ADR-004 §12, étape 4).
//
// Ce que ce panneau est, et ce qu'il n'est pas
// --------------------------------------------
// Ce n'est pas encore l'éditeur d'objets — pas de glisser-déposer, pas de
// fabric.js. C'est le chemin qui rend le studio atteignable par un humain :
// parcourir les 64 modèles, en choisir un, le voir rendu avec ses propres
// données, changer de format, recommencer.
//
// La distinction n'est pas un aveu, c'est un découpage. Avec 64 modèles au
// socle, la plupart des organisateurs choisissent et s'arrêtent là ;
// l'éditeur sert à celui qui veut déplacer un bloc. Livrer le choix d'abord,
// c'est livrer ce dont le plus grand nombre a besoin en premier — et cesser
// d'avoir une API que seul `curl` sait atteindre.
//
// Le studio peut être ÉTEINT côté serveur (`STUDIO_ACTIF`). Les routes
// répondent alors 503, et ce panneau se tait : il ne s'affiche pas du tout.
// Une fonctionnalité pas encore ouverte ne doit pas ressembler à une panne.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert, Box, Button, Card, CardActionArea, Chip, CircularProgress,
  Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
  Divider, Grid, MenuItem, Stack, TextField, Typography,
} from "@mui/material";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import { api, carteApercu } from "../api/client";
import { useToast } from "./Toast";

export default function StudioPanel({ id, ev, onChange }) {
  const toast = useToast();
  const [ouvert, setOuvert] = useState(null);    // null = on ne sait pas encore
  const [modeles, setModeles] = useState([]);
  const [formats, setFormats] = useState([]);
  const [carte, setCarte] = useState(null);
  const [apercu, setApercu] = useState(null);
  const [ajustements, setAjustements] = useState([]);
  const [charge, setCharge] = useState(false);
  const [err, setErr] = useState("");
  const [aRemplacer, setARemplacer] = useState(null);
  const urlRef = useRef(null);

  // Les URL objet ne se libèrent pas toutes seules : sans ça, changer dix fois
  // de modèle laisse dix images en mémoire jusqu'au rechargement de la page.
  const poserApercu = useCallback((url) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = url;
    setApercu(url);
  }, []);
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const rafraichirApercu = useCallback(async () => {
    try {
      const { url, ajustements: a } = await carteApercu(id, {});
      poserApercu(url);
      setAjustements(a || []);
    } catch (e) {
      setErr(e.message);
    }
  }, [id, poserApercu]);

  useEffect(() => {
    let vivant = true;
    (async () => {
      try {
        const [cat, pal] = await Promise.all([
          api.studioModeles(ev?.type),
          api.studioPalette(),
        ]);
        if (!vivant) return;
        setOuvert(true);
        setModeles(cat.modeles || []);
        setFormats(pal.formats || []);
      } catch {
        // 503 (studio fermé) ou 401 : dans les deux cas, on ne montre rien.
        if (vivant) setOuvert(false);
        return;
      }
      try {
        const etat = await api.carteLire(id);
        if (!vivant) return;
        setCarte(etat);
        await rafraichirApercu();
      } catch {
        if (vivant) setCarte(null);   // 404 : aucune carte, c'est normal
      }
    })();
    return () => { vivant = false; };
  }, [id, ev?.type, rafraichirApercu]);

  const choisir = async (modeleId, remplacer) => {
    setErr(""); setCharge(true);
    try {
      const etat = await api.carteDepuisModele(id, modeleId, remplacer);
      setCarte(etat);
      await rafraichirApercu();
      toast("Modèle appliqué");
      onChange && onChange();
    } catch (e) {
      // 409 = une carte existe déjà. On demande, on n'écrase pas : recomposer
      // efface des heures de placement, et ça ne se défait pas.
      if (/remplacer/i.test(e.message)) setARemplacer(modeleId);
      else setErr(e.message);
    } finally { setCharge(false); }
  };

  const changerFormat = async (valeur) => {
    const f = formats.find((x) => x.id === valeur);
    if (!f) return;
    setErr(""); setCharge(true);
    try {
      const etat = await api.carteFormat(id, f.largeur, f.hauteur);
      setCarte(etat);
      await rafraichirApercu();
      toast(`Format ${f.nom}`);
    } catch (e) {
      // `adapter_format` refuse plutôt que de déformer : une composition
      // paysage ne devient pas portrait en changeant deux nombres.
      setErr(e.message);
    } finally { setCharge(false); }
  };

  const supprimer = async () => {
    setCharge(true);
    try {
      await api.carteSupprimer(id);
      setCarte(null); poserApercu(null); setAjustements([]);
      onChange && onChange();
    } catch (e) { setErr(e.message); }
    finally { setCharge(false); }
  };

  if (ouvert === null) return null;            // on ne sait pas encore
  if (ouvert === false) return null;           // le studio n'a pas repondu

  const coupes = ajustements.filter((a) => a.action === "couper");
  const formatCourant = carte && formats.find(
    (f) => Math.abs(f.largeur - carte.document.format.largeur) < 0.5
        && Math.abs(f.hauteur - carte.document.format.hauteur) < 0.5);

  return (
    <Box sx={{ mb: 3 }}>
      <Stack direction="row" alignItems="center" spacing={1} mb={1}>
        <AutoAwesomeIcon fontSize="small" />
        <Typography variant="subtitle1">Studio de cartes</Typography>
        {carte?.origine && (
          <Chip size="small" label={carte.origine.id} variant="outlined" />
        )}
      </Stack>

      {err && <Alert severity="warning" sx={{ mb: 2 }} onClose={() => setErr("")}>{err}</Alert>}

      {/* LES ÉVÉNEMENTS D'AVANT LE STUDIO.
          Douze existaient en production le jour de la bascule. Leur carte est
          rendue par l'ancien moteur, avec le thème et les couleurs qu'ils
          avaient réglés — et ce réglage a disparu de l'écran. Le leur dire est
          la moindre des choses : sans ce message, ils constatent qu'un panneau
          a disparu et ne savent pas si leurs invitations tiennent encore. */}
      {!carte && (
        <Alert severity="info" sx={{ mb: 2 }}>
          <strong>Vos invitations actuelles restent valides.</strong> Elles sont
          rendues avec le thème et les couleurs que vous aviez choisis, et vous
          pouvez continuer à les générer et à les envoyer.
          <br />
          Le réglage par thèmes est remplacé par le studio : choisissez un
          modèle ci-contre pour composer une carte que votre imprimeur acceptera
          sans en redemander une autre. Tant que vous ne le faites pas, rien ne
          change pour vous.
        </Alert>
      )}

      {/* Les COUPES d'abord : c'est la seule chose qui perde de l'information,
          et elle ne se voit pas sur l'image sans qu'on la cherche. */}
      {coupes.length > 0 && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {coupes.length} texte(s) coupé(s) sur cet aperçu : un nom y perd sa
          fin. Essayez un autre modèle ou un format plus grand.
        </Alert>
      )}
      {carte?.avertissements?.length > 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {carte.avertissements[0].message}
        </Alert>
      )}

      <Grid container spacing={2}>
        <Grid item xs={12} md={5}>
          {apercu
            ? <Box component="img" src={apercu} alt="Aperçu de la carte"
                   sx={{ width: "100%", borderRadius: 1, boxShadow: 2 }} />
            : <Box sx={{ p: 4, textAlign: "center", border: "1px dashed",
                         borderColor: "divider", borderRadius: 1 }}>
                <Typography variant="body2" color="text.secondary">
                  Choisissez un modèle pour voir votre carte.
                </Typography>
              </Box>}

          {carte && (
            <Stack direction="row" spacing={1} mt={1} flexWrap="wrap" useFlexGap>
              <TextField select size="small" label="Format" sx={{ minWidth: 150 }}
                         value={formatCourant?.id || ""}
                         onChange={(e) => changerFormat(e.target.value)}>
                {formats.map((f) => (
                  <MenuItem key={f.id} value={f.id}>
                    {f.nom} — {f.largeur} × {f.hauteur} mm
                  </MenuItem>
                ))}
              </TextField>
              <Button size="small" color="inherit" onClick={supprimer}>
                Retirer la carte
              </Button>
            </Stack>
          )}
        </Grid>

        <Grid item xs={12} md={7}>
          <Typography variant="body2" color="text.secondary" mb={1}>
            {modeles.length} modèles — ceux qui conviennent à votre type
            d'événement d'abord.
          </Typography>
          <Box sx={{ maxHeight: 420, overflowY: "auto", pr: 1 }}>
            <Grid container spacing={1}>
              {modeles.map((m) => {
                const actif = carte?.origine?.id === m.id;
                return (
                  <Grid item xs={6} sm={4} key={m.id}>
                    <Card variant="outlined"
                          sx={{ borderColor: actif ? "primary.main" : undefined,
                                borderWidth: actif ? 2 : 1 }}>
                      <CardActionArea disabled={charge}
                                      onClick={() => choisir(m.id, false)}
                                      sx={{ p: 1.2 }}>
                        <Typography variant="body2" noWrap>{m.nom}</Typography>
                        <Stack direction="row" spacing={0.5} mt={0.5}>
                          {m.convient && <Chip size="small" label="conseillé" color="primary" />}
                          {m.palier > 0 && <Chip size="small" label="Signature" variant="outlined" />}
                        </Stack>
                      </CardActionArea>
                    </Card>
                  </Grid>
                );
              })}
            </Grid>
          </Box>
        </Grid>
      </Grid>

      {charge && (
        <Stack direction="row" spacing={1} alignItems="center" mt={1}>
          <CircularProgress size={16} />
          <Typography variant="caption" color="text.secondary">
            Rendu en cours…
          </Typography>
        </Stack>
      )}

      <Dialog open={!!aRemplacer} onClose={() => setARemplacer(null)}>
        <DialogTitle>Remplacer votre carte ?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Partir d'un autre modèle efface la carte en cours. Cette action ne
            se défait pas.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setARemplacer(null)}>Annuler</Button>
          <Button color="error" onClick={() => {
            const m = aRemplacer; setARemplacer(null); choisir(m, true);
          }}>Remplacer</Button>
        </DialogActions>
      </Dialog>

      <Divider sx={{ mt: 3 }} />
    </Box>
  );
}
