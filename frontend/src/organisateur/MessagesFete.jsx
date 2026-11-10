// MESSAGES ET RELANCES (ADR-006, lot 6·d).
//
// D'après la maquette « Après l'envoi · Messages et relances » : à gauche le
// fil des messages de la fête (l'invitation, la relance, la veille, le
// merci, et ceux qu'on ajoute) ; à droite le message choisi — à qui, le
// texte avec ses champs, quand — et ce que reçoit l'invité sur WhatsApp.
//
// ÉCART VOULU AVEC LA MAQUETTE : la maquette « programme » un envoi
// (« Vendredi 16 avril à 10 h »). Convivio n'envoie rien tout seul : les
// messages partent du téléphone de l'organisateur. La date est donc un
// RAPPEL — ce jour-là, le tableau de bord dit « c'est le jour ». Voir
// backend/messages_fete.py et la promesse « relances_automatiques ».
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  MenuItem, Radio, RadioGroup, Stack, TextField, Typography,
} from "@mui/material";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import SmsIcon from "@mui/icons-material/Sms";
import MailIcon from "@mui/icons-material/MarkunreadMailboxOutlined";
import CheckIcon from "@mui/icons-material/Check";
import { api, apiMessages } from "../api/client";
import { useT } from "../i18n";
import { useToast } from "../components/Toast";
import { CentreSpinner } from "../components/Loaders";
import { JOUR, NUIT, ETATS, POLICE_TITRES } from "../identite";
import { formaterDateFete } from "../utils/dateFete";
import { lienSms, lienWhatsApp } from "./invites";
import { CHAMPS, REPONSES, inserer, rappelArrive, regrouper } from "./messages";
import { titreFete } from "./sections";

const CARTE = { bgcolor: JOUR.papier, border: "1px solid rgba(28,20,36,0.1)", borderRadius: "22px", p: { xs: 2.25, md: 3.25 } };
const bouton = { borderRadius: 999, whiteSpace: "nowrap" };

function dateCourte(iso, langue) {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(langue, { day: "numeric", month: "short", timeZone: "UTC" })
      .format(new Date(`${iso}T12:00:00Z`));
  } catch { return iso; }
}

function Fiche({ m, choisi, onClic, langue, t, aujourdhui }) {
  const fini = m.destinataires > 0 && m.envoyes >= m.destinataires;
  const arrive = rappelArrive(m, aujourdhui);
  return (
    <Box component="button" type="button" onClick={onClic} aria-current={choisi ? "true" : undefined}
      sx={{ font: "inherit", textAlign: "start", cursor: "pointer", color: JOUR.encre,
        bgcolor: fini ? JOUR.fond_2 : JOUR.papier, borderRadius: "16px", px: 2.25, py: 2,
        border: choisi ? `2px solid ${JOUR.or_profond}` : "1px solid rgba(28,20,36,0.12)",
        display: "flex", flexDirection: "column", gap: 0.5,
        "&:focus-visible": { outline: `2px solid ${JOUR.or_profond}`, outlineOffset: 2 } }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1.25 }}>
        <span style={{ fontWeight: 500 }}>{m.titre}</span>
        <Typography component="span" sx={{ fontSize: 13, color: arrive ? ETATS.alerte : JOUR.encre_douce, whiteSpace: "nowrap" }}>
          {arrive ? t("msg.cestLeJour") : dateCourte(m.rappel_le, langue)}
        </Typography>
      </Box>
      <Typography component="span" sx={{ fontSize: 14, color: JOUR.encre_douce }}>
        {t("msg.fiche", { n: m.destinataires, envoyes: m.envoyes })}
      </Typography>
    </Box>
  );
}

