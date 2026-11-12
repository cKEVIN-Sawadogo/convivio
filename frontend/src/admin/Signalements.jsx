// LE BACK-OFFICE : SIGNALEMENTS (maquette Admin-signalements) —
// /admin/signalements, réservé au rôle « admin » (le serveur répond 404 aux
// autres ; cet écran aussi). Les hôtes nous confient une publication du fil
// qu'ils n'arrivent pas à régler (escalade.py).
//
// La maquette montre la photo « floutée par défaut ». On va plus loin : la
// photo n'est PAS téléchargée tant qu'on ne clique pas « Afficher ». Un flou
// CSS se retire en un geste dans l'inspecteur, et l'image nette serait déjà
// dans le navigateur ; ici, la voir est un acte délibéré, noté au journal
// par le serveur.
import "../orga/fete/fete.css";
import "./admin.css";
import { useCallback, useEffect, useState } from "react";
import { useT } from "../i18n";
import { api, imageAuthentifiee } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { BackOffice, Bouton, Carte } from "../ui";
import { Chargement, Introuvable } from "../etats/Etats";
import { ilYa } from "../organisateur/temps";

const ETATS = ["ouverts", "traites"];

function PhotoMasquee({ pid, mid }) {
  const { t } = useT();
  const [src, setSrc] = useState("");
  const [erreur, setErreur] = useState(false);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  async function afficher() {
    setErreur(false);
    try { setSrc(await imageAuthentifiee(`/api/admin/signalements/${pid}/photo/${mid}`)); } catch { setErreur(true); }
  }
  if (src) return <img src={src} alt="" className="bo-photo" />;
  return (
    <div className="bo-photo bo-photo--masquee">
      <span className="cv-doux cv-petit">{t("bo.sig.masquee")}</span>
      <Bouton taille="petit" variante="contour" onClick={afficher}>{t("bo.sig.afficher")}</Bouton>
      <span className="cv-doux cv-petit">{erreur ? t("bo.erreur") : t("bo.sig.journalise")}</span>
    </div>
  );
}

function Detail({ id, onDecide }) {
  const { t, langue } = useT();
  const [d, setD] = useState(null);
  const [etat, setEtat] = useState("");
  useEffect(() => { setD(null); setEtat(""); api.adminSignalement(id).then(setD).catch(() => setEtat(t("bo.erreur"))); }, [id, t]);
  async function decider(decision) {
    setEtat("");
    try { setD(await api.adminSignalementDecider(id, decision)); onDecide(); } catch (x) { setEtat(x.message || t("bo.erreur")); }
  }
  if (!d) return etat ? <p role="alert">{etat}</p> : <Chargement quoi="" blocs={2} />;
  return (
    <div className="fe-colonne">
      <Carte titre={d.fete}>
        <p className="cv-petit fe-alerte">
          {t(d.signalements === 1 ? "bo.sig.fois.un" : "bo.sig.fois", { n: d.signalements })} · {d.motifs.map((m) => t(`fl.sig.${m}`)).join(" · ")}
        </p>
        <p className="cv-doux cv-petit">{t("bo.sig.par", { auteur: d.auteur })}</p>
        {d.texte && <p className="adm-presentation">{d.texte}</p>}
        {d.photos.length > 0 && <div className="bo-photos">{d.photos.map((m) => <PhotoMasquee key={m} pid={d.id} mid={m} />)}</div>}
        <p className="cv-doux cv-petit">{t(`bo.sig.etat.${d.etat}`)}</p>
        {d.auteur_suspendu && <p className="fe-note">{t("bo.sig.suspendu")}</p>}
      </Carte>
      <Carte titre={t("bo.sig.historique")}>
        <ol className="cv-liste bo-historique">
          {d.historique.map((h, i) => (
            <li key={i}>
              <span>{t(`bo.sig.h.${h.quoi}`, { motif: h.motif ? t(`fl.sig.${h.motif}`) : "" })}</span>
              <span className="cv-doux cv-petit">{ilYa(h.quand, langue)}</span>
            </li>
          ))}
        </ol>
      </Carte>
      {!d.aide_decidee_le && (
        <Carte titre={t("bo.sig.decision")}>
          <div className="fe-boutons">
            <Bouton variante="prune" onClick={() => decider("retirer")}>{t("bo.sig.retirer")}</Bouton>
            <Bouton variante="contour" onClick={() => decider("garder")}>{t("bo.sig.garder")}</Bouton>
            {d.auteur !== "hôtes" && <Bouton variante="danger" onClick={() => decider("suspendre")}>{t("bo.sig.suspendre")}</Bouton>}
          </div>
          <p className="cv-doux cv-petit">{t("bo.sig.suspendreAide")}</p>
        </Carte>
      )}
      {etat && <p role="alert" className="cv-petit">{etat}</p>}
    </div>
  );
}

export default function AdminSignalements() {
  const { t, langue } = useT();
  const { compte } = useAuth();
  const [etat, setEtat] = useState("ouverts");
  const [l, setL] = useState(null);
  const [choisi, setChoisi] = useState(null);
  const charger = useCallback(() => api.adminSignalements(etat).then((x) => { setL(x); setChoisi((c) => (x.some((s) => s.id === c) ? c : x[0]?.id || null)); }).catch(() => setL([])), [etat]);
  useEffect(() => { charger(); }, [charger]);
  if (compte && compte.role !== "admin") return <Introuvable />;
  return (
    <BackOffice actif="signalements" membre={compte?.prenom || compte?.email} compteurs={{ signalements: etat === "ouverts" && l ? l.length : 0 }}>
      <div className="fe fe--large">
        <div className="fe-tete"><div>
          <h1 className="cv-titre cv-titre--1 fe-h1">{t("bo.sig.titre")}</h1>
          <p className="cv-doux fe-resume">{t("bo.sig.sous")}</p>
        </div></div>
        <div className="fe-messages">
          <nav aria-label={t("bo.sig.titre")} className="fe-messages__liste">
            <div className="fe-filtres" role="group" aria-label={t("bo.sig.etats")}>
              {ETATS.map((e) => <button key={e} type="button" aria-pressed={etat === e} onClick={() => setEtat(e)}>{t(`bo.sig.e.${e}`)}</button>)}
            </div>
            {l === null ? <Chargement quoi="" blocs={2} /> : l.length ? (
              <ul>
                {l.map((s) => (
                  <li key={s.id}>
                    <button type="button" className="fe-msg" aria-pressed={s.id === choisi} onClick={() => setChoisi(s.id)}>
                      <span className="fe-msg__haut"><b>{s.fete}</b><span className="cv-doux cv-petit">{ilYa(s.aide_demandee_le, langue)}</span></span>
                      <span className="cv-doux cv-petit">{s.motifs.map((m) => t(`fl.sig.${m}`)).join(" · ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="cv-doux">{t("bo.sig.vide")}</p>}
          </nav>
          {choisi ? <Detail key={choisi} id={choisi} onDecide={charger} /> : <p className="cv-doux">{t("bo.sig.choisir")}</p>}
        </div>
      </div>
    </BackOffice>
  );
}
