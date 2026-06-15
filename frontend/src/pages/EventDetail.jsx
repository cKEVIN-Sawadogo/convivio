import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Box, Paper, Tabs, Tab, Typography, Button, Grid, TextField, Alert,
  Stack, Chip, Table, TableHead, TableRow, TableCell, TableBody, Dialog,
  DialogTitle, DialogContent, DialogActions, CircularProgress, LinearProgress,
  Card, CardContent, MenuItem, IconButton, Tooltip, Divider,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import AddIcon from "@mui/icons-material/Add";
import QrCodeScannerIcon from "@mui/icons-material/QrCodeScanner";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import CheckIcon from "@mui/icons-material/Check";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import RadioButtonUncheckedIcon from "@mui/icons-material/RadioButtonUnchecked";
import CloseIcon from "@mui/icons-material/Close";
import DownloadIcon from "@mui/icons-material/Download";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { TimePicker } from "@mui/x-date-pickers/TimePicker";
import dayjs from "dayjs";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import ShareIcon from "@mui/icons-material/Share";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { api, supprimerInvite, exporterInvitesCsv, telechargerRapportPdf, fetchImageObjectURL, listerRelances, cagnotteSuivi } from "../api/client";
import { useToast } from "../components/Toast";
import InvitationsTab from "../components/InvitationsTab";
import PhotoUpload from "../components/PhotoUpload";
import ImportInvites from "../components/ImportInvites";
import AnimatedNumber from "../components/AnimatedNumber";
import LieuPicker from "../components/LieuPicker";
import GaleriePanel from "../components/GaleriePanel";
import PlanTable from "../components/PlanTable";
import { SkeletonDetail } from "../components/Loaders";
import BoutonCopier from "../components/BoutonCopier";

const PLANS = [
  { id: "essentiel", nom: "Essentiel", prix: "20 000 FCFA", reco: false,
    features: ["Jusqu'à 150 invités", "Tous les gabarits", "QR sécurisé", "Pointage le jour J"] },
  { id: "prestige", nom: "Prestige", prix: "49 000 FCFA", reco: true,
    features: ["Invités illimités", "Gabarits premium", "QR sécurisé", "Pointage + support"] },
];

