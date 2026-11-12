// LE MUR DE SOUVENIRS, CÔTÉ HÔTES (maquette Souvenirs) — /f/:id/souvenirs.
// Les photos (en attente comprises, à accepter ou retirer), les mots, et
// « Tout télécharger » (les photos publiées, en un fichier). Les photos se
// chargent derrière la session des hôtes.
// Sous le mur : les mots à masquer, le photographe, le coffre, le livre
// souvenir et « À ton tour » (ApresFete.jsx, retrait 2).
// Pas encore : le rappel « un an après » à l'écran.
import { useCallback, useEffect, useState } from "react";
import { useT } from "../../i18n";
import { api, imageAuthentifiee, signalementRetablir, signalementsListe, telechargerFichier } from "../../api/client";
import { Bouton, Interrupteur } from "../../ui";
import { Chargement } from "../../etats/Etats";
import { GrilleSouvenirs } from "../../fil/Souvenirs";
import { useFete } from "./EspaceFete";
import ApresFete from "./ApresFete";
import "../../fil/fil.css";

// Les <img> ne portent pas l'en-tête de session : chaque photo est chargée
// avec lui, puis rendue en adresse locale libérée au démontage.
function ImageHotes({ id, mid, alt }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let url = "";
    imageAuthentifiee(`/api/evenements/${id}/souvenirs/photo/${mid}`).then((u) => { url = u; setSrc(u); }).catch(() => {});
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [id, mid]);
  return src ? <img src={src} alt={alt} /> : <span className="sv-vide" aria-hidden="true" />;
}

// LES PHOTOS ÉCARTÉES (retrait 2) : floues ou refusées par le service de
// modération, ou masquées par des signalements. Les invités ne les voient
// pas ; les hôtes, si — et tranchent. Sans cet écran, un faux positif (une
// tenue traditionnelle, une photo de plage) serait définitif. On montre un
// NOMBRE de signalements, jamais qui.
function Ecartees({ id, Image, onRetablie }) {
  const { t } = useT();
  const [l, setL] = useState([]);
  const [erreur, setErreur] = useState(false);
  const charger = useCallback(() => signalementsListe(id).then((d) => setL(d.photos || [])).catch(() => {}), [id]);
  useEffect(() => { charger(); }, [charger]);
  if (!l.length) return null;
  async function retablir(mid) {
    setErreur(false);
    try { await signalementRetablir(id, mid); charger(); onRetablie(); } catch { setErreur(true); }
  }
  return (
    <section className="cv-carte sv-ecartees" aria-labelledby="sv-ecartees">
      <h2 id="sv-ecartees" className="cv-titre cv-titre--3">{t("gp.signalTitre", { n: l.length })}</h2>
      <p className="cv-doux cv-petit">{t("sv.ecarteesAide")}</p>
      <ul className="cv-liste">
        {l.map((p) => (
          <li key={p.id} className="sv-ecartee">
            <span className="sv-ecartee__image"><Image mid={p.id} alt="" /></span>
            <span className="cv-petit">{p.origine === "invites" ? t("gp.signalParInvites", { n: p.signalements }) : t("gp.signalParFiltre")}</span>
            <Bouton taille="petit" variante="contour" onClick={() => retablir(p.id)}>{t("gp.signalRetablir")}</Bouton>
          </li>
        ))}
      </ul>
      {erreur && <p role="alert" className="cv-petit">{t("fm.erreur")}</p>}
    </section>
  );
}

export default function SouvenirsHotes() {
  const { t } = useT();
  const { id, ev, recharger } = useFete();
  const [d, setD] = useState(null);
  const [filtre, setFiltre] = useState("tout");
  const [etat, setEtat] = useState("");
  const Image = useCallback(({ mid, alt }) => <ImageHotes id={id} mid={mid} alt={alt} />, [id]);
  const charger = useCallback(() => api.souvenirs(id).then(setD).catch(() => setEtat(t("fm.erreur"))), [id, t]);
  useEffect(() => { charger(); }, [charger]);
  async function decider(mid, decision) {
    try { setD(await api.souvenirDecider(id, mid, decision)); } catch { setEtat(t("fm.erreur")); }
  }
  if (!d) return <Chargement quoi="" blocs={3} />;
  return (
    <div className="fe fe--large sv-hotes">
      <div className="fe-tete">
        <div>
          <h1 className="cv-titre cv-titre--1 fe-h1">{t("sv.titre")}</h1>
          <p className="cv-doux fe-resume">{t("sv.resume", { p: d.photos.length, m: d.mots.length })}</p>
        </div>
        <Bouton variante="prune" icone="telecharger" onClick={() => telechargerFichier(`/api/evenements/${id}/souvenirs.zip`, `souvenirs_${id}.zip`).catch(() => setEtat(t("fm.erreur")))}>{t("sv.toutTelecharger")}</Bouton>
      </div>
      <p role="status" className="cv-petit fe-etat">{etat}</p>
      <div className="fe-outils">
        <div className="fe-filtres" role="group" aria-label={t("sv.titre")}>
          <button type="button" aria-pressed={filtre === "tout"} onClick={() => setFiltre("tout")}>{t("sv.tout", { n: d.photos.length })}</button>
          <button type="button" aria-pressed={filtre === "mots"} onClick={() => setFiltre("mots")}>{t("sv.mots", { n: d.mots.length })}</button>
        </div>
        {d.attente > 0 && <span className="fe-pastille-attente">{t("sv.attenteN", { n: d.attente })}</span>}
      </div>
      <Interrupteur libelle={t("sv.photosOuvert")} actif={ev.galerie_active !== false}
        onChange={(v) => api.modifierEvenement(id, { galerie_active: v }).then(recharger).catch(() => setEtat(t("fm.erreur")))} />
      <Ecartees id={id} Image={Image} onRetablie={charger} />
      <div data-ambiance="nuit" className="sv-fond">
        <GrilleSouvenirs d={d} filtre={filtre} Image={Image}
          actions={(p) => (
            <span className="sv-actions">
              <Bouton taille="petit" onClick={() => decider(p.id, "accepter")}>{t("sv.accepter")}</Bouton>
              <Bouton taille="petit" variante="contour" onClick={() => decider(p.id, "retirer")}>{t("sv.retirer")}</Bouton>
            </span>
          )} />
      </div>
      <ApresFete id={id} ev={ev} recharger={recharger} />
    </div>
  );
}