function Telephone({ apercu, titre, t }) {
  return (
    <Stack alignItems="center" spacing={1.25} sx={{ flex: "1 1 240px" }}>
      <Typography sx={{ fontSize: 13, color: JOUR.encre_douce }}>
        {t("msg.ceQueRecoit", { nom: apercu?.prenom || "…" })}
      </Typography>
      <Box role="img" aria-label={t("msg.apercuAria", { nom: apercu?.prenom || "" })}
        sx={{ width: 250, maxWidth: "100%", borderRadius: "34px", bgcolor: JOUR.encre, p: 1.25,
          boxShadow: "0 24px 50px rgba(28,20,36,0.2)" }}>
        <Box sx={{ borderRadius: "26px", bgcolor: "#ece5dd", px: 1.75, pt: 2.75, pb: 3.25, minHeight: 330 }}>
          <Box sx={{ maxWidth: "88%", bgcolor: "#fff", borderRadius: "4px 14px 14px 14px", px: 1.5, py: 1.25,
            fontSize: 13, lineHeight: 1.45, color: JOUR.encre, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            {apercu?.texte || "…"}
            <Box sx={{ mt: 1, borderRadius: "10px", bgcolor: NUIT.fond_3, color: NUIT.texte, p: 1.5, textAlign: "center" }}>
              <Box sx={{ fontFamily: POLICE_TITRES, fontSize: 20 }}>{titre}</Box>
              <Box sx={{ fontSize: 11, color: NUIT.champagne }}>{t("msg.ouvrirCarte")}</Box>
            </Box>
          </Box>
        </Box>
      </Box>
    </Stack>
  );
}

// Exporté : l'étape « L'envoi » de la création (lot 6·e) l'ouvre aussi.
export function DialogueEnvoi({ id, message, ouvert, onClose, t }) {
  const [liste, setListe] = useState(null);
  useEffect(() => {
    if (!ouvert) return;
    setListe(null);
    apiMessages.destinataires(id, message.id).then(setListe).catch(() => setListe([]));
  }, [ouvert, id, message?.id]);
  const noter = (x, canal) => {
    apiMessages.envoi(id, message.id, x.invite_id, canal);
    setListe((l) => l.map((y) => (y.invite_id === x.invite_id ? { ...y, envoye_par: canal } : y)));
  };
  const faits = (liste || []).filter((x) => x.envoye_par).length;
  return (
    <Dialog open={ouvert} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{message?.titre}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ color: JOUR.encre_douce, mb: 1.5 }}>{t("inv.dlgRelanceAide")}</Typography>
        {liste && <Typography variant="body2" sx={{ mb: 1 }}>{t("msg.envoyesSur", { n: faits, total: liste.length })}</Typography>}
        {!liste ? <CentreSpinner minHeight={120} /> : (
          <Stack component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
            {liste.map((x) => (
              <Box component="li" key={x.invite_id} sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center",
                justifyContent: "space-between", py: 1, borderBottom: "1px solid rgba(28,20,36,0.08)" }}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
                  {x.envoye_par && <CheckIcon fontSize="small" sx={{ color: ETATS.ok }} aria-label={t("inv.fait")} />}
                  <Typography noWrap>{x.nom}</Typography>
                  {!x.telephone && <Typography component="span" sx={{ fontSize: 12, color: "#8a3b2a" }}>{t("inv.sansTelephone")}</Typography>}
                </Stack>
                <Stack direction="row" spacing={1}>
                  <Button size="small" variant="outlined" startIcon={<WhatsAppIcon />} disabled={!x.telephone}
                    href={x.telephone ? lienWhatsApp(x.telephone, x.texte) : undefined} target="_blank" rel="noopener"
                    onClick={() => noter(x, "whatsapp")}>WhatsApp</Button>
                  <Button size="small" variant="outlined" startIcon={<SmsIcon />} disabled={!x.telephone}
                    href={x.telephone ? lienSms(x.telephone, x.texte) : undefined} onClick={() => noter(x, "sms")}>SMS</Button>
                  {!x.telephone && (
                    <Button size="small" variant="outlined" startIcon={<MailIcon />} onClick={() => noter(x, "papier")}>
                      {t("msg.autrement")}
                    </Button>
                  )}
                </Stack>
              </Box>
            ))}
            {liste.length === 0 && <Typography sx={{ color: JOUR.encre_douce, py: 2 }}>{t("msg.personne")}</Typography>}
          </Stack>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>{t("ed.close")}</Button></DialogActions>
    </Dialog>
  );
}

