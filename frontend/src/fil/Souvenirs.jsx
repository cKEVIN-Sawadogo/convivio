// LES SOUVENIRS, CÔTÉ INVITÉ (maquette Souvenirs-invite) — /i/:jeton/souvenirs.
// Les photos de la fête (galerie et fil publié) et les mots, par le lien de
// l'invité — jamais publics. Ses propres photos en attente des hôtes y sont
// marquées « en attente ».
import { useCallback, useEffect, useState } from "react";
import { useT } from "../i18n";
import { Bouton, Icone } from "../ui";
import { Chargement } from "../etats/Etats";
import { useInvite } from "../invite/EspaceInvite";
import { Retour, hotes } from "../invite/commun";
import { apiFil } from "./api";
import { commenceParVoyelle } from "../invite/outils";
import "./fil.css";

export function GrilleSouvenirs({ d, filtre, Image, actions }) {
  const { t } = useT();
  const photos = d.photos.filter((p) => filtre === "tout" || (filtre === "miennes" && p.mienne) || (filtre === "invites" && p.source !== "pro"));
  if (filtre === "mots") {
    return d.mots.length ? (
      <div className="sv-grille">
        {d.mots.map((m, k) => <blockquote key={k} className="sv-mot"><p>« {m.texte} »</p><footer className="cv-doux cv-petit">{m.auteur}</footer></blockquote>)}
      </div>
    ) : <p className="cv-doux">{t("sv.vide")}</p>;
  }
  return photos.length ? (
    <div className="sv-grille">
      {photos.map((p) => (
        <figure key={p.id} className={`sv-photo ${p.statut === "attente" ? "sv-photo--attente" : ""}`}>
          <Image mid={p.id} alt={p.auteur ? t("sv.photoDe", { auteur: p.auteur }) : t("sv.photo")} />
          {p.auteur && <figcaption>{p.auteur}</figcaption>}
          {p.statut === "attente" && <span className="sv-etat">{t("sv.attente")}</span>}
          {actions && p.statut === "attente" && actions(p)}
        </figure>
      ))}
    </div>
  ) : <p className="cv-doux">{t("sv.vide")}</p>;
}

export default function Souvenirs() {
  const { t } = useT();
  const { jeton, vers, donnees } = useInvite();
  const [d, setD] = useState(null);
  const [filtre, setFiltre] = useState("tout");
  const [etat, setEtat] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const charger = useCallback(() => apiFil.souvenirs(jeton).then(setD).catch(() => setD(false)), [jeton]);
  // Stable : un composant recréé à chaque rendu rechargerait chaque photo.
  const Image = useCallback(({ mid, alt }) => <img src={apiFil.souvenirPhoto(jeton, mid)} alt={alt} loading="lazy" />, [jeton]);
  useEffect(() => { charger(); }, [charger]);
  if (d === null) return <Chargement quoi="" blocs={3} />;
  if (!d) return <p className="iv-centre">{t("fl.introuvable")}</p>;
  const ev = donnees.evenement;
  const miennes = d.photos.filter((p) => p.mienne).length;
  async function ajouter(e) {
    const fichiers = [...e.target.files];
    e.target.value = "";
    if (!fichiers.length) return;
    setEnvoi(true); setEtat("");
    try { const r = await apiFil.deposer(jeton, fichiers); setEtat(r.attente ? t("sv.deposees") : t("sv.deposeesDirect")); charger(); } catch (x) { setEtat(x.statut === 400 || x.statut === 403 ? x.message : t("sv.erreur")); }
    setEnvoi(false);
  }
  return (
    <div className="iv fl">
      <Retour vers={vers("")} droite={<span className="cv-doux cv-petit">{d.photos.length + d.mots.length}</span>} />
      <h1 className="fl-titre">{t(commenceParVoyelle(hotes(ev, t)) ? "sv.titreInviteVoyelle" : "sv.titreInvite", { hotes: hotes(ev, t) })}</h1>
      <p className="cv-doux">{donnees.invite.prenom ? `${t("sv.merci", { prenom: donnees.invite.prenom })} ` : ""}{miennes ? t("sv.mesPhotos", { n: miennes }) : ""}</p>
      {d.fermes ? <p className="cv-doux">{t("sv.fermes")}</p> : (
        <label className={`cv-bouton cv-bouton--or cv-bouton--large sv-ajouter ${envoi ? "sv-ajouter--envoi" : ""}`}>
          <Icone nom="appareil" taille={18} />{envoi ? t("sv.envoi") : t("sv.ajouter")}
          <input type="file" accept="image/jpeg,image/png" multiple onChange={ajouter} disabled={envoi} />
        </label>
      )}
      {etat && <p role="status" className="cv-petit">{etat}</p>}
      <div className="fe-filtres fl-filtres" role="group" aria-label={t("sv.titre")}>
        <button type="button" aria-pressed={filtre === "tout"} onClick={() => setFiltre("tout")}>{t("sv.tout", { n: d.photos.length })}</button>
        <button type="button" aria-pressed={filtre === "miennes"} onClick={() => setFiltre("miennes")}>{t("sv.miennes")}</button>
        <button type="button" aria-pressed={filtre === "mots"} onClick={() => setFiltre("mots")}>{t("sv.mots", { n: d.mots.length })}</button>
      </div>
      <GrilleSouvenirs d={d} filtre={filtre} Image={Image} />
      {donnees.invite.rsvp_reponse === "absent" && <Bouton variante="contour" large vers={vers("absent")}>{t("sv.mot")}</Bouton>}
    </div>
  );
}
