// LE FIL, CÔTÉ HÔTES (maquettes Fil-gestion, Mobile-moderation) — /f/:id/fil.
// À valider, signalés (sans dire qui a signalé), une annonce épinglée, et
// les règles : valider avant publication, partage de photos. Les photos se
// chargent derrière la session des hôtes (jamais par une adresse publique).
// Pas encore : les salons, les mots filtrés, les modérateurs, la traduction,
// le direct, la fermeture datée (phase 7, étapes suivantes ; le direct et la
// traduction attendent un fournisseur).
import { useCallback, useEffect, useState } from "react";
import { useT } from "../../i18n";
import { api, imageAuthentifiee } from "../../api/client";
import { Avatar, Bouton, Carte, Champ, Interrupteur, chemins } from "../../ui";
import { Chargement } from "../../etats/Etats";
import { ilYa } from "../../organisateur/temps";
import { useFete } from "./EspaceFete";
import { Conversation, nomSalon } from "../../fil/Salons";


function PhotoHotes({ id, mid }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let url = "";
    imageAuthentifiee(`/api/evenements/${id}/fil/photo/${mid}`).then((u) => { url = u; setSrc(u); }).catch(() => {});
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [id, mid]);
  return src ? <img src={src} alt="" className="fe-fil__photo" /> : <span className="fe-fil__photo" aria-hidden="true" />;
}

function Pub({ id, p, decider, signalee }) {
  const { t, langue } = useT();
  return (
    <article className={`cv-carte fe-fil__pub ${signalee ? "fe-fil__pub--signalee" : ""}`}>
      <header className="fe-fil__tete">
        <Avatar nom={p.auteur} taille={38} />
        <span><b>{p.auteur}</b><span className="cv-doux cv-petit"> · {ilYa(p.cree_le, langue)}</span></span>
      </header>
      {signalee && <p className="cv-petit fe-alerte">{t("fm.signalements", { n: p.signalements, motif: t(`fl.sig.${p.motif}`) })}</p>}
      {signalee && p.aide_demandee && <p className="fe-note">{t("fm.aideDemandee")}</p>}
      {p.texte && <p className="fe-fil__texte">{p.texte}</p>}
      {p.photos.length > 0 && <div className="fe-fil__photos">{p.photos.map((x) => <PhotoHotes key={x.id} id={id} mid={x.id} />)}</div>}
      <div className="fe-boutons">
        {signalee ? (
          <>
            <Bouton variante="prune" onClick={() => decider(p.id, "retirer")}>{t("fm.masquer")}</Bouton>
            <Bouton variante="contour" onClick={() => decider(p.id, "garder")}>{t("fm.garder")}</Bouton>
            {/* Phase 10·b : quand les hôtes n'arrivent pas à trancher. */}
            {!p.aide_demandee && <Bouton variante="contour" onClick={() => decider(p.id, "aide")}>{t("fm.aide")}</Bouton>}
          </>
        ) : (
          <>
            <Bouton className="fe-vert" onClick={() => decider(p.id, "publier")}>{t("fm.publier")}</Bouton>
            <Bouton variante="contour" onClick={() => decider(p.id, "retirer")}>{t("fm.refuser")}</Bouton>
            <Bouton variante="contour" onClick={() => decider(p.id, "publier", true)}>{t("fm.confiance", { nom: p.auteur.split(" ")[0] })}</Bouton>
          </>
        )}
      </div>
    </article>
  );
}

function SalonsHotes({ id }) {
  const { t } = useT();
  const [salons, setSalons] = useState(null);
  const [cle, setCle] = useState(null);
  useEffect(() => { api.salons(id).then(setSalons).catch(() => setSalons([])); }, [id]);
  const lire = useCallback(() => api.salon(id, cle), [id, cle]);
  const ecrire = useCallback((texte) => api.salonEcrire(id, cle, texte), [id, cle]);
  const retirer = useCallback((mid) => api.salonRetirer(id, mid), [id]);
  if (!salons) return <Chargement quoi="" blocs={2} />;
  const salon = salons.find((x) => x.cle === cle);
  return (
    <div className="fe-salons">
      <div className="fe-filtres" role="group" aria-label={t("fm.salons")}>
        {salons.map((x) => <button key={x.cle} type="button" aria-pressed={x.cle === cle} onClick={() => setCle(x.cle)}>{nomSalon(x, t)}</button>)}
      </div>
      {salon ? (
        <div className="cv-carte" data-ambiance="nuit"><Conversation key={cle} salon={salon} lire={lire} ecrire={ecrire} retirer={retirer} clair /></div>
      ) : <p className="cv-doux">{t("fm.choisirSalon")}</p>}
    </div>
  );
}

