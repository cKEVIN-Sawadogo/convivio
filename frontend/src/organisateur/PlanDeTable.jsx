// LE PLAN DE TABLE (ADR-006, lot 6·c).
//
// D'après la maquette « Après l'envoi · Plan de table » : à gauche les
// invités à placer, rangés par groupe ; au centre la salle (table d'honneur
// en tête, tables rondes avec leur remplissage, un onglet par espace) ; à
// droite, sur la nuit, la table choisie et ses convives (menu, allergies).
//
// Deux façons de placer, pour que personne ne soit exclu :
//   - glisser un nom sur une table (souris) ;
//   - toucher un nom, puis une table (téléphone, clavier, lecteur d'écran).
//
// Remplace components/PlanTable.jsx ; tout ce qu'il faisait est ici (ajouter
// une table, la supprimer, placer, retirer), plus le reste de la maquette.
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, IconButton, Stack, TextField, Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import {
  affecterTable, creerTablesLot, listerTables, modifierTable, placerAuto, supprimerTable,
} from "../api/client";
import { useT } from "../i18n";
import { useToast } from "../components/Toast";
import { CentreSpinner } from "../components/Loaders";
import { JOUR, NUIT, ETATS, POLICE_TITRES } from "../identite";
import { teinteGroupe } from "./invites";
import { aPlacer, espaces, etatTable, nomInvite, resumeConvive, totaux } from "./plan";

const CARTE = {
  bgcolor: JOUR.papier, border: "1px solid rgba(28,20,36,0.1)", borderRadius: "20px",
  p: 2.5, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 1.75,
};

function NomAPlacer({ inv, enMain, onPrendre, t }) {
  const c = teinteGroupe(inv.cote || "—");
  const actif = enMain === inv.id;
  return (
    <Box component="button" type="button" draggable aria-pressed={actif}
      onDragStart={(e) => { e.dataTransfer.setData("text/plain", inv.id); e.dataTransfer.effectAllowed = "move"; }}
      onClick={() => onPrendre(actif ? null : inv.id)}
      title={t("plan.prendre")}
      sx={{ font: "inherit", fontSize: 14, textAlign: "start", cursor: "grab", color: JOUR.encre,
        bgcolor: actif ? JOUR.encre : c.fond, ...(actif && { color: JOUR.fond }),
        border: `1px solid ${actif ? JOUR.encre : "rgba(28,20,36,0.12)"}`, borderRadius: "10px", px: 1.5, py: 1.1,
        "&:focus-visible": { outline: `2px solid ${JOUR.or_profond}`, outlineOffset: 2 } }}>
      {nomInvite(inv)} · {inv.places}
    </Box>
  );
}

