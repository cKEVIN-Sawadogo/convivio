// LE FIL, CÔTÉ INVITÉ (maquettes Fil-invite, Fil-publication, Fil-publier).
//
// /i/:jeton/fil : l'annonce épinglée des hôtes, puis les publications —
// celles de l'invité en attente comprises, marquées « en attente des
// hôtes ». Une publication s'ouvre dans une feuille (commentaires,
// signaler). /i/:jeton/publier : des photos et un mot.
// Rien de ce fil n'est public (backend/fil.py) ; les photos se chargent par
// le lien personnel de l'invité.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useT } from "../i18n";
import { ActionFeuille, Avatar, Bouton, Champ, FeuilleBas, Icone } from "../ui";
import { Chargement } from "../etats/Etats";
import { ilYa } from "../organisateur/temps";
import { useInvite } from "../invite/EspaceInvite";
import { Retour } from "../invite/commun";
import { apiFil } from "./api";
import { Bienvenue } from "./Profil";
import "./fil.css";
import NotificationsInvite from "./NotificationsInvite";
import MenuMessage, { Reactions, copier, emoji, useAppuiLong } from "./MenuMessage";

const MOTIFS = ["inapproprie", "moi_sans_accord", "indesirable", "autre"];

function Photos({ jeton, p }) {
  const { t } = useT();
  if (!p.photos.length) return null;
  const [premiere, ...autres] = p.photos;
  const alt = (k) => t("fl.photo", { n: k + 1, total: p.photos.length, auteur: p.auteur });
  return (
    <div className={`fl-photos fl-photos--${Math.min(p.photos.length, 3)}`}>
      <img src={apiFil.photo(jeton, premiere.id)} alt={alt(0)} loading="lazy" />
      {autres.slice(0, 2).map((x, k) => <img key={x.id} src={apiFil.photo(jeton, x.id)} alt={alt(k + 1)} loading="lazy" />)}
    </div>
  );
}

function Carte({ jeton, p, onOuvrir, onAimer, onMenu }) {
  const { t, langue } = useT();
  // Appui long (doigt) ou clic droit (souris) : le menu du message (ADR-013).
  const gestes = useAppuiLong((el) => onMenu(p, el));
  if (p.type === "annonce") {
    return (
      <article className="fl-annonce" {...gestes}>
        <p className="fl-annonce__sur"><Icone nom="epingle" taille={16} />{t("fl.epingle")}</p>
        <p>{p.texte}</p>
        <Reactions reactions={p.reactions} ma={p.ma_reaction} />
      </article>
    );
  }
  return (
    <article className={`fl-pub ${p.etat === "attente" ? "fl-pub--attente" : ""}`} {...gestes}>
      <header className="fl-pub__tete">
        <Avatar nom={p.auteur} taille={38} />
        <span className="fl-pub__qui">
          <b>{p.auteur}</b>
          <span className="cv-doux cv-petit">{ilYa(p.cree_le, langue)}{p.etat === "attente" ? ` · ${t("fl.attente")}` : ""}</span>
        </span>
        <button type="button" className="fl-pub__options mm-ouvrir" aria-label={t("mm.actions")} aria-haspopup="dialog"
          onClick={(e) => onMenu(p, e.currentTarget.closest("article"))}>
          <Icone nom="options" taille={20} />
        </button>
      </header>
      {p.texte && <p className="fl-pub__texte">{p.texte}</p>}
      <Photos jeton={jeton} p={p} />
      <Reactions reactions={p.reactions} ma={p.ma_reaction} />
      {p.etat === "publiee" && (
        <div className="fl-pub__gestes">
          <button type="button" aria-pressed={p.aime_par_moi} onClick={() => onAimer(p)} aria-label={`${t("fl.aime")} · ${t("fl.aimeN", { n: p.aime })}`}>
            {/* Ma réaction si j'en ai une (ADR-013), sinon le cœur. */}
            {p.ma_reaction ? <span className="fl-ma-reaction" aria-hidden="true">{emoji(p.ma_reaction)}</span> : <Icone nom="coeur" taille={20} />}
            <span aria-hidden="true">{p.aime}</span>
          </button>
          <button type="button" onClick={() => onOuvrir(p, "commentaires")} aria-label={t("fl.commentairesN", { n: p.commentaires })}>
            <Icone nom="commentaire" taille={20} /><span aria-hidden="true">{p.commentaires}</span>
          </button>
        </div>
      )}
    </article>
  );
}

