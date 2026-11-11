// LE PAIEMENT (maquette Paiement ; décision 6 de l'ADR-007, révisée).
//
// La carte se paie sur la page sécurisée du prestataire (Stripe Checkout,
// déjà en place côté serveur : /api/evenements/:id/payer) : les numéros de
// carte ne passent jamais par Convivio. La maquette dessinait des champs de
// carte dans la page ; les reproduire exigerait Stripe Elements, une nouvelle
// dépendance, pour la même sécurité. Portefeuilles mobiles et Interac :
// « bientôt », tant qu'aucun fournisseur n'est branché.
//
// Avant de partir, on note la référence et la suite : la page de retour
// (/paiement/retour) sait ainsi revenir à la confirmation de CETTE fête.
import { useEffect, useState } from "react";
import { useT } from "../../i18n";
import { useAuth } from "../../auth/AuthContext";
import { api } from "../../api/client";
import { Bouton, chemins } from "../../ui";
import { useFormules } from "../../public/formules";

export const CLE_RETOUR = "convivio.paiement";

export default function Paiement({ ev, params }) {
  const { t, langue } = useT();
  const { compte } = useAuth();
  const formule = params.get("formule") || "essentiel";
  const { prix } = useFormules(langue);
  const [nb, setNb] = useState(0);
  const [erreur, setErreur] = useState("");
  const [encours, setEncours] = useState(false);
  useEffect(() => { api.listerInvites(ev.id).then((l) => setNb(l.length)); }, [ev.id]);

  const payer = async () => {
    setEncours(true); setErreur("");
    try {
      const r = await api.payer(ev.id, { plan: formule });
      try { sessionStorage.setItem(CLE_RETOUR, JSON.stringify({ ref: r.ref, suite: chemins.creation(ev.id, "confirmation") })); } catch { /* navigation privée */ }
      window.location.assign(r.url_paiement);
    } catch (e) {
      setErreur(e.message || t("pa.erreur"));
      setEncours(false);
    }
  };
  const [a, b] = [ev.nom_marie, ev.nom_mariee];

  return (
    <div className="pa">
      <section aria-labelledby="t-pay" className="pa-form">
        <h1 id="t-pay" className="cv-titre cr-h1">{t("pa.titre")} <em>{t("pa.titreEm")}</em></h1>
        <div className="pa-autres">
          <Bouton variante="contour" disabled>{t("pa.mobile")} · {t("c4.bientot")}</Bouton>
          <Bouton variante="contour" disabled>{t("pa.interac")} · {t("c4.bientot")}</Bouton>
        </div>
        <div className="cv-separateur" aria-hidden="true">{t("pa.ouCarte")}</div>
        {erreur && <p role="alert" className="cv-alerte"><span className="cv-alerte__titre">{erreur}</span></p>}
        <Bouton variante="prune" large onClick={payer} disabled={encours}>{t("pa.carte", { total: prix[formule] || "[TOTAL]" })}</Bouton>
        <p className="cv-doux cv-petit">{t("pa.redirection")}</p>
        <p className="cv-doux cv-petit">{t("pa.donnees")}</p>
      </section>
      <aside aria-labelledby="t-recap-pa" className="pa-recap">
        <div role="img" aria-label={[a, b].filter(Boolean).join(" & ") || ev.titre} className="pa-carte">
          {a && b ? <><span>{a}</span><span className="pa-carte__et">&amp;</span><span>{b}</span></> : <span>{ev.titre}</span>}
        </div>
        <h2 id="t-recap-pa" className="cv-titre pa-titre">{[a, b].filter(Boolean).join(" & ") || ev.titre}</h2>
        <dl className="c4-total">
          <dt>{t("c4.formuleLigne", { nom: t(`formule.${formule}`) })}</dt><dd>{prix[formule] || "[PRIX]"}</dd>
          <dt>{t("c4.taxes")}</dt><dd>[MONTANT]</dd>
          <dt>{t("c4.total")}</dt><dd>[TOTAL]</dd>
        </dl>
        <ul className="pa-points">
          <li>{t("pa.recap.envoi", { n: nb })}</li>
          {ev.rappels?.length > 0 && <li>{t("pa.recap.rappels")}</li>}
          {compte?.email && <li>{t("pa.recap.facture", { email: compte.email })}</li>}
        </ul>
      </aside>
    </div>
  );
}
