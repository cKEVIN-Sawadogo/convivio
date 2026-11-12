// LE BACK-OFFICE : JOURNAL DES ACTIONS — /admin/journal, réservé au rôle
// « admin ». Pas de maquette dédiée dans la refonte : l'écran suit la famille
// Admin-* et lit le journal de la console (/api/console/journal, journal.py).
// Trois vues : tout, ce que l'équipe a fait (avec QUI), et les gestes
// sensibles (lectures de données privées, suspensions, échecs de connexion).
// On remonte le temps par pages de 50 (« Plus anciens »).
import "../orga/fete/fete.css";
import "./admin.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "../i18n";
import { apiConsole } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { BackOffice, Bouton, Champ } from "../ui";
import { Chargement, Introuvable } from "../etats/Etats";

const VUES = ["", "equipe", "sensibles"];
const PAGE = 50;

function heure(iso, langue) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(langue, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function AdminJournal() {
  const { t, langue } = useT();
  const { compte } = useAuth();
  const [vue, setVue] = useState("");
  const [q, setQ] = useState("");
  const [qPose, setQPose] = useState("");
  const [l, setL] = useState(null);
  const [fin, setFin] = useState(false);
  const [erreur, setErreur] = useState("");
  const minuterie = useRef(0);
  useEffect(() => {
    clearTimeout(minuterie.current);
    minuterie.current = setTimeout(() => setQPose(q.trim()), 300);
    return () => clearTimeout(minuterie.current);
  }, [q]);
  const charger = useCallback(async (avant = "") => {
    setErreur("");
    try {
      const x = await apiConsole.journal({ action: vue, q: qPose, avant, limite: PAGE });
      setL((ancien) => (avant ? [...(ancien || []), ...x] : x));
      setFin(x.length < PAGE);
    } catch { setErreur(t("bo.erreur")); if (!avant) setL([]); }
  }, [vue, qPose, t]);
  useEffect(() => { setL(null); charger(); }, [charger]);
  if (compte && compte.role !== "admin") return <Introuvable />;
  return (
    <BackOffice actif="journal" membre={compte?.prenom || compte?.email}>
      <div className="fe fe--large">
        <div className="fe-tete"><div>
          <h1 className="cv-titre cv-titre--1 fe-h1">{t("bo.jr.titre")}</h1>
          <p className="cv-doux fe-resume">{t("bo.jr.sous")}</p>
        </div></div>
        <div className="bo-outils">
          <div className="fe-filtres" role="group" aria-label={t("bo.jr.vues")}>
            {VUES.map((v) => <button key={v || "tout"} type="button" aria-pressed={vue === v} onClick={() => setVue(v)}>{t(`bo.jr.v.${v || "tout"}`)}</button>)}
          </div>
          <div className="bo-recherche"><Champ label={t("bo.jr.chercher")} type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" /></div>
        </div>
        {l === null ? <Chargement quoi="" blocs={3} /> : l.length ? (
          <>
            <div className="fe-tableau bo-defile">
              <table>
                <thead><tr><th>{t("bo.jr.quand")}</th><th>{t("bo.jr.action")}</th><th>{t("bo.jr.compte")}</th><th>{t("bo.jr.par")}</th><th>{t("bo.jr.d")}</th></tr></thead>
                <tbody>
                  {l.map((x) => (
                    <tr key={x.id}>
                      <td className="bo-nowrap">{heure(x.quand, langue)}</td>
                      <td>{x.sensible ? <b className="fe-alerte">{x.libelle}</b> : x.libelle}</td>
                      <td className="bo-ref">{x.email || "—"}</td>
                      <td className="bo-ref">{x.acteur_id ? (x.acteur_email || t("bo.jr.acteurParti")) : t("bo.jr.lui")}</td>
                      <td className="bo-ref cv-doux">{x.acteur_id ? "" : [x.appareil, x.ip].filter(Boolean).join(" · ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!fin && <div className="fe-boutons"><Bouton variante="contour" onClick={() => charger(l[l.length - 1].quand)}>{t("bo.jr.plus")}</Bouton></div>}
          </>
        ) : <p className="cv-doux">{t("bo.jr.vide")}</p>}
        {erreur && <p role="alert" className="cv-petit">{erreur}</p>}
      </div>
    </BackOffice>
  );
}
