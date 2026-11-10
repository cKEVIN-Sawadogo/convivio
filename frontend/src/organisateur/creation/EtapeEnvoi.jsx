// ÉTAPE 4 — L'ENVOI (ADR-006, lot 6·e ; maquette « Création · 4 L'envoi et
// le paiement »).
//
// Comment les invitations partent (compte honnête depuis la liste), un essai
// sur son propre téléphone, les rappels de la suite (relance, veille, merci —
// ceux de la page Messages, lot 6·d), la formule, puis l'envoi.
//
// Écarts avec la maquette, assumés :
//   - « 41 par courriel » et « 16 sur papier, imprimées et postées » :
//     Convivio ne connaît pas le courriel des invités et n'imprime/poste pas
//     encore (promesses envoi_courriel et envoi_papier_poste) ; on dit
//     combien partiront par message, combien sont remis sur papier, combien
//     sont à compléter ;
//   - « Programmer pour le dimanche 14 février » et « rappels automatiques » :
//     rien ne part tout seul (voir backend/messages_fete.py) ; ce sont des
//     RAPPELS, et l'étape le dit ;
//   - trois formules (Essentiel, Signature, Prestige) : les offres sont le
//     lot 5 ; on montre les formules qui existent, au vrai prix, sans en
//     mettre une en avant.
import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Alert, Box, Button, Checkbox, FormControlLabel, Stack, Typography } from "@mui/material";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import { apiMessages } from "../../api/client";
import { useT } from "../../i18n";
import { useToast } from "../../components/Toast";
import { JOUR, POLICE_TITRES } from "../../identite";
import { formaterDateFete } from "../../utils/dateFete";
import { OngletPaiement } from "../panneauxFete";
import { DialogueEnvoi } from "../MessagesFete";
import { lienWhatsApp } from "../invites";
import { adresseEtape, canauxEnvoi } from "./etapes";

const CARTE = { bgcolor: JOUR.papier, border: "1px solid rgba(28,20,36,0.1)", borderRadius: "22px",
  p: { xs: 2.25, md: 3 }, display: "flex", flexDirection: "column", gap: 1.75 };
const RAPPELS = ["relance", "veille", "merci"];