function FeuillePublication({ jeton, ouverte, onFermer, onChange }) {
  const { t, langue } = useT();
  const [coms, setComs] = useState(null);
  const [texte, setTexte] = useState("");
  const [vue, setVue] = useState("");
  const [etat, setEtat] = useState("");
  const p = ouverte?.p;
  useEffect(() => {
    setVue(ouverte?.vue || ""); setEtat(""); setTexte("");
    if (p && ouverte.vue === "commentaires") apiFil.commentaires(jeton, p.id).then(setComs).catch(() => setComs([]));
  }, [ouverte, p, jeton]);
  async function envoyer(e) {
    e.preventDefault();
    if (!texte.trim()) return;
    try { setComs(await apiFil.commenter(jeton, p.id, texte.trim())); setTexte(""); onChange(); } catch { setEtat(t("fl.pub.erreur")); }
  }
  async function signaler(m) {
    try { await apiFil.signaler(jeton, p.id, m); setEtat(t("fl.sig.envoye")); } catch (x) { setEtat(x.message); }
  }
  // Supprimer et signaler partent du menu du message (ADR-013) ; la feuille
  // garde les commentaires et le choix du motif.
  const titre = vue === "signaler" ? t("fl.sig.titre") : t("fl.commentaires");
  return (
    <FeuilleBas ouverte={Boolean(p)} onFermer={onFermer} titre={titre}>
      {vue === "signaler" && (
        <>
          <p className="cv-doux cv-petit">{t("fl.sig.aide")}</p>
          {MOTIFS.map((m) => <ActionFeuille key={m} onClick={() => signaler(m)}>{t(`fl.sig.${m}`)}</ActionFeuille>)}
        </>
      )}
      {vue === "commentaires" && (
        <>
          {coms === null ? <Chargement quoi="" blocs={1} /> : coms.length ? (
            <ul className="fl-coms">
              {coms.map((c) => (
                <li key={c.id}><Avatar nom={c.auteur} taille={30} /><span><b>{c.auteur}</b> {c.texte}<span className="cv-doux cv-petit"> · {ilYa(c.cree_le, langue)}</span></span></li>
              ))}
            </ul>
          ) : <p className="cv-doux">{t("fl.aucunCommentaire")}</p>}
          <form className="fl-commenter" onSubmit={envoyer}>
            <Champ label={t("fl.commenter")} value={texte} maxLength={500} onChange={(e) => setTexte(e.target.value)} />
            <Bouton type="submit" variante="contour">{t("fl.envoyer")}</Bouton>
          </form>
        </>
      )}
      {etat && <p role="status" className="cv-petit">{etat}</p>}
      <Bouton variante="contour" large onClick={onFermer}>{t("fl.fermer")}</Bouton>
    </FeuilleBas>
  );
}

export function FilInvite() {
  const { t } = useT();
  const { jeton, vers, donnees } = useInvite();
  const [d, setD] = useState(null);
  const [erreur, setErreur] = useState(false);
  const [ouverte, setOuverte] = useState(null);
  const [menu, setMenu] = useState(null);       // { p, ancre }
  const [annonce, setAnnonce] = useState("");   // « Copié », « Supprimé »… (lu par les lecteurs d'écran)
  const charger = useCallback(() => apiFil.lire(jeton).then(setD).catch(() => setErreur(true)), [jeton]);
  useEffect(() => { charger(); }, [charger]);
  const fermer = useCallback(() => setOuverte(null), []);
  const remplacer = (v) => setD((x) => ({ ...x, publications: x.publications.map((q) => (q.id === v.id ? { ...q, ...v } : q)) }));
  async function aimer(p) {
    // Le cœur : une réaction existe → elle part ; sinon ❤️ (comme le serveur).
    const avait = Boolean(p.ma_reaction || p.aime_par_moi);
    const reactions = { ...(p.reactions || {}) };
    if (avait && p.ma_reaction) { reactions[p.ma_reaction] -= 1; if (!reactions[p.ma_reaction]) delete reactions[p.ma_reaction]; }
    if (!avait) reactions.coeur = (reactions.coeur || 0) + 1;
    remplacer({ id: p.id, aime_par_moi: !avait, aime: p.aime + (avait ? -1 : 1), ma_reaction: avait ? null : "coeur", reactions });
    apiFil.aimer(jeton, p.id).catch(() => charger());
  }
  async function reagir(p, code) {
    try { remplacer(await apiFil.reagir(jeton, p.id, code)); } catch { charger(); }
  }
  function actionsDe(p) {
    const fermerMenu = () => setMenu(null);
    const a = [];
    if (p.etat === "publiee" && p.type !== "annonce") {
      a.push({ cle: "repondre", icone: "repondre", libelle: t("mm.repondre"), onClick: () => { fermerMenu(); setOuverte({ p, vue: "commentaires" }); } });
    }
    if (p.texte) {
      a.push({ cle: "copier", icone: "copier", libelle: t("mm.copier"), onClick: async () => { fermerMenu(); setAnnonce(t(await copier(p.texte) ? "mm.copie" : "mm.copieEchec")); } });
    }
    if (!p.de_moi && p.etat === "publiee" && p.type !== "annonce") {
      a.push({ cle: "signaler", icone: "drapeau", libelle: t("mm.signaler"), onClick: () => { fermerMenu(); setOuverte({ p, vue: "signaler" }); } });
    }
    if (p.de_moi) {
      a.push({ cle: "supprimer", icone: "fermer", libelle: t("mm.supprimer"), danger: true, confirmer: t("mm.confirmerSupprimer"),
        onClick: async () => { fermerMenu(); try { await apiFil.supprimer(jeton, p.id); setAnnonce(t("mm.supprime")); charger(); } catch { setAnnonce(t("fl.pub.erreur")); } } });
    }
    return a;
  }
  if (erreur) return <p className="iv-centre">{t("fl.introuvable")}</p>;
  if (!d) return <Chargement quoi="" blocs={3} />;
  const ev = donnees.evenement;
  // Première visite : l'invité dit comment il paraît avant d'entrer.
  if (!d.profil.accueilli) return <div className="iv fl"><Bienvenue profil={d.profil} onFini={charger} /></div>;
  return (
    <div className="iv fl">
      <div className="fl-haut">
        <div>
          <h1 className="fl-titre">{ev.nom_marie && ev.nom_mariee ? `${ev.nom_marie} & ${ev.nom_mariee}` : ev.titre}</h1>
          <p className="cv-doux cv-petit">{t("fl.sous")}</p>
        </div>
        <Bouton vers={vers("publier")} variante="or" className="fl-plus" aria-label={t("fl.publier")}><Icone nom="ajouter" taille={24} /></Bouton>
      </div>
      <NotificationsInvite jeton={jeton} compacte />
      {d.publications.length ? d.publications.map((p) => <Carte key={p.id} jeton={jeton} p={p} onOuvrir={(x, vue) => setOuverte({ p: x, vue })} onAimer={aimer}
        onMenu={(x, ancre) => { setAnnonce(""); setMenu({ p: x, ancre }); }} />)
        : <p className="cv-doux fl-vide">{t("fl.vide")}</p>}
      <FeuillePublication jeton={jeton} ouverte={ouverte} onFermer={fermer} onChange={charger} />
      {menu && (
        <MenuMessage ancre={menu.ancre} maReaction={menu.p.ma_reaction}
          onReagir={menu.p.etat === "publiee" ? (code) => reagir(menu.p, code) : undefined}
          actions={actionsDe(menu.p)} onFermer={() => setMenu(null)} />
      )}
      <p role="status" className="cv-invisible">{annonce}</p>
    </div>
  );
}

