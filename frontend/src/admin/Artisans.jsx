// LE BACK-OFFICE : ARTISANS À VÉRIFIER (maquette Admin-artisans) —
// /admin/artisans, réservé au rôle « admin » (le serveur répond 404 aux
// autres ; cet écran aussi). Décision 16 : Christian lit le formulaire de
// consentement et la preuve, puis approuve, demande des précisions ou
// refuse — chaque geste est journalisé, et l'artisan reçoit un courriel.
// La pièce s'ouvre déchiffrée dans un nouvel onglet, jamais mise en cache.
// Les « contrôles » automatiques de la maquette (registre, recherche
// d'images) attendent un logiciel de vérification : rien n'est simulé.
import "../orga/fete/fete.css";
import "./admin.css";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useT } from "../i18n";
import { api, imageAuthentifiee } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { BackOffice, Bouton, Carte, Champ, chemins } from "../ui";
import { Chargement, Introuvable } from "../etats/Etats";
import { ilYa } from "../organisateur/temps";

const ETATS = ["a_verifier", "precisions", "refuse", "verifie"];

function Detail({ id, onDecide }) {
  const { t, langue } = useT();
  const [d, setD] = useState(null);
  const [motif, setMotif] = useState("");
  const [etat, setEtat] = useState("");
  useEffect(() => { setD(null); setMotif(""); setEtat(""); api.adminArtisan(id).then(setD).catch(() => setEtat(t("adm.erreur"))); }, [id, t]);
  async function ouvrir(pid) {
    // Ouverte d'abord (le navigateur bloque les onglets ouverts après coup),
    // puis remplie quand la pièce déchiffrée est arrivée.
    // Pas de « noopener » ici : il rendrait `null` et la pièce s'ouvrirait
    // à la place du back-office. On coupe le lien à la main.
    const onglet = window.open("", "_blank");
    if (onglet) onglet.opener = null;
    try {
      const url = await imageAuthentifiee(`/api/admin/artisans/${id}/pieces/${pid}`);
      if (onglet) onglet.location.href = url; else window.location.assign(url);
    } catch { if (onglet) onglet.close(); setEtat(t("adm.erreur")); }
  }
  async function decider(decision) {
    setEtat("");
    try { await api.adminArtisanDecider(id, decision, motif.trim()); onDecide(); } catch (x) { setEtat(x.message || t("adm.erreur")); }
  }
  if (!d) return etat ? <p role="alert">{etat}</p> : <Chargement quoi="" blocs={2} />;
  const a = d.artisan;
  return (
    <div className="fe-colonne">
      <Carte titre={`${a.nom} · ${t(`mt.${a.metier}`)}`}>
        {a.presentation && <p className="adm-presentation">« {a.presentation} »</p>}
        <p className="cv-doux cv-petit">{[a.ville, a.langues, a.tarif_indicatif].filter(Boolean).join(" · ")}</p>
        {/^https:\/\//.test(a.site || "") && <a className="fe-lien" href={a.site} target="_blank" rel="noopener noreferrer nofollow">{a.site}</a>}
        {a.etat === "verifie" && <a className="fe-lien" href={chemins.artisan(a.slug)} target="_blank" rel="noopener noreferrer">{t("adm.voirFiche")}</a>}
      </Carte>
      <Carte titre={t("adm.formulaire")}>
        {a.consentement_le && <p className="cv-doux cv-petit">{t("adm.consenti", { quand: ilYa(a.consentement_le, langue) })}</p>}
        {d.pieces.length ? (
          <ul className="cv-liste">
            {d.pieces.map((p) => (
              <li key={p.id} className="adm-piece">
                <span>
                  <b>{t(`ar.p.${p.type}`)}</b>
                  <span className="cv-doux cv-petit">{[p.renseignements.nom_legal, p.renseignements.telephone, p.renseignements.adresse].filter(Boolean).join(" · ")}</span>
                </span>
                {p.page_url ? <a className="fe-lien" href={p.page_url} target="_blank" rel="noopener noreferrer nofollow">{t("adm.ouvrirPage")}</a>
                  : p.fichier && <Bouton taille="petit" variante="contour" onClick={() => ouvrir(p.id)}>{t("adm.ouvrirPiece")}</Bouton>}
              </li>
            ))}
          </ul>
        ) : <p className="cv-doux">{t("adm.aucunePiece")}</p>}
      </Carte>
      {a.etat === "a_verifier" && (
        <Carte titre={t("adm.decision")}>
          <Champ label={t("adm.motif")} multiligne maxLength={500} value={motif} onChange={(e) => setMotif(e.target.value)} />
          <div className="fe-boutons">
            <Bouton className="fe-vert" onClick={() => decider("verifier")}>{t("adm.approuver")}</Bouton>
            <Bouton variante="prune" onClick={() => decider("precisions")}>{t("adm.precisions")}</Bouton>
            <Bouton variante="danger" onClick={() => decider("refuser")}>{t("adm.refuser")}</Bouton>
          </div>
        </Carte>
      )}
      {a.motif && a.etat !== "a_verifier" && <p className="fe-note">{t("adm.dernierMotif", { motif: a.motif })}</p>}
      {etat && <p role="alert" className="cv-petit">{etat}</p>}
    </div>
  );
}

export default function AdminArtisans() {
  const { t, langue } = useT();
  const { compte } = useAuth();
  const [etat, setEtat] = useState("a_verifier");
  const [l, setL] = useState(null);
  const [choisi, setChoisi] = useState(null);
  const charger = useCallback(() => api.adminArtisans(etat).then((x) => { setL(x); setChoisi((c) => (x.some((a) => a.id === c) ? c : x[0]?.id || null)); }).catch(() => setL([])), [etat]);
  useEffect(() => { charger(); }, [charger]);
  if (compte && compte.role !== "admin") return <Introuvable />;
  return (
    <BackOffice actif="artisans" membre={compte?.prenom || compte?.email} compteurs={{ artisans: etat === "a_verifier" && l ? l.length : 0 }}>
      <div className="fe fe--large">
        <div className="fe-tete"><div>
          <h1 className="cv-titre cv-titre--1 fe-h1">{t("adm.titre")}</h1>
          <p className="cv-doux fe-resume">{t("adm.sous")}</p>
        </div></div>
        <div className="fe-messages">
          <nav aria-label={t("adm.titre")} className="fe-messages__liste">
            <div className="fe-filtres" role="group" aria-label={t("adm.etats")}>
              {ETATS.map((e) => <button key={e} type="button" aria-pressed={etat === e} onClick={() => setEtat(e)}>{t(`adm.e.${e}`)}</button>)}
            </div>
            {l === null ? <Chargement quoi="" blocs={2} /> : l.length ? (
              <ul>
                {l.map((a) => (
                  <li key={a.id}>
                    <button type="button" className="fe-msg" aria-pressed={a.id === choisi} onClick={() => setChoisi(a.id)}>
                      <span className="fe-msg__haut"><b>{a.nom}</b>{a.consentement_le && <span className="cv-doux cv-petit">{ilYa(a.consentement_le, langue)}</span>}</span>
                      <span className="cv-doux cv-petit">{[t(`mt.${a.metier}`), a.ville].filter(Boolean).join(" · ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="cv-doux">{t("adm.vide")}</p>}
          </nav>
          {choisi ? <Detail key={choisi} id={choisi} onDecide={charger} /> : <p className="cv-doux">{t("adm.choisir")}</p>}
        </div>
      </div>
    </BackOffice>
  );
}

export function AdminBientot() {
  const { t } = useT();
  const { compte } = useAuth();
  const { section } = useParams();
  if (compte && compte.role !== "admin") return <Introuvable />;
  return (
    <BackOffice actif={section} membre={compte?.prenom || compte?.email}>
      <p className="cv-doux">{t("adm.bientot")}</p>
    </BackOffice>
  );
}
