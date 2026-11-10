// LE TABLEAU DE BORD DE LA FÊTE (ADR-006, lot 6·a).
//
// D'après la maquette « Après l'envoi · Tableau de bord » validée par
// Christian : les réponses, ce qui reste à faire, qui vient de répondre, ce
// qu'il faut dire au traiteur. Les chiffres viennent de
// backend/tableau_bord.py ; ici on ne calcule rien qui puisse diverger.
//
// Écarts VOULUS avec la maquette, parce que la maquette décrivait des
// fonctions qui n'existent pas encore (registre des promesses, lot 6) :
// pas de « relance prévue le 16 avril » (aucune relance automatique), pas de
// « date limite » des réponses, pas d'envoi au traiteur par courriel — on
// télécharge la liste. Afficher une relance qui ne partira pas ferait
// attendre l'organisateur pour rien.
import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Alert, Box, Button, Link, Skeleton, Stack, Typography } from "@mui/material";
import { api, exporterInvitesCsv } from "../api/client";
import { useT } from "../i18n";
import { useToast } from "../components/Toast";
import { JOUR, NUIT, ETATS, POLICE_TITRES } from "../identite";
import { A_FAIRE, adresse, tachesAFaire } from "./sections";
import { aujourdhui, ilYa } from "./temps";
import { formaterDateFete } from "../utils/dateFete";
import { adresseEtape, etapeSuivante } from "./creation/etapes";

export const CARTE_JOUR = {
  bgcolor: JOUR.papier, border: "1px solid rgba(28,20,36,0.1)", borderRadius: "22px",
  p: { xs: 2.5, md: 3.5 }, display: "flex", flexDirection: "column", gap: 2,
};

const CHIFFRE = { fontFamily: POLICE_TITRES, fontSize: 52, lineHeight: 1 };

function Chiffre({ n, libelle, aide }) {
  return (
    <Stack>
      <Typography component="span" sx={CHIFFRE}>{n}</Typography>
      <Typography component="span" sx={{ fontSize: 15 }}>{libelle}</Typography>
      {aide && <Typography component="span" sx={{ fontSize: 13, color: JOUR.encre_douce }}>{aide}</Typography>}
    </Stack>
  );
}

function Repartition({ r, t }) {
  const parts = [
    [r.acceptees, JOUR.or_profond, t("fete.legendeAcceptees")],
    [r.sans_reponse, JOUR.filet, t("fete.legendeSansReponse")],
    [r.declinees, ETATS.danger, t("fete.legendeDeclinees")],
  ];
  if (!r.total) return null;
  return (
    <>
      <Box role="img" aria-label={t("fete.repartition", {
        total: r.total, a: r.acceptees, s: r.sans_reponse, d: r.declinees })}
        sx={{ display: "flex", height: 14, borderRadius: 999, overflow: "hidden", gap: "3px" }}>
        {parts.filter(([n]) => n > 0).map(([n, c], i) => (
          <Box key={i} component="span" sx={{ flex: n, bgcolor: c }} />
        ))}
      </Box>
      <Stack direction="row" flexWrap="wrap" gap={2.5} sx={{ fontSize: 13, color: JOUR.encre_douce }}>
        {parts.map(([, c, l]) => (
          <Box key={l} component="span">
            <Box component="span" aria-hidden sx={{ display: "inline-block", width: 10, height: 10,
              borderRadius: "3px", bgcolor: c, mr: 0.75 }} />{l}
          </Box>
        ))}
      </Stack>
    </>
  );
}

function initiales(nom) {
  return nom.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
}

function LigneEnDirect({ x, t, langue }) {
  const quoi = x.reponse === "absent"
    ? t("fete.neVientPas", { nom: x.nom })
    : x.nb > 0 ? t("fete.vientAvec", { nom: x.nom, n: x.nb + 1 }) : t("fete.vient", { nom: x.nom });
  return (
    <Box component="li" sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
      <Box aria-hidden sx={{ width: 34, height: 34, borderRadius: "50%", flex: "none",
        bgcolor: x.reponse === "absent" ? "#fbeee6" : JOUR.fond_2,
        color: x.reponse === "absent" ? "#8a3b2a" : "#5e430c",
        display: "grid", placeItems: "center", fontSize: 13, fontWeight: 500 }}>
        {initiales(x.nom)}
      </Box>
      <Stack sx={{ lineHeight: 1.4, minWidth: 0 }}>
        <Typography component="span" sx={{ fontSize: 15 }}>{quoi}</Typography>
        {x.mot && (
          <Typography component="span" sx={{ fontSize: 14, color: JOUR.encre_douce,
            fontStyle: "italic", overflowWrap: "anywhere" }}>« {x.mot} »</Typography>
        )}
        <Typography component="span" sx={{ fontSize: 12, color: JOUR.encre_douce }}>
          {ilYa(x.le, langue)}
        </Typography>
      </Stack>
    </Box>
  );
}