export default function EventDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [onglet, setOnglet] = useState(0);
  const [ev, setEv] = useState(null);
  const [invites, setInvites] = useState([]);
  const [stats, setStats] = useState(null);
  const [erreur, setErreur] = useState("");
  const [charge, setCharge] = useState(true);
  const [partage, setPartage] = useState(false);
  const [confirmSuppr, setConfirmSuppr] = useState(false);
  const [suppression, setSuppression] = useState(false);

  const supprimerEvenement = async () => {
    setSuppression(true);
    try {
      await api.supprimerEvenement(id);
      nav("/");
    } catch (e) { setErreur(e.message); setSuppression(false); setConfirmSuppr(false); }
  };

  const recharger = useCallback(async () => {
    setCharge(true);
    try {
      const [e, inv, st] = await Promise.all([
        api.voirEvenement(id), api.listerInvites(id), api.statistiques(id),
      ]);
      setEv(e); setInvites(inv); setStats(st);
    } catch (err) {
      setErreur(err.message);
    } finally {
      setCharge(false);
    }
  }, [id]);

  useEffect(() => { recharger(); }, [recharger]);

  if (charge && !ev) return <SkeletonDetail />;
  if (erreur && !ev) return <Alert severity="error">{erreur}</Alert>;

  return (
    <Box>
      <Button startIcon={<ArrowBackIcon />} onClick={() => nav("/")} sx={{ mb: 2 }}>
        Retour
      </Button>
      <Stack direction="row" spacing={2} alignItems="center" mb={2} flexWrap="wrap">
        <Typography variant="h4" fontWeight={700}>
          {ev?.titre || [ev?.nom_marie, ev?.nom_mariee].filter(Boolean).join(" & ") || "Événement"}
        </Typography>
        <Chip label={ev?.plan ? ev.plan.charAt(0).toUpperCase() + ev.plan.slice(1) : ""}
          color={ev?.plan === "gratuit" ? "default" : "secondary"} />
        <Chip label={ev?.statut_paiement === "paye" ? "Payé" : "Impayé"}
          color={ev?.statut_paiement === "paye" ? "success" : "warning"} />
        {ev?.devise && <Chip label={ev.devise} variant="outlined" size="small" />}
        <Box sx={{ flexGrow: 1 }} />
        <Button variant="outlined" startIcon={<ShareIcon />} onClick={() => setPartage(true)}>
          Page publique
        </Button>
        <Button variant="outlined" startIcon={<QrCodeScannerIcon />}
          onClick={() => nav(`/evenements/${id}/scanner`)}>
          Mode scanner (jour J)
        </Button>
        <Tooltip title="Supprimer l'événement">
          <IconButton color="error" aria-label="Supprimer l'événement"
            onClick={() => setConfirmSuppr(true)}>
            <DeleteOutlineIcon />
          </IconButton>
        </Tooltip>
      </Stack>
      <PartageDialog id={id} ev={ev} ouvert={partage} onClose={() => setPartage(false)} />

      <DemarrageChecklist id={id} ev={ev} invites={invites} stats={stats}
        onAller={setOnglet} onPartager={() => setPartage(true)} />

      <Dialog open={confirmSuppr} onClose={() => !suppression && setConfirmSuppr(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Supprimer cet événement ?</DialogTitle>
        <DialogContent>
          <Typography>
            <b>{ev?.titre || [ev?.nom_marie, ev?.nom_mariee].filter(Boolean).join(" & ") || "Cet événement"}</b> sera
            définitivement supprimé, avec ses invités, invitations, photos et paiements associés.
            Cette action est <b>irréversible</b>.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmSuppr(false)} disabled={suppression}>Annuler</Button>
          <Button color="error" variant="contained" onClick={supprimerEvenement} disabled={suppression}>
            {suppression ? "Suppression…" : "Supprimer définitivement"}
          </Button>
        </DialogActions>
      </Dialog>

      <Paper variant="outlined">
        <Tabs value={onglet} onChange={(_, v) => setOnglet(v)} variant="scrollable"
          scrollButtons="auto" allowScrollButtonsMobile
          sx={{ borderBottom: 1, borderColor: "divider" }}>
          <Tab label="Informations" />
          <Tab label={`Invités (${invites.length})`} />
          <Tab label="Invitations" />
          <Tab label="Paiement" />
          <Tab label="Statistiques" />
          <Tab label="RSVP & relances" />
          <Tab label="Plan de table" />
          <Tab label="Galerie" />
        </Tabs>
        <Box p={3}>
          {onglet === 0 && <OngletInfos ev={ev} onSave={recharger} onNext={() => setOnglet(1)} />}
          {onglet === 1 && <OngletInvites id={id} ev={ev} invites={invites} onChange={recharger} onNext={() => setOnglet(2)} />}
          {onglet === 2 && <InvitationsTab id={id} ev={ev} invites={invites} onChange={recharger} onNext={() => setOnglet(3)} />}
          {onglet === 3 && <OngletPaiement id={id} ev={ev} onChange={recharger} onNext={() => setOnglet(4)} />}
          {onglet === 4 && <OngletStats stats={stats} id={id} />}
          {onglet === 5 && <OngletRsvp id={id} ev={ev} onChange={recharger} />}
          {onglet === 6 && <PlanTable id={id} />}
          {onglet === 7 && <GaleriePanel id={id} />}
        </Box>
      </Paper>
    </Box>
  );
}