export default function EtapeEnvoi({ ev, invites, onChange }) {
  const { t, langue } = useT();
  const toast = useToast();
  const [msgs, setMsgs] = useState(null);
  const [essai, setEssai] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const n = canauxEnvoi(invites);

  const charger = async () => {
    try { setMsgs(await apiMessages.lister(ev.id)); } catch (e) { toast(e.message, "error"); }
  };
  useEffect(() => { charger(); }, [ev.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const invitation = msgs?.messages.find((m) => m.cle === "invitation");
  useEffect(() => {
    if (!invitation) return;
    apiMessages.apercu(ev.id, invitation.texte, invitation.cible).then((a) => setEssai(a.texte)).catch(() => {});
  }, [ev.id, invitation?.id, invitation?.texte]);   // eslint-disable-line react-hooks/exhaustive-deps

  const basculerRappel = async (cle, actif) => {
    const m = msgs.messages.find((x) => x.cle === cle);
    try {
      await apiMessages.modifier(ev.id, m.id, { rappel_le: actif ? msgs.rappels_suggeres[cle] : "" });
      await charger();
    } catch (e) { toast(e.message, "error"); }
  };
  const depasse = ev.invites_prevus > (ev.quota_invites || 0) && ev.plan === "gratuit";

  return (
    <Stack spacing={2.5}>
      <Stack spacing={0.5}>
        <Typography component="h1" sx={{ fontFamily: POLICE_TITRES, fontWeight: 400, fontSize: "clamp(32px, 3.4vw, 44px)" }}>
          {t("crea.envoi.titre")}
        </Typography>
        <Typography sx={{ color: JOUR.encre_douce }}>{t("crea.envoi.sous", { n: invites.length })}</Typography>
      </Stack>

      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, alignItems: "start" }}>
        <Box component="section" aria-labelledby="t-comment" sx={CARTE}>
          <Typography id="t-comment" component="h2" sx={{ fontFamily: POLICE_TITRES, fontSize: 26 }}>{t("crea.envoi.comment")}</Typography>
          <Typography>{t("crea.envoi.parMessage", { n: n.message })}</Typography>
          {n.papier > 0 && <Typography>{t("crea.envoi.papier", { n: n.papier })}</Typography>}
          {n.a_completer > 0 && (
            <Alert severity="warning" action={<Button component={RouterLink} to={adresseEtape(ev.id, "invites")} color="inherit">{t("fete.af.sans_contact.action")}</Button>}>
              {t("crea.envoi.aCompleter", { n: n.a_completer })}
            </Alert>
          )}
          {invites.length === 0 && (
            <Alert severity="info" action={<Button component={RouterLink} to={adresseEtape(ev.id, "invites")} color="inherit">{t("inv.ajouter")}</Button>}>
              {t("it.addGuestsFirst")}
            </Alert>
          )}
          <Box>
            <Button variant="outlined" startIcon={<WhatsAppIcon />} disabled={!essai} sx={{ borderRadius: 999 }}
              href={essai ? lienWhatsApp("", essai) : undefined} target="_blank" rel="noopener">
              {t("crea.envoi.essai")}
            </Button>
            <Typography sx={{ fontSize: 13, color: JOUR.encre_douce, mt: 0.75 }}>{t("crea.envoi.essaiAide")}</Typography>
          </Box>
        </Box>

        <Box component="section" aria-labelledby="t-rappels" sx={CARTE}>
          <Typography id="t-rappels" component="h2" sx={{ fontFamily: POLICE_TITRES, fontSize: 26 }}>{t("crea.envoi.rappels")}</Typography>
          <Typography sx={{ fontSize: 14, color: JOUR.encre_douce }}>{t("crea.envoi.rappelsAide")}</Typography>
          {msgs && RAPPELS.map((cle) => {
            const m = msgs.messages.find((x) => x.cle === cle);
            const date = msgs.rappels_suggeres[cle];
            const actif = !!m?.rappel_le;
            return (
              <FormControlLabel key={cle} disabled={!m || (!actif && !date)}
                control={<Checkbox checked={actif} onChange={(e) => basculerRappel(cle, e.target.checked)} />}
                label={
                  <Stack>
                    <span>{t(`crea.envoi.rappel.${cle}`)}</span>
                    <Typography component="span" sx={{ fontSize: 13, color: JOUR.encre_douce }}>
                      {actif ? formaterDateFete(m.rappel_le, langue) : date ? formaterDateFete(date, langue) : t("crea.envoi.rappelSansDate")}
                    </Typography>
                  </Stack>
                } />
            );
          })}
        </Box>
      </Box>

      <Box component="section" aria-labelledby="t-formule" sx={CARTE}>
        <Typography id="t-formule" component="h2" sx={{ fontFamily: POLICE_TITRES, fontSize: 26 }}>{t("crea.envoi.formule")}</Typography>
        {depasse && <Alert severity="info">{t("crea.envoi.depasse", { prevus: ev.invites_prevus, quota: ev.quota_invites })}</Alert>}
        <OngletPaiement id={ev.id} ev={ev} onChange={onChange} onNext={() => {}} />
      </Box>

      <Box sx={{ ...CARTE, flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
        <Typography sx={{ flex: "1 1 280px" }}>{t("crea.envoi.dernier", { n: invitation ? invitation.destinataires : invites.length })}</Typography>
        <Button variant="contained" disabled={!invitation || invitation.destinataires === 0} onClick={() => setEnvoi(true)}
          sx={{ borderRadius: 999, bgcolor: JOUR.or_profond, "&:hover": { bgcolor: "#6e500f" } }}>
          {t("crea.envoi.envoyer")}
        </Button>
      </Box>
      <Typography sx={{ fontSize: 13, color: JOUR.encre_douce }}>{t("crea.envoi.apres")}</Typography>
      {invitation && (
        <DialogueEnvoi id={ev.id} message={invitation} ouvert={envoi} t={t}
          onClose={() => { setEnvoi(false); charger(); onChange(); }} />
      )}
    </Stack>
  );
}
