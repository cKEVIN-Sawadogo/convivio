import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Box, Paper, Typography, Button, Stack, Alert, CircularProgress,
  TextField, ToggleButton, ToggleButtonGroup, Avatar, MenuItem,
} from "@mui/material";
import MailOutlineIcon from "@mui/icons-material/MailOutline";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import EventAvailableIcon from "@mui/icons-material/EventAvailable";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { rsvpInfo, rsvpRepondre } from "../api/client";
import { ajouterAuCalendrier } from "../utils/agenda";

export default function Rsvp() {
  const { id, code } = useParams();
  const [data, setData] = useState(null);
  const [erreur, setErreur] = useState("");
  const [reponse, setReponse] = useState("");
  const [nb, setNb] = useState(0);
  const [message, setMessage] = useState("");
  const [extra, setExtra] = useState({});
  const [envoye, setEnvoye] = useState(false);
  const [charge, setCharge] = useState(false);
  const [table, setTable] = useState(null);

  useEffect(() => {
    rsvpInfo(id, code)
      .then((d) => {
        setData(d);
        setReponse(d.invite.rsvp_reponse || "");
        setNb(d.invite.rsvp_nb || 0);
        setExtra(d.invite.rsvp_extra || {});
        setTable(d.invite.table || null);
      })
      .catch((e) => setErreur(e.message));
  }, [id, code]);

  const envoyer = async () => {
    if (!reponse) return;
    setCharge(true); setErreur("");
    try {
      const r = await rsvpRepondre(id, code, { reponse, nb, message, extra });
      setTable(r?.table || null);
      setEnvoye(true);
    } catch (e) { setErreur(e.message); } finally { setCharge(false); }
  };

  const Cadre = ({ children }) => (
    <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      bgcolor: "background.default", p: 2 }}>
      <Paper elevation={3} sx={{ p: 4, width: 440, maxWidth: "94vw", textAlign: "center" }}>
        {children}
      </Paper>
    </Box>
  );

  if (erreur && !data) return <Cadre><Alert severity="error">{erreur}</Alert></Cadre>;
  if (!data) return <Cadre><CircularProgress /></Cadre>;

  const ev = data.evenement;

  if (envoye) {
    return (
      <Cadre>
        <CheckCircleIcon sx={{ fontSize: 56, color: "success.main" }} />
        <Typography variant="h5" mt={1} gutterBottom>Merci !</Typography>
        <Typography color="text.secondary" mb={reponse === "present" && table ? 2 : 3}>
          {reponse === "present"
            ? "Votre présence est confirmée. À très bientôt !"
            : "Votre réponse a bien été enregistrée."}
        </Typography>
        {reponse === "present" && table && (
          <Box sx={{ mb: 3, p: 1.5, borderRadius: 2, display: "inline-block",
            bgcolor: "action.hover", border: "1px solid", borderColor: "divider" }}>
            <Typography variant="caption" color="text.secondary" display="block">Votre place</Typography>
            <Typography variant="h6" fontWeight={800} color="primary.dark">{table}</Typography>
          </Box>
        )}
        <Stack spacing={1}>
          {reponse === "present" && ev.date && (
            <Button variant="contained" startIcon={<EventAvailableIcon />}
              onClick={() => ajouterAuCalendrier({
                titre: ev.titre, date: ev.date, heure: ev.heure,
                lieu: ev.lieu_ceremonie, description: "Vous êtes attendu(e) !",
              })}>
              Ajouter à mon agenda
            </Button>
          )}
          <Button variant="outlined" startIcon={<OpenInNewIcon />}
            onClick={() => window.open(`/e/${id}`, "_blank")}>
            Voir le programme
          </Button>
          <Button variant="text" size="small" onClick={() => setEnvoye(false)}>
            Modifier ma réponse
          </Button>
        </Stack>
      </Cadre>
    );
  }

  return (
    <Cadre>
      <Avatar sx={{ bgcolor: "primary.main", width: 44, height: 44, mx: "auto", mb: 1 }}>
        <MailOutlineIcon fontSize="small" />
      </Avatar>
      <Typography variant="caption" color="text.secondary">{ev.titre}</Typography>
      <Typography variant="h5" sx={{ mb: 0.5 }}>
        Bonjour {data.invite.prenom || data.invite.nom}
      </Typography>
      <Typography variant="body2" color="text.secondary" mb={2}>
        {ev.date}{ev.heure ? ` · ${ev.heure}` : ""}{ev.lieu_ceremonie ? ` · ${ev.lieu_ceremonie}` : ""}
      </Typography>

      {erreur && <Alert severity="error" sx={{ mb: 2 }}>{erreur}</Alert>}

      <Typography variant="subtitle2" gutterBottom>Serez-vous présent ?</Typography>
      <ToggleButtonGroup exclusive value={reponse} onChange={(_, v) => v && setReponse(v)}
        fullWidth sx={{ mb: 2 }}>
        <ToggleButton value="present" color="success">Oui, je viens</ToggleButton>
        <ToggleButton value="absent" color="error">Non, désolé</ToggleButton>
      </ToggleButtonGroup>

      {reponse === "present" && (data.invite.accompagnants_max || 0) > 0 && (
        <TextField label={`Accompagnants (max ${data.invite.accompagnants_max})`} type="number" value={nb}
          helperText={`Vous pouvez venir avec jusqu'à ${data.invite.accompagnants_max} personne(s).`}
          onChange={(e) => setNb(Math.min(data.invite.accompagnants_max,
            Math.max(0, parseInt(e.target.value || "0", 10))))}
          fullWidth sx={{ mb: 2 }} inputProps={{ min: 0, max: data.invite.accompagnants_max }} />
      )}

      {reponse === "present" && (data.evenement.questions_rsvp || []).map((q) => (
        <TextField
          key={q.id}
          label={q.label}
          select={q.type === "choix"}
          value={extra[q.id] || ""}
          onChange={(e) => setExtra((x) => ({ ...x, [q.id]: e.target.value }))}
          fullWidth sx={{ mb: 2 }}
        >
          {q.type === "choix" && (q.options || []).map((o) => (
            <MenuItem key={o} value={o}>{o}</MenuItem>
          ))}
        </TextField>
      ))}

      <TextField label="Un mot pour les organisateurs (optionnel)" value={message}
        onChange={(e) => setMessage(e.target.value)} fullWidth multiline minRows={2} sx={{ mb: 2 }} />

      <Button variant="contained" size="large" fullWidth disabled={!reponse || charge} onClick={envoyer}>
        {charge ? "Envoi…" : "Envoyer ma réponse"}
      </Button>
    </Cadre>
  );
}
