// LE SCAN DE L'ACCUEIL (maquettes Accueil-scan, Accueil-resultats,
// Accueil-recherche). Registre A : la vue seulement. Le moteur — liste
// préchargée, hors ligne, anti-rebond, nombre de présents, caméra, règle de
// la porte — est scan/useScanneur.js ; ce que montre l'écran, scan/issue.js.
//
// Les résultats plein écran, chacun avec SON geste suivant :
//   bienvenue (vert) ; déjà entré à cette entrée (ambre) ;
//   à vérifier (ambre, ADR-009 : la règle dit « avertir ») → « Laisser entrer » ;
//   entrée non prévue (rouge, avec le NOM, ADR-009 : la règle refuse) →
//     « Faire entrer quand même » si ce porteur le peut, sinon « appelez
//     l'organisateur » ;
//   invitation non valide (rouge) ; panne (caméra, HTTPS).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useT } from "../i18n";
import { Bouton, FeuilleBas, Icone, useModale } from "../ui";
import { useScanneur } from "../scan/useScanneur";
import "./jourj.css";

const plat = (s) => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function Recherche({ ouverte, onFermer, invMap, traiter, estEntre }) {
  const { t } = useT();
  const [q, setQ] = useState("");
  // CHAQUE RECHERCHE REPART VIDE (2026-12-02). Le texte restait d'une
  // ouverture à l'autre : à l'essai en production, « Camille » tapé après
  // « Jules » donnait « JulesCamille », et « aucun invité ne correspond ».
  useEffect(() => { if (ouverte) setQ(""); }, [ouverte]);
  const liste = useMemo(() => [...invMap.entries()]
    .map(([code, x]) => ({ code, ...x }))
    .filter((x) => !q.trim() || plat(`${x.nom} ${x.code}`).includes(plat(q.trim())))
    .sort((a, b) => a.nom.localeCompare(b.nom))
    .slice(0, 40), [invMap, q]);
  return (
    <FeuilleBas ouverte={ouverte} onFermer={onFermer} titre={t("jj.r.titre")}>
      <label className="cv-champ">
        <span className="cv-invisible">{t("jj.chercher")}</span>
        <input type="search" className="cv-saisie" placeholder={t("jj.chercher")} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </label>
      <p className="cv-doux cv-petit">{t("jj.r.aide")}</p>
      {liste.length ? (
        <ul className="jj-liste">
          {liste.map((x) => (
            <li key={x.code}>
              <button type="button" onClick={() => { onFermer(); traiter(x.code); }} aria-label={t("jj.r.admettre", { nom: x.nom || x.code })}>
                <span><b>{x.nom || x.code}</b>{x.table && <span className="cv-doux cv-petit"> · {t("jj.table")} {x.table}</span>}</span>
                <span className="cv-doux cv-petit">{ouverte && estEntre(x.code) ? t("jj.r.entre") : x.reponse === "present" ? t("jj.r.vient") : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p>{t("jj.r.aucun")}</p>}
    </FeuilleBas>
  );
}

const RAISONS = { sans_reponse: "po.sansReponse", a_decline: "po.aDecline", hors_moment: "po.horsMoment" };

function Resultat({ r, onSuivant, onChercher, onLaisser, onReessayerCamera }) {
  const { t } = useT();
  // Accessibilité (2026-11-23) : le résultat couvre l'écran. Le focus y
  // entre (sur son premier geste) et les commandes cachées derrière sont
  // inertes tant qu'il est là — l'agent au clavier ne se perd pas dessous.
  const panneau = useRef(null);
  useModale(panneau);
  useEffect(() => { panneau.current?.querySelector(".jj-resultat__gestes button")?.focus(); }, [r]);
  // L'apparence : vert (entré), ambre (déjà entré, à vérifier), rouge (refus,
  // panne). La règle de la porte (« regle ») est rouge, mais NOMME la personne.
  const etat = { ok: "ok", deja: "deja", alerte: "deja" }[r.etat] || "refus";
  const icone = { ok: "valider", deja: "horloge", alerte: "horloge" }[r.etat] || "fermer";
  const titre = {
    ok: t("jj.bienvenue"), deja: t("jj.deja"), alerte: t("po.alerte"), regle: t("po.regle"),
    invalide: t("jj.refus"),
  }[r.etat] || r.titre;
  // « Table 2 » sous l'étiquette « Table » : on n'en garde que le numéro.
  const numeroTable = r.table && /^table\s/i.test(r.table) ? (/(\d+)\s*$/.exec(r.table) || [])[1] || r.table : r.table;
  const pourquoi = RAISONS[r.raison] ? t(RAISONS[r.raison]) : "";
  const moments = (r.momentsInvite || []).length && r.raison === "hors_moment"
    ? t("po.sesMoments", { moments: r.momentsInvite.join(" · ") }) : "";
  const decision = r.etat === "alerte" || r.etat === "regle";
  return (
    <div className={`jj-resultat jj-resultat--${etat}`} role="alertdialog" aria-modal="true" aria-labelledby="jj-resultat-titre" ref={panneau}>
      <span className="jj-resultat__rond" aria-hidden="true"><Icone nom={icone} taille={44} /></span>
      <p id="jj-resultat-titre" className="jj-resultat__etat">{titre}</p>
      {r.etat !== "erreur" && <p className="jj-resultat__nom">{r.etat === "invalide" ? r.detail : r.nom}</p>}
      {r.etat === "ok" && (
        <dl className="jj-chiffres">
          {r.table && <div><dt>{t("jj.table")}</dt><dd>{numeroTable}</dd></div>}
          <div><dt>{t((r.presents || 1) === 1 ? "jj.personnes.un" : "jj.personnes")}</dt><dd>{r.presents || 1}</dd></div>
        </dl>
      )}
      {/* L'invité de marque (lot V1) : dit à l'agent, sur toute issue où la
          personne est nommée — même un refus, pour qu'on appelle vite l'hôte. */}
      {r.marque && r.etat !== "invalide" && <p className="jj-marque" role="status">{t("jj.marque")}</p>}
      {r.etat === "ok" && r.force && <p className="jj-note">{t("po.force")}</p>}
      {r.etat === "ok" && r.async && <p className="jj-note">{t("jj.horsLigneNote")}</p>}
      {r.etat === "deja" && <p className="jj-note">{r.dejaHeure ? `${t("po.dejaA", { heure: r.dejaHeure })}. ` : ""}{t("jj.dejaAide")}</p>}
      {decision && (
        <>
          {pourquoi && <p className="jj-resultat__pourquoi">{pourquoi}</p>}
          {moments && <p className="jj-note">{moments}</p>}
          <p className="jj-note">{r.etat === "alerte" ? t("po.alerteAide") : r.forcable ? `${t("po.regleAide")} ${t("po.forcerNote")}` : t("po.appeler")}</p>
        </>
      )}
      {r.etat === "invalide" && <p className="jj-note">{t("jj.refusAide")}</p>}
      {r.etat === "erreur" && <p className="jj-note">{r.detail}</p>}
      <div className="jj-resultat__gestes">
        {r.etat === "alerte" && <Bouton large className="jj-bouton--ok" onClick={onLaisser}>{t("po.laisser")}</Bouton>}
        {r.etat === "regle" && r.forcable && <Bouton large variante="contour" onClick={onLaisser}>{t("po.forcer")}</Bouton>}
        {(r.etat === "invalide" || r.etat === "deja") && <Bouton variante="contour" large onClick={onChercher}>{t("jj.chercherNom")}</Bouton>}
        {/* CAMÉRA EN PANNE : LE NOM D'ABORD (2026-12-02). Défaut trouvé à
            l'essai en production : caméra refusée, cet écran recouvrait tout
            et n'offrait que « Réessayer », qui ne relançait même pas la
            caméra. Le recours de l'accueil — chercher par le nom — est
            désormais le PREMIER geste (le focus y va), puis un vrai
            « Réessayer la caméra ». */}
        {r.etat === "erreur" && r.camera ? (
          <>
            <Bouton large className="jj-bouton--ok" icone="chercher" onClick={onChercher}>{t("jj.chercher")}</Bouton>
            <Bouton large variante="contour" onClick={onReessayerCamera}>{t("jj.reessayerCamera")}</Bouton>
          </>
        ) : r.etat === "erreur" && r.acces
          // L'accès de l'agent est retiré (clé reprise…) : rien à « réessayer »,
          // l'agent a lu, il va voir l'organisateur (2026-12-02).
          ? <Bouton large className="jj-bouton--refus" onClick={onSuivant}>{t("jj.compris")}</Bouton>
          : decision
          ? <Bouton large variante="contour" onClick={onSuivant}>{t("po.nePas")}</Bouton>
          : <Bouton large className={`jj-bouton--${etat}`} onClick={onSuivant}>{etat === "refus" ? t("jj.reessayer") : t("jj.suivant")}</Bouton>}
      </div>
    </div>
  );
}

/** L'entrée où se tient l'agent (ADR-009). Rien à choisir pour une fête
 *  sans moment, ou à un seul moment. */
function ChoixEntree({ porte, moment, setMoment }) {
  const { t } = useT();
  const moments = porte?.moments || [];
  if (moments.length < 2) return null;
  return (
    <label className="jj-entree">
      <span>{t("po.entree")}</span>
      <select className="cv-saisie" value={moment} onChange={(e) => setMoment(e.target.value)} aria-describedby="jj-entree-aide">
        {moments.map((m) => <option key={m.id} value={m.id}>{m.nom}{m.heure ? ` · ${m.heure}` : ""}</option>)}
      </select>
      <span id="jj-entree-aide" className="cv-doux cv-petit">{t("po.entreeAide")}</span>
    </label>
  );
}

/**
 * @param porte  le nom de la clé (« Entrée principale »), ou rien
 * @param titre  l'intitulé de la fête
 */
export default function VueScan({ id, porte, titre, fnCodes, fnPorte, fnVerifier, fnConfirmer, onRetour }) {
  const { t } = useT();
  const s = useScanneur({ id, fnCodes, fnPorte, fnVerifier, fnConfirmer, idLecteur: "jj-lecteur" });
  const [cherche, setCherche] = useState(false);
  const fermer = useCallback(() => setCherche(false), []);
  const pct = s.total ? Math.min(100, Math.round((s.compteur / s.total) * 100)) : 0;

  return (
    <div className="cv-page jj" data-ambiance="nuit">
      <main className="jj-colonne">
        <div className="jj-haut">
          <div>
            {porte && <p className="jj-sur">{porte}</p>}
            <h1 className="jj-fete">{titre}</h1>
          </div>
          <span className={`jj-pastille ${s.enLigne ? "" : "jj-pastille--hors"}`}>{s.enLigne ? t("jj.enLigne") : t("jj.horsLigne")}</span>
        </div>
        <ChoixEntree porte={s.porte} moment={s.moment} setMoment={s.setMoment} />
        <div className="jj-compteur">
          <p><b>{s.compteur}</b> {s.total ? t("jj.arrives", { n: "", total: s.total }).trim() : t("jj.arrivesSans", { n: "" }).trim()}</p>
          <div className="jj-barre" role="img" aria-label={s.total ? t("jj.arrives", { n: s.compteur, total: s.total }) : t("jj.arrivesSans", { n: s.compteur })}>
            <span style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="jj-camera">
          <div id="jj-lecteur" className="jj-lecteur" />
          <span className="jj-cadre" aria-hidden="true" />
          <p className="jj-cadre__aide">{t("jj.cadre")}</p>
        </div>
        <div className="jj-bas">
          <Bouton variante="contour" icone="chercher" large onClick={() => setCherche(true)}>{t("jj.chercher")}</Bouton>
          {s.aSync > 0 && <Bouton variante="contour" large onClick={s.synchroniser} disabled={!s.enLigne}>{t("jj.synchroniser", { n: s.aSync })}</Bouton>}
          {onRetour && <Bouton variante="lien" onClick={onRetour}>{t("jj.retour")}</Bouton>}
        </div>
      </main>

      {s.enAttente && (
        <div className="jj-resultat jj-resultat--ok" role="dialog" aria-modal="true" aria-labelledby="jj-combien">
          <p className="jj-resultat__nom">{s.enAttente.nom}</p>
          {s.enAttente.table && <p className="jj-note">{t("jj.table")} {s.enAttente.table}</p>}
          <p id="jj-combien">{t("jj.combien")}</p>
          <p className="jj-note">{t("jj.annonce", { n: s.enAttente.max })}</p>
          <div className="jj-nombres">
            {Array.from({ length: s.enAttente.max }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" className={n === s.enAttente.max ? "jj-nombre--max" : undefined} onClick={() => s.choisirPresents(n)}>{n}</button>
            ))}
          </div>
        </div>
      )}
      {s.resultat && !s.enAttente && (
        <Resultat r={s.resultat} onSuivant={() => s.setResultat(null)} onLaisser={s.laisserEntrer}
          onChercher={() => { s.setResultat(null); setCherche(true); }} onReessayerCamera={s.relancerCamera} />
      )}
      <Recherche ouverte={cherche} onFermer={fermer} invMap={s.invMap} traiter={s.traiter} estEntre={s.estEntre} />
    </div>
  );
}
