// LE SCAN DE L'ACCUEIL (maquettes Accueil-scan, Accueil-resultats,
// Accueil-recherche). Registre A : la vue seulement. Le moteur — liste
// préchargée, hors ligne, anti-rebond, nombre de présents, caméra — est
// scan/useScanneur.js, le même que l'ancien écran : aucune règle ne change.
//
// Trois résultats plein écran : bienvenue (vert), déjà entré (ambre),
// invitation non valide (rouge) — chacun avec SON geste suivant.
import { useCallback, useMemo, useState } from "react";
import { useT } from "../i18n";
import { Bouton, FeuilleBas, Icone } from "../ui";
import { kDone, lire, useScanneur } from "../scan/useScanneur";
import "./jourj.css";

const plat = (s) => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function Recherche({ id, ouverte, onFermer, invMap, traiter }) {
  const { t } = useT();
  const [q, setQ] = useState("");
  const entres = ouverte ? lire(kDone(id), {}) : {};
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
                <span className="cv-doux cv-petit">{entres[x.code] ? t("jj.r.entre") : x.reponse === "present" ? t("jj.r.vient") : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p>{t("jj.r.aucun")}</p>}
    </FeuilleBas>
  );
}

function Resultat({ r, onSuivant, onChercher }) {
  const { t } = useT();
  const etat = r.couleur === "success.main" ? "ok" : r.couleur === "warning.main" ? "deja" : "refus";
  // Un rouge n'est pas toujours un refus : caméra coupée, page sans HTTPS…
  // Ceux-là gardent leur propre titre, sans le conseil donné pour un code refusé.
  const refusDeCode = etat === "refus" && [t("scan.refused"), t("scan.unknownOffline")].includes(r.titre);
  const icone = etat === "ok" ? "valider" : etat === "deja" ? "horloge" : "fermer";
  const titre = etat === "ok" ? t("jj.bienvenue") : etat === "deja" ? t("jj.deja") : refusDeCode ? t("jj.refus") : r.titre;
  // « Table 2 » sous l'étiquette « Table » : on n'en garde que le numéro.
  const numeroTable = r.table && /^table\s/i.test(r.table) ? (/(\d+)\s*$/.exec(r.table) || [])[1] || r.table : r.table;
  return (
    <div className={`jj-resultat jj-resultat--${etat}`} role="alert">
      <span className="jj-resultat__rond" aria-hidden="true"><Icone nom={icone} taille={44} /></span>
      <p className="jj-resultat__etat">{titre}</p>
      <p className="jj-resultat__nom">{etat === "refus" ? (refusDeCode ? r.detail : "") : r.detail}</p>
      {etat === "ok" && (
        <dl className="jj-chiffres">
          {r.table && <div><dt>{t("jj.table")}</dt><dd>{numeroTable}</dd></div>}
          <div><dt>{t((r.presents || 1) === 1 ? "jj.personnes.un" : "jj.personnes")}</dt><dd>{r.presents || 1}</dd></div>
        </dl>
      )}
      {etat === "ok" && r.async && <p className="jj-note">{t("jj.horsLigneNote")}</p>}
      {etat === "deja" && <p className="jj-note">{t("jj.dejaAide")}</p>}
      {etat === "refus" && <p className="jj-note">{refusDeCode ? t("jj.refusAide") : r.detail}</p>}
      <div className="jj-resultat__gestes">
        {etat !== "ok" && <Bouton variante="contour" large onClick={onChercher}>{t("jj.chercherNom")}</Bouton>}
        <Bouton large className={`jj-bouton--${etat}`} onClick={onSuivant}>{etat === "refus" ? t("jj.reessayer") : t("jj.suivant")}</Bouton>
      </div>
    </div>
  );
}

/**
 * @param porte  le nom de la clé (« Entrée principale »), ou rien
 * @param titre  l'intitulé de la fête
 */
export default function VueScan({ id, porte, titre, fnCodes, fnVerifier, fnConfirmer, onRetour }) {
  const { t } = useT();
  const s = useScanneur({ id, fnCodes, fnVerifier, fnConfirmer, idLecteur: "jj-lecteur" });
  const [cherche, setCherche] = useState(false);
  const fermer = useCallback(() => setCherche(false), []);
  const pct = s.total ? Math.min(100, Math.round((s.compteur / s.total) * 100)) : 0;

  return (
    <div className="cv-page jj" data-ambiance="nuit">
      <main className="jj-colonne">
        <div className="jj-haut">
          <div>
            {porte && <p className="jj-sur">{porte}</p>}
            <p className="jj-fete">{titre}</p>
          </div>
          <span className={`jj-pastille ${s.enLigne ? "" : "jj-pastille--hors"}`}>{s.enLigne ? t("jj.enLigne") : t("jj.horsLigne")}</span>
        </div>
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
        <Resultat r={s.resultat} onSuivant={() => s.setResultat(null)} onChercher={() => { s.setResultat(null); setCherche(true); }} />
      )}
      <Recherche id={id} ouverte={cherche} onFermer={fermer} invMap={s.invMap} traiter={s.traiter} />
    </div>
  );
}
