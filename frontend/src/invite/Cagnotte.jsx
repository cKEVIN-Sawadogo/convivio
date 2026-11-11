// LA CAGNOTTE, côté invité (maquette Invite-cagnotte).
//
// Registre A : le décompte affiché (cadeau, frais, total) vient du SERVEUR
// (`/decompte`, même calcul que celui qui sera débité, frais.py) ; la page
// ne calcule aucun frais elle-même. La devise est celle de la fête, et le
// moyen de paiement en découle (carte pour CAD/USD/EUR, paiement mobile
// sinon) : la maquette proposait de choisir sa devise, ce que le paiement ne
// sait pas faire — on ne le promet donc pas.
// Le montant de chacun reste discret : la liste publique ne le donne plus.
import { useEffect, useState } from "react";
import { useT } from "../i18n";
import { AlerteFormulaire, Bouton, Champ, Progression } from "../ui";
import { Chargement } from "../etats/Etats";
import { useInvite } from "./EspaceInvite";
import { Retour, hotes } from "./commun";
import { argent, commenceParVoyelle } from "./outils";

const PALIERS = { XOF: [10000, 25000, 50000], XAF: [10000, 25000, 50000] };
const PALIERS_DEFAUT = [25, 50, 100];

export default function Cagnotte() {
  const { t, langue } = useT();
  const { evenementId, source, donnees, vers, demo } = useInvite();
  const { evenement: ev, invite: inv } = donnees;
  const [c, setC] = useState(null);
  const [ferme, setFerme] = useState(false);
  const [palier, setPalier] = useState(1);
  const [autre, setAutre] = useState("");
  const [nom, setNom] = useState([inv.prenom, inv.nom].filter(Boolean).join(" "));
  const [mot, setMot] = useState("");
  const [decompte, setDecompte] = useState(null);
  const [erreurs, setErreurs] = useState({});
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => { source.cagnotte(evenementId).then(setC).catch(() => setFerme(true)); }, [evenementId, source]);

  const devise = c?.devise || "CAD";
  const paliers = PALIERS[devise] || PALIERS_DEFAUT;
  const montant = palier === -1 ? Number(String(autre).replace(",", ".")) || 0 : paliers[palier];

  // Le décompte du serveur, recalculé quand le montant change (un instant
  // après la dernière frappe, pour ne pas questionner le serveur à chaque touche).
  useEffect(() => {
    if (!c || !montant) { setDecompte(null); return undefined; }
    const minuterie = setTimeout(() => {
      source.decompte(evenementId, montant).then(setDecompte).catch(() => setDecompte(null));
    }, 300);
    return () => clearTimeout(minuterie);
  }, [c, montant, evenementId, source]);

  if (ferme) {
    return <div className="iv"><Retour vers={vers("")} /><p className="iv-centre">{t("cg.fermee")}</p></div>;
  }
  if (!c) return <Chargement quoi="" blocs={2} />;

  const pct = c.objectif > 0 ? Math.min(100, Math.round((c.total / c.objectif) * 100)) : 0;
  const sousMinimum = decompte && decompte.paye === undefined && decompte.minimum;

  async function offrir(e) {
    e.preventDefault();
    const err = {};
    if (!montant) err["montant-autre"] = { libelle: t("cg.erreurMontant") };
    else if (sousMinimum) err["montant-autre"] = { libelle: t("cg.minimum", { montant: argent(decompte.minimum, devise, langue) }) };
    if (!nom.trim()) err["cg-nom"] = { libelle: t("cg.erreurNom") };
    setErreurs(err);
    if (Object.keys(err).length || demo) return;
    setEnvoi(true);
    try {
      const r = await source.contribuer(evenementId, { montant, donateur: nom.trim(), message: mot.trim() });
      window.location.assign(r.url_paiement);
    } catch {
      setErreurs({ offrir: { libelle: t("cg.erreurPaiement") } });
      setEnvoi(false);
    }
  }

  return (
    <form className="iv iv-formulaire" onSubmit={offrir} noValidate>
      <Retour vers={vers("")} />
      <section className="iv-cagnotte">
        <div className="iv-cagnotte__halo" aria-hidden="true" />
        <div className="iv-cagnotte__corps">
          <p className="iv-sur">{t(commenceParVoyelle(hotes(ev, t)) ? "cg.deVoyelle" : "cg.de", { hotes: hotes(ev, t) })}</p>
          <h1 className="iv-titre iv-titre--moyen">{c.titre}</h1>
          {c.message && <p className="cv-doux">{c.message}</p>}
          {c.objectif > 0 && <Progression libelle={t("cg.avancement")} legende={false} segments={[{ cle: "recu", valeur: pct, couleur: "--or", libelle: `${pct} %` }, { cle: "reste", valeur: 100 - pct, couleur: "--filet", libelle: "" }]} />}
          <p className="cv-doux cv-petit">
            {c.objectif > 0 ? t("cg.objectif", { pct, n: c.nb_contributions }) : t("cg.participations", { n: c.nb_contributions })}
          </p>
        </div>
      </section>
      <AlerteFormulaire erreurs={erreurs} titre={(n) => t("iv.erreurs", { n })} />

      <fieldset className="iv-bloc">
        <legend className="iv-sur">{t("cg.participation")}</legend>
        <div className="iv-paliers" role="radiogroup" aria-label={t("cg.participation")}>
          {paliers.map((p, i) => (
            <button key={p} type="button" role="radio" aria-checked={palier === i} onClick={() => setPalier(i)}>{argent(p, devise, langue)}</button>
          ))}
          <button type="button" role="radio" aria-checked={palier === -1} onClick={() => setPalier(-1)}>{t("cg.autre")}</button>
        </div>
        {palier === -1 && (
          <Champ id="montant-autre" label={t("cg.montantAutre")} inputMode="decimal" value={autre}
            erreur={erreurs["montant-autre"]?.libelle} onChange={(e) => setAutre(e.target.value)} />
        )}
        <p className="iv-ligne-simple"><span className="cv-doux">{t("cg.payerEn")}</span><span>{t(`cg.devise.${devise}`) === `cg.devise.${devise}` ? devise : t(`cg.devise.${devise}`)}</span></p>
      </fieldset>

      <fieldset className="iv-bloc">
        <legend className="iv-sur">{t("cg.moyen")}</legend>
        <p className="iv-moyen">
          <span>{c.moyen === "mobile" ? t("cg.mobile") : t("cg.carte")}</span>
          {c.moyen === "mobile" && <span className="cv-doux cv-petit">{t("cg.mobileAide")}</span>}
        </p>
      </fieldset>

      <Champ id="cg-nom" label={t("cg.nom")} value={nom} maxLength={120} erreur={erreurs["cg-nom"]?.libelle} onChange={(e) => setNom(e.target.value)} />
      <Champ label={t("cg.mot")} multiligne value={mot} maxLength={300} onChange={(e) => setMot(e.target.value)} />

      {decompte?.paye !== undefined && (
        <dl className="iv-decompte">
          <div><dt>{t("cg.cadeau")}</dt><dd>{argent(montant, devise, langue, true)}</dd></div>
          <div><dt>{t("cg.frais")}</dt><dd>{argent(decompte.frais, devise, langue, true)}</dd></div>
          <div className="iv-decompte__total"><dt>{t("cg.paye")}</dt><dd>{argent(decompte.paye, devise, langue, true)}</dd></div>
        </dl>
      )}
      {sousMinimum && <p className="cv-doux cv-petit">{t("cg.minimum", { montant: argent(decompte.minimum, devise, langue) })}</p>}

      <Bouton type="submit" id="offrir" large disabled={envoi || demo}>{t("cg.offrir", { montant: montant ? argent(montant, devise, langue) : "" }).trim()}</Bouton>
      <p className="iv-note cv-doux cv-petit">{demo ? t("cg.demo") : t("cg.securise")}</p>
    </form>
  );
}
