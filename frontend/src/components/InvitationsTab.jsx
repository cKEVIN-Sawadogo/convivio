import { useEffect, useState } from "react";
import {
  Box, Button, Alert, Stack, Grid, Card, CardContent, Typography,
  CircularProgress, Link, Chip, ToggleButton, ToggleButtonGroup,
} from "@mui/material";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import DownloadIcon from "@mui/icons-material/Download";
import VisibilityIcon from "@mui/icons-material/Visibility";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { api, fetchImageObjectURL } from "../api/client";
import SendIcon from "@mui/icons-material/Send";
import DesignPanel from "./DesignPanel";
import GabaritPerso from "./GabaritPerso";
import FlipCard from "./FlipCard";
import EnvoiGroupe from "./EnvoiGroupe";
import { useToast } from "./Toast";

// Vignette d'aperçu : charge l'image protégée via le jeton.
function Apercu({ eventId, code }) {
  const [url, setUrl] = useState(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let actif = true;
    let objUrl;
    fetchImageObjectURL(`/api/evenements/${eventId}/invites/${code}/apercu`)
      .then((u) => { if (actif) { objUrl = u; setUrl(u); } })
      .catch(() => actif && setErr(true));
    return () => { actif = false; if (objUrl) URL.revokeObjectURL(objUrl); };
  }, [eventId, code]);

  if (err) return <Typography variant="caption" color="text.secondary">Non générée</Typography>;
  if (!url) return <CircularProgress size={22} />;
  return (
    <Box component="img" src={url} alt={`Invitation ${code}`}
      sx={{ width: "100%", borderRadius: 1, border: "1px solid #eee" }} />
  );
}

