// Le studio, côté organisateur — le CHOIX du modèle, puis sa DISPOSITION.
//
// Ce panneau fait deux choses, dans cet ordre : parcourir les 64 modèles du
// socle et en choisir un (ADR-004 §12, étape 4.b), puis ouvrir l'éditeur pour
// déplacer un bloc (étape 4.c, `studio/EditeurCarte`). L'ordre n'est pas
// cosmétique : avec 64 modèles, la plupart des organisateurs choisissent et
// s'arrêtent là. L'éditeur sert à celui qui veut retoucher, et il ne doit pas
// se mettre en travers de celui qui ne veut pas.
//
// LES CHAÎNES SONT TRADUITES DEPUIS LE 2026-09-09, ET NE L'ÉTAIENT PAS.
// Tout ce panneau était en français codé en dur — « Studio de cartes »,
// « Format », « Retirer la carte », le bandeau des douze événements — alors
// que le produit en promet six et qu'EXCELLENCE.md §2 l'interdit noir sur
// blanc. Un organisateur arabophone voyait son application basculer en
// français au moment précis de composer sa carte. Le test de parité ne
// pouvait rien y voir : il vérifie que les clés existent partout, pas qu'on
// s'en serve.
//
// Le studio ne s'éteint plus (`STUDIO_ACTIF` retiré, §12.4) mais les routes
// peuvent répondre 401 ou 503 ; dans ce cas ce panneau se tait entièrement.
// Une fonctionnalité indisponible ne doit pas ressembler à une panne.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert, Box, Button, Card, CardActionArea, Chip, CircularProgress,
  Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
  Divider, Grid, MenuItem, Stack, TextField, Typography,
} from "@mui/material";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import OpenInFullIcon from "@mui/icons-material/OpenInFull";
import { Link as RouterLink } from "react-router-dom";
import { api, carteApercu } from "../api/client";
import { useT } from "../i18n";
import { useToast } from "./Toast";
import EditeurCarte from "../studio/EditeurCarte";

export default function StudioPanel({ id, ev, onChange }) {
  const { t } = useT();
  const toast = useToast();
  const [edition, setEdition] = useState(false);
  const [ouvert, setOuvert] = useState(null);    // null = on ne sait pas encore
  const [modeles, setModeles] = useState([]);
  const [formats, setFormats] = useState([]);
  const [palette, setPalette] = useState(null);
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
        setPalette(pal);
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
      toast(t("studio.applique"));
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
      toast(`${t("studio.format")} · ${f.nom}`);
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
        <Typography variant="subtitle1">{t("studio.titre")}</Typography>
        {carte?.origine && (
          <Chip size="small" label={carte.origine.id} variant="outlined" />
        )}
      </Stack>

      {err && <Alert severity="warning" sx={{ mb: 2 }} onClose={() => setErr("")}>{err}</Alert>}

      {/* L'ÉDITEUR PREND TOUTE LA PLACE, ET REMPLACE LE CATALOGUE.
          Pas de panneau latéral, pas de deux colonnes : on retouche une carte
          ou on en choisit une autre, jamais les deux dans le même geste. Un
          catalogue visible pendant qu'on déplace un bloc est une invitation à
          tout perdre d'un clic distrait — et « partir d'un autre modèle » ne
          se défait pas. */}
      {edition && carte ? (
        <EditeurCarte
          id={id}
          palette={palette}
          etat={carte}
          onFerme={() => { setEdition(false); rafraichirApercu(); }}
          onEnregistre={(neuf) => { setCarte(neuf); onChange && onChange(); }}
        />
      ) : (
      <>

      {/* LES ÉVÉNEMENTS D'AVANT LE STUDIO.
          Douze existaient en production le jour de la bascule. Leur carte est
          rendue par l'ancien moteur, avec le thème et les couleurs qu'ils
          avaient réglés — et ce réglage a disparu de l'écran. Le leur dire est
          la moindre des choses : sans ce message, ils constatent qu'un panneau
          a disparu et ne savent pas si leurs invitations tiennent encore. */}
      {!carte && (
        <Alert severity="info" sx={{ mb: 2 }}>
          <strong>{t("studio.ancien.titre")}</strong>{" "}
          {t("studio.ancien.texte")}
        </Alert>
      )}

      {/* Les COUPES d'abord : c'est la seule chose qui perde de l'information,
          et elle ne se voit pas sur l'image sans qu'on la cherche. */}
      {coupes.length > 0 && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {t("studio.coupesPanneau", { n: coupes.length })}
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
            ? <Box component="img" src={apercu} alt={t("studio.titre")}
                   sx={{ width: "100%", borderRadius: 1, boxShadow: 2 }} />
            : <Box sx={{ p: 4, textAlign: "center", border: "1px dashed",
                         borderColor: "divider", borderRadius: 1 }}>
                <Typography variant="body2" color="text.secondary">
                  {t("studio.choisir")}
                </Typography>
              </Box>}

          {carte && (
            <Stack direction="row" spacing={1} mt={1} flexWrap="wrap" useFlexGap>
              <TextField select size="small" label={t("studio.format")} sx={{ minWidth: 150 }}
                         value={formatCourant?.id || ""}
                         onChange={(e) => changerFormat(e.target.value)}>
                {formats.map((f) => (
                  <MenuItem key={f.id} value={f.id}>
                    {f.nom} — {f.largeur} × {f.hauteur} mm
                  </MenuItem>
                ))}
              </TextField>
              <Button size="small" variant="outlined" onClick={() => setEdition(true)}>
                {t("studio.modifier")}
              </Button>
              {/* Le studio plein écran (ADR-005) cohabite avec l'éditeur en
                  panneau jusqu'à la fin de P1 : on l'ouvre, on ne l'impose pas. */}
              <Button size="small" variant="outlined" component={RouterLink}
                      to={`/evenements/${id}/studio`} startIcon={<OpenInFullIcon />}>
                {t("studio.page.ouvrir")}
              </Button>
              <Button size="small" color="inherit" onClick={supprimer}>
                {t("studio.retirer")}
              </Button>
            </Stack>
          )}
        </Grid>

        <Grid item xs={12} md={7}>
          <Typography variant="body2" color="text.secondary" mb={1}>
            {t("studio.nbModeles", { n: modeles.length })}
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
                          {m.convient && <Chip size="small" label={t("studio.conseille")} color="primary" />}
                          {m.palier > 0 && <Chip size="small" label={t("studio.signature")} variant="outlined" />}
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
            {t("studio.rendu")}
          </Typography>
        </Stack>
      )}

      <Dialog open={!!aRemplacer} onClose={() => setARemplacer(null)}>
        <DialogTitle>{t("studio.remplacer.titre")}</DialogTitle>
        <DialogContent>
          <DialogContentText>{t("studio.remplacer.texte")}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setARemplacer(null)}>{t("studio.annulerAction")}</Button>
          <Button color="error" onClick={() => {
            const m = aRemplacer; setARemplacer(null); choisir(m, true);
          }}>{t("studio.remplacer")}</Button>
        </DialogActions>
      </Dialog>
      </>
      )}

      <Divider sx={{ mt: 3 }} />
    </Box>
  );
}
