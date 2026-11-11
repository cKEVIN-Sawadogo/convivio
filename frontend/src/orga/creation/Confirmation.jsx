// LES INVITATIONS SONT PARTIES (maquette Paiement-confirme).
//
// À l'arrivée, les courriels partent pour de bon, par lots, jusqu'au dernier
// (/api/evenements/:id/envoi/courriels). Le résumé dit ce qui s'est vraiment
// passé : courriels envoyés (ou à réessayer), WhatsApp à envoyer d'un toucher
// depuis Invités, invités sans contact. Si la formule ne couvre pas encore la
// liste (paiement pas encore confirmé), on le dit et on réessaie.
import { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n";
import { api } from "../../api/client";
import { Bouton, Icone, chemins, jetonInvite } from "../../ui";
import { compterCanaux } from "./logique";

export default function Confirmation({ ev }) {
  const { t } = useT();
  const [etat, setEtat] = useState({ envoyes: 0, echecs: 0, fini: false, attente: false });
  const [canaux, setCanaux] = useState(null);
  const [premier, setPremier] = useState(null);
  const lance = useRef(false);
  const monte = useRef(true);
  useEffect(() => { monte.current = true; return () => { monte.current = false; }; }, []);

  // L'envoi part UNE fois. En mode strict, React monte, démonte et remonte
  // l'écran en développement : la garde `lance` empêche un second envoi, et
  // l'envoi lancé continue même si le premier montage a été défait (vu le
  // 2026-11-11 : un drapeau « vivant » posé par le premier montage arrêtait
  // l'envoi avant le premier lot). Seuls les affichages vérifient `monte`.
  useEffect(() => {
    if (lance.current) return;
    lance.current = true;
    const setEtatSur = (f) => { if (monte.current) setEtat(f); };
    (async () => {
      const invites = await api.listerInvites(ev.id);
      if (monte.current) { setCanaux(compterCanaux(invites)); setPremier(invites[0] || null); }
      let envoyes = 0, echecs = 0;
      for (let tour = 0; tour < 100; tour++) {
        try {
          const r = await api.envoyerCourriels(ev.id);
          envoyes += r.envoyes; echecs = r.echecs;
          setEtatSur({ envoyes, echecs, fini: false, attente: false });
          if (!r.envoyes || !r.restants) break;
        } catch (e) {
          // 402 : la formule ne couvre pas encore la liste (paiement en cours de confirmation).
          if (e.statut === 402) { setEtatSur((x) => ({ ...x, attente: true })); await new Promise((ok) => setTimeout(ok, 3000)); continue; }
          break;
        }
      }
      setEtatSur((x) => ({ ...x, fini: true }));
      try { await api.modifierEvenement(ev.id, { creation_etape: "" }); } catch { /* sans gravité */ }
    })();
  }, [ev.id]);

  return (
    <div className="ok">
      <span className="ok-lanterne" aria-hidden="true" />
      <h1 className="cv-titre cr-h1">{t("ok.titre")} <em>{t("ok.titreEm")}</em></h1>
      <p className="cv-doux">{t("ok.texte")}</p>
      {etat.attente && <p role="status" className="cv-bandeau cv-bandeau--attente">{t("ok.attente")}</p>}
      <ul className="ok-liste" aria-live="polite">
        <li>
          <span>{t("ok.courriel")}</span>
          <span>{etat.fini ? <><Icone nom="valider" taille={16} />{t("ok.courrielOk", { n: etat.envoyes })}</> : t("ok.envoi")}
            {etat.echecs > 0 && <span className="cv-doux"> · {t("ok.courrielEchec", { n: etat.echecs })}</span>}</span>
        </li>
        {canaux && canaux.whatsapp > 0 && (
          <li><span>{t("ok.whatsapp")}</span><span>{t("ok.whatsappTexte", { n: canaux.whatsapp })}</span></li>
        )}
      </ul>
      {canaux && canaux.aucun > 0 && <p className="cv-doux cv-petit">{t("ok.sansContact", { n: canaux.aucun })}</p>}
      <div className="ok-boutons">
        <Bouton vers={chemins.fete(ev.id)} variante="prune">{t("ok.tableau")}</Bouton>
        {canaux && canaux.whatsapp > 0 && <Bouton vers={chemins.fete(ev.id, "invites")} variante="contour">{t("ok.invites")}</Bouton>}
        {premier && <Bouton href={chemins.invite(jetonInvite(ev.id, premier.code))} variante="contour" target="_blank" rel="noopener noreferrer">{t("ok.voir")}</Bouton>}
      </div>
    </div>
  );
}