export default function InvitationsTab({ id, ev, invites, onChange, onNext }) {
  const toast = useToast();
  const ouvrirApercu = async (code) => {
    try {
      const u = await fetchImageObjectURL(`/api/evenements/${id}/invites/${code}/apercu`);
      window.open(u, "_blank");
    } catch { toast("Générez d'abord les invitations.", "error"); }
  };
  const telecharger = async (inv) => {
    try {
      const u = await fetchImageObjectURL(`/api/evenements/${id}/invites/${inv.code}/apercu`);
      const a = document.createElement("a");
      a.href = u; a.download = `invitation_${(inv.nom || inv.code)}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
    } catch { toast("Générez d'abord les invitations.", "error"); }
  };
  const copierRsvp = async (inv) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/e/${id}/${inv.code}`);
      toast("Lien invité copié");
    } catch { /* ignore */ }
  };
  const [charge, setCharge] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [version, setVersion] = useState(0); // force le rechargement des vignettes
  const [envoiOuvert, setEnvoiOuvert] = useState(false);
  const [mode, setMode] = useState(ev?.gabarit?.actif ? "perso" : "auto");

  const changerMode = async (_, m) => {
    if (!m) return;
    setMode(m);
    // Repasser en mode Convivio désactive le gabarit perso côté serveur.
    if (m === "auto" && ev?.gabarit?.actif) {
      try {
        await api.modifierEvenement(id, { gabarit_config: { ...(ev.gabarit || {}), actif: false } });
        onChange && onChange();
      } catch { /* ignore */ }
    }
  };

  const generer = async () => {
    setErr(""); setMsg(""); setCharge(true);
    try {
      // Génération par lots : chaque requête traite ~12 invités (courte → pas de
      // timeout/504). On boucle jusqu'à `fini` en affichant la progression.
      let offset = 0, fait = 0, total = 0, securite = 0;
      while (securite < 1000) {
        securite += 1;
        const r = await api.genererInvitations(id, offset, 12);
        total = r.total || total;
        const n = r.genere || 0;
        fait += n;
        // Avance de façon sûre (compat si le backend ne renvoie pas d'offset).
        offset = typeof r.offset === "number" ? r.offset : offset + n;
        setMsg(total ? `Génération en cours… ${Math.min(fait, total)} / ${total}` : "Génération…");
        // Arrêt : terminé, plus rien à générer, ou tout l'effectif est couvert.
        if (r.fini || n === 0 || (total && offset >= total)) break;
      }
      setMsg(`${fait} invitation(s) générée(s).`);
      setVersion((v) => v + 1);
      toast(`${fait} invitation(s) générée(s)`);
      onChange && onChange();
    } catch (e) { setErr(e.message); }
    finally { setCharge(false); }
  };

  const lienWhatsApp = (inv) => {
    const titre = ev.titre || [ev.nom_marie, ev.nom_mariee].filter(Boolean).join(" & ") || "notre événement";
    const lien = `${window.location.origin}/e/${id}/${inv.code}`;
    const texte = encodeURIComponent(
      `Bonjour ${inv.prenom || inv.nom}, vous êtes convié à ${titre}. ` +
      `Ouvrez votre invitation, confirmez votre présence et retrouvez votre QR ici : ${lien}`);
    const tel = (inv.telephone || "").replace(/[^0-9]/g, "");
    return tel ? `https://wa.me/${tel}?text=${texte}` : `https://wa.me/?text=${texte}`;
  };

  return (
    <Box>
      <ToggleButtonGroup exclusive value={mode} onChange={changerMode} size="small" sx={{ mb: 2 }}>
        <ToggleButton value="auto">Gabarits Convivio</ToggleButton>
        <ToggleButton value="perso">Mon visuel</ToggleButton>
      </ToggleButtonGroup>

      {mode === "auto"
        ? <DesignPanel id={id} ev={ev} onChange={onChange} />
        : <GabaritPerso id={id} ev={ev} onChange={onChange} />}
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2} flexWrap="wrap" gap={1}>
        <Box>
          <Typography variant="body2" color="text.secondary">
            Générez les invitations personnalisées (recto/verso + QR sécurisé) pour vos {invites.length} invité(s).
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" startIcon={<SendIcon />}
            onClick={() => setEnvoiOuvert(true)} disabled={invites.length === 0}>
            Envoyer à tous
          </Button>
          <Button variant="contained" startIcon={<AutoAwesomeIcon />}
            onClick={generer} disabled={charge || invites.length === 0}>
            {charge ? "Génération…" : "Générer les invitations"}
          </Button>
        </Stack>
      </Stack>

      <EnvoiGroupe id={id} ev={ev} invites={invites}
        ouvert={envoiOuvert} onClose={() => setEnvoiOuvert(false)} />

      {msg && <Alert severity="success" sx={{ mb: 2 }}>{msg}</Alert>}
      {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}

      {invites.length === 0 ? (
        <Alert severity="info">Ajoutez d'abord des invités (onglet Invités).</Alert>
      ) : (
        <Grid container spacing={2} key={version}>
          {invites.map((inv) => (
            <Grid item xs={12} sm={6} md={4} key={inv.id}>
              <Card variant="outlined">
                <CardContent>
                  <Typography fontWeight={700} noWrap>
                    {inv.prenom} {inv.nom}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    code {inv.code}
                  </Typography>
                  <Box mt={1}><FlipCard eventId={id} code={inv.code} /></Box>
                  <Stack direction="row" spacing={0.5} mt={1.5} flexWrap="wrap">
                    <Button size="small" startIcon={<WhatsAppIcon />}
                      component={Link} href={lienWhatsApp(inv)} target="_blank" rel="noopener">
                      WhatsApp
                    </Button>
                    <Button size="small" startIcon={<VisibilityIcon />}
                      onClick={() => ouvrirApercu(inv.code)}>
                      Aperçu
                    </Button>
                    <Button size="small" startIcon={<DownloadIcon />}
                      onClick={() => telecharger(inv)}>
                      Télécharger
                    </Button>
                    <Button size="small" startIcon={<ContentCopyIcon />}
                      onClick={() => copierRsvp(inv)}>
                      Lien RSVP
                    </Button>
                  </Stack>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}
      <Box sx={{ mt: 3, pt: 2, borderTop: "1px solid #eee", textAlign: "right" }}>
        <Button variant="text" onClick={onNext}>Continuer vers le paiement →</Button>
      </Box>
    </Box>
  );
}