function Editeur({ id, ev, m, groupes, limite, onSauve, onSupprime, t, langue }) {
  const toast = useToast();
  const [titre, setTitre] = useState(m.titre);
  const [texte, setTexte] = useState(m.texte);
  const [cible, setCible] = useState(m.cible);
  const [rappel, setRappel] = useState(m.rappel_le);
  const [avecRappel, setAvecRappel] = useState(!!m.rappel_le);
  const [apercu, setApercu] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  const zone = useRef(null);
  const modifie = titre !== m.titre || texte !== m.texte || JSON.stringify(cible) !== JSON.stringify(m.cible)
    || (avecRappel ? rappel : "") !== m.rappel_le;

  useEffect(() => {
    const minuterie = setTimeout(() => {
      apiMessages.apercu(id, texte, cible).then(setApercu).catch(() => {});
    }, 350);
    return () => clearTimeout(minuterie);
    // `limite` : changer la date limite change le texte rendu ({date_limite})
    // et fait disparaître l'avertissement « phrase trouée ».
  }, [id, texte, cible, limite]);

  const inserrerChamp = (champ) => {
    const el = zone.current;
    const r = inserer(texte, el?.selectionStart, el?.selectionEnd, champ);
    setTexte(r.texte);
    requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(r.curseur, r.curseur); } });
  };
  const basculerGroupe = (g) => setCible((c) => ({ ...c, groupes: c.groupes.includes(g)
    ? c.groupes.filter((x) => x !== g) : [...c.groupes, g].sort() }));
  const enregistrer = async () => {
    try {
      await apiMessages.modifier(id, m.id, { titre, texte, cible, rappel_le: avecRappel ? rappel : "" });
      toast(t("ed.saved")); onSauve();
    } catch (e) { toast(e.message, "error"); }
  };

  return (
    <Box component="section" aria-labelledby="t-message" sx={{ ...CARTE, flex: "999 1 460px", minWidth: 0,
      display: "flex", flexWrap: "wrap", gap: 3.5, boxSizing: "border-box" }}>
      <Stack spacing={2.25} sx={{ flex: "999 1 300px", minWidth: 0 }}>
        {m.modele ? (
          <Typography id="t-message" component="h2" sx={{ fontFamily: POLICE_TITRES, fontWeight: 400, fontSize: 30, lineHeight: 1.1 }}>
            {titre}
          </Typography>
        ) : (
          <TextField id="t-message" label={t("msg.titre")} value={titre} onChange={(e) => setTitre(e.target.value)} />
        )}
        <Stack spacing={1}>
          <Typography sx={{ fontSize: 14, fontWeight: 500 }}>{t("msg.aQui")}</Typography>
          <TextField select size="small" value={cible.reponses} sx={{ maxWidth: 320 }}
            onChange={(e) => setCible((c) => ({ ...c, reponses: e.target.value }))}
            inputProps={{ "aria-label": t("msg.aQui") }}>
            {REPONSES.map((r) => <MenuItem key={r} value={r}>{t(`msg.cible.${r}`)}</MenuItem>)}
          </TextField>
          {groupes.length > 0 && (
            <Stack direction="row" gap={0.75} flexWrap="wrap" role="group" aria-label={t("msg.groupes")}>
              {groupes.map((g) => {
                const actif = cible.groupes.includes(g);
                return (
                  <Chip key={g} label={g} clickable onClick={() => basculerGroupe(g)} aria-pressed={actif}
                    variant={actif ? "filled" : "outlined"}
                    sx={actif ? { bgcolor: JOUR.encre, color: JOUR.fond } : { borderStyle: "dashed", borderColor: "#c9a24b", color: JOUR.or_profond }} />
                );
              })}
            </Stack>
          )}
          <Typography sx={{ fontSize: 13, color: JOUR.encre_douce }}>
            {cible.groupes.length ? t("msg.groupesChoisis") : t("msg.tousGroupes")}
          </Typography>
        </Stack>
        <TextField label={t("msg.texte")} multiline minRows={6} value={texte} inputRef={zone}
          onChange={(e) => setTexte(e.target.value)} />
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center" sx={{ fontSize: 13 }}>
          <Typography component="span" sx={{ fontSize: 13, color: JOUR.encre_douce }}>{t("msg.inserer")}</Typography>
          {CHAMPS.map((c) => (
            <Button key={c} size="small" onClick={() => inserrerChamp(c)}
              sx={{ textTransform: "none", bgcolor: JOUR.fond_2, color: JOUR.encre, borderRadius: "8px", minWidth: 0, px: 1.25 }}>
              {t(`msg.champ.${c}`)}
            </Button>
          ))}
        </Stack>
        {apercu?.champs_vides?.length > 0 && (
          <Alert severity="warning">
            {t("msg.champsVides", { champs: apercu.champs_vides.map((c) => t(`msg.champ.${c}`)).join(", ") })}
          </Alert>
        )}
        <Box component="fieldset" sx={{ m: 0, p: 0, border: 0, minWidth: 0 }}>
          <Typography component="legend" sx={{ fontSize: 14, fontWeight: 500, mb: 0.5 }}>{t("msg.quand")}</Typography>
          <RadioGroup value={avecRappel ? "rappel" : "aucun"} onChange={(e) => setAvecRappel(e.target.value === "rappel")}>
            <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
              <FormControlLabel value="rappel" control={<Radio />} label={t("msg.rappel")} />
              <TextField type="date" size="small" value={rappel} disabled={!avecRappel}
                inputProps={{ "aria-label": t("msg.rappel") }} onChange={(e) => setRappel(e.target.value)} />
            </Stack>
            <FormControlLabel value="aucun" control={<Radio />} label={t("msg.sansRappel")} />
          </RadioGroup>
          <Typography sx={{ fontSize: 13, color: JOUR.encre_douce }}>{t("msg.rappelAide")}</Typography>
        </Box>
        <Stack direction="row" gap={1.25} flexWrap="wrap">
          <Button variant="contained" sx={{ ...bouton, bgcolor: JOUR.encre, "&:hover": { bgcolor: "#2c2236" } }}
            disabled={!modifie} onClick={enregistrer}>{t("ed.save")}</Button>
          <Button variant="outlined" sx={bouton} disabled={modifie} onClick={() => setEnvoi(true)}
            title={modifie ? t("msg.enregistrerDabord") : undefined}>
            {t("msg.envoyer", { n: m.destinataires - m.envoyes })}
          </Button>
          {!m.modele && <Button sx={{ color: "#8a3b2a" }} onClick={onSupprime}>{t("msg.supprimer")}</Button>}
        </Stack>
        {modifie && <Typography sx={{ fontSize: 13, color: JOUR.encre_douce }}>{t("msg.enregistrerDabord")}</Typography>}
      </Stack>
      <Telephone apercu={apercu} titre={titreFete(ev)} t={t} />
      <DialogueEnvoi id={id} message={m} ouvert={envoi} t={t} onClose={() => { setEnvoi(false); onSauve(); }} />
    </Box>
  );
}