function OngletRsvp({ id, ev, onChange }) {
  const toast = useToast();
  const [questions, setQuestions] = useState(ev?.questions_rsvp || []);
  const [relances, setRelances] = useState(null);
  const [enreg, setEnreg] = useState(false);

  useEffect(() => { setQuestions(ev?.questions_rsvp || []); }, [ev]);
  useEffect(() => {
    listerRelances(id).then(setRelances).catch(() => {});
  }, [id]);

  const ajouter = () =>
    setQuestions((q) => [...q, { id: Math.random().toString(36).slice(2, 10), label: "", type: "texte", options: [] }]);
  const maj = (i, champ, val) =>
    setQuestions((q) => q.map((x, k) => (k === i ? { ...x, [champ]: val } : x)));
  const supprimer = (i) => setQuestions((q) => q.filter((_, k) => k !== i));

  const enregistrer = async () => {
    setEnreg(true);
    try {
      const nettoyees = questions
        .filter((q) => q.label.trim())
        .map((q) => ({
          ...q,
          options: q.type === "choix"
            ? (Array.isArray(q.options) ? q.options : String(q.options).split(",").map((s) => s.trim()).filter(Boolean))
            : [],
        }));
      await api.modifierEvenement(id, { questions_rsvp: nettoyees });
      toast("Questions enregistrées");
      onChange?.();
    } catch (e) { toast(e.message, "error"); } finally { setEnreg(false); }
  };

  const lienWa = (r) => {
    const tel = (r.telephone || "").replace(/[^0-9]/g, "");
    return `https://wa.me/${tel}?text=${encodeURIComponent(r.message)}`;
  };

  return (
    <Stack spacing={4}>
      {/* Éditeur de questions */}
      <Box>
        <Typography variant="h6" gutterBottom>Questions personnalisées</Typography>
        <Typography variant="body2" color="text.secondary" mb={2}>
          Posées à l'invité lorsqu'il confirme sa présence (menu, allergies, présence aux différents moments…).
        </Typography>
        <Stack spacing={2}>
          {questions.map((q, i) => (
            <Stack key={q.id || i} direction={{ xs: "column", sm: "row" }} spacing={1} alignItems="flex-start">
              <TextField label="Question" value={q.label} size="small" sx={{ flex: 2 }}
                onChange={(e) => maj(i, "label", e.target.value)} />
              <TextField label="Type" select value={q.type} size="small" sx={{ width: 140 }}
                onChange={(e) => maj(i, "type", e.target.value)}>
                <MenuItem value="texte">Texte libre</MenuItem>
                <MenuItem value="choix">Choix</MenuItem>
              </TextField>
              {q.type === "choix" && (
                <TextField label="Options (séparées par des virgules)" size="small" sx={{ flex: 2 }}
                  value={Array.isArray(q.options) ? q.options.join(", ") : q.options || ""}
                  onChange={(e) => maj(i, "options", e.target.value.split(",").map((s) => s.trim()))} />
              )}
              <IconButton onClick={() => supprimer(i)} color="error"><DeleteOutlineIcon /></IconButton>
            </Stack>
          ))}
        </Stack>
        <Stack direction="row" spacing={1} mt={2}>
          <Button startIcon={<AddIcon />} onClick={ajouter}>Ajouter une question</Button>
          <Button variant="contained" onClick={enregistrer} disabled={enreg}>
            {enreg ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </Stack>
      </Box>

      {/* Cagnotte */}
      <CagnotteOrga id={id} ev={ev} onChange={onChange} />

      {/* Relances */}
      <Box>
        <Typography variant="h6" gutterBottom>
          Relances {relances ? `(${relances.sans_reponse} sans réponse)` : ""}
        </Typography>
        {!relances && <CircularProgress size={22} />}
        {relances && relances.invites.length === 0 && (
          <Alert severity="success">Tous les invités ont répondu. 🎉</Alert>
        )}
        {relances && relances.invites.length > 0 && (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Invité</TableCell>
                <TableCell>Téléphone</TableCell>
                <TableCell align="right">Relancer</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {relances.invites.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{[r.prenom, r.nom].filter(Boolean).join(" ")}</TableCell>
                  <TableCell>{r.telephone || <em>—</em>}</TableCell>
                  <TableCell align="right">
                    <Button size="small" variant="outlined" startIcon={<WhatsAppIcon />}
                      color="success" disabled={!r.telephone}
                      href={lienWa(r)} target="_blank" rel="noopener">
                      WhatsApp
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Box>
    </Stack>
  );
}

function CagnotteOrga({ id, ev, onChange }) {
  const toast = useToast();
  const [active, setActive] = useState(!!ev?.cagnotte_active);
  const [titre, setTitre] = useState(ev?.cagnotte_titre || "");
  const [message, setMessage] = useState(ev?.cagnotte_message || "");
  const [objectif, setObjectif] = useState(ev?.cagnotte_objectif || 0);
  const [suivi, setSuivi] = useState(null);
  const [enreg, setEnreg] = useState(false);

  useEffect(() => {
    setActive(!!ev?.cagnotte_active);
    setTitre(ev?.cagnotte_titre || "");
    setMessage(ev?.cagnotte_message || "");
    setObjectif(ev?.cagnotte_objectif || 0);
  }, [ev]);

  useEffect(() => { cagnotteSuivi(id).then(setSuivi).catch(() => {}); }, [id]);

  const enregistrer = async () => {
    setEnreg(true);
    try {
      await api.modifierEvenement(id, {
        cagnotte_active: active, cagnotte_titre: titre,
        cagnotte_message: message, cagnotte_objectif: Number(objectif) || 0,
      });
      toast("Cagnotte enregistrée");
      onChange?.();
      cagnotteSuivi(id).then(setSuivi).catch(() => {});
    } catch (e) { toast(e.message, "error"); } finally { setEnreg(false); }
  };

  return (
    <Box>
      <Typography variant="h6" gutterBottom>Cagnotte</Typography>
      <Typography variant="body2" color="text.secondary" mb={2}>
        Permettez à vos invités de contribuer financièrement (par carte) depuis la page publique.
      </Typography>
      <Stack spacing={2} sx={{ maxWidth: 520 }}>
        <TextField select size="small" label="État" value={active ? "1" : "0"}
          onChange={(e) => setActive(e.target.value === "1")}>
          <MenuItem value="0">Désactivée</MenuItem>
          <MenuItem value="1">Activée</MenuItem>
        </TextField>
        <TextField size="small" label="Titre (ex : Lune de miel)" value={titre}
          onChange={(e) => setTitre(e.target.value)} />
        <TextField size="small" label="Message aux invités" value={message} multiline minRows={2}
          onChange={(e) => setMessage(e.target.value)} />
        <TextField size="small" label={`Objectif (${ev?.devise || "CAD"}, 0 = aucun)`} type="number" value={objectif}
          onChange={(e) => setObjectif(e.target.value)} inputProps={{ min: 0 }} />
        <Box>
          <Button variant="contained" onClick={enregistrer} disabled={enreg}>
            {enreg ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </Box>
      </Stack>

      {suivi && (
        <Box mt={2}>
          <Alert severity="info" sx={{ mb: 1 }}>
            Total reçu : <b>{Math.round(suivi.total).toLocaleString("fr-FR")} {suivi.devise}</b>
            {" "}sur {suivi.nb_contributions} contribution{suivi.nb_contributions > 1 ? "s" : ""}.
          </Alert>
          {suivi.contributions.length > 0 && (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Donateur</TableCell><TableCell>Message</TableCell>
                  <TableCell align="right">Montant</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {suivi.contributions.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>{c.donateur}</TableCell>
                    <TableCell>{c.message}</TableCell>
                    <TableCell align="right">
                      {Math.round(c.montant).toLocaleString("fr-FR")} {c.devise}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Box>
      )}
    </Box>
  );
}

function DemarrageChecklist({ id, ev, invites, stats, onAller, onPartager }) {
  const cle = `demarrage_masque_${id}`;
  const [masque, setMasque] = useState(() => localStorage.getItem(cle) === "1");

  const estMariage = (ev?.type || "mariage") === "mariage";
  const identiteOk = estMariage
    ? !!(ev?.nom_marie || ev?.nom_mariee)
    : !!ev?.titre;
  const etapes = [
    { fait: identiteOk, label: "Renseigner l'identité de l'événement", onglet: 0 },
    { fait: !!(ev?.date_ceremonie && ev?.lieu_ceremonie), label: "Ajouter la date et le lieu", onglet: 0 },
    { fait: (invites?.length || 0) > 0, label: "Ajouter vos invités", onglet: 1 },
    { fait: (invites || []).some((i) => i.statut && i.statut !== "en_attente"), label: "Générer les invitations", onglet: 2 },
    { fait: (stats?.taux_reponse || 0) > 0, label: "Diffuser et recueillir les réponses", onglet: null },
  ];
  const faits = etapes.filter((e) => e.fait).length;
  const pct = Math.round((faits / etapes.length) * 100);

  if (masque || faits === etapes.length) return null;

  const masquer = () => { localStorage.setItem(cle, "1"); setMasque(true); };

  return (
    <Paper variant="outlined" sx={{ p: 2.5, mb: 2, borderColor: "secondary.light",
      bgcolor: "rgba(37,99,235,0.04)" }}>
      <Stack direction="row" alignItems="center" mb={1}>
        <Typography variant="subtitle1" fontWeight={700} sx={{ flexGrow: 1 }}>
          Bien démarrer — {faits}/{etapes.length}
        </Typography>
        <IconButton size="small" onClick={masquer} aria-label="Masquer"><CloseIcon fontSize="small" /></IconButton>
      </Stack>
      <LinearProgress variant="determinate" value={pct} sx={{ height: 8, borderRadius: 4, mb: 1.5 }} />
      <Stack spacing={0.5}>
        {etapes.map((e, i) => (
          <Stack key={i} direction="row" spacing={1} alignItems="center"
            sx={{ cursor: e.onglet != null ? "pointer" : "default", py: 0.3 }}
            onClick={() => e.onglet != null ? onAller(e.onglet) : onPartager()}>
            {e.fait
              ? <CheckCircleIcon fontSize="small" color="success" />
              : <RadioButtonUncheckedIcon fontSize="small" color="disabled" />}
            <Typography variant="body2"
              sx={{ textDecoration: e.fait ? "line-through" : "none",
                color: e.fait ? "text.disabled" : "text.primary" }}>
              {e.label}
            </Typography>
          </Stack>
        ))}
      </Stack>
    </Paper>
  );
}

function PartageDialog({ id, ev, ouvert, onClose }) {
  const toast = useToast();
  const [qr, setQr] = useState("");
  const url = `${window.location.origin}/e/${id}`;
  const urlScan = `${window.location.origin}/scan/${id}`;

  useEffect(() => {
    let actif = true;
    if (ouvert) {
      fetchImageObjectURL(`/api/evenements/${id}/page-qr`)
        .then((u) => actif && setQr(u))
        .catch(() => {});
    }
    return () => { actif = false; };
  }, [ouvert, id]);

  return (
    <Dialog open={ouvert} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Page publique de l'événement</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" mb={2}>
          Partagez ce lien (ou le QR) avec vos invités : il regroupe le programme,
          le plan d'accès, le RSVP et la galerie photo.
        </Typography>
        {qr && (
          <Box textAlign="center" mb={2}>
            <img src={qr} alt="QR de la page publique" width={180} height={180}
              style={{ borderRadius: 8 }} />
          </Box>
        )}
        <Stack direction="row" spacing={1} alignItems="center">
          <TextField size="small" fullWidth value={url} InputProps={{ readOnly: true }} />
          <BoutonCopier valeur={url} onCopie={() => toast("Lien copié")} />
        </Stack>

        <Divider sx={{ my: 2 }} />
        <Typography variant="subtitle2" gutterBottom>Scanner délégué (jour J)</Typography>
        <Typography variant="body2" color="text.secondary" mb={1.5}>
          Confiez ce lien à la personne qui pointe les entrées. Elle saisira le code PIN ci-dessous —
          elle n'aura accès qu'au pointage de cet événement, pas à votre compte.
        </Typography>
        <Stack direction="row" spacing={1} alignItems="center" mb={1}>
          <TextField size="small" fullWidth value={urlScan} InputProps={{ readOnly: true }} />
          <BoutonCopier valeur={urlScan} onCopie={() => toast("Lien scanner copié")} />
        </Stack>
        <Typography variant="body2">
          Code PIN : <b>{ev?.pin_orga || "—"}</b>
          {(!ev?.pin_orga || ev?.pin_orga === "0000") && (
            <Typography component="span" variant="caption" color="warning.main" sx={{ ml: 1 }}>
              (à personnaliser dans l'onglet Informations)
            </Typography>
          )}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button href={url} target="_blank" rel="noopener" startIcon={<OpenInNewIcon />}>
          Ouvrir
        </Button>
        <Button onClick={onClose}>Fermer</Button>
      </DialogActions>
    </Dialog>
  );
}

function OngletInfos({ ev, onSave, onNext }) {
  const toast = useToast();
  const [form, setForm] = useState(ev);
  const [date, setDate] = useState(ev.date_ceremonie ? dayjs(ev.date_ceremonie) : null);
  const [heure, setHeure] = useState(ev.heure_ceremonie ? dayjs(`1970-01-01T${ev.heure_ceremonie}`) : null);
  const [heureRec, setHeureRec] = useState(ev.heure_reception ? dayjs(`1970-01-01T${ev.heure_reception}`) : null);
  const [err, setErr] = useState("");
  const maj = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const sauver = async () => {
    setErr("");
    try {
      await api.modifierEvenement(ev.id, {
        ...form,
        date_ceremonie: date && date.isValid() ? date.format("YYYY-MM-DD") : "",
        heure_ceremonie: heure && heure.isValid() ? heure.format("HH:mm") : "",
        heure_reception: heureRec && heureRec.isValid() ? heureRec.format("HH:mm") : "",
      });
      toast("Modifications enregistrées");
      onSave();
    } catch (e) { setErr(e.message); }
  };

  return (
    <Box>
      {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
      <Grid container spacing={2}>
        {(ev.type || "mariage") === "mariage" ? (
          <>
            <Grid item xs={12} sm={6}>
              <TextField label="Prénom du marié" value={form.nom_marie || ""} onChange={maj("nom_marie")} fullWidth />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField label="Prénom de la mariée" value={form.nom_mariee || ""} onChange={maj("nom_mariee")} fullWidth />
            </Grid>
          </>
        ) : (
          <>
            <Grid item xs={12} sm={6}>
              <TextField label="Intitulé de l'événement" value={form.titre || ""} onChange={maj("titre")} fullWidth />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField label="Sous-titre (optionnel)" value={form.sous_titre || ""} onChange={maj("sous_titre")} fullWidth />
            </Grid>
          </>
        )}
        <Grid item xs={12} sm={6}>
          <DatePicker label="Date de la cérémonie" value={date} onChange={setDate}
            format="DD/MM/YYYY" slotProps={{ textField: { fullWidth: true } }} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TimePicker label="Heure (cérémonie)" value={heure} onChange={setHeure} ampm={false}
            slotProps={{ textField: { fullWidth: true } }} />
        </Grid>
        <Grid item xs={12}>
          <LieuPicker label="Lieu de la cérémonie" value={form.lieu_ceremonie || ""}
            onChange={(v) => setForm({ ...form, lieu_ceremonie: v })} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TimePicker label="Heure (réception)" value={heureRec} onChange={setHeureRec} ampm={false}
            slotProps={{ textField: { fullWidth: true } }} />
        </Grid>
        <Grid item xs={12} sm={6} />
        <Grid item xs={12}>
          <LieuPicker label="Lieu de la réception" value={form.lieu_reception || ""}
            onChange={(v) => setForm({ ...form, lieu_reception: v })} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField label="Code PIN organisateur" value={form.pin_orga || ""} onChange={maj("pin_orga")} fullWidth />
        </Grid>
      </Grid>

      <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: "block" }}>
        Les textes de l'invitation (familles, phrase, message) se personnalisent dans l'onglet « Invitations ».
      </Typography>

      <Button variant="contained" sx={{ mt: 3 }} onClick={sauver}>Enregistrer</Button>
      <Box sx={{ mt: 4, pt: 3, borderTop: "1px solid #eee" }}>
        <PhotoUpload eventId={ev.id} />
      </Box>
      <Box sx={{ mt: 4, pt: 2, borderTop: "1px solid #eee", textAlign: "right" }}>
        <Button variant="text" onClick={onNext}>Continuer vers les invités →</Button>
      </Box>
    </Box>
  );
}

function OngletInvites({ id, ev, invites, onChange, onNext }) {
  const toast = useToast();
  const [ouvert, setOuvert] = useState(false);
  const [form, setForm] = useState({});
  const [err, setErr] = useState("");
  const [aSupprimer, setASupprimer] = useState(null); // invité en attente de confirmation
  const [recherche, setRecherche] = useState("");
  const quotaAtteint = invites.length >= (ev?.quota_invites || 0);
  const estMariage = (ev?.type || "mariage") === "mariage";
  const liste = invites.filter((i) =>
    `${i.nom} ${i.prenom} ${i.code}`.toLowerCase().includes(recherche.trim().toLowerCase()));

  const confirmerSuppression = async () => {
    const inv = aSupprimer;
    setASupprimer(null);
    try {
      await supprimerInvite(id, inv.id);
      toast(`${inv.prenom || ""} ${inv.nom} supprimé`.trim());
      onChange();
    } catch (e) { toast(e.message, "error"); }
  };

  const ajouter = async () => {
    setErr("");
    try {
      await api.ajouterInvite(id, {
        nom: form.nom, prenom: form.prenom, cote: form.cote,
        telephone: form.telephone, accompagnants_max: form.accompagnants_max || 0,
      });
      setOuvert(false); setForm({}); onChange();
    } catch (e) { setErr(e.message); }
  };

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2} flexWrap="wrap" gap={1}>
        <Typography variant="body2" color="text.secondary">
          {invites.length} / {ev?.quota_invites} invités (plan {ev?.plan})
        </Typography>
        <Stack direction="row" spacing={1}>
          <Button variant="text" startIcon={<DownloadIcon />} disabled={invites.length === 0}
            onClick={async () => { try { await exporterInvitesCsv(id); } catch (e) { toast(e.message, "error"); } }}>
            CSV
          </Button>
          <ImportInvites id={id} onChange={onChange} />
          <Button variant="contained" startIcon={<AddIcon />} disabled={quotaAtteint}
            onClick={() => setOuvert(true)}>
            Ajouter un invité
          </Button>
        </Stack>
      </Stack>
      {quotaAtteint && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Quota atteint. Passez à un plan payant (onglet Paiement) pour ajouter plus d'invités.
        </Alert>
      )}
      {invites.length > 5 && (
        <TextField size="small" fullWidth placeholder="Rechercher un invité (nom, prénom, code)…"
          value={recherche} onChange={(e) => setRecherche(e.target.value)} sx={{ mb: 1.5 }} />
      )}
      <Box sx={{ overflowX: "auto" }}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Nom</TableCell><TableCell>Prénom</TableCell>
            {estMariage && <TableCell>Côté</TableCell>}<TableCell>Téléphone</TableCell>
            <TableCell>Code</TableCell><TableCell>Statut</TableCell>
            <TableCell align="right"></TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {liste.map((i) => (
            <TableRow key={i.id}>
              <TableCell>{i.nom}</TableCell><TableCell>{i.prenom}</TableCell>
              {estMariage && <TableCell>{i.cote}</TableCell>}<TableCell>{i.telephone}</TableCell>
              <TableCell><code>{i.code}</code></TableCell>
              <TableCell>
                {(() => {
                  const map = {
                    arrive: { label: "Arrivé", color: "success" },
                    confirme: { label: `Confirmé${i.rsvp_nb ? ` +${i.rsvp_nb}` : ""}`, color: "secondary" },
                    decline: { label: "Absent", color: "default" },
                    genere: { label: "Généré", color: "default" },
                    en_attente: { label: "En attente", color: "warning" },
                  };
                  const st = map[i.statut] || { label: i.statut, color: "default" };
                  return <Chip size="small" label={st.label} color={st.color} variant="outlined" />;
                })()}
              </TableCell>
              <TableCell align="right">
                <IconButton size="small" color="error" aria-label="Supprimer"
                  onClick={() => setASupprimer(i)}>
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </TableCell>
            </TableRow>
          ))}
          {liste.length === 0 && (
            <TableRow><TableCell colSpan={estMariage ? 7 : 6} align="center">
              <Typography color="text.secondary" py={2}>
                {invites.length === 0 ? "Aucun invité." : "Aucun résultat."}
              </Typography>
            </TableCell></TableRow>
          )}
        </TableBody>
      </Table>
      </Box>

      <Dialog open={ouvert} onClose={() => setOuvert(false)} fullWidth maxWidth="sm">
        <DialogTitle>Ajouter un invité</DialogTitle>
        <DialogContent>
          {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
          <Stack spacing={2} mt={1}>
            <TextField label="Nom" value={form.nom || ""}
              onChange={(e) => setForm({ ...form, nom: e.target.value })} required />
            <TextField label="Prénom" value={form.prenom || ""}
              onChange={(e) => setForm({ ...form, prenom: e.target.value })} />
            {estMariage && (
              <TextField label="Côté (marié / mariée)" value={form.cote || ""}
                onChange={(e) => setForm({ ...form, cote: e.target.value })} />
            )}
            <TextField label="Téléphone" value={form.telephone || ""}
              onChange={(e) => setForm({ ...form, telephone: e.target.value })} />
            <TextField label="Accompagnants autorisés" type="number"
              value={form.accompagnants_max ?? 0}
              helperText="Nombre de personnes que cet invité peut amener (0 = il vient seul)."
              onChange={(e) => setForm({ ...form, accompagnants_max: Math.max(0, parseInt(e.target.value || "0", 10)) })}
              inputProps={{ min: 0 }} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOuvert(false)}>Annuler</Button>
          <Button variant="contained" onClick={ajouter}>Ajouter</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!aSupprimer} onClose={() => setASupprimer(null)}>
        <DialogTitle>Supprimer cet invité ?</DialogTitle>
        <DialogContent>
          <Typography>
            {aSupprimer ? `${aSupprimer.prenom || ""} ${aSupprimer.nom}`.trim() : ""} sera retiré
            de la liste. Cette action est définitive.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setASupprimer(null)}>Annuler</Button>
          <Button color="error" variant="contained" onClick={confirmerSuppression}>Supprimer</Button>
        </DialogActions>
      </Dialog>

      <Box sx={{ mt: 3, pt: 2, borderTop: "1px solid #eee", textAlign: "right" }}>
        <Button variant="text" disabled={invites.length === 0} onClick={onNext}>
          Continuer vers les invitations →
        </Button>
      </Box>
    </Box>
  );
}

function OngletPaiement({ id, ev, onChange, onNext }) {
  const [err, setErr] = useState("");
  const [charge, setCharge] = useState("");

  if (ev?.statut_paiement === "paye") {
    return (
      <Box>
        <Alert severity="success">
          Cet événement est sur le plan {ev.plan}. Votre quota d'invités est augmenté en conséquence.
        </Alert>
        <Box sx={{ mt: 3, textAlign: "right" }}>
          <Button variant="text" onClick={onNext}>Continuer vers le suivi →</Button>
        </Box>
      </Box>
    );
  }

  const payer = async (planId) => {
    setErr(""); setCharge(planId);
    try {
      const r = await api.payer(id, { plan: planId });
      window.location.href = r.url_paiement;
    } catch (e) { setErr(e.message); setCharge(""); }
  };

  const devise = ev?.devise || "CAD";
  const PRIX = {
    XOF: { essentiel: "20 000 FCFA", prestige: "49 000 FCFA" },
    CAD: { essentiel: "39 $CA", prestige: "99 $CA" },
  };
  const prixAffiche = (planId) => (PRIX[devise] || PRIX.CAD)[planId];

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" mb={2}>
        Votre plan gratuit couvre jusqu'à 25 invités, tout inclus. Pour inviter plus de monde,
        choisissez une formule ci-dessous.
      </Typography>
      {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}

      <Grid container spacing={2}>
        {PLANS.map((p) => (
          <Grid item xs={12} sm={6} md={5} key={p.id}>
            <Card variant="outlined"
              sx={{ height: "100%", position: "relative",
                borderColor: p.reco ? "secondary.main" : "divider",
                borderWidth: p.reco ? 2 : 1 }}>
              {p.reco && (
                <Chip size="small" color="secondary" label="Recommandé"
                  sx={{ position: "absolute", top: 12, right: 12 }} />
              )}
              <CardContent>
                <Typography variant="h6">{p.nom}</Typography>
                <Typography variant="h4" color="primary.dark" sx={{ my: 1 }}>{prixAffiche(p.id)}</Typography>
                <Typography variant="caption" color="text.secondary">par événement</Typography>
                <Stack spacing={0.8} sx={{ my: 2 }}>
                  {p.features.map((f) => (
                    <Stack key={f} direction="row" spacing={1} alignItems="center">
                      <CheckIcon fontSize="small" color="success" />
                      <Typography variant="body2">{f}</Typography>
                    </Stack>
                  ))}
                </Stack>
                <Button fullWidth variant={p.reco ? "contained" : "outlined"}
                  onClick={() => payer(p.id)} disabled={!!charge}>
                  {charge === p.id ? "Redirection…" : "Choisir cette formule"}
                </Button>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      <Box sx={{ mt: 3 }}>
        <Typography variant="caption" color="text.secondary">Moyens de paiement acceptés</Typography>
        <Stack direction="row" spacing={1} flexWrap="wrap" gap={1} sx={{ mt: 0.5 }}>
          {["Carte bancaire", "Apple Pay", "Google Pay"].map((m) => (
            <Chip key={m} label={m} size="small" variant="outlined" />
          ))}
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>
          Paiement par carte via Stripe (page sécurisée). Selon votre pays, le montant peut
          s'afficher dans votre devise locale au moment du paiement.
        </Typography>
      </Box>
    </Box>
  );
}

function OngletStats({ stats, id }) {
  const toast = useToast();
  if (!stats) return <CircularProgress />;
  const taux = Math.round((stats.taux_presence || 0) * 100);
  const tauxRep = Math.round((stats.taux_reponse || 0) * 100);
  const carte = (label, value, suffix = "") => (
    <Grid item xs={6} sm={4} md={3}>
      <Card variant="outlined"><CardContent>
        <Typography color="text.secondary" variant="body2">{label}</Typography>
        <Typography variant="h4" color="primary.dark">
          <AnimatedNumber value={value} suffix={suffix} />
        </Typography>
      </CardContent></Card>
    </Grid>
  );
  return (
    <Box>
      <Stack direction="row" justifyContent="flex-end" mb={2}>
        <Button variant="outlined" startIcon={<DownloadIcon />}
          onClick={async () => { try { await telechargerRapportPdf(id); } catch (e) { toast(e.message, "error"); } }}>
          Rapport PDF
        </Button>
      </Stack>
      <Grid container spacing={2}>
        {carte("Invités", stats.total_invites)}
        {carte("Confirmés", stats.confirmes ?? 0)}
        {carte("Absents", stats.absents ?? 0)}
        {carte("Sans réponse", stats.sans_reponse ?? 0)}
        {carte("Personnes attendues", stats.personnes_attendues ?? 0)}
        {carte("Arrivés", stats.arrives)}
      </Grid>
      <Grid container spacing={2} mt={0}>
        <Grid item xs={12} sm={6}>
          <Card variant="outlined"><CardContent>
            <Typography color="text.secondary" variant="body2">Taux de réponse (RSVP)</Typography>
            <Typography variant="h4" color="primary.dark"><AnimatedNumber value={tauxRep} suffix="%" /></Typography>
            <LinearProgress variant="determinate" value={tauxRep} sx={{ mt: 1.5, height: 8, borderRadius: 5 }} />
          </CardContent></Card>
        </Grid>
        <Grid item xs={12} sm={6}>
          <Card variant="outlined"><CardContent>
            <Typography color="text.secondary" variant="body2">Taux de présence (jour J)</Typography>
            <Typography variant="h4" color="primary.dark"><AnimatedNumber value={taux} suffix="%" /></Typography>
            <LinearProgress variant="determinate" value={taux} color="secondary" sx={{ mt: 1.5, height: 8, borderRadius: 5 }} />
          </CardContent></Card>
        </Grid>
      </Grid>
    </Box>
  );
}
