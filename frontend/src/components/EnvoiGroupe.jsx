import { useMemo, useState } from "react";
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Box, Typography, Button,
  Stack, List, ListItem, ListItemText, LinearProgress, Divider,
} from "@mui/material";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { useToast } from "./Toast";
import { useT } from "../i18n";
import { track } from "../analytics";
import { noterEnvoi } from "../api/client";

// LE SUIVI DES ENVOIS VIT SUR LE SERVEUR (ADR-006, lot 6·b).
//
// Il vivait dans le localStorage de CE navigateur : l'organisateur qui
// envoyait la moitié des cartes depuis son ordinateur et l'autre depuis son
// téléphone voyait deux listes fausses, et la page « Invités » ne pouvait pas
// dire par où une carte était partie. Désormais chaque clic sur « Envoyer »
// note le canal sur l'invité (`envoyee_par`) ; l'ensemble local ne sert qu'à
// cocher tout de suite, avant que la liste ne soit rechargée.
export default function EnvoiGroupe({ id, ev, invites, ouvert, onClose, onChange }) {
  const { t } = useT();
  const toast = useToast();
  const [locaux, setLocaux] = useState(() => new Set());
  const envoyes = useMemo(() => new Set([
    ...invites.filter((i) => i.envoyee_par).map((i) => i.code), ...locaux]), [invites, locaux]);

  const titre = ev?.titre || [ev?.nom_marie, ev?.nom_mariee].filter(Boolean).join(" & ") || t("eg.ourEvent");
  const lienDe = (inv) => `${window.location.origin}/e/${id}/${inv.code}`;
  const messageDe = (inv) =>
    t("eg.message", { name: inv.prenom || inv.nom, titre, lien: lienDe(inv) });
  const waDe = (inv) => {
    const tel = (inv.telephone || "").replace(/[^0-9]/g, "");
    const msg = encodeURIComponent(messageDe(inv));
    return tel ? `https://wa.me/${tel}?text=${msg}` : `https://wa.me/?text=${msg}`;
  };

  const marquer = (inv) => {
    if (envoyes.size === 0) track("premier_envoi_invitation"); // N2 : fin du funnel d'activation
    setLocaux((prev) => new Set(prev).add(inv.code));
    noterEnvoi(id, inv.id, "whatsapp");
  };
  const fermer = () => { onClose(); if (locaux.size) onChange?.(); };

  // Trie : les non-envoyés d'abord.
  const liste = useMemo(() =>
    [...invites].sort((a, b) => (envoyes.has(a.code) ? 1 : 0) - (envoyes.has(b.code) ? 1 : 0)),
    [invites, envoyes]);
  const faits = invites.filter((i) => envoyes.has(i.code)).length;
  const pct = invites.length ? Math.round((faits / invites.length) * 100) : 0;

  const copierLiens = async () => {
    const txt = invites.map((i) =>
      `${[i.prenom, i.nom].filter(Boolean).join(" ")} : ${lienDe(i)}`).join("\n");
    try { await navigator.clipboard.writeText(txt); toast(t("eg.allLinksCopied")); } catch { /* */ }
  };

  const exporterCsv = () => {
    const esc = (s) => `"${String(s || "").replace(/"/g, '""')}"`;
    const lignes = [[t("ed.colName"), t("ed.colFirst"), t("ed.phone"), t("eg.link")].map(esc).join(",")];
    invites.forEach((i) => lignes.push([i.nom, i.prenom, i.telephone, lienDe(i)].map(esc).join(",")));
    const blob = new Blob(["﻿" + lignes.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `invitations_${id}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={ouvert} onClose={fermer} maxWidth="sm" fullWidth>
      <DialogTitle>{t("eg.title")}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" mb={1}>
          {t("eg.desc")}
        </Typography>

        <Stack direction="row" spacing={1} mb={1} flexWrap="wrap" useFlexGap>
          <Button size="small" startIcon={<ContentCopyIcon />} onClick={copierLiens}>{t("eg.copyAll")}</Button>
          <Button size="small" startIcon={<DownloadIcon />} onClick={exporterCsv}>{t("eg.exportCsv")}</Button>
        </Stack>

        <Typography variant="caption" color="text.secondary">{t("eg.sentCount", { n: faits, total: invites.length })}</Typography>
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
                  onClick={() => marquer(inv)}>
                  {fait ? t("eg.resend") : t("eg.send")}
                </Button>
              }>
                <ListItemText
                  primary={
                    <Stack direction="row" spacing={1} alignItems="center">
                      {fait && <CheckCircleIcon fontSize="small" color="success" />}
                      <span>{[inv.prenom, inv.nom].filter(Boolean).join(" ")}</span>
                    </Stack>
                  }
                  secondary={inv.telephone || t("eg.noPhone")}
                />
              </ListItem>
            );
          })}
        </List>
      </DialogContent>
      <DialogActions>
        <Button onClick={fermer}>{t("ed.close")}</Button>
      </DialogActions>
    </Dialog>
  );
}
