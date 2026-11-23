// LE PAIEMENT (maquette Paiement ; décision 6 de l'ADR-007, révisée).
//
// La carte se paie sur la page sécurisée du prestataire (Stripe Checkout,
// déjà en place côté serveur : /api/evenements/:id/payer) : les numéros de
// carte ne passent jamais par Convivio. La maquette dessinait des champs de
// carte dans la page ; les reproduire exigerait Stripe Elements, une nouvelle
// dépendance, pour la même sécurité.
// 2026-11-23 : plus de boutons grisés « bientôt ». En franc CFA (XOF, XAF),
// la page du prestataire (CinetPay) propose DÉJÀ Orange Money, Wave, MTN et
// la carte : on le dit. Ailleurs, la carte (Stripe) ; une fête en USD ou en
// EUR paie en dollars canadiens (décision de Christian) : on le dit aussi.
// Interac n'est branché nulle part : il n'est plus annoncé.
//
// Le montant affiché vient du serveur (GET devis), calculé comme le débit :
// la page ne peut pas annoncer un prix et la carte en payer un autre. Une
// fête qui monte de formule ne paie que la différence (décision 21).
// Les lignes « Taxes » et « Total » de la maquette montraient « [MONTANT] »
// et « [TOTAL] » : aucune taxe n'est ajoutée au débit aujourd'hui, le total
// est donc le montant débité ; la ligne Taxes reviendra avec un vrai calcul.
//
// Avant de partir, on note la référence et la suite : la page de retour
// (/paiement/retour) sait ainsi revenir à la confirmation de CETTE fête.
import { useEffect, useState } from "react";
import { useT } from "../../i18n";
import { useAuth } from "../../auth/AuthContext";
import { api } from "../../api/client";
import { Bouton, chemins } from "../../ui";
import { formaterPrix } from "../../tarifs";

export const CLE_RETOUR = "convivio.paiement";

export default function Paiement({ ev, params }) {
  const { t, langue } = useT();
  const { compte } = useAuth();
  const formule = params.get("formule") || "essentiel";
  const [devis, setDevis] = useState(null);
  const [nb, setNb] = useState(0);
  const [erreur, setErreur] = useState("");
  const [encours, setEncours] = useState(false);
  useEffect(() => { api.listerInvites(ev.id).then((l) => setNb(l.length)); }, [ev.id]);
  useEffect(() => { api.devis(ev.id, formule).then(setDevis).catch((e) => setErreur(e.message)); }, [ev.id, formule]);
  const somme = (n) => (devis ? formaterPrix(n, devis.devise, langue) : "…");
  // La devise où la formule se PAIE vient du serveur (config.devise_de_paiement).
  const cfa = ["XOF", "XAF"].includes(devis?.devise);
  const enCad = devis?.devise === "CAD" && ev.devise && ev.devise.toUpperCase() !== "CAD";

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
        {erreur && <p role="alert" className="cv-alerte"><span className="cv-alerte__titre">{erreur}</span></p>}
        <Bouton variante="prune" large onClick={payer} disabled={encours || !devis}>
          {t(cfa ? "pa.payer" : "pa.carte", { total: somme(devis?.montant) })}
        </Bouton>
        {cfa && <p className="cv-petit">{t("pa.mobileInclus")}</p>}
        {enCad && <p className="cv-petit">{t("pa.enCad", { devise: ev.devise })}</p>}
        <p className="cv-doux cv-petit">{t("pa.redirection")}</p>
        <p className="cv-doux cv-petit">{t("pa.donnees")}</p>
      </section>
      <aside aria-labelledby="t-recap-pa" className="pa-recap">
        <div role="img" aria-label={[a, b].filter(Boolean).join(" & ") || ev.titre} className="pa-carte">
          {a && b ? <><span>{a}</span><span className="pa-carte__et">&amp;</span><span>{b}</span></> : <span>{ev.titre}</span>}
        </div>
        <h2 id="t-recap-pa" className="cv-titre pa-titre">{[a, b].filter(Boolean).join(" & ") || ev.titre}</h2>
        <dl className="c4-total">
          <dt>{t("c4.formuleLigne", { nom: t(`formule.${formule}`) })}</dt><dd>{somme(devis?.prix)}</dd>
          {devis?.deja_paye > 0 && <><dt>{t("pa.deja")}</dt><dd>−{somme(devis.deja_paye)}</dd></>}
          <dt>{t(devis?.deja_paye > 0 ? "pa.aPayer" : "c4.total")}</dt><dd>{somme(devis?.montant)}</dd>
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