function Tache({ tache, id, t }) {
  const c = tache.cle;
  return (
    <Box component="li" sx={{ display: "flex", justifyContent: "space-between", alignItems: "center",
      gap: 1.5, py: 1.75, borderBottom: "1px solid rgba(28,20,36,0.08)",
      "&:last-of-type": { borderBottom: 0 } }}>
      <Stack sx={{ lineHeight: 1.35, minWidth: 0 }}>
        <Typography component="span" sx={{ fontWeight: 400 }}>
          {t(`fete.af.${c}`, { n: tache.n })}
        </Typography>
        <Typography component="span" sx={{ fontSize: 13, color: JOUR.encre_douce }}>
          {c === "message" && tache.titre ? tache.titre : t(`fete.af.${c}.aide`, { sur: tache.sur ?? 0 })}
        </Typography>
      </Stack>
      <Link component={RouterLink} to={adresse(id, A_FAIRE[c])}
        sx={{ fontSize: 14, fontWeight: 500, whiteSpace: "nowrap", color: JOUR.or_profond }}>
        {t(`fete.af.${c}.action`)}
      </Link>
    </Box>
  );
}

function Traiteur({ id, traiteur, t }) {
  const toast = useToast();
  const comptes = [];
  for (const q of traiteur) {
    if (q.type === "choix") {
      for (const o of q.options) comptes.push({ l: o.option, n: o.n });
      if (q.autres) comptes.push({ l: `${q.question} · ${t("fete.traiteurAutres")}`, n: q.autres });
    } else {
      comptes.push({ l: q.question, n: q.n, accent: true });
    }
  }
  return (
    <Box component="section" aria-labelledby="t-traiteur"
      sx={{ bgcolor: JOUR.encre, color: NUIT.texte, borderRadius: "22px", p: { xs: 2.5, md: 3.5 },
        display: "flex", flexWrap: "wrap", gap: 3.5, alignItems: "center", justifyContent: "space-between" }}>
      <Stack spacing={0.75} sx={{ maxWidth: 360 }}>
        <Typography id="t-traiteur" component="h2"
          sx={{ fontFamily: POLICE_TITRES, fontWeight: 400, fontSize: 30, lineHeight: 1.1 }}>
          {t("fete.traiteur")}
        </Typography>
        <Typography sx={{ fontSize: 14, color: NUIT.texte_doux }}>
          {comptes.length ? t("fete.traiteurAide") : t("fete.traiteurVide")}
        </Typography>
      </Stack>
      {comptes.length > 0 && (
        <Box component="dl" sx={{ m: 0, display: "flex", gap: 4, flexWrap: "wrap" }}>
          {comptes.map((c) => (
            <Stack key={c.l}>
              <Typography component="dt" sx={{ fontSize: 13, color: c.accent ? NUIT.champagne : NUIT.texte_doux }}>
                {c.l}
              </Typography>
              <Typography component="dd" sx={{ m: 0, fontFamily: POLICE_TITRES, fontSize: 36, lineHeight: 1.1,
                color: c.accent ? NUIT.champagne : NUIT.texte }}>
                {c.n}
              </Typography>
            </Stack>
          ))}
        </Box>
      )}
      {comptes.length > 0 ? (
        <Button variant="contained"
          onClick={async () => { try { await exporterInvitesCsv(id); } catch (e) { toast(e.message, "error"); } }}
          sx={{ bgcolor: NUIT.champagne, color: NUIT.sur_champagne, "&:hover": { bgcolor: NUIT.champagne_clair } }}>
          {t("fete.traiteurExport")}
        </Button>
      ) : (
        <Button component={RouterLink} to={adresse(id, "messages")} variant="contained"
          sx={{ bgcolor: NUIT.champagne, color: NUIT.sur_champagne, "&:hover": { bgcolor: NUIT.champagne_clair } }}>
          {t("fete.traiteurPreparer")}
        </Button>
      )}
    </Box>
  );
}

export function phraseCompteARebours(jours, t) {
  if (jours == null) return "";
  if (jours > 1) return t("fete.joursRestants", { n: jours });
  if (jours === 1) return t("fete.demain");
  if (jours === 0) return t("fete.aujourdhui");
  return t("fete.passee");
}

