// INVITÉS ET RÉPONSES (ADR-006, lot 6·b).
//
// D'après la maquette « Après l'envoi · Invités et réponses » : des filtres
// par réponse avec leur compte, une recherche, la sélection groupée
// (relancer, changer de groupe), et pour chaque invité son groupe, l'état de
// sa carte (envoyée par où, ouverte quand), ses places et sa réponse.
//
// Remplace l'ancien onglet « Invités » (OngletInvites, panneauxFete.jsx) ;
// tout ce qu'il faisait est ici : ajouter, importer, reprendre d'une autre
// fête, exporter, chercher, supprimer — plus modifier, noter une réponse,
// relancer et changer de groupe, qui n'existaient pas.
//
// « Relancer » n'envoie RIEN tout seul : chaque bouton ouvre la messagerie de
// l'organisateur avec le message prêt (Convivio n'envoie pas de messages en
// masse, ADR-006 §3 bis). Le message est dans la langue de la FÊTE.
import { useEffect, useMemo, useState } from "react";
import {
  Alert, Autocomplete, Box, Button, Checkbox, Dialog, DialogActions, DialogContent,
  DialogTitle, IconButton, ListItemIcon, Menu, MenuItem, Stack, TextField, Typography,
  ToggleButton, ToggleButtonGroup,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DownloadIcon from "@mui/icons-material/Download";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import SmsIcon from "@mui/icons-material/Sms";
import EditIcon from "@mui/icons-material/EditOutlined";
import HowToRegIcon from "@mui/icons-material/HowToRegOutlined";
import MailIcon from "@mui/icons-material/MarkunreadMailboxOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import CheckIcon from "@mui/icons-material/Check";
import {
  api, changerGroupe, exporterInvitesCsv, listerRelances, modifierInvite, noterEnvoi,
  noterReponse, supprimerInvite,
} from "../api/client";
import { useT } from "../i18n";
import { useToast } from "../components/Toast";
import ImportInvites from "../components/ImportInvites";
import ReprendreInvites from "../components/ReprendreInvites";
import { JOUR, ETATS } from "../identite";
import {
  FILTRES, compter, etatCarte, filtrer, groupes, lienSms, lienWhatsApp, nomComplet,
  peutRelancer, places, teinteGroupe,
} from "./invites";
import { ilYa } from "./temps";

const CACHE = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" };

function Pastille({ groupe }) {
  if (!groupe) return <Typography component="span" sx={{ color: JOUR.encre_douce }}>—</Typography>;
  const c = teinteGroupe(groupe);
  return (
    <Box component="span" sx={{ fontSize: 13, bgcolor: c.fond, color: c.texte, borderRadius: 999,
      px: 1.25, py: 0.5, whiteSpace: "nowrap" }}>{groupe}</Box>
  );
}

function Carte({ i, t, langue }) {
  const e = etatCarte(i);
  const quand = e.le ? ilYa(e.le, langue) : "";
  if (e.cle === "ouverte") return t("inv.carte.ouverte", { n: e.n, quand });
  if (e.cle === "papier") return t("inv.carte.papier");
  if (e.cle === "repondu") return t("inv.carte.repondu");
  if (e.cle === "envoyee") return t("inv.carte.envoyee");
  return t("inv.carte.pas_envoyee");
}

function Reponse({ i, t }) {
  const r = i.statut === "arrive" ? "arrive"
    : i.rsvp_reponse === "present" ? "present" : i.rsvp_reponse === "absent" ? "absent" : "attente";
  const couleur = { arrive: ETATS.ok, present: JOUR.or_profond, absent: ETATS.danger, attente: JOUR.encre_douce }[r];
  return (
    <Stack sx={{ lineHeight: 1.3 }}>
      <Typography component="span" sx={{ color: couleur, fontWeight: 500, fontSize: 15 }}>
        {t(`inv.reponse.${r}`)}
      </Typography>
      {i.reponse_par === "organisateur" && (
        <Typography component="span" sx={{ fontSize: 12, color: JOUR.encre_douce }}>{t("inv.reponse.parVous")}</Typography>
      )}
    </Stack>
  );
}

function DialogueInvite({ id, ev, invite, tous, ouvert, onClose, onChange }) {
  const { t } = useT();
  const [f, setF] = useState({});
  const [err, setErr] = useState("");
  useEffect(() => {
    if (ouvert) {
      setErr("");
      setF(invite ? { nom: invite.nom, prenom: invite.prenom, cote: invite.cote, telephone: invite.telephone,
        accompagnants_max: invite.accompagnants_max || 0 } : { accompagnants_max: 0 });
    }
  }, [ouvert, invite]);
  const enregistrer = async () => {
    setErr("");
    try {
      if (invite) await modifierInvite(id, invite.id, f);
      else await api.ajouterInvite(id, f);
      onClose(); onChange();
    } catch (e) { setErr(e.message); }
  };
  return (
    <Dialog open={ouvert} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{invite ? t("inv.dlgModifier", { nom: nomComplet(invite) }) : t("inv.ajouter")}</DialogTitle>
      <DialogContent>
        {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
        <Stack spacing={2} mt={1}>
          <TextField label={t("ed.colFirst")} value={f.prenom || ""} onChange={(e) => setF({ ...f, prenom: e.target.value })} />
          <TextField label={t("ed.colName")} required value={f.nom || ""} onChange={(e) => setF({ ...f, nom: e.target.value })} />
          <Autocomplete freeSolo options={groupes(tous)} value={f.cote || ""}
            onInputChange={(_, v) => setF((x) => ({ ...x, cote: v }))}
            renderInput={(p) => <TextField {...p} label={t("inv.groupe")} helperText={t("inv.groupeAide")} />} />
          <TextField label={t("ed.phone")} value={f.telephone || ""} inputMode="tel"
            onChange={(e) => setF({ ...f, telephone: e.target.value })} />
          <TextField label={t("ed.fCompanions")} type="number" helperText={t("ed.fCompanionsHelp")}
            value={f.accompagnants_max ?? 0} inputProps={{ min: 0, max: 20 }}
            onChange={(e) => setF({ ...f, accompagnants_max: Math.max(0, parseInt(e.target.value || "0", 10)) })} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t("ed.cancel")}</Button>
        <Button variant="contained" onClick={enregistrer} disabled={!(f.nom || "").trim()}>
          {invite ? t("ed.save") : t("ed.add")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function DialogueReponse({ id, invite, onClose, onChange }) {
  const { t } = useT();
  const toast = useToast();
  const [r, setR] = useState("present");
  const [nb, setNb] = useState(0);
  useEffect(() => {
    if (invite) { setR(invite.rsvp_reponse || "present"); setNb(invite.rsvp_nb || 0); }
  }, [invite]);
  const max = invite?.accompagnants_max || 0;
  const noter = async (reponse) => {
    try { await noterReponse(id, invite.id, reponse, nb); onClose(); onChange(); }
    catch (e) { toast(e.message, "error"); }
  };
  return (
    <Dialog open={!!invite} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{invite && t("inv.dlgReponse", { nom: nomComplet(invite) })}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} mt={1}>
          <ToggleButtonGroup exclusive value={r} onChange={(_, v) => v && setR(v)} fullWidth>
            <ToggleButton value="present">{t("inv.reponse.present")}</ToggleButton>
            <ToggleButton value="absent">{t("inv.reponse.absent")}</ToggleButton>
          </ToggleButtonGroup>
          {r === "present" && max > 0 && (
            <TextField type="number" label={t("inv.accompagnants", { n: max })} value={nb}
              inputProps={{ min: 0, max }} onChange={(e) => setNb(Math.max(0, Math.min(max, parseInt(e.target.value || "0", 10))))} />
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ justifyContent: "space-between" }}>
        {invite?.rsvp_reponse
          ? <Button color="error" onClick={() => noter("")}>{t("inv.effacer")}</Button> : <span />}
        <Stack direction="row" spacing={1}>
          <Button onClick={onClose}>{t("ed.cancel")}</Button>
          <Button variant="contained" onClick={() => noter(r)}>{t("ed.save")}</Button>
        </Stack>
      </DialogActions>
    </Dialog>
  );
}

function DialogueGroupe({ id, ids, tous, onClose, onChange }) {
  const { t } = useT();
  const toast = useToast();
  const [cote, setCote] = useState("");
  useEffect(() => { if (ids) setCote(""); }, [ids]);
  const appliquer = async () => {
    try { await changerGroupe(id, ids, cote); onClose(); onChange(); }
    catch (e) { toast(e.message, "error"); }
  };
  return (
    <Dialog open={!!ids} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{ids && t("inv.dlgGroupe", { n: ids.length })}</DialogTitle>
      <DialogContent>
        <Autocomplete freeSolo options={groupes(tous)} inputValue={cote} onInputChange={(_, v) => setCote(v)}
          renderInput={(p) => <TextField {...p} autoFocus label={t("inv.groupe")} helperText={t("inv.groupeAide")} sx={{ mt: 1 }} />} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t("ed.cancel")}</Button>
        <Button variant="contained" onClick={appliquer}>{t("inv.appliquer")}</Button>
      </DialogActions>
    </Dialog>
  );
}

function DialogueRelance({ id, cibles, onClose, onChange }) {
  const { t } = useT();
  const [messages, setMessages] = useState(null);
  const [faits, setFaits] = useState(new Set());
  useEffect(() => {
    if (!cibles) return;
    setFaits(new Set());
    listerRelances(id).then((r) => setMessages(Object.fromEntries(r.invites.map((x) => [x.id, x.message]))))
      .catch(() => setMessages({}));
  }, [cibles, id]);
  const fermer = () => { onClose(); if (faits.size) onChange(); };
  const envoyer = (i, canal) => {
    noterEnvoi(id, i.id, canal);
    setFaits((s) => new Set(s).add(i.id));
  };
  return (
    <Dialog open={!!cibles} onClose={fermer} fullWidth maxWidth="sm">
      <DialogTitle>{cibles && t("inv.dlgRelance", { n: cibles.length })}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ color: JOUR.encre_douce, mb: 2 }}>{t("inv.dlgRelanceAide")}</Typography>
        <Stack component="ul" spacing={1} sx={{ listStyle: "none", m: 0, p: 0 }}>
          {(cibles || []).map((i) => {
            const msg = messages?.[i.id];
            return (
              <Box component="li" key={i.id} sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap",
                justifyContent: "space-between", py: 1, borderBottom: "1px solid rgba(28,20,36,0.08)" }}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
                  {faits.has(i.id) && <CheckIcon fontSize="small" sx={{ color: ETATS.ok }} aria-label={t("inv.fait")} />}
                  <Typography noWrap>{nomComplet(i)}</Typography>
                </Stack>
                <Stack direction="row" spacing={1}>
                  <Button size="small" variant="outlined" startIcon={<WhatsAppIcon />} disabled={!msg}
                    href={msg ? lienWhatsApp(i.telephone, msg) : undefined} target="_blank" rel="noopener"
                    onClick={() => envoyer(i, "whatsapp")}>WhatsApp</Button>
                  <Button size="small" variant="outlined" startIcon={<SmsIcon />} disabled={!msg}
                    href={msg ? lienSms(i.telephone, msg) : undefined} onClick={() => envoyer(i, "sms")}>SMS</Button>
                </Stack>
              </Box>
            );
          })}
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={fermer}>{t("ed.close")}</Button></DialogActions>
    </Dialog>
  );
}

