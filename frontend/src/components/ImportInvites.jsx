import { useRef, useState } from "react";
import {
  Button, Dialog, DialogTitle, DialogContent, DialogActions, Alert, Box,
  Typography, Table, TableHead, TableRow, TableCell, TableBody, Chip, Stack,
  CircularProgress, List, ListItem, ListItemText,
} from "@mui/material";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { importerApercu, importerConfirmer } from "../api/client";

// Import d'une liste (Excel / CSV / PDF) en deux temps : aperçu puis confirmation.
export default function ImportInvites({ id, onChange }) {
  const inputRef = useRef(null);
  const [ouvert, setOuvert] = useState(false);
  const [apercu, setApercu] = useState(null);
  const [err, setErr] = useState("");
  const [charge, setCharge] = useState(false);
  const [confirme, setConfirme] = useState(false);

  const choisir = () => inputRef.current?.click();

  const onFichier = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErr(""); setApercu(null); setConfirme(false); setCharge(true); setOuvert(true);
    try {
      setApercu(await importerApercu(id, file));
    } catch (x) { setErr(x.message); }
    finally { setCharge(false); }
  };

  const confirmer = async () => {
    setErr(""); setCharge(true);
    try {
      const r = await importerConfirmer(id, apercu.invites);
      setConfirme(r);
      onChange && onChange();
    } catch (x) { setErr(x.message); }
    finally { setCharge(false); }
  };

  return (
    <>
      <Button variant="outlined" startIcon={<UploadFileIcon />} onClick={choisir}>
        Importer une liste (Excel / CSV / PDF)
      </Button>
      <input ref={inputRef} type="file" accept=".xlsx,.csv,.pdf" hidden onChange={onFichier} />

      <Dialog open={ouvert} onClose={() => setOuvert(false)} fullWidth maxWidth="md">
        <DialogTitle>Aperçu de l'import — confirmation requise</DialogTitle>
        <DialogContent dividers>
          {charge && <Box textAlign="center" py={3}><CircularProgress /></Box>}
          {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}

          {confirme && (
            <Alert severity="success">
              {confirme.ajoutes} invité(s) ajouté(s).
              {confirme.ignores_quota > 0 &&
                ` ${confirme.ignores_quota} ignoré(s) (quota du plan atteint).`}
            </Alert>
          )}

          {apercu && !confirme && (
            <Box>
              <Stack direction="row" spacing={1} mb={2} flexWrap="wrap" gap={1}>
                <Chip color="primary" label={`${apercu.stats.invites_principaux} invités`} />
                <Chip label={`${apercu.stats.total_personnes} personnes`} />
                {apercu.stats.lignes_ignorees > 0 &&
                  <Chip color="warning" label={`${apercu.stats.lignes_ignorees} ligne(s) ignorée(s)`} />}
              </Stack>

              {apercu.avertissements?.length > 0 && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                  <Typography variant="body2" fontWeight={700}>Points à vérifier :</Typography>
                  <List dense sx={{ py: 0 }}>
                    {apercu.avertissements.slice(0, 8).map((a, i) => (
                      <ListItem key={i} sx={{ py: 0 }}>
                        <ListItemText primary={a} primaryTypographyProps={{ variant: "body2" }} />
                      </ListItem>
                    ))}
                  </List>
                </Alert>
              )}

              <Typography variant="body2" color="text.secondary" mb={1}>
                Vérifiez la liste ci-dessous avant de confirmer l'enregistrement.
              </Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Nom</TableCell><TableCell>Prénom</TableCell>
                    <TableCell>Côté</TableCell><TableCell>Téléphone</TableCell>
                    <TableCell>Accompagnants</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {apercu.invites.slice(0, 100).map((inv, i) => (
                    <TableRow key={i}>
                      <TableCell>{inv.nom}</TableCell>
                      <TableCell>{inv.prenom}</TableCell>
                      <TableCell>{inv.cote}</TableCell>
                      <TableCell>{inv.telephone}</TableCell>
                      <TableCell>{(inv.accompagnants || []).length || ""}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {apercu.invites.length > 100 && (
                <Typography variant="caption" color="text.secondary">
                  … et {apercu.invites.length - 100} autres.
                </Typography>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOuvert(false)}>Fermer</Button>
          {apercu && !confirme && (
            <Button variant="contained" onClick={confirmer} disabled={charge || apercu.invites.length === 0}>
              Confirmer l'import ({apercu.invites.length})
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </>
  );
}