export default function TableauDeBord({ id, ev, invites, compte }) {
  const { t, langue } = useT();
  const [d, setD] = useState(null);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    let actif = true;
    api.tableauDeBord(id).then((x) => actif && setD(x)).catch((e) => actif && setErreur(e.message));
    return () => { actif = false; };
  }, [id]);

  const prenom = (compte?.nom || "").trim().split(/\s+/)[0];
  const taches = tachesAFaire(ev, d);
  const r = d?.reponses;

  return (
    <Stack spacing={3.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-end" gap={2} flexWrap="wrap">
        <Stack spacing={0.5}>
          <Typography sx={{ fontSize: 14, color: JOUR.encre_douce }}>{aujourdhui(langue)}</Typography>
          <Typography component="h1" sx={{ fontFamily: POLICE_TITRES, fontWeight: 400,
            fontSize: "clamp(34px, 3.6vw, 48px)", lineHeight: 1.05 }}>
            {prenom ? t("fete.bonjour", { nom: prenom }) : t("fete.bonjourSeul")}{" "}
            <Box component="em" sx={{ color: JOUR.or_profond }}>
              {phraseCompteARebours(d?.jours_restants, t)}
            </Box>
          </Typography>
        </Stack>
        <Button variant="outlined" href={`/e/${id}`} target="_blank" rel="noopener"
          sx={{ bgcolor: JOUR.papier, color: JOUR.encre, borderColor: "rgba(28,20,36,0.2)" }}>
          {t("fete.voirCommeInvite")}
        </Button>
      </Stack>

      {erreur && <Alert severity="error">{erreur}</Alert>}
      {/* La création n'est pas finie (aucune invitation partie) : on y
          ramène, à l'étape où elle s'est arrêtée (lot 6·e). */}
      {invites && etapeSuivante(ev, invites) && (
        <Box sx={{ ...CARTE_JOUR, flexDirection: "row", alignItems: "center", justifyContent: "space-between",
          flexWrap: "wrap", bgcolor: JOUR.fond_2, border: 0 }}>
          <Typography>{t("crea.reprendreTexte")}</Typography>
          <Button component={RouterLink} to={adresseEtape(id, etapeSuivante(ev, invites))} variant="contained"
            sx={{ borderRadius: 999, bgcolor: JOUR.encre, "&:hover": { bgcolor: "#2c2236" } }}>
            {t("crea.reprendre", { etape: t(`crea.etape.${etapeSuivante(ev, invites)}`) })}
          </Button>
        </Box>
      )}
      {d?.donnees_purgees && <Alert severity="info">{t("fete.purgee")}</Alert>}

      <Box component="section" aria-labelledby="t-reponses" sx={CARTE_JOUR}>
        <Stack direction="row" justifyContent="space-between" gap={1.5} flexWrap="wrap">
          <Typography id="t-reponses" component="h2" sx={{ fontSize: 18, fontWeight: 500 }}>
            {t("fete.reponses")}
          </Typography>
          {d?.date_limite && (
            <Typography sx={{ fontSize: 14, color: d.jours_avant_limite < 0 ? ETATS.alerte : JOUR.encre_douce }}>
              {d.jours_avant_limite < 0
                ? t("fete.dateLimitePassee", { date: formaterDateFete(d.date_limite, langue) })
                // `n: 0` serait un singulier en français (« demain ») : cas à part.
                : d.jours_avant_limite === 0
                ? t("fete.dateLimiteAujourdhui", { date: formaterDateFete(d.date_limite, langue) })
                : t("fete.dateLimite", { date: formaterDateFete(d.date_limite, langue), n: d.jours_avant_limite })}
            </Typography>
          )}
        </Stack>
        {!r ? <Skeleton variant="rounded" height={90} /> : (
          <>
            <Box sx={{ display: "grid", gap: 2,
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))" }}>
              <Chiffre n={r.acceptees} libelle={t("fete.acceptees", { n: r.acceptees })}
                aide={t("fete.placesConfirmees", { n: r.places_confirmees })} />
              <Chiffre n={r.sans_reponse} libelle={t("fete.sansReponse")} />
              <Chiffre n={r.declinees} libelle={t("fete.declinees", { n: r.declinees })}
                aide={r.declinees_avec_mot ? t("fete.motsLaisses", { n: r.declinees_avec_mot }) : ""} />
            </Box>
            <Repartition r={r} t={t} />
          </>
        )}
      </Box>

      <Box sx={{ display: "grid", gap: 3, alignItems: "start",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 380px), 1fr))" }}>
        <Box component="section" aria-labelledby="t-afaire" sx={CARTE_JOUR}>
          <Typography id="t-afaire" component="h2" sx={{ fontSize: 18, fontWeight: 500 }}>
            {t("fete.aFaire")}
          </Typography>
          {!d ? <Skeleton variant="rounded" height={120} /> : taches.length === 0 ? (
            <Typography sx={{ color: JOUR.encre_douce }}>{t("fete.rienAFaire")}</Typography>
          ) : (
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
              {taches.map((x) => <Tache key={x.cle} tache={x} id={id} t={t} />)}
            </Box>
          )}
        </Box>

        <Box component="section" aria-labelledby="t-direct" sx={CARTE_JOUR}>
          <Typography id="t-direct" component="h2" sx={{ fontSize: 18, fontWeight: 500 }}>
            {t("fete.enDirect")}
          </Typography>
          {!d ? <Skeleton variant="rounded" height={120} /> : d.en_direct.length === 0 ? (
            <Typography sx={{ color: JOUR.encre_douce }}>{t("fete.rienEnDirect")}</Typography>
          ) : (
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "flex",
              flexDirection: "column", gap: 1.75 }}>
              {d.en_direct.map((x, i) => <LigneEnDirect key={i} x={x} t={t} langue={langue} />)}
            </Box>
          )}
          <Link component={RouterLink} to={adresse(id, "invites")}
            sx={{ fontSize: 14, fontWeight: 500, color: JOUR.or_profond }}>
            {t("fete.toutesReponses")}
          </Link>
        </Box>
      </Box>

      {d && <Traiteur id={id} traiteur={d.traiteur} t={t} />}
    </Stack>
  );
}
