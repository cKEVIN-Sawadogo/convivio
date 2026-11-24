// LES SALONS (maquette Fil-discussion) — /i/:jeton/salons[?s=<salon>].
// Annonces (les hôtes écrivent), Tous les invités, et la table de l'invité.
// Aucun message privé. `Conversation` sert aussi aux hôtes (orga/fete/Fil).
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useT } from "../i18n";
import { Avatar, Bouton, Icone } from "../ui";
import { Chargement } from "../etats/Etats";
import { useInvite } from "../invite/EspaceInvite";
import { apiFil } from "./api";
import MenuMessage, { Reactions, copier, useAppuiLong } from "./MenuMessage";
import "./fil.css";

const MOTIFS = ["inapproprie", "moi_sans_accord", "indesirable", "autre"];

/** Un message : bulle, citation, réactions ; appui long ou « ⋯ » → menu. */
function Message({ m, langue, onMenu }) {
  const { t } = useT();
  const gestes = useAppuiLong((el) => onMenu(m, el));
  return (
    <li className={m.de_moi ? "sl-msg sl-msg--moi" : "sl-msg"}>
      {!m.de_moi && <Avatar nom={m.auteur} taille={30} />}
      <span className="sl-bulle" {...gestes}>
        {!m.de_moi && <b className="sl-auteur">{m.auteur}</b>}
        {m.repond_a && (
          <span className="sl-cite"><b>{m.repond_a.auteur}</b><span>{m.repond_a.texte}</span></span>
        )}
        <span className="sl-texte">{m.texte}</span>
        <span className="sl-heure">{heure(m.cree_le, langue)}{m.signalements ? ` · ${t("mm.signaleN", { n: m.signalements })}` : ""}</span>
        <Reactions reactions={m.reactions} ma={m.ma_reaction} />
      </span>
      <button type="button" className="sl-retirer mm-ouvrir" aria-label={t("mm.actions")} aria-haspopup="dialog"
        onClick={(e) => onMenu(m, e.currentTarget.closest("li"))}><Icone nom="options" taille={16} /></button>
    </li>
  );
}

export function nomSalon(x, t) {
  if (x.type === "annonces") return t("sl.annonces");
  if (x.type === "tous") return t("sl.tous");
  if (x.type === "covoiturage") return t("sl.covoiturage");
  return t("sl.table", { nom: x.nom });
}

const heure = (iso, langue) => {
  try { return new Intl.DateTimeFormat(langue, { hour: "numeric", minute: "2-digit" }).format(new Date(iso)); } catch { return ""; }
};

/** Une conversation : `lire()` et `ecrire(texte, repondA)` rendent la liste
 *  des messages. Le menu (ADR-013) : `reagir`, `supprimer` (le sien),
 *  `signaler` — côté invité ; `retirer` — côté hôtes. */
export function Conversation({ salon, lire, ecrire, retirer, reagir, supprimer, signaler, clair = false }) {
  const { t, langue } = useT();
  const [ms, setMs] = useState(null);
  const [texte, setTexte] = useState("");
  const [erreur, setErreur] = useState("");
  const [menu, setMenu] = useState(null);           // { m, ancre, vue: "" | "signaler" }
  const [reponse, setReponse] = useState(null);     // le message auquel on répond
  const [annonce, setAnnonce] = useState("");
  const saisie = useRef(null);
  const fin = useRef(null);
  const charger = useCallback(() => lire().then(setMs).catch(() => setMs([])), [lire]);
  useEffect(() => {
    charger();
    // Une conversation se rafraîchit seule, doucement (pas de serveur de
    // messages en temps réel pour l'instant).
    const minuterie = setInterval(charger, 15000);
    return () => clearInterval(minuterie);
  }, [charger]);
  useEffect(() => { fin.current?.scrollIntoView?.({ block: "end" }); }, [ms]);
  async function envoyer(e) {
    e.preventDefault();
    if (!texte.trim()) return;
    setErreur("");
    try { setMs(await ecrire(texte.trim(), reponse?.id)); setTexte(""); setReponse(null); } catch { setErreur(t("sl.erreur")); }
  }
  function actionsDe(m) {
    const fermer = () => setMenu(null);
    if (menu?.vue === "signaler") {
      return MOTIFS.map((motif) => ({ cle: motif, icone: "drapeau", libelle: t(`fl.sig.${motif}`),
        onClick: async () => { fermer(); try { await signaler(m.id, motif); setAnnonce(t("fl.sig.envoye")); } catch (x) { setAnnonce(x?.message || t("sl.erreur")); } } }));
    }
    const a = [];
    if (salon.ecrire) a.push({ cle: "repondre", icone: "repondre", libelle: t("mm.repondre"), onClick: () => { fermer(); setReponse(m); setTimeout(() => saisie.current?.focus(), 0); } });
    a.push({ cle: "copier", icone: "copier", libelle: t("mm.copier"), onClick: async () => { fermer(); setAnnonce(t(await copier(m.texte) ? "mm.copie" : "mm.copieEchec")); } });
    if (signaler && !m.de_moi && !m.par_hotes) a.push({ cle: "signaler", icone: "drapeau", libelle: t("mm.signaler"), onClick: () => setMenu({ ...menu, vue: "signaler" }) });
    const peutSupprimer = (supprimer && m.de_moi) || retirer;
    if (peutSupprimer) {
      a.push({ cle: "supprimer", icone: "fermer", libelle: t("mm.supprimer"), danger: true, confirmer: t("mm.confirmerSupprimer"),
        onClick: async () => {
          fermer();
          try { if (supprimer && m.de_moi) setMs(await supprimer(m.id)); else { await retirer(m.id); charger(); } setAnnonce(t("mm.supprime")); }
          catch { setAnnonce(t("sl.erreur")); }
        } });
    }
    return a;
  }
  if (!ms) return <Chargement quoi="" blocs={2} />;
  return (
    <div className={`sl-conv ${clair ? "sl-conv--clair" : ""}`}>
      <ol className="sl-messages" aria-live="polite">
        {!ms.length && <li className="cv-doux">{t("sl.vide")}</li>}
        {ms.map((m) => <Message key={m.id} m={m} langue={langue} onMenu={(x, ancre) => { setAnnonce(""); setMenu({ m: x, ancre, vue: "" }); }} />)}
        <li ref={fin} aria-hidden="true" />
      </ol>
      {menu && (
        <MenuMessage ancre={menu.ancre} titre={menu.vue === "signaler" ? t("fl.sig.titre") : undefined}
          maReaction={menu.m.ma_reaction}
          onReagir={reagir && menu.vue !== "signaler" ? async (code) => { try { setMs(await reagir(menu.m.id, code)); } catch { charger(); } } : undefined}
          actions={actionsDe(menu.m)} onFermer={() => setMenu(null)} />
      )}
      <p role="status" className="cv-invisible">{annonce}</p>
      {reponse && (
        <div className="sl-repondre">
          <span className="sl-cite"><b>{t("mm.reponseA", { nom: reponse.auteur })}</b><span>{reponse.texte}</span></span>
          <button type="button" className="sl-retirer" aria-label={t("mm.annulerReponse")} onClick={() => setReponse(null)}><Icone nom="fermer" taille={16} /></button>
        </div>
      )}
      {salon.ecrire ? (
        <form className="sl-ecrire" onSubmit={envoyer}>
          <label className="cv-champ">
            <span className="cv-invisible">{t("sl.ecrire", { salon: nomSalon(salon, t) })}</span>
            <input ref={saisie} className="cv-saisie" value={texte} maxLength={1000} placeholder={t("sl.ecrire", { salon: nomSalon(salon, t) })} onChange={(e) => setTexte(e.target.value)} />
          </label>
          <Bouton type="submit" variante="or" className="sl-envoyer" aria-label={t("sl.envoyer")}><Icone nom="envoyer" taille={20} /></Bouton>
        </form>
      ) : <p className="cv-doux cv-petit">{t("sl.lectureSeule")}</p>}
      {erreur && <p role="alert" className="cv-petit">{erreur}</p>}
    </div>
  );
}