export default function ListeInvites({ id, ev, invites, onChange }) {
  const { t, langue } = useT();
  const toast = useToast();
  const [filtre, setFiltre] = useState("tous");
  const [recherche, setRecherche] = useState("");
  const [choisis, setChoisis] = useState(new Set());
  const [edition, setEdition] = useState({ ouvert: false, invite: null });
  const [aNoter, setANoter] = useState(null);
  const [groupeIds, setGroupeIds] = useState(null);
  const [relance, setRelance] = useState(null);
  const [aSupprimer, setASupprimer] = useState(null);
  const [menu, setMenu] = useState(null);   // { ancre, invite }

  const n = useMemo(() => compter(invites), [invites]);
  const liste = useMemo(() => filtrer(invites, filtre, recherche), [invites, filtre, recherche]);
  // La sélection ne garde que des invités encore visibles et existants.
  const selection = liste.filter((i) => choisis.has(i.id));
  const relancables = selection.filter(peutRelancer);
  const quotaAtteint = invites.length >= (ev?.quota_invites || 0);
  const tousCoches = liste.length > 0 && selection.length === liste.length;

  const basculer = (i) => setChoisis((s) => { const x = new Set(s); x.has(i.id) ? x.delete(i.id) : x.add(i.id); return x; });
  const toutBasculer = () => setChoisis(tousCoches ? new Set() : new Set(liste.map((i) => i.id)));

  const supprimer = async () => {
    const i = aSupprimer; setASupprimer(null);
    try { await supprimerInvite(id, i.id); toast(t("ed.guestDeleted", { name: nomComplet(i) })); onChange(); }
    catch (e) { toast(e.message, "error"); }
  };
  const papier = async (i) => { await noterEnvoi(id, i.id, "papier"); onChange(); };

  const bouton = { borderRadius: 999, whiteSpace: "nowrap" };

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1.5} flexWrap="wrap">
        <Typography variant="body2" sx={{ color: JOUR.encre_douce }}>
          {t("ed.guestsCount", { n: invites.length, quota: ev?.quota_invites, plan: ev?.plan })}
        </Typography>
        <Stack direction="row" gap={1} flexWrap="wrap">
          <Button variant="outlined" startIcon={<DownloadIcon />} sx={bouton} disabled={!invites.length}
            onClick={async () => { try { await exporterInvitesCsv(id); } catch (e) { toast(e.message, "error"); } }}>
            {t("inv.exporter")}
          </Button>
          <ReprendreInvites id={id} onChange={onChange} />
          <ImportInvites id={id} onChange={onChange} />
          <Button variant="contained" startIcon={<AddIcon />} sx={bouton} disabled={quotaAtteint}
            onClick={() => setEdition({ ouvert: true, invite: null })}>
            {t("inv.ajouter")}
          </Button>
        </Stack>
      </Stack>
      {quotaAtteint && <Alert severity="warning">{t("ed.quotaReached")}</Alert>}

      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1.5} flexWrap="wrap">
        <Box role="group" aria-label={t("inv.filtrer")} sx={{ display: "flex", gap: 0.75, flexWrap: "wrap" }}>
          {FILTRES.map((f) => {
            const actif = f === filtre;
            const alerte = f === "sans_contact" && n[f] > 0 && !actif;
            return (
              <Button key={f} aria-pressed={actif} onClick={() => setFiltre(f)}
                sx={{ ...bouton, textTransform: "none", fontWeight: actif ? 500 : 400, px: 2,
                  color: actif ? JOUR.fond : alerte ? "#8a3b2a" : JOUR.encre,
                  bgcolor: actif ? JOUR.encre : alerte ? "#fbeee6" : JOUR.papier,
                  border: `1px solid ${actif ? JOUR.encre : alerte ? "#f0cdbd" : "rgba(28,20,36,0.15)"}`,
                  "&:hover": { bgcolor: actif ? JOUR.encre : JOUR.fond_2 } }}>
                {t(`inv.filtre.${f}`)} · {n[f]}
              </Button>
            );
          })}
        </Box>
        <TextField size="small" type="search" placeholder={t("inv.chercher")} value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          inputProps={{ "aria-label": t("inv.chercher") }}
          sx={{ width: { xs: "100%", sm: 260 }, "& .MuiOutlinedInput-root": { borderRadius: 999, bgcolor: JOUR.papier } }} />
      </Stack>

      {selection.length > 0 && (
        <Box role="region" aria-label={t("inv.actionGroupee")}
          sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1.5, flexWrap: "wrap",
            bgcolor: JOUR.fond_2, borderRadius: "14px", px: 2.25, py: 1.5 }}>
          <Typography>
            <strong style={{ fontWeight: 500 }}>{t("inv.selection", { n: selection.length })}</strong>
            {relancables.length > 0 && ` · ${t("inv.selectionAide", { n: relancables.length })}`}
          </Typography>
          <Stack direction="row" gap={1} flexWrap="wrap">
            <Button variant="contained" sx={{ ...bouton, bgcolor: JOUR.encre, "&:hover": { bgcolor: "#2c2236" } }}
              disabled={!relancables.length} onClick={() => setRelance(relancables)}>
              {t("inv.relancer")}
            </Button>
            <Button variant="outlined" sx={bouton} onClick={() => setGroupeIds(selection.map((i) => i.id))}>
              {t("inv.changerGroupe")}
            </Button>
            <Button sx={bouton} onClick={() => setChoisis(new Set())}>{t("inv.deselectionner")}</Button>
          </Stack>
        </Box>
      )}

      <Box sx={{ overflowX: "auto", bgcolor: JOUR.papier, border: "1px solid rgba(28,20,36,0.1)", borderRadius: "20px" }}>
        <Box component="table" sx={{ width: "100%", minWidth: 900, borderCollapse: "collapse", fontSize: 15, textAlign: "start",
          "& th": { fontWeight: 500, fontSize: 14, color: JOUR.encre_douce, bgcolor: "#fbf7f0", textAlign: "start" },
          "& th, & td": { px: 2.25, py: 1.5 }, "& tbody tr": { borderTop: "1px solid rgba(28,20,36,0.08)" } }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: 40 }}>
                <Checkbox size="small" checked={tousCoches} indeterminate={selection.length > 0 && !tousCoches}
                  onChange={toutBasculer} inputProps={{ "aria-label": t("inv.toutSelectionner") }} />
              </th>
              <th scope="col">{t("inv.col.invite")}</th>
              <th scope="col">{t("inv.col.groupe")}</th>
              <th scope="col">{t("inv.col.carte")}</th>
              <th scope="col">{t("inv.col.places")}</th>
              <th scope="col">{t("inv.col.envoi")}</th>
              <th scope="col">{t("inv.col.reponse")}</th>
              <th scope="col"><Box component="span" sx={CACHE}>{t("inv.col.actions")}</Box></th>
            </tr>
          </thead>
          <tbody>
            {liste.map((i) => {
              const coche = choisis.has(i.id);
              return (
                <Box component="tr" key={i.id} sx={{ bgcolor: coche ? "#fffcf6" : "transparent" }}>
                  <td><Checkbox size="small" checked={coche} onChange={() => basculer(i)}
                    inputProps={{ "aria-label": t("inv.selectionner", { nom: nomComplet(i) }) }} /></td>
                  <td>
                    <Stack sx={{ lineHeight: 1.3 }}>
                      <span>{nomComplet(i)}</span>
                      {!i.telephone && <Typography component="span" sx={{ fontSize: 12, color: "#8a3b2a" }}>{t("inv.sansTelephone")}</Typography>}
                    </Stack>
                  </td>
                  <td><Pastille groupe={i.cote} /></td>
                  <Box component="td" sx={{ color: JOUR.encre_douce }}><Carte i={i} t={t} langue={langue} /></Box>
                  <td>{places(i)}</td>
                  <Box component="td" sx={{ color: JOUR.encre_douce }}>{i.envoyee_par ? t(`inv.canal.${i.envoyee_par}`) : "—"}</Box>
                  <td><Reponse i={i} t={t} /></td>
                  <Box component="td" sx={{ whiteSpace: "nowrap", textAlign: "end" }}>
                    {peutRelancer(i) && (
                      <Button size="small" sx={{ color: JOUR.or_profond, fontWeight: 500 }} onClick={() => setRelance([i])}>
                        {t("inv.relancer")}
                      </Button>
                    )}
                    <IconButton size="small" aria-label={t("inv.plus", { nom: nomComplet(i) })}
                      onClick={(e) => setMenu({ ancre: e.currentTarget, invite: i })}>
                      <MoreVertIcon fontSize="small" />
                    </IconButton>
                  </Box>
                </Box>
              );
            })}
            {liste.length === 0 && (
              <tr><Box component="td" colSpan={8} sx={{ textAlign: "center", color: JOUR.encre_douce, py: 4 }}>
                {invites.length === 0 ? t("ed.noGuests") : t("inv.aucun")}
              </Box></tr>
            )}
          </tbody>
        </Box>
      </Box>
      <Typography variant="body2" sx={{ color: JOUR.encre_douce }}>{t("inv.notePapier")}</Typography>

      <Menu anchorEl={menu?.ancre} open={!!menu} onClose={() => setMenu(null)}>
        {[
          ["noter", <HowToRegIcon fontSize="small" />, () => setANoter(menu.invite)],
          ["papier", <MailIcon fontSize="small" />, () => papier(menu.invite)],
          ["modifier", <EditIcon fontSize="small" />, () => setEdition({ ouvert: true, invite: menu.invite })],
          ["supprimer", <DeleteOutlineIcon fontSize="small" color="error" />, () => setASupprimer(menu.invite)],
        ].map(([cle, icone, action]) => (
          <MenuItem key={cle} onClick={() => { action(); setMenu(null); }}>
            <ListItemIcon>{icone}</ListItemIcon>{t(`inv.menu.${cle}`)}
          </MenuItem>
        ))}
      </Menu>

      <DialogueInvite id={id} ev={ev} invite={edition.invite} tous={invites} ouvert={edition.ouvert}
        onClose={() => setEdition({ ouvert: false, invite: null })} onChange={onChange} />
      <DialogueReponse id={id} invite={aNoter} onClose={() => setANoter(null)} onChange={onChange} />
      <DialogueGroupe id={id} ids={groupeIds} tous={invites} onClose={() => setGroupeIds(null)}
        onChange={() => { setChoisis(new Set()); onChange(); }} />
      <DialogueRelance id={id} cibles={relance} onClose={() => setRelance(null)} onChange={onChange} />
      <Dialog open={!!aSupprimer} onClose={() => setASupprimer(null)}>
        <DialogTitle>{t("ed.deleteGuestQ")}</DialogTitle>
        <DialogContent>
          <Typography>{t("ed.deleteGuestBody", { name: aSupprimer ? nomComplet(aSupprimer) : "" })}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setASupprimer(null)}>{t("ed.cancel")}</Button>
          <Button color="error" variant="contained" onClick={supprimer}>{t("ed.delete")}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