export default function MessagesFete({ id, ev, onChange }) {
  const { t, langue } = useT();
  const toast = useToast();
  const [d, setD] = useState(null);
  const [choisi, setChoisi] = useState(null);
  const [limite, setLimite] = useState("");
  const [erreur, setErreur] = useState("");

  const charger = async () => {
    try {
      const x = await apiMessages.lister(id);
      setD(x); setLimite(x.date_limite_reponse);
      setChoisi((c) => (x.messages.some((m) => m.id === c) ? c : x.messages.find((m) => m.cle === "relance")?.id || x.messages[0]?.id));
    } catch (e) { setErreur(e.message); }
  };
  useEffect(() => { charger(); }, [id]);   // eslint-disable-line react-hooks/exhaustive-deps

  const groupes = useMemo(() => regrouper(d?.messages || []), [d]);
  if (erreur) return <Alert severity="error">{erreur}</Alert>;
  if (!d) return <CentreSpinner minHeight="30vh" />;
  const m = d.messages.find((x) => x.id === choisi);

  const sauverLimite = async (valeur) => {
    try { await api.modifierEvenement(id, { date_limite_reponse: valeur }); await charger(); onChange?.(); }
    catch (e) { toast(e.message, "error"); }
  };
  const nouveau = async () => {
    try { const r = await apiMessages.creer(id, t("msg.nouveauTitre")); await charger(); setChoisi(r.id); }
    catch (e) { toast(e.message, "error"); }
  };
  const supprimer = async () => {
    try { await apiMessages.supprimer(id, m.id); setChoisi(null); await charger(); }
    catch (e) { toast(e.message, "error"); }
  };

  return (
    <Stack spacing={3}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-end" gap={2} flexWrap="wrap">
        <Stack direction="row" gap={1.5} alignItems="center" flexWrap="wrap">
          {/* Enregistrée dès qu'elle change : choisir un jour dans le
              calendrier du navigateur ne fait pas toujours perdre le focus,
              et une date « choisie » mais jamais enregistrée laissait les
              messages avec un trou (défaut vu le 2026-11-09). */}
          <TextField type="date" size="small" label={t("msg.dateLimite")} value={limite}
            InputLabelProps={{ shrink: true }}
            onChange={(e) => {
              const v = e.target.value;
              setLimite(v);
              if (v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v)) sauverLimite(v);
            }} />
          {d.date_limite_reponse && (
            <Typography sx={{ fontSize: 14, color: JOUR.encre_douce }}>
              {formaterDateFete(d.date_limite_reponse, langue)}
            </Typography>
          )}
        </Stack>
        <Button variant="contained" sx={{ ...bouton, bgcolor: JOUR.or_profond, "&:hover": { bgcolor: "#6e500f" } }} onClick={nouveau}>
          {t("msg.ecrire")}
        </Button>
      </Stack>
      <Alert severity="info" icon={false} sx={{ bgcolor: JOUR.fond_2, color: JOUR.encre }}>{t("msg.honnete")}</Alert>

      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2.75, alignItems: "flex-start" }}>
        <Stack component="section" aria-labelledby="t-fil" spacing={1.5} sx={{ flex: "1 1 300px" }}>
          <Typography id="t-fil" component="h2" sx={{ fontSize: 13, fontWeight: 500, letterSpacing: "0.14em",
            textTransform: "uppercase", color: JOUR.or_profond }}>{t("msg.aEnvoyer")}</Typography>
          {groupes.aEnvoyer.map((x) => <Fiche key={x.id} m={x} choisi={x.id === choisi} langue={langue} t={t} aujourdhui={d.aujourdhui} onClic={() => setChoisi(x.id)} />)}
          {groupes.envoyes.length > 0 && (
            <Typography component="h2" sx={{ fontSize: 13, fontWeight: 500, letterSpacing: "0.14em", pt: 1.5,
              textTransform: "uppercase", color: JOUR.or_profond }}>{t("msg.envoyes")}</Typography>
          )}
          {groupes.envoyes.map((x) => <Fiche key={x.id} m={x} choisi={x.id === choisi} langue={langue} t={t} aujourdhui={d.aujourdhui} onClic={() => setChoisi(x.id)} />)}
        </Stack>
        {m && <Editeur key={m.id + m.texte + m.rappel_le + JSON.stringify(m.cible)} id={id} ev={ev} m={m}
          groupes={d.groupes} limite={d.date_limite_reponse} t={t} langue={langue} onSauve={charger} onSupprime={supprimer} />}
      </Box>
    </Stack>
  );
}
