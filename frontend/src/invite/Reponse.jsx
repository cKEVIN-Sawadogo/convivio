// « JE SERAI LÀ » (maquette Invite-reponse) : trois petites choses.
//   1. les moments — seulement ceux où SON groupe est convié (le serveur
//      les filtre et refuse un moment étranger) ;
//   2. qui vient — l'invité, puis autant d'accompagnants que l'allocation,
//      chacun avec son menu si la fête pose la question « menu » ;
//   3. pour bien le recevoir — allergies, gardées SEULEMENT avec son accord
//      (REFONTE.md §6), et un mot pour les hôtes.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useT } from "../i18n";
import { AlerteFormulaire, Bouton, Case, Champ } from "../ui";
import { useInvite } from "./EspaceInvite";
import { Retour, heureLisible, hotes, jourMois } from "./commun";

export default function Reponse() {
  const { t, langue } = useT();
  const navigate = useNavigate();
  const { evenementId, code, source, donnees, recharger, vers, demo } = useInvite();
  const { evenement: ev, invite: inv, refonte: r = {} } = donnees;
  const alloc = inv.accompagnants_max || 0;
  const menus = r.menu_choix || [];

  const [moments, setMoments] = useState(() => new Set(r.moments_choisis || []));
  const [noms, setNoms] = useState(() => Array.from({ length: alloc }, (_, i) => (r.accompagnants || [])[i] || ""));
  // Le menu de l'invité puis un par accompagnant ; « » = pas encore choisi.
  const [menusChoisis, setMenus] = useState(() => Array.from({ length: 1 + alloc }, (_, i) => (r.menus || [])[i] || ""));
  const [allergies, setAllergies] = useState(r.allergies || "");
  const [accord, setAccord] = useState(Boolean(r.allergies_accord));
  const [mot, setMot] = useState(r.message || "");
  const [erreurs, setErreurs] = useState({});
  // Les autres questions des hôtes (la question « menu » est posée par personne).
  const autres = (ev.questions_rsvp || []).filter((q) => !menus.length || q.id !== r.menu_id);
  const [extra, setExtra] = useState(() => ({ ...(inv.rsvp_extra || {}) }));
  const [envoi, setEnvoi] = useState(false);

  const lesHotes = hotes(ev, t);
  const nomInvite = [inv.prenom, inv.nom].filter(Boolean).join(" ");
  const basculer = (id) => setMoments((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const changerMenu = (i, v) => setMenus((m) => m.map((x, j) => (j === i ? v : x)));

  async function confirmer(e) {
    e.preventDefault();
    const err = {};
    if ((r.moments || []).length && moments.size === 0) err["moment-0"] = { libelle: t("ir.aucunMoment") };
    if (allergies.trim() && !accord) err["accord-allergies"] = { libelle: t("ir.accordRequis") };
    setErreurs(err);
    if (Object.keys(err).length) return;
    const accompagnants = noms.map((n) => n.trim()).filter(Boolean);
    const corps = {
      reponse: "present",
      // Le nombre suit les prénoms donnés ; sans prénom, la place reste prévue.
      nb: alloc ? Math.max(accompagnants.length, noms.length) : 0,
      moments: [...moments], accompagnants,
      menus: menus.length ? menusChoisis.slice(0, 1 + alloc) : undefined,
      allergies: allergies.trim(), allergies_accord: accord,
      message: mot.trim(),
      extra: Object.fromEntries(autres.map((q) => [q.id, extra[q.id] || ""]).filter(([, v]) => v)),
    };
    setEnvoi(true);
    try {
      await source.repondre(evenementId, code, corps);
      await recharger();
      navigate(vers("entree"));
    } catch (x) {
      setErreurs({ confirmer: { libelle: x?.statut === 400 && x.message ? x.message : t("iv.erreur") } });
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <form className="iv iv-formulaire" onSubmit={confirmer} noValidate>
      <Retour vers={vers("")} droite={ev.date_limite ? <span className="cv-doux cv-petit">{t("iv.avant", { date: jourMois(ev.date_limite, langue) })}</span> : null} />
      <h1 className="iv-titre">{t("ir.titre")}{inv.prenom && <> <em>{inv.prenom}.</em></>}</h1>
      <p className="cv-doux">{t("ir.sous", { hotes: lesHotes })}</p>
      <AlerteFormulaire erreurs={erreurs} titre={(n) => t("iv.erreurs", { n })} />

      {(r.moments || []).length > 0 && (
        <fieldset className="iv-bloc">
          <legend className="iv-sur">{t("ir.moments")}</legend>
          {r.moments.map((m, i) => (
            <label key={m.id} className="iv-ligne">
              <span><b>{heureLisible(m.heure, langue)}</b>{m.heure && " · "}{m.nom}</span>
              <input type="checkbox" id={`moment-${i}`} checked={moments.has(m.id)} onChange={() => basculer(m.id)} />
            </label>
          ))}
        </fieldset>
      )}

      <fieldset className="iv-bloc">
        <legend className="iv-sur">{t(1 + alloc === 1 ? "ir.qui.un" : "ir.qui", { n: 1 + alloc })}</legend>
        <div className="iv-personne">
          <p className="iv-personne__nom">{nomInvite}</p>
          {menus.length > 0 && (
            <Champ label={alloc ? t("ir.sonMenu") : t("ir.votreMenu")} choix={[{ valeur: "", libelle: "—" }, ...menus.map((m) => ({ valeur: m, libelle: m }))]}
              value={menusChoisis[0]} onChange={(e) => changerMenu(0, e.target.value)} />
          )}
        </div>
        {noms.map((n, i) => (
          <div key={i} className="iv-personne">
            <Champ label={alloc === 1 ? t("ir.accompagnant") : t("ir.accompagnantN", { n: i + 1 })} value={n} maxLength={120}
              autoComplete="off" onChange={(e) => setNoms((l) => l.map((x, j) => (j === i ? e.target.value : x)))} />
            {menus.length > 0 && (
              <Champ label={t("ir.sonMenu")} choix={[{ valeur: "", libelle: "—" }, ...menus.map((m) => ({ valeur: m, libelle: m }))]}
                value={menusChoisis[i + 1]} onChange={(e) => changerMenu(i + 1, e.target.value)} />
            )}
          </div>
        ))}
      </fieldset>

      <fieldset className="iv-bloc">
        <legend className="iv-sur">{t("ir.pourVous")}</legend>
        <Champ label={t("ir.allergies")} value={allergies} maxLength={300} onChange={(e) => setAllergies(e.target.value)} />
        {allergies.trim() && (
          <Case id="accord-allergies" libelle={t("ir.accord")} checked={accord} onChange={(e) => setAccord(e.target.checked)} />
        )}
        {autres.map((q) => (
          <Champ key={q.id} label={q.label} value={extra[q.id] || ""} maxLength={300}
            choix={q.type === "choix" ? [{ valeur: "", libelle: "—" }, ...q.options.map((o) => ({ valeur: o, libelle: o }))] : undefined}
            onChange={(e) => setExtra((x) => ({ ...x, [q.id]: e.target.value }))} />
        ))}
        <Champ label={t("ir.mot", { hotes: lesHotes })} multiligne value={mot} maxLength={500} onChange={(e) => setMot(e.target.value)} />
      </fieldset>

      <Bouton type="submit" id="confirmer" large disabled={envoi}>{envoi ? t("iv.envoi") : t("ir.confirmer")}</Bouton>
      <p className="iv-note cv-doux cv-petit">
        {ev.date_limite ? t("ir.modifiable", { date: jourMois(ev.date_limite, langue) }) : t("ir.modifiableSans")}
      </p>
      {demo && <p className="iv-note cv-doux cv-petit">{t("cg.demo")}</p>}
      {/* Celui qui a déjà dit « oui » et ouvre ce formulaire pour le modifier
          peut aussi annoncer qu'il ne viendra plus (2026-12-02). */}
      {inv.rsvp_reponse === "present" && (
        <p className="iv-note"><Link to={vers("absent")} className="cv-petit">{t("iv.plusVenir")}</Link></p>
      )}
    </form>
  );
}