function Rond({ table, choisie, enMain, onClic, onDepot, t }) {
  const etat = etatTable(table);
  const [survol, setSurvol] = useState(false);
  const fond = choisie ? JOUR.encre : etat === "vide" || etat === "libre" ? "transparent" : JOUR.fond_2;
  const bord = choisie ? `0 0 0 4px ${JOUR.fond}, 0 0 0 6px ${NUIT.champagne}` : "none";
  const trait = etat === "deborde" ? `2px solid ${ETATS.danger}`
    : etat === "vide" ? "1.5px dashed rgba(28,20,36,0.25)" : etat === "libre" ? "1.5px dashed #c9a24b" : "none";
  return (
    <Box component="button" type="button"
      aria-label={t("plan.rondAria", { nom: table.nom, n: table.occupation, cap: table.capacite })}
      aria-pressed={choisie}
      onClick={onClic}
      onDragOver={(e) => { e.preventDefault(); setSurvol(true); }}
      onDragLeave={() => setSurvol(false)}
      onDrop={(e) => { e.preventDefault(); setSurvol(false); onDepot(e.dataTransfer.getData("text/plain")); }}
      sx={{ font: "inherit", cursor: enMain ? "copy" : "pointer", width: "100%", maxWidth: 108, aspectRatio: "1",
        borderRadius: "50%", bgcolor: survol ? NUIT.champagne_clair : fond, color: choisie ? NUIT.champagne : JOUR.encre,
        border: trait, boxShadow: bord, boxSizing: "border-box", display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center", lineHeight: 1.1, p: 1, overflow: "hidden",
        outline: enMain ? `2px dashed ${JOUR.or_profond}` : "none", outlineOffset: 3,
        "&:focus-visible": { outline: `2px solid ${JOUR.or_profond}` } }}>
      <Typography component="span" sx={{ fontFamily: POLICE_TITRES, fontSize: table.nom.length > 9 ? 16 : 22,
        maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {table.nom.replace(/^Table\s+/i, "")}
      </Typography>
      <Typography component="span" sx={{ fontSize: 12, color: choisie ? NUIT.texte : etat === "deborde" ? ETATS.danger : JOUR.encre_douce }}>
        {table.occupation}/{table.capacite}
      </Typography>
    </Box>
  );
}

function PanneauTable({ id, table, questions, onChange, onRetirer, t }) {
  const toast = useToast();
  const [nom, setNom] = useState(table.nom);
  const [cap, setCap] = useState(table.capacite);
  const [confirmer, setConfirmer] = useState(false);
  useEffect(() => { setNom(table.nom); setCap(table.capacite); }, [table.id, table.nom, table.capacite]);
  const sauver = async (champs) => {
    try { await modifierTable(id, table.id, champs); onChange(); } catch (e) { toast(e.message, "error"); }
  };
  const libres = Math.max(0, table.capacite - table.occupation);
  const champNuit = { "& .MuiInputBase-root": { color: NUIT.texte, bgcolor: "rgba(255,255,255,0.06)" },
    "& .MuiInputLabel-root": { color: NUIT.texte_doux }, "& fieldset": { borderColor: "rgba(246,241,234,0.2)" } };
  return (
    <Box component="aside" aria-labelledby="t-table-choisie"
      sx={{ bgcolor: JOUR.encre, color: NUIT.texte, borderRadius: "20px", p: 2.75, display: "flex",
        flexDirection: "column", gap: 1.75, boxSizing: "border-box" }}>
      <Stack direction="row" justifyContent="space-between" alignItems="baseline" gap={1}>
        <Typography id="t-table-choisie" component="h2" sx={{ fontFamily: POLICE_TITRES, fontSize: 30, fontWeight: 400,
          overflowWrap: "anywhere" }}>{table.nom}</Typography>
        <Typography sx={{ fontSize: 14, color: table.occupation > table.capacite ? ETATS.danger_nuit : NUIT.champagne, whiteSpace: "nowrap" }}>
          {t("plan.surCapacite", { n: table.occupation, cap: table.capacite })}
        </Typography>
      </Stack>
      <Stack direction="row" gap={1.5}>
        <TextField size="small" label={t("plan.nomTable")} value={nom} sx={{ flex: 1, ...champNuit }}
          onChange={(e) => setNom(e.target.value)} onBlur={() => nom.trim() && nom !== table.nom && sauver({ nom })} />
        <TextField size="small" type="number" label={t("plan.capacite")} value={cap} sx={{ width: 96, ...champNuit }}
          inputProps={{ min: 1, max: 50 }} onChange={(e) => setCap(parseInt(e.target.value || "0", 10))}
          onBlur={() => cap > 0 && cap !== table.capacite && sauver({ capacite: cap })} />
      </Stack>
      <FormControlLabel sx={{ color: NUIT.texte_doux, m: 0 }}
        control={<Checkbox size="small" checked={table.honneur} sx={{ color: NUIT.texte_doux, "&.Mui-checked": { color: NUIT.champagne } }}
          onChange={(e) => sauver({ honneur: e.target.checked })} />}
        label={t("plan.honneur")} />
      <Box component="ol" sx={{ m: 0, p: 0, listStyle: "none", fontSize: 15 }}>
        {table.invites.map((i) => {
          const r = resumeConvive(i, questions);
          return (
            <Box component="li" key={i.id} sx={{ display: "flex", justifyContent: "space-between", alignItems: "center",
              gap: 1, py: 1, borderBottom: "1px solid rgba(246,241,234,0.1)" }}>
              <Stack sx={{ minWidth: 0 }}>
                <span>{nomInvite(i)}{i.places > 1 ? ` · ${i.places}` : ""}</span>
                {i.rsvp_reponse === "absent" && <Typography component="span" sx={{ fontSize: 12, color: ETATS.danger_nuit }}>{t("plan.neVientPlus")}</Typography>}
                {!i.rsvp_reponse && <Typography component="span" sx={{ fontSize: 12, color: NUIT.texte_doux }}>{t("plan.sansReponse")}</Typography>}
              </Stack>
              <Stack direction="row" alignItems="center" gap={0.5} sx={{ minWidth: 0 }}>
                <Typography component="span" sx={{ fontSize: 13, textAlign: "end",
                  color: r.notes ? NUIT.champagne : NUIT.texte_doux }}>
                  {[r.choix, r.notes].filter(Boolean).join(" · ")}
                </Typography>
                <IconButton size="small" aria-label={t("plan.retirer", { nom: nomInvite(i) })}
                  onClick={() => onRetirer(i.id)} sx={{ color: NUIT.texte_doux }}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Stack>
            </Box>
          );
        })}
        {Array.from({ length: Math.min(libres, 12) }, (_, k) => (
          <Box component="li" key={`libre-${k}`} sx={{ py: 1, color: "rgba(246,241,234,0.55)",
            borderBottom: "1px dashed rgba(246,241,234,0.2)" }}>{t("plan.placeLibre")}</Box>
        ))}
      </Box>
      <Typography sx={{ fontSize: 13, color: NUIT.texte_doux }}>{t("plan.auScan", { nom: table.nom })}</Typography>
      <Box>
        <Button size="small" onClick={() => setConfirmer(true)} sx={{ color: ETATS.danger_nuit }}>{t("plan.supprimerTable")}</Button>
      </Box>
      <Dialog open={confirmer} onClose={() => setConfirmer(false)}>
        <DialogTitle>{t("plan.supprimerQ", { nom: table.nom })}</DialogTitle>
        <DialogContent><Typography>{t("plan.supprimerAide")}</Typography></DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmer(false)}>{t("ed.cancel")}</Button>
          <Button color="error" variant="contained" onClick={async () => {
            setConfirmer(false);
            try { await supprimerTable(id, table.id); onChange(true); } catch (e) { toast(e.message, "error"); }
          }}>{t("ed.delete")}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

function DialogueTables({ ouvert, onClose, onCreer, espacesConnus, t }) {
  const [f, setF] = useState({ nombre: 10, capacite: 10, espace: "" });
  return (
    <Dialog open={ouvert} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{t("plan.ajouterTables")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} mt={1}>
          <TextField type="number" label={t("plan.nombre")} value={f.nombre} inputProps={{ min: 1, max: 100 }}
            onChange={(e) => setF({ ...f, nombre: Math.max(1, parseInt(e.target.value || "1", 10)) })} />
          <TextField type="number" label={t("plan.placesParTable")} value={f.capacite} inputProps={{ min: 1, max: 50 }}
            onChange={(e) => setF({ ...f, capacite: Math.max(1, parseInt(e.target.value || "1", 10)) })} />
          <TextField label={t("plan.espace")} helperText={t("plan.espaceAide")} value={f.espace}
            inputProps={{ list: "espaces-connus" }} onChange={(e) => setF({ ...f, espace: e.target.value })} />
          <datalist id="espaces-connus">{espacesConnus.filter(Boolean).map((e) => <option key={e} value={e} />)}</datalist>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t("ed.cancel")}</Button>
        <Button variant="contained" onClick={() => onCreer(f)}>{t("ed.add")}</Button>
      </DialogActions>
    </Dialog>
  );
}

// La version imprimée : seule visible à l'impression (« Imprimer le plan »).
function PlanImprime({ tables, titre, t }) {
  return (
    <Box sx={{ display: "none", displayPrint: "block", color: "#000" }}>
      <Typography component="h1" sx={{ fontFamily: POLICE_TITRES, fontSize: 28, mb: 2 }}>{titre}</Typography>
      <Box sx={{ columns: 2, columnGap: 6 }}>
        {tables.map((tb) => (
          <Box key={tb.id} sx={{ breakInside: "avoid", mb: 2 }}>
            <Typography sx={{ fontWeight: 600 }}>{tb.nom} · {t("plan.surCapacite", { n: tb.occupation, cap: tb.capacite })}</Typography>
            {tb.invites.filter((i) => i.rsvp_reponse !== "absent").map((i) => (
              <Typography key={i.id} sx={{ fontSize: 13 }}>{nomInvite(i)}{i.places > 1 ? ` (${i.places})` : ""}</Typography>
            ))}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export default function PlanDeTable({ id, ev }) {
  const { t } = useT();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [erreur, setErreur] = useState("");
  const [choisie, setChoisie] = useState(null);
  const [enMain, setEnMain] = useState(null);
  const [espace, setEspace] = useState(null);
  const [dlgTables, setDlgTables] = useState(false);
  const [voirAttente, setVoirAttente] = useState(false);
  const [auto, setAuto] = useState(false);

  const recharger = useCallback(async (oublierChoix = false) => {
    try {
      const d = await listerTables(id);
      setData(d);
      if (oublierChoix) setChoisie(null);
    } catch (e) { setErreur(e.message); }
  }, [id]);
  useEffect(() => { recharger(); }, [recharger]);

  const lesEspaces = useMemo(() => (data ? espaces(data.tables) : []), [data]);
  const espaceActif = espace ?? lesEspaces[0] ?? "";

  if (erreur) return <Alert severity="error">{erreur}</Alert>;
  if (!data) return <CentreSpinner minHeight="30vh" />;

  const ap = aPlacer(data.non_places);
  const tot = totaux(data.tables, data.non_places);
  const dansEspace = data.tables.filter((tb) => (tb.espace || "") === espaceActif);
  const honneur = dansEspace.filter((tb) => tb.honneur);
  const rondes = dansEspace.filter((tb) => !tb.honneur);
  const tableChoisie = data.tables.find((tb) => tb.id === choisie) || null;

  const placer = async (inviteId, tableId) => {
    if (!inviteId) return;
    setEnMain(null);
    try { await affecterTable(id, inviteId, tableId); await recharger(); setChoisie(tableId || choisie); }
    catch (e) { toast(e.message, "error"); }
  };
  const clicTable = (tb) => (enMain ? placer(enMain, tb.id) : setChoisie(tb.id === choisie ? null : tb.id));
  const placerTout = async () => {
    setAuto(true);
    try {
      const r = await placerAuto(id);
      await recharger();
      toast(r.restes ? t("plan.autoReste", { n: r.places, reste: r.personnes_restantes }) : t("plan.autoOk", { n: r.places }));
    } catch (e) { toast(e.message, "error"); } finally { setAuto(false); }
  };
  const creerTables = async (f) => {
    setDlgTables(false);
    try { await creerTablesLot(id, f); setEspace(f.espace.trim()); await recharger(); }
    catch (e) { toast(e.message, "error"); }
  };
  const bouton = { borderRadius: 999, whiteSpace: "nowrap" };
  const titre = ev?.titre || [ev?.nom_marie, ev?.nom_mariee].filter(Boolean).join(" & ");

  return (
    <>
      <PlanImprime tables={data.tables} titre={`${t("fete.nav.plan")} · ${titre}`} t={t} />
      <Stack spacing={2.5} sx={{ displayPrint: "none" }}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-end" gap={1.5} flexWrap="wrap">
          <Typography sx={{ color: JOUR.encre_douce, fontSize: 15 }}>
            {t("plan.resume", { places: tot.places, attendus: tot.attendus, tables: tot.tables })} · {t("plan.mode")}
          </Typography>
          <Stack direction="row" gap={1} flexWrap="wrap">
            <Button variant="outlined" sx={bouton} onClick={() => setDlgTables(true)}>{t("plan.ajouterTables")}</Button>
            <Button variant="outlined" sx={bouton} disabled={auto || !ap.groupes.length || !data.tables.length}
              onClick={placerTout}>{t("plan.auto")}</Button>
            <Button variant="contained" sx={{ ...bouton, bgcolor: JOUR.encre, "&:hover": { bgcolor: "#2c2236" } }}
              disabled={!data.tables.length} onClick={() => window.print()}>{t("plan.imprimer")}</Button>
          </Stack>
        </Stack>

        {enMain && (
          <Alert severity="info" action={<Button color="inherit" onClick={() => setEnMain(null)}>{t("ed.cancel")}</Button>}>
            {t("plan.enMain", { nom: nomInvite(data.non_places.concat(data.tables.flatMap((tb) => tb.invites)).find((i) => i.id === enMain) || {}) })}
          </Alert>
        )}

        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2.25, alignItems: "stretch" }}>
          <Box component="section" aria-labelledby="t-aplacer" sx={{ ...CARTE, flex: "1 1 230px" }}>
            <Typography id="t-aplacer" component="h2" sx={{ fontSize: 16, fontWeight: 500 }}>
              {t("plan.aPlacer", { n: ap.personnes })}
            </Typography>
            {ap.groupes.length === 0 && <Typography sx={{ color: JOUR.encre_douce, fontSize: 14 }}>{t("plan.toutPlace")}</Typography>}
            {ap.groupes.map((g) => (
              <Stack key={g.groupe} spacing={0.75}>
                <Typography component="h3" sx={{ fontSize: 12, letterSpacing: "0.14em", textTransform: "uppercase",
                  color: teinteGroupe(g.groupe || "—").texte }}>
                  {(g.groupe || t("plan.sansGroupe"))} · {g.places}
                </Typography>
                {g.invites.map((i) => <NomAPlacer key={i.id} inv={i} enMain={enMain} onPrendre={setEnMain} t={t} />)}
              </Stack>
            ))}
            {ap.enAttente.length > 0 && (
              <Box>
                <Button size="small" onClick={() => setVoirAttente((v) => !v)} aria-expanded={voirAttente}
                  sx={{ color: JOUR.or_profond, px: 0 }}>
                  {t("plan.enAttente", { n: ap.enAttente.length })}
                </Button>
                {voirAttente && (
                  <Stack spacing={0.75} mt={0.5}>
                    {ap.enAttente.map((i) => <NomAPlacer key={i.id} inv={i} enMain={enMain} onPrendre={setEnMain} t={t} />)}
                  </Stack>
                )}
              </Box>
            )}
          </Box>

          <Box component="section" aria-labelledby="t-salle" sx={{ ...CARTE, flex: "999 1 460px", minWidth: 0, gap: 2.5 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1.5} flexWrap="wrap">
              <Typography id="t-salle" component="h2" sx={{ fontSize: 16, fontWeight: 500 }}>
                {espaceActif || t("plan.salle")}
              </Typography>
              {lesEspaces.length > 1 && (
                <Box role="group" aria-label={t("plan.espaces")} sx={{ display: "flex", bgcolor: JOUR.fond_2, borderRadius: 999, p: 0.5, flexWrap: "wrap" }}>
                  {lesEspaces.map((e) => (
                    <Button key={e || "-"} size="small" aria-pressed={e === espaceActif} onClick={() => setEspace(e)}
                      sx={{ ...bouton, color: e === espaceActif ? JOUR.fond : JOUR.encre, bgcolor: e === espaceActif ? JOUR.encre : "transparent",
                        "&:hover": { bgcolor: e === espaceActif ? JOUR.encre : JOUR.papier } }}>
                      {e || t("plan.salle")}
                    </Button>
                  ))}
                </Box>
              )}
            </Stack>
            {data.tables.length === 0 ? (
              <Stack spacing={1.5} alignItems="flex-start">
                <Typography sx={{ color: JOUR.encre_douce }}>{t("pt.noTables")}</Typography>
                <Button variant="contained" sx={bouton} onClick={() => setDlgTables(true)}>{t("plan.ajouterTables")}</Button>
              </Stack>
            ) : (
              <>
                {honneur.map((tb) => (
                  <Box key={tb.id} component="button" type="button" onClick={() => clicTable(tb)}
                    aria-pressed={tb.id === choisie}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => { e.preventDefault(); placer(e.dataTransfer.getData("text/plain"), tb.id); }}
                    sx={{ font: "inherit", cursor: "pointer", alignSelf: "center", width: "60%", minWidth: 220, height: 48,
                      borderRadius: "12px", bgcolor: JOUR.encre, color: NUIT.champagne, border: 0,
                      boxShadow: tb.id === choisie ? `0 0 0 4px ${JOUR.fond}, 0 0 0 6px ${NUIT.champagne}` : "none",
                      fontSize: 13, letterSpacing: "0.14em", textTransform: "uppercase" }}>
                    {tb.nom} · {tb.occupation}/{tb.capacite}
                  </Box>
                ))}
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(3, minmax(0,1fr))", sm: "repeat(4, minmax(0,1fr))" },
                  gap: "22px 18px", justifyItems: "center" }}>
                  {rondes.map((tb) => (
                    <Rond key={tb.id} table={tb} choisie={tb.id === choisie} enMain={enMain} t={t}
                      onClic={() => clicTable(tb)} onDepot={(inviteId) => placer(inviteId, tb.id)} />
                  ))}
                </Box>
                <Stack direction="row" gap={2.25} flexWrap="wrap" justifyContent="center" sx={{ fontSize: 13, color: JOUR.encre_douce }}>
                  {[["complete", { bgcolor: JOUR.fond_2 }], ["libre", { border: "1.5px dashed #c9a24b" }],
                    ["deborde", { border: `2px solid ${ETATS.danger}` }]].map(([k, st]) => (
                    <span key={k}><Box component="span" aria-hidden sx={{ display: "inline-block", width: 12, height: 12, borderRadius: "50%",
                      mr: 0.75, verticalAlign: "-2px", boxSizing: "border-box", ...st }} />{t(`plan.legende.${k}`)}</span>
                  ))}
                </Stack>
              </>
            )}
          </Box>

          <Box sx={{ flex: "1 1 270px", display: "flex", flexDirection: "column" }}>
            {tableChoisie ? (
              <PanneauTable id={id} table={tableChoisie} questions={data.questions} t={t}
                onChange={recharger} onRetirer={(inviteId) => placer(inviteId, null)} />
            ) : (
              <Box sx={{ bgcolor: JOUR.encre, color: NUIT.texte_doux, borderRadius: "20px", p: 2.75, fontSize: 15 }}>
                {t("plan.choisirTable")}
              </Box>
            )}
          </Box>
        </Box>
      </Stack>
      <DialogueTables ouvert={dlgTables} onClose={() => setDlgTables(false)} onCreer={creerTables}
        espacesConnus={lesEspaces} t={t} />
    </>
  );
}