export default function FilHotes() {
  const { t } = useT();
  const { id, ev, resume, recharger } = useFete();
  const [m, setM] = useState(null);
  const [onglet, setOnglet] = useState("attente");
  const [annonce, setAnnonce] = useState("");
  const [etat, setEtat] = useState("");
  const charger = useCallback(() => api.filModeration(id).then(setM).catch(() => setEtat(t("fm.erreur"))), [id, t]);
  useEffect(() => { charger(); }, [charger]);
  async function decider(pid, decision, confiance = false) {
    try { setM(await (decision === "aide" ? api.filDemanderAide(id, pid) : api.filDecider(id, pid, decision, confiance))); } catch { setEtat(t("fm.erreur")); }
  }
  async function annoncer(e) {
    e.preventDefault();
    if (!annonce.trim()) return;
    try { await api.filAnnoncer(id, annonce.trim()); setAnnonce(""); setEtat(t("rg.enregistre")); } catch { setEtat(t("fm.erreur")); }
  }
  async function regle(champs) {
    try { await api.modifierEvenement(id, champs); await recharger(); charger(); } catch { setEtat(t("fm.erreur")); }
  }
  if (!m) return <Chargement quoi="" blocs={3} />;
  const liste = onglet === "attente" ? m.attente : m.signalees;
  return (
    <div className="fe fe--large">
      <div className="fe-tete">
        <div>
          <h1 className="cv-titre cv-titre--1 fe-h1">{t("fm.titre")}</h1>
          <p className="cv-doux fe-resume">{t("fm.sous")}</p>
        </div>
        {resume?.apercu_code
          ? <Bouton variante="contour" vers={`${chemins.invite(`${id}-${encodeURIComponent(resume.apercu_code)}`, "fil")}`}>{t("fm.voirInvite")}</Bouton>
          : <span className="cv-doux cv-petit">{t("fm.aucunInvite")}</span>}
      </div>
      <p role="status" className="cv-petit fe-etat">{etat}</p>
      <div className="fe-colonnes fe-colonnes--fil">
        <div className="fe-colonne">
          <div className="fe-filtres" role="group" aria-label={t("fm.titre")}>
            <button type="button" aria-pressed={onglet === "attente"} onClick={() => setOnglet("attente")}>{t("fm.aValider", { n: m.attente.length })}</button>
            <button type="button" aria-pressed={onglet === "signalees"} onClick={() => setOnglet("signalees")}>{t("fm.signales", { n: m.signalees.length })}</button>
            <button type="button" aria-pressed={onglet === "salons"} onClick={() => setOnglet("salons")}>{t("fm.salons")}</button>
          </div>
          {onglet === "salons" ? <SalonsHotes id={id} /> : liste.length ? liste.map((p) => <Pub key={p.id} id={id} p={p} decider={decider} signalee={onglet === "signalees"} />)
            : <p className="cv-doux">{onglet === "attente" ? t("fm.rienAValider") : t("fm.rienSignale")}</p>}
        </div>
        <div className="fe-colonne">
          <Carte titre={t("fm.regles")}>
            <Interrupteur libelle={t("fm.validation")} precision={t("fm.validationAide")} actif={m.fil_validation} onChange={(v) => regle({ fil_validation: v })} />
            <Interrupteur libelle={t("fm.photos")} actif={ev.galerie_active !== false} onChange={(v) => regle({ galerie_active: v })} />
          </Carte>
          <Bouton variante="contour" href={`/f/${id}/mur`} target="_blank" rel="noopener noreferrer">{t("fm.mur")}</Bouton>
          <Carte titre={t("fm.annonceTitre")}>
            <p className="cv-doux cv-petit">{t("fm.annonceAide")}</p>
            <form onSubmit={annoncer} className="fe-form">
              <Champ label={t("fm.annonceTexte")} multiligne value={annonce} maxLength={2000} onChange={(e) => setAnnonce(e.target.value)} />
              <Bouton type="submit" variante="prune">{t("fm.annonceEnvoyer")}</Bouton>
            </form>
          </Carte>
        </div>
      </div>
    </div>
  );
}
