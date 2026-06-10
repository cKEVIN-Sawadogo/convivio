import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box, Paper, TextField, Button, Grid, Alert, Stack, MenuItem,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { TimePicker } from "@mui/x-date-pickers/TimePicker";
import dayjs from "dayjs";
import { api, listerTypes } from "../api/client";
import LieuPicker from "../components/LieuPicker";
import PageHeader from "../components/PageHeader";

export default function EventCreate() {
  const nav = useNavigate();
  const [types, setTypes] = useState([]);
  const [type, setType] = useState("mariage");
  const [form, setForm] = useState({
    nom_marie: "", nom_mariee: "", titre: "", sous_titre: "",
    lieu_ceremonie: "", lieu_reception: "", pin_orga: "0000",
  });
  // Devise détectée automatiquement d'après le fuseau horaire de l'organisateur :
  // Afrique → FCFA (XOF), ailleurs (Canada/diaspora) → CAD. Modifiable ensuite
  // dans l'onglet Informations de l'événement.
  const deviseAuto = () => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      return tz.startsWith("Africa/") ? "XOF" : "CAD";
    } catch { return "CAD"; }
  };
  const devise = deviseAuto();
  const [date, setDate] = useState(null);
  const [heure, setHeure] = useState(null);
  const [heureReception, setHeureReception] = useState(null);
  const [erreurs, setErreurs] = useState({});
  const [erreur, setErreur] = useState("");
  const [charge, setCharge] = useState(false);

  useEffect(() => { listerTypes().then(setTypes).catch(() => {}); }, []);

  const cfg = types.find((t) => t.id === type) || {};
  const estMariage = type === "mariage";
  const maj = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const valider = () => {
    const er = {};
    if (estMariage) {
      if (!form.nom_marie.trim()) er.nom_marie = "Prénom requis";
      if (!form.nom_mariee.trim()) er.nom_mariee = "Prénom requis";
    } else if (!form.titre.trim()) {
      er.titre = "Intitulé requis";
    }
    if (!date || !date.isValid()) er.date = "Date invalide";
    else if (date.isBefore(dayjs().startOf("day"))) er.date = "La date doit être à venir";
    if (form.pin_orga && !/^\d{4}$/.test(form.pin_orga)) er.pin_orga = "4 chiffres";
    setErreurs(er);
    return Object.keys(er).length === 0;
  };

  const soumettre = async (e) => {
    e.preventDefault();
    setErreur("");
    if (!valider()) return;
    setCharge(true);
    try {
      const ev = await api.creerEvenement({
        type,
        nom_marie: estMariage ? form.nom_marie : "",
        nom_mariee: estMariage ? form.nom_mariee : "",
        titre: estMariage ? "" : form.titre,
        sous_titre: estMariage ? "" : form.sous_titre,
        lieu_ceremonie: form.lieu_ceremonie,
        lieu_reception: form.lieu_reception,
        pin_orga: form.pin_orga,
        devise,
        date_ceremonie: date.format("YYYY-MM-DD"),
        heure_ceremonie: heure ? heure.format("HH:mm") : "",
        heure_reception: heureReception ? heureReception.format("HH:mm") : "",
      });
      nav(`/evenements/${ev.id}`);
    } catch (err) { setErreur(err.message); } finally { setCharge(false); }
  };

  return (
    <Box>
      <Button startIcon={<ArrowBackIcon />} onClick={() => nav("/")} sx={{ mb: 2 }}>
        Retour
      </Button>
      <PageHeader title="Nouvel événement"
        subtitle="Plan gratuit : jusqu'à 25 invités, tout inclus (invitations sans filigrane, RSVP, pointage). Au-delà de 25, passez à un plan payant." />
      <Paper elevation={2} sx={{ p: 4, maxWidth: 760 }}>
        {erreur && <Alert severity="error" sx={{ mb: 2 }}>{erreur}</Alert>}
        <form onSubmit={soumettre} noValidate>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField select label="Type d'événement" value={type} fullWidth
                onChange={(e) => setType(e.target.value)}>
                {(types.length ? types : [{ id: "mariage", nom: "Mariage" }]).map((t) => (
                  <MenuItem key={t.id} value={t.id}>{t.nom}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6} />

            {estMariage ? (
              <>
                <Grid item xs={12} sm={6}>
                  <TextField label="Prénom du marié" value={form.nom_marie} onChange={maj("nom_marie")}
                    fullWidth required error={!!erreurs.nom_marie} helperText={erreurs.nom_marie} />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField label="Prénom de la mariée" value={form.nom_mariee} onChange={maj("nom_mariee")}
                    fullWidth required error={!!erreurs.nom_mariee} helperText={erreurs.nom_mariee} />
                </Grid>
              </>
            ) : (
              <>
                <Grid item xs={12} sm={6}>
                  <TextField label={cfg.libelle_titre || "Intitulé de l'événement"}
                    value={form.titre} onChange={maj("titre")} fullWidth required
                    error={!!erreurs.titre} helperText={erreurs.titre} />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField label="Sous-titre (optionnel)" value={form.sous_titre}
                    onChange={maj("sous_titre")} fullWidth />
                </Grid>
              </>
            )}

            <Grid item xs={12} sm={6}>
              <DatePicker label="Date" value={date} onChange={setDate}
                format="DD/MM/YYYY" minDate={dayjs()}
                slotProps={{ textField: { fullWidth: true, required: true,
                  error: !!erreurs.date, helperText: erreurs.date } }} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TimePicker label="Heure (cérémonie)" value={heure} onChange={setHeure} ampm={false}
                slotProps={{ textField: { fullWidth: true } }} />
            </Grid>
            <Grid item xs={12}>
              <LieuPicker label="Lieu principal (cérémonie)" value={form.lieu_ceremonie}
                onChange={(v) => setForm({ ...form, lieu_ceremonie: v })} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TimePicker label="Heure (réception, optionnel)" value={heureReception}
                onChange={setHeureReception} ampm={false}
                slotProps={{ textField: { fullWidth: true } }} />
            </Grid>
            <Grid item xs={12} sm={6} />
            <Grid item xs={12}>
              <LieuPicker label="Lieu secondaire (réception, optionnel)" value={form.lieu_reception}
                onChange={(v) => setForm({ ...form, lieu_reception: v })} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField label="Code PIN organisateur (jour J)" value={form.pin_orga}
                onChange={maj("pin_orga")} fullWidth error={!!erreurs.pin_orga}
                helperText={erreurs.pin_orga || "4 chiffres, demandé au scanner"} />
            </Grid>
          </Grid>
          <Stack direction="row" spacing={2} mt={3}>
            <Button type="submit" variant="contained" disabled={charge}>
              {charge ? "Création…" : "Créer l'événement"}
            </Button>
          </Stack>
        </form>
      </Paper>
    </Box>
  );
}
