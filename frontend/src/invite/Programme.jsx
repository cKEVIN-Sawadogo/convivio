// SA JOURNÉE (maquette Invite-programme) : seulement les moments où son
// groupe est convié, dans l'ordre, avec l'itinéraire de chaque lieu.
// Les blocs « Bon à savoir » et « Vous venez de loin » de la maquette
// attendent des données que les hôtes ne saisissent pas encore (tenue,
// stationnement, hébergement) : ils ne sont pas inventés ici.
import { useT } from "../i18n";
import { Bouton } from "../ui";
import { useInvite } from "./EspaceInvite";
import { Retour, heureLisible, hotes, itineraire } from "./commun";
import { sesMoments } from "./outils";
import { dateLongue } from "../orga/dates";
import { Link } from "react-router-dom";

export default function Programme() {
  const { t, langue } = useT();
  const { donnees, vers } = useInvite();
  const { evenement: ev, invite: inv, refonte: r = {} } = donnees;
  const moments = sesMoments(ev, r);
  const n = moments.length;

  return (
    <div className="iv">
      <Retour vers={vers("")} droite={inv.rsvp_reponse === "present" ? <Link to={vers("entree")} className="cv-petit">{t("iv.voirCarte")}</Link> : null} />
      <p className="iv-sur">{dateLongue(ev.date, langue, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
      <h1 className="iv-titre">{t("pr.titre")}{inv.prenom && <> <em>{inv.prenom}.</em></>}</h1>
      {n > 0 ? <p className="cv-doux">{t(n === 1 ? "pr.convie.un" : "pr.convie", { n })}</p> : <p className="cv-doux">{t("pr.vide")}</p>}

      {n > 0 && (
        <ol className="iv-frise" id="lieux">
          {moments.map((m, i) => (
            <li key={m.id}>
              {m.heure && <span className="iv-frise__heure">{heureLisible(m.heure, langue)}</span>}
              <h2 className="iv-frise__nom">{m.nom || hotes(ev, t)}</h2>
              <p className="cv-doux cv-petit">
                {[m.lieu, i === n - 1 && inv.table ? t("pr.table", { table: inv.table }) : ""].filter(Boolean).join(" · ")}
              </p>
              {m.lieu && <a className="cv-petit" href={itineraire(m.lieu)} target="_blank" rel="noopener noreferrer">{t("ce.itineraire")}</a>}
            </li>
          ))}
        </ol>
      )}

      {/* L'ordre de passage (dot, délégations — lot V2) : sa délégation, son
          rang, qui passe avant. Absent tant que les hôtes ne l'ont pas rangé. */}
      {inv.passage && (
        <section className="iv-passage" aria-labelledby="iv-passage-t">
          <h2 id="iv-passage-t" className="iv-frise__nom">{t("pr.passage.titre")}</h2>
          <p>{t("pr.passage.rang", { groupe: inv.passage.groupe, rang: inv.passage.rang, total: inv.passage.total })}</p>
          {inv.passage.avant && <p className="cv-doux cv-petit">{t("pr.passage.avant", { groupe: inv.passage.avant })}</p>}
        </section>
      )}

      {ev.cagnotte_active && <Bouton vers={vers("cagnotte")} variante="contour" large>{t("pr.cagnotte")}</Bouton>}
    </div>
  );
}
