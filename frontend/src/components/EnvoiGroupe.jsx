import { useMemo, useState } from "react";
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Box, Typography, Button,
  Stack, List, ListItem, ListItemText, Chip, LinearProgress, IconButton, Divider, Tooltip,
} from "@mui/material";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import { useToast } from "./Toast";

const cleEnvoi = (id) => `envoi_${id}`;
const lire = (id) => { try { return new Set(JSON.parse(localStorage.getItem(cleEnvoi(id))) || []); } catch { return new Set(); } };
const ecrire = (id, set) => localStorage.setItem(cleEnvoi(id), JSON.stringify([...set]));

export default function EnvoiGroupe({ id, ev, invites, ouvert, onClose }) {
  const toast = useToast();
  const [envoyes, setEnvoyes] = useState(() => lire(id));

  const titre = ev?.titre || [ev?.nom_marie, ev?.nom_mariee].filter(Boolean).join(" & ") || "notre événement";
  const lienDe = (inv) => `${window.location.origin}/e/${id}/${inv.code}`;
  const messageDe = (inv) =>
    `Bonjour ${inv.prenom || inv.nom}, vous êtes convié à ${titre}. ` +
    `Ouvrez votre invitation et confirmez votre présence ici : ${lienDe(inv)}`;
  const waDe = (inv) => {
    const tel = (inv.telephone || "").replace(/[^0-9]/g, "");
    const t = encodeURIComponent(messageDe(inv));
    return tel ? `https://wa.me/${tel}?text=${t}` : `https://wa.me/?text=${t}`;
  };

  const marquer = (code) => {
    setEnvoyes((prev) => { const s = new Set(prev); s.add(code); ecrire(id, s); return s; });
  };
  const reinitialiser = () => { setEnvoyes(new Set()); ecrire(id, new Set()); };

  // Trie : les non-envoyés d'abord.
  const liste = useMemo(() =>
    [...invites].sort((a, b) => (envoyes.has(a.code) ? 1 : 0) - (envoyes.has(b.code) ? 1 : 0)),
    [invites, envoyes]);
  const faits = invites.filter((i) => envoyes.has(i.code)).length;
  const pct = invites.length ? Math.round((faits / invites.length) * 100) : 0;

  const copierLiens = async () => {
    const txt = invites.map((i) =>
      `${[i.prenom, i.nom].filter(Boolean).join(" ")} : ${lienDe(i)}`).join("\n");
    try { await navigator.clipboard.writeText(txt); toast("Tous les liens copiés"); } catch { /* */ }
  };

  const exporterCsv = () => {
    const esc = (s) => `"${String(s || "").replace(/"/g, '""')}"`;
    const lignes = [["Nom", "Prénom", "Téléphone", "Lien"].map(esc).join(",")];
    invites.forEach((i) => lignes.push([i.nom, i.prenom, i.telephone, lienDe(i)].map(esc).join(",")));
    const blob = new Blob(["﻿" + lignes.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `invitations_${id}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={ouvert} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Envoyer les invitations</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" mb={1}>
          Envoyez à chacun via WhatsApp (le suivi mémorise qui a reçu), ou utilisez la copie
          groupée / l'export pour une diffusion en masse (WhatsApp Business, publipostage).
        </Typography>

        <Stack direction="row" spacing={1} mb={1} flexWrap="wrap" useFlexGap>
          <Button size="small" startIcon={<ContentCopyIcon />} onClick={copierLiens}>Copier tous les liens</Button>
          <Button size="small" startIcon={<DownloadIcon />} onClick={exporterCsv}>Exporter (CSV)</Button>
          {faits > 0 && (
            <Tooltip title="Réinitialiser le suivi d'envoi">
              <IconButton size="small" onClick={reinitialiser}><RestartAltIcon fontSize="small" /></IconButton>
            </Tooltip>
          )}
        </Stack>

        <Typography variant="caption" color="text.secondary">Envoyés : {faits} / {invites.length}</Typography>
        <LinearProgress variant="determinate" value={pct} sx={{ height: 8, borderRadius: 4, mb: 1 }} />

        <Divider />
        <List dense sx={{ maxHeight: 360, overflow: "auto" }}>
          {liste.map((inv) => {
            const fait = envoyes.has(inv.code);
            return (
              <ListItem key={inv.id} secondaryAction={
                <Button size="small" variant={fait ? "text" : "contained"} color="success"
                  startIcon={<WhatsAppIcon />}
                  component="a" href={waDe(inv)} target="_blank" rel="noopener"
                  onClick={() => marquer(inv.code)}>
                  {fait ? "Renvoyer" : "Envoyer"}
                </Button>
              }>
                <ListItemText
                  primary={
                    <Stack direction="row" spacing={1} alignItems="center">
                      {fait && <CheckCircleIcon fontSize="small" color="success" />}
                      <span>{[inv.prenom, inv.nom].filter(Boolean).join(" ")}</span>
                    </Stack>
                  }
                  secondary={inv.telephone || "sans téléphone — partagez le lien manuellement"}
                />
              </ListItem>
            );
          })}
        </List>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Fermer</Button>
      </DialogActions>
    </Dialog>
  );
}
