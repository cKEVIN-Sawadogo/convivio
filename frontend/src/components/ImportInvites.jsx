import { useRef, useState } from "react";
import {
  Button, Dialog, DialogTitle, DialogContent, DialogActions, Alert, Box,
  Typography, Table, TableHead, TableRow, TableCell, TableBody, Chip, Stack,
  CircularProgress, List, ListItem, ListItemText,
} from "@mui/material";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { importerApercu, importerConfirmer } from "../api/client";
import { useT } from "../i18n";
import { track } from "../analytics";

// Import d'une liste (Excel / CSV / PDF) en deux temps : aperçu puis confirmation.
export default function ImportInvites({ id, onChange }) {
  const { t } = useT();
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
      track("invites_importes", { n: r.ajoutes }); // N2 : étape 2 du funnel
      setConfirme(r);
      onChange && onChange();
    } catch (x) { setErr(x.message); }
    finally { setCharge(false); }
  };

  return (
    <>
      <Button variant="outlined" startIcon={<UploadFileIcon />} onClick={choisir}>
        {t("imp.button")}
      </Button>
      <input ref={inputRef} type="file" accept=".xlsx,.csv,.pdf" hidden onChange={onFichier} />

      <Dialog open={ouvert} onClose={() => setOuvert(false)} fullWidth maxWidth="md">
        <DialogTitle>{t("imp.title")}</DialogTitle>
        <DialogContent dividers>
          {charge && <Box textAlign="center" py={3}><CircularProgress /></Box>}
          {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}

          {confirme && (
            <Alert severity="success">
              {t("imp.added", { n: confirme.ajoutes })}
              {confirme.ignores_quota > 0 && t("imp.ignoredQuota", { n: confirme.ignores_quota })}
            </Alert>
          )}

          {apercu && !confirme && (
            <Box>
              <Stack direction="row" spacing={1} mb={2} flexWrap="wrap" gap={1}>
                <Chip color="primary" label={t("imp.guestsChip", { n: apercu.stats.invites_principaux })} />
                <Chip label={t("imp.peopleChip", { n: apercu.stats.total_personnes })} />
                {apercu.stats.lignes_ignorees > 0 &&
                  <Chip color="warning" label={t("imp.ignoredLines", { n: apercu.stats.lignes_ignorees })} />}
              </Stack>

              {apercu.avertissements?.length > 0 && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                  <Typography variant="body2" fontWeight={700}>{t("imp.toCheck")}</Typography>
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
                {t("imp.reviewPrompt")}
              </Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>{t("ed.colName")}</TableCell><TableCell>{t("ed.colFirst")}</TableCell>
                    <TableCell>{t("ed.colSide")}</TableCell><TableCell>{t("ed.phone")}</TableCell>
                    <TableCell>{t("imp.companions")}</TableCell>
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
                  {t("imp.andMore", { n: apercu.invites.length - 100 })}
                </Typography>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOuvert(false)}>{t("ed.close")}</Button>
          {apercu && !confirme && (
            <Button variant="contained" onClick={confirmer} disabled={charge || apercu.invites.length === 0}>
              {t("imp.confirm", { n: apercu.invites.length })}
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </>
  );
}