export function Publier() {
  const { t } = useT();
  const navigate = useNavigate();
  const { jeton, vers } = useInvite();
  const [photos, setPhotos] = useState([]);
  const [texte, setTexte] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [info, setInfo] = useState(null);
  const champ = useRef(null);
  useEffect(() => { apiFil.lire(jeton).then(setInfo).catch(() => setInfo(null)); }, [jeton]);
  // Une adresse locale par photo choisie, libérée quand la liste change.
  const apercus = useMemo(() => photos.map((f) => ({ f, url: URL.createObjectURL(f) })), [photos]);
  useEffect(() => () => apercus.forEach((x) => URL.revokeObjectURL(x.url)), [apercus]);
  function ajouter(e) {
    const l = [...photos, ...e.target.files];
    if (l.length > 10) setErreur(t("fl.pub.trop"));
    setPhotos(l.slice(0, 10));
    e.target.value = "";
  }
  async function publier() {
    setErreur("");
    if (!texte.trim() && !photos.length) return;
    setEnvoi(true);
    try { await apiFil.publier(jeton, texte, photos); navigate(vers("fil")); } catch (x) { setErreur(x.statut === 400 || x.statut === 403 ? x.message : t("fl.pub.erreur")); }
    setEnvoi(false);
  }
  const photosOk = info ? info.photos_actives : true;
  return (
    <div className="iv iv-formulaire fl">
      <Retour vers={vers("fil")} />
      <h1 className="iv-titre">{t("fl.pub.titre")} <em>{t("fl.pub.titreEm")}</em></h1>
      {photosOk ? (
        <div className="fl-choix-photos">
          {apercus.map((x, k) => (
            <div key={x.url} className="fl-vignette">
              <img src={x.url} alt="" />
              <button type="button" aria-label={t("fl.pub.retirer", { n: k + 1 })} onClick={() => setPhotos((l) => l.filter((_, j) => j !== k))}><Icone nom="fermer" taille={16} /></button>
            </div>
          ))}
          {photos.length < 10 && (
            <label className="fl-ajout">
              <Icone nom="ajouter" taille={24} /><span className="cv-invisible">{t("fl.pub.ajouter")}</span>
              <input ref={champ} type="file" accept="image/jpeg,image/png" multiple onChange={ajouter} />
            </label>
          )}
        </div>
      ) : <p className="cv-doux">{t("fl.pub.photosFermees")}</p>}
      <p className="cv-doux cv-petit">{t("fl.pub.photosAide")}</p>
      <Champ label={t("fl.pub.legende")} multiligne value={texte} maxLength={2000} onChange={(e) => setTexte(e.target.value)} />
      {erreur && <p role="alert" className="cv-petit">{erreur}</p>}
      <Bouton large onClick={publier} disabled={envoi || (!texte.trim() && !photos.length)}>{envoi ? t("fl.pub.envoi") : t("fl.pub.envoyer")}</Bouton>
      {info?.validation && <p className="iv-note cv-doux cv-petit">{t("fl.attenteAide")}</p>}
    </div>
  );
}