export default function Salons() {
  const { t, langue } = useT();
  const { jeton, vers } = useInvite();
  const [q] = useSearchParams();
  const cle = q.get("s");
  const [salons, setSalons] = useState(null);
  useEffect(() => { apiFil.salons(jeton).then(setSalons).catch(() => setSalons([])); }, [jeton, cle]);
  const lire = useCallback(() => apiFil.salon(jeton, cle), [jeton, cle]);
  const ecrire = useCallback((texte, repondA) => apiFil.ecrire(jeton, cle, texte, repondA), [jeton, cle]);
  const reagir = useCallback((mid, code) => apiFil.salonReagir(jeton, cle, mid, code), [jeton, cle]);
  const supprimer = useCallback((mid) => apiFil.salonSupprimer(jeton, cle, mid), [jeton, cle]);
  const signaler = useCallback((mid, motif) => apiFil.salonSignaler(jeton, cle, mid, motif), [jeton, cle]);
  if (!salons) return <Chargement quoi="" blocs={3} />;
  const salon = salons.find((x) => x.cle === cle);
  if (salon) {
    return (
      <div className="iv fl sl">
        <div className="iv-retour"><Link to={vers("salons")}><Icone nom="precedent" taille={18} />{t("sl.retour")}</Link></div>
        <h1 className="fl-titre">{nomSalon(salon, t)}</h1>
        <Conversation salon={salon} lire={lire} ecrire={ecrire} reagir={reagir} supprimer={supprimer} signaler={signaler} />
      </div>
    );
  }
  const aide = (x) => (x.type === "annonces" ? t("sl.annoncesAide") : x.type === "tous" ? t("sl.tousAide")
    : x.type === "covoiturage" ? t("sl.covoiturageAide") : t("sl.tableAide"));
  return (
    <div className="iv fl sl">
      <h1 className="fl-titre">{t("sl.titre")}</h1>
      <ul className="sl-liste">
        {salons.map((x) => (
          <li key={x.cle}>
            <Link to={`${vers("salons")}?s=${encodeURIComponent(x.cle)}`}>
              <span className={`sl-pastille sl-pastille--${x.type}`} aria-hidden="true">
                {x.type === "annonces" ? <Icone nom="cloche" taille={20} /> : x.type === "tous" ? <Icone nom="groupe" taille={20} />
                  : x.type === "covoiturage" ? <Icone nom="voiture" taille={20} /> : (/(\d+)\s*$/.exec(x.nom) || [])[1] || x.nom.slice(0, 2)}
              </span>
              <span className="sl-ligne">
                <b>{nomSalon(x, t)}</b>
                <span className="cv-doux cv-petit">{x.dernier ? `${x.dernier.auteur} : ${x.dernier.texte}` : aide(x)}</span>
              </span>
              {x.dernier && <span className="cv-doux cv-petit">{heure(x.dernier.cree_le, langue)}</span>}
            </Link>
          </li>
        ))}
      </ul>
      <p className="sl-prive cv-petit">{t("sl.prive")}</p>
    </div>
  );
}
