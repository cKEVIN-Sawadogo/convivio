// Petites briques partagées par les écrans de l'invité.
import { Link } from "react-router-dom";
import { useT, LANGUES } from "../i18n";
import { Icone } from "../ui";
import { dateLongue } from "../orga/dates";
import { capitale, premierDuMois } from "./outils";
export { heureLisible, itineraire } from "./outils";

/** « Awa et Kofi » / « Awa and Kofi », ou l'intitulé de la fête. */
export function hotes(ev, t) {
  if (ev.nom_marie && ev.nom_mariee) return `${ev.nom_marie} ${t("iv.et")} ${ev.nom_mariee}`;
  return ev.titre || "";
}

const jour = (iso, langue, options) => premierDuMois(dateLongue(iso, langue, options), langue);
export const dateCourteInvite = (iso, langue) => capitale(jour(iso, langue, { weekday: "short", day: "numeric", month: "long", year: "numeric" }));
export const dateBillet = (iso, langue) => capitale(jour(iso, langue, { weekday: "short", day: "numeric", month: "long" }));
export const jourMois = (iso, langue) => jour(iso, langue, { day: "numeric", month: "long" });

export function Retour({ vers, droite }) {
  const { t } = useT();
  return (
    <div className="iv-retour">
      <Link to={vers}><Icone nom="precedent" taille={18} />{t("iv.retourCarte")}</Link>
      {droite}
    </div>
  );
}

/** « FR · EN » : passe à la langue suivante parmi celles de la carte. */
export function ChoixLangue({ langues }) {
  const { t, langue, setLangue } = useT();
  const liste = (langues || []).filter((l) => LANGUES.some((x) => x.code === l));
  if (liste.length < 2) return null;
  const suivante = liste[(liste.indexOf(langue) + 1) % liste.length] || liste[0];
  return (
    <button type="button" className="iv-langue" aria-label={t("iv.langue")}
      onClick={() => { try { sessionStorage.setItem("convivio.langue-choisie", "1"); } catch { /* sans importance */ } setLangue(suivante); }}>
      {liste.map((l) => <span key={l} aria-current={l === langue ? "true" : undefined}>{l.toUpperCase()}</span>)}
    </button>
  );
}
