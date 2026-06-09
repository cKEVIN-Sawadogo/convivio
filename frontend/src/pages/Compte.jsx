import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box, Paper, Typography, Button, Stack, Divider, TextField, Alert, Chip,
  Dialog, DialogTitle, DialogContent, DialogActions,
} from "@mui/material";
import DownloadIcon from "@mui/icons-material/Download";
import DeleteForeverIcon from "@mui/icons-material/DeleteForever";
import WorkspacePremiumIcon from "@mui/icons-material/WorkspacePremium";
import { useAuth } from "../auth/AuthContext";
import {
  exporterMesDonnees, supprimerMonCompte, changerEmail,
  voirCompte, souscrireAbonnement,
} from "../api/client";
import { useToast } from "../components/Toast";
import PageHeader from "../components/PageHeader";

export default function Compte() {
  const { compte, deconnexion, majCompte } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [mdp, setMdp] = useState("");
  const [saisie, setSaisie] = useState("");
  const [err, setErr] = useState("");
  const [charge, setCharge] = useState(false);
  // Changement d'adresse e-mail
  const [nouvelEmail, setNouvelEmail] = useState("");
  const [mdpEmail, setMdpEmail] = useState("");
  const [chargeEmail, setChargeEmail] = useState(false);

  const [abonne, setAbonne] = useState(!!compte?.abonnement_actif);
  const [abCharge, setAbCharge] = useState("");

  useEffect(() => {
    // Rafraîchit le statut d'abonnement (notamment au retour de Stripe).
    voirCompte().then((c) => setAbonne(!!c.abonnement_actif)).catch(() => {});
  }, []);

  const souscrire = async (periode) => {
    setAbCharge(periode);
    try {
      const r = await souscrireAbonnement(periode);
      if (r.url_paiement) window.location.href = r.url_paiement;
    } catch (e) { toast(e.message, "error"); setAbCharge(""); }
  };

  const changer = async () => {
    setChargeEmail(true);
    try {
      const c = await changerEmail(nouvelEmail.trim(), mdpEmail);
      majCompte(c);
      setNouvelEmail(""); setMdpEmail("");
      toast("Adresse e-mail mise à jour");
    } catch (e) { toast(e.message, "error"); } finally { setChargeEmail(false); }
  };

  const exporter = async () => {
    try { await exporterMesDonnees(); toast("Export téléchargé"); }
    catch (e) { toast(e.message, "error"); }
  };

  const supprimer = async () => {
    setErr(""); setCharge(true);
    try {
      await supprimerMonCompte(mdp);
      deconnexion();
      nav("/connexion");
    } catch (e) { setErr(e.message); setCharge(false); }
  };

  return (
    <Box>
      <PageHeader title="Mon compte" subtitle="Confidentialité et gestion de vos données." />

      <Paper variant="outlined" sx={{ p: 3, mb: 2, maxWidth: 680 }}>
        <Typography variant="subtitle1" fontWeight={700} gutterBottom>Adresse e-mail</Typography>
        <Typography variant="body2" color="text.secondary" mb={2}>
          Adresse actuelle : <b>{compte?.email}</b>. C'est là que vous recevez les reçus et notifications.
        </Typography>
        <Stack spacing={2} sx={{ maxWidth: 420 }}>
          <TextField size="small" type="email" label="Nouvelle adresse e-mail"
            value={nouvelEmail} onChange={(e) => setNouvelEmail(e.target.value)} />
          <TextField size="small" type="password" label="Votre mot de passe"
            value={mdpEmail} onChange={(e) => setMdpEmail(e.target.value)} />
          <Box>
            <Button variant="contained" onClick={changer}
              disabled={chargeEmail || !nouvelEmail.trim() || !mdpEmail}>
              {chargeEmail ? "Mise à jour…" : "Changer l'adresse"}
            </Button>
          </Box>
        </Stack>
      </Paper>

      <Paper variant="outlined" sx={{ p: 3, mb: 2, maxWidth: 680,
        borderColor: abonne ? "success.light" : "secondary.light" }}>
        <Stack direction="row" alignItems="center" spacing={1} mb={1}>
          <WorkspacePremiumIcon color={abonne ? "success" : "secondary"} />
          <Typography variant="subtitle1" fontWeight={700}>Abonnement Agence</Typography>
          {abonne && <Chip size="small" color="success" label="Actif" />}
        </Stack>
        {abonne ? (
          <Typography variant="body2" color="text.secondary">
            Votre abonnement est actif : <b>événements illimités</b> et invités illimités sur tous
            vos événements, sans paiement à l'unité. Merci !
          </Typography>
        ) : (
          <>
            <Typography variant="body2" color="text.secondary" mb={2}>
              Vous organisez beaucoup d'événements (wedding planner, salle, agence) ? L'abonnement
              Agence débloque les <b>événements et invités illimités</b> — au lieu de payer à chaque fois.
            </Typography>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
              <Button variant="contained" disabled={!!abCharge}
                onClick={() => souscrire("mois")}>
                {abCharge === "mois" ? "Redirection…" : "39 $/mois"}
              </Button>
              <Button variant="outlined" disabled={!!abCharge}
                onClick={() => souscrire("an")}>
                {abCharge === "an" ? "Redirection…" : "390 $/an (2 mois offerts)"}
              </Button>
            </Stack>
          </>
        )}
      </Paper>

      <Paper variant="outlined" sx={{ p: 3, mb: 2, maxWidth: 680 }}>
        <Typography variant="subtitle1" fontWeight={700} gutterBottom>Mes données</Typography>
        <Typography variant="body2" color="text.secondary" mb={2}>
          Téléchargez l'ensemble de vos données (compte, événements, invités, paiements)
          au format JSON — droit à la portabilité.
        </Typography>
        <Button variant="outlined" startIcon={<DownloadIcon />} onClick={exporter}>
          Exporter mes données
        </Button>
      </Paper>

      <Paper variant="outlined" sx={{ p: 3, maxWidth: 680, borderColor: "error.light" }}>
        <Typography variant="subtitle1" fontWeight={700} color="error" gutterBottom>
          Zone sensible
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={2}>
          La suppression de votre compte efface définitivement tous vos événements,
          invités, invitations, photos et paiements. Cette action est irréversible.
        </Typography>
        <Button variant="outlined" color="error" startIcon={<DeleteForeverIcon />}
          onClick={() => { setConfirm(true); setErr(""); setMdp(""); setSaisie(""); }}>
          Supprimer mon compte
        </Button>
      </Paper>

      <Dialog open={confirm} onClose={() => !charge && setConfirm(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Supprimer définitivement votre compte ?</DialogTitle>
        <DialogContent>
          {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
          <Typography variant="body2" color="text.secondary" mb={2}>
            Saisissez votre mot de passe et tapez <b>SUPPRIMER</b> pour confirmer.
          </Typography>
          <Stack spacing={2}>
            <TextField type="password" label="Mot de passe" value={mdp}
              onChange={(e) => setMdp(e.target.value)} fullWidth />
            <TextField label="Tapez SUPPRIMER" value={saisie}
              onChange={(e) => setSaisie(e.target.value)} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)} disabled={charge}>Annuler</Button>
          <Button color="error" variant="contained" onClick={supprimer}
            disabled={charge || !mdp || saisie !== "SUPPRIMER"}>
            {charge ? "Suppression…" : "Supprimer définitivement"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
