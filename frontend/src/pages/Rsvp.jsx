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
import { track } from "../analytics";
import { useT } from "../i18n";
import ParoleAbsent from "../components/ParoleAbsent";

// Phase de l'événement au moment où l'invité ouvre son lien — pour savoir NON
// PAS seulement s'il revient, mais QUAND (la veille ? le matin ? le lendemain ?).
// Aucune PII : on ne renvoie qu'un mot-clé grossier.
function phaseEvenement(dateStr) {
  if (!dateStr) return "inconnu";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "inconnu";
  const auj = new Date(); auj.setHours(0, 0, 0, 0);
  if (d > auj) return "avant";
  if (d < auj) return "apres";
  return "jour_j";
}

export default function Rsvp() {
  const { t } = useT();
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
  // « La parole des absents » : au « non », la page ne se ferme pas.
  const [benediction, setBenediction] = useState("");

  useEffect(() => {
    rsvpInfo(id, code)
      .then((d) => {
        setData(d);
        setReponse(d.invite.rsvp_reponse || "");
        setNb(d.invite.rsvp_nb || 0);
        setExtra(d.invite.rsvp_extra || {});
        setTable(d.invite.table || null);
        // Mesure N7 : l'invité RÉOUVRE-t-il son lien ? Première visite → on pose
        // un repère local ; visites suivantes → un événement Umami (avec la phase).
        // Le repère reste sur l'appareil de l'invité (jamais transmis), clé par
        // (événement, code) pour ne pas confondre deux invités sur un même mobile.
        try {
          const cle = `convivio_rsvp_vu_${id}_${code}`;
          if (localStorage.getItem(cle)) {
            track("invite_lien_reouvert", { quand: phaseEvenement(d.evenement?.date), ev: id });
          } else {
            localStorage.setItem(cle, "1");
          }
        } catch { /* localStorage indisponible (navigation privée) : on ignore */ }
      })
      .catch((e) => setErreur(e.message));
  }, [id, code]);

  const envoyer = async () => {
    if (!reponse) return;
    setCharge(true); setErreur("");
    try {
      const r = await rsvpRepondre(id, code, { reponse, nb, message, extra });
      setTable(r?.table || null);
      setBenediction(r?.benediction || "");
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

  // Le « non » n'est plus un cul-de-sac. Dans nos familles, la bénédiction
  // d'un absent compte autant que sa présence — parfois plus quand c'est un
  // aîné. On cueille sa parole à l'instant exact où il vient de dire non.
  if (envoye && reponse === "absent") {
    return (
      <Cadre>
        <Typography variant="h5" gutterBottom>{t("absent.title")}</Typography>
        <Typography color="text.secondary">{t("rsvp.savedMsg")}</Typography>
        <ParoleAbsent id={id} code={code} initial={benediction} />
        <Button variant="text" size="small" sx={{ mt: 3 }}
          onClick={() => setEnvoye(false)}>
          {t("rsvp.edit")}
        </Button>
      </Cadre>
    );
  }

  if (envoye) {
    return (
      <Cadre>
        <CheckCircleIcon sx={{ fontSize: 56, color: "success.main" }} />
        <Typography variant="h5" mt={1} gutterBottom>{t("rsvp.thanks")}</Typography>
        <Typography color="text.secondary" mb={reponse === "present" && table ? 2 : 3}>
          {reponse === "present" ? t("rsvp.confirmedMsg") : t("rsvp.savedMsg")}
        </Typography>
        {reponse === "present" && table && (
          <Box sx={{ mb: 3, p: 1.5, borderRadius: 2, display: "inline-block",
            bgcolor: "action.hover", border: "1px solid", borderColor: "divider" }}>
            <Typography variant="caption" color="text.secondary" display="block">{t("rsvp.yourSeat")}</Typography>
            <Typography variant="h6" fontWeight={800} color="primary.dark">{table}</Typography>
          </Box>
        )}
        <Stack spacing={1}>
          {reponse === "present" && ev.date && (
            <Button variant="contained" startIcon={<EventAvailableIcon />}
              onClick={() => ajouterAuCalendrier({
                titre: ev.titre, date: ev.date, heure: ev.heure, lieu: ev.lieu_ceremonie,
              })}>
              {t("pub.addCalendar")}
            </Button>
          )}
          <Button variant="outlined" startIcon={<OpenInNewIcon />}
            onClick={() => window.open(`/e/${id}`, "_blank")}>
            {t("rsvp.viewProgram")}
          </Button>
          <Button variant="text" size="small" onClick={() => setEnvoye(false)}>
            {t("rsvp.edit")}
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
        {t("rsvp.greeting", { name: data.invite.prenom || data.invite.nom })}
      </Typography>
      <Typography variant="body2" color="text.secondary" mb={2}>
        {ev.date}{ev.heure ? ` · ${ev.heure}` : ""}{ev.lieu_ceremonie ? ` · ${ev.lieu_ceremonie}` : ""}
      </Typography>

      {erreur && <Alert severity="error" sx={{ mb: 2 }}>{erreur}</Alert>}

      <Typography variant="subtitle2" gutterBottom>{t("rsvp.question")}</Typography>
      <ToggleButtonGroup exclusive value={reponse} onChange={(_, v) => v && setReponse(v)}
        fullWidth sx={{ mb: 2 }}>
        <ToggleButton value="present" color="success">{t("rsvp.yes")}</ToggleButton>
        <ToggleButton value="absent" color="error">{t("rsvp.no")}</ToggleButton>
      </ToggleButtonGroup>

      {reponse === "present" && (data.invite.accompagnants_max || 0) > 0 && (
        <TextField label={t("rsvp.companions", { n: data.invite.accompagnants_max })} type="number" value={nb}
          helperText={t("rsvp.companionsHelp", { n: data.invite.accompagnants_max })}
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

      <TextField label={t("rsvp.messageLabel")} value={message}
        onChange={(e) => setMessage(e.target.value)} fullWidth multiline minRows={2} sx={{ mb: 2 }} />

      <Button variant="contained" size="large" fullWidth disabled={!reponse || charge} onClick={envoyer}>
        {charge ? t("rsvp.sending") : t("rsvp.send")}
      </Button>
    </Cadre>
  );
}
