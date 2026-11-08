// La vue « Cagnottes » de la console (ADR-006, lot 2·b).
//
// L'argent des cagnottes arrive sur le compte de la plateforme ; Christian le
// reverse à la main (Interac, virement). Cette vue répond à trois questions :
// qui attend mon approbation ? combien je dois, à qui ? qu'est-ce qui doit me
// faire hésiter ? Le serveur décide de tout (console.py) ; ici on montre et on
// demande.
import { useCallback, useEffect, useState } from "react";
import { apiConsole } from "../api/client";
import {
  montant, ETATS_CAGNOTTE, SIGNAUX, MOYENS, versementValable, quandRelatif,
} from "./format";

const FILTRES = [
  ["", "Toutes"],
  ["en_attente", "À approuver"],
  ["a_verser", "Reste à verser"],
  ["bloquees", "Bloquées"],
];

function Fenetre({ titre, children, onFermer }) {
  useEffect(() => {
    const fermer = (e) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", fermer);
    return () => window.removeEventListener("keydown", fermer);
  }, [onFermer]);
  return (
    <div className="cvc-voile" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <div className="cvc-fenetre" role="dialog" aria-modal="true" aria-labelledby="cvc-cag-titre">
        <h2 id="cvc-cag-titre">{titre}</h2>
        {children}
      </div>
    </div>
  );
}

function useEnvoi(action, onFait) {
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  async function lancer(...args) {
    setEnvoi(true);
    setErreur("");
    try { onFait(await action(...args)); }
    catch (e) { setErreur(e.message); setEnvoi(false); }
  }
  return { erreur, envoi, lancer };
}

function FenetreApprobation({ ligne, decision, onFermer, onFait }) {
  const [motif, setMotif] = useState("");
  const { erreur, envoi, lancer } = useEnvoi(
    () => apiConsole.deciderCagnotte(ligne.compte.id, decision, motif), onFait);
  const refus = decision === "refuser";
  return (
    <Fenetre titre={refus ? "Refuser la cagnotte" : "Approuver la cagnotte"} onFermer={onFermer}>
      <p>
        <strong>{ligne.compte.email}</strong> — {ligne.titre}<br />
        {refus
          ? "Les cagnottes de ce compte se ferment. Il pourra en redemander une ; elle repassera par vous."
          : "La cagnotte s'ouvre aux invités tout de suite. Les prochaines cagnottes de ce compte s'ouvriront sans nouvelle approbation."}
      </p>
      {ligne.signaux.length > 0 && (
        <div className="cvc-message" role="note">
          À regarder : {ligne.signaux.map((s) => SIGNAUX[s] || s).join(" · ")}
        </div>
      )}
      {refus && (
        <>
          <label htmlFor="cvc-cag-motif" className="cvc-section-titre" style={{ marginLeft: 0 }}>Motif (obligatoire)</label>
          <textarea id="cvc-cag-motif" className="cvc-zone" autoFocus maxLength={500} value={motif}
            onChange={(e) => setMotif(e.target.value)} placeholder="Ex. : identité impossible à vérifier" />
          <div className="cvc-aide">Gardé dans le journal.</div>
        </>
      )}
      {erreur && <div className="cvc-message" role="alert">{erreur}</div>}
      <div className="cvc-actions">
        <button type="button" className="cvc-bouton" onClick={onFermer}>Annuler</button>
        <button type="button" className="cvc-bouton" data-ton={refus ? "danger-plein" : "principal"}
          disabled={envoi || (refus && motif.trim().length < 5)} onClick={lancer}>
          {envoi ? "…" : refus ? "Refuser" : "Approuver"}
        </button>
      </div>
    </Fenetre>
  );
}

function FenetreVersement({ ligne, onFermer, onFait }) {
  const [v, setV] = useState({ montant: ligne.reste > 0 ? ligne.reste.toFixed(2) : "", moyen: "interac", reference: "", note: "" });
  const maj = (champ) => (e) => setV((x) => ({ ...x, [champ]: e.target.value }));
  const { erreur, envoi, lancer } = useEnvoi(
    () => apiConsole.noterVersement(ligne.evenement_id, { ...v, montant: Number(v.montant) }), onFait);
  const correction = Number(v.montant) < 0;
  return (
    <Fenetre titre="Noter un versement aux mariés" onFermer={onFermer}>
      <p>
        <strong>{ligne.titre}</strong> — {ligne.compte.email}<br />
        Reste dû : <strong>{montant(ligne.reste, ligne.devise)}</strong>. Faites d'abord le virement
        depuis votre banque, puis notez-le ici avec sa référence.
      </p>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "1fr 1fr", marginBottom: 10 }}>
        <div>
          <label htmlFor="cvc-v-montant" className="cvc-section-titre" style={{ marginLeft: 0 }}>Montant ({ligne.devise})</label>
          <input id="cvc-v-montant" className="cvc-recherche" style={{ width: "100%" }} inputMode="decimal"
            value={v.montant} onChange={maj("montant")} />
        </div>
        <div>
          <label htmlFor="cvc-v-moyen" className="cvc-section-titre" style={{ marginLeft: 0 }}>Moyen</label>
          <select id="cvc-v-moyen" className="cvc-select" style={{ width: "100%" }} value={v.moyen} onChange={maj("moyen")}>
            {Object.entries(MOYENS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
      </div>
      <label htmlFor="cvc-v-ref" className="cvc-section-titre" style={{ marginLeft: 0 }}>Référence du virement (obligatoire)</label>
      <input id="cvc-v-ref" className="cvc-recherche" style={{ width: "100%", marginBottom: 10 }} maxLength={200}
        value={v.reference} onChange={maj("reference")} placeholder="Ex. : numéro de confirmation Interac" />
      <label htmlFor="cvc-v-note" className="cvc-section-titre" style={{ marginLeft: 0 }}>
        Note {correction ? "(obligatoire pour une correction)" : "(facultative)"}
      </label>
      <textarea id="cvc-v-note" className="cvc-zone" style={{ minHeight: 60 }} maxLength={500}
        value={v.note} onChange={maj("note")} />
      <div className="cvc-aide">
        Une erreur se corrige par un montant négatif expliqué — jamais en effaçant une ligne.
      </div>
      {erreur && <div className="cvc-message" role="alert">{erreur}</div>}
      <div className="cvc-actions">
        <button type="button" className="cvc-bouton" onClick={onFermer}>Annuler</button>
        <button type="button" className="cvc-bouton" data-ton="principal"
          disabled={envoi || !versementValable(v, ligne.reste)} onClick={lancer}>
          {envoi ? "…" : correction ? "Noter la correction" : "Noter le versement"}
        </button>
      </div>
    </Fenetre>
  );
}

function FenetreBlocage({ ligne, onFermer, onFait }) {
  const bloquer = !ligne.versements_bloques;
  const [motif, setMotif] = useState("");
  const { erreur, envoi, lancer } = useEnvoi(
    () => apiConsole.bloquerVersements(ligne.evenement_id, bloquer, motif), onFait);
  return (
    <Fenetre titre={bloquer ? "Bloquer les versements" : "Débloquer les versements"} onFermer={onFermer}>
      <p>
        <strong>{ligne.titre}</strong> — {ligne.compte.email}<br />
        {bloquer
          ? "Aucun versement ne pourra être noté pour cette fête tant qu'elle est bloquée (contestation bancaire, doute sur l'identité…). Les invités peuvent toujours donner."
          : `Bloqués pour : « ${ligne.versements_motif} ». Les versements redeviennent possibles.`}
      </p>
      {bloquer && (
        <>
          <label htmlFor="cvc-b-motif" className="cvc-section-titre" style={{ marginLeft: 0 }}>Motif (obligatoire)</label>
          <textarea id="cvc-b-motif" className="cvc-zone" autoFocus maxLength={500} value={motif}
            onChange={(e) => setMotif(e.target.value)} placeholder="Ex. : contestation Stripe du 8 novembre" />
        </>
      )}
      {erreur && <div className="cvc-message" role="alert">{erreur}</div>}
      <div className="cvc-actions">
        <button type="button" className="cvc-bouton" onClick={onFermer}>Annuler</button>
        <button type="button" className="cvc-bouton" data-ton={bloquer ? "danger-plein" : "principal"}
          disabled={envoi || (bloquer && motif.trim().length < 5)} onClick={lancer}>
          {envoi ? "…" : bloquer ? "Bloquer" : "Débloquer"}
        </button>
      </div>
    </Fenetre>
  );
}

export default function Cagnottes({ onChange }) {
  const [filtre, setFiltre] = useState("");
  const [lignes, setLignes] = useState([]);
  const [erreur, setErreur] = useState("");
  const [succes, setSucces] = useState("");
  const [fenetre, setFenetre] = useState(null);
  const [ouverte, setOuverte] = useState(null);

  const charger = useCallback(async () => {
    setErreur("");
    try { setLignes(await apiConsole.cagnottes({ filtre })); }
    catch (e) { setErreur(e.message); }
  }, [filtre]);
  useEffect(() => { charger(); }, [charger]);

  function fait(message) {
    return () => {
      setFenetre(null);
      setSucces(message);
      charger();
      onChange?.();
    };
  }

  const totalDu = lignes.reduce((acc, l) => {
    if (l.reste > 0.005) acc[l.devise] = (acc[l.devise] || 0) + l.reste;
    return acc;
  }, {});

  return (
    <div className="cvc-carte">
      <div className="cvc-carte-entete">
        <div>
          <h2 className="cvc-carte-titre">Cagnottes et versements</h2>
          <p className="cvc-carte-sous">
            Reste à verser : {Object.keys(totalDu).length
              ? Object.entries(totalDu).map(([d, n]) => montant(n, d)).join(" · ")
              : "rien"}
          </p>
        </div>
        <div className="cvc-filtres">
          <label className="sr-only" htmlFor="cvc-cag-filtre">Filtrer les cagnottes</label>
          <select id="cvc-cag-filtre" className="cvc-select" value={filtre} onChange={(e) => setFiltre(e.target.value)}>
            {FILTRES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>
      {erreur && <div className="cvc-message" role="alert">{erreur}</div>}
      {succes && <div className="cvc-message" data-ton="ok" role="status">{succes}</div>}
      <div className="cvc-tableau-cadre">
        <table className="cvc-tableau">
          <thead>
            <tr><th>Fête</th><th>État</th><th>Encaissé (net)</th><th>Versé</th><th>Reste dû</th><th>Signaux</th><th>Décision</th></tr>
          </thead>
          <tbody>
            {lignes.length === 0 ? (
              <tr><td colSpan={7} className="cvc-vide">Aucune cagnotte pour ce filtre.</td></tr>
            ) : lignes.map((l) => {
              const etat = ETATS_CAGNOTTE[l.etat] || ETATS_CAGNOTTE.fermee;
              return (
                <tr key={l.evenement_id}>
                  <td>
                    <div className="cvc-qui" style={{ minWidth: 180 }}>
                      <div>
                        <strong>{l.titre}</strong>
                        <small>{l.compte.email}{l.date ? ` · ${l.date}` : ""}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="cvc-badge" data-ton={etat.ton}>{etat.libelle}</span>
                    {l.versements_motif && <div className="cvc-fil-quand">{l.versements_motif}</div>}
                  </td>
                  <td>
                    {montant(l.net, l.devise)}
                    <div className="cvc-fil-quand">{l.nb_contributions} don(s) · brut {montant(l.brut, l.devise)}</div>
                  </td>
                  <td>
                    {montant(l.verse, l.devise)}
                    {l.versements.length > 0 && (
                      <div className="cvc-fil-quand">
                        <button type="button" className="cvc-lien" onClick={() => setOuverte(ouverte === l.evenement_id ? null : l.evenement_id)}>
                          {l.versements.length} versement(s)
                        </button>
                      </div>
                    )}
                    {ouverte === l.evenement_id && (
                      <ul className="cvc-fil" style={{ maxHeight: "none" }}>
                        {l.versements.map((v) => (
                          <li key={v.id} style={{ padding: "6px 0" }}>
                            <div className="cvc-fil-texte">
                              <strong>{montant(v.montant, v.devise)}</strong> · {MOYENS[v.moyen] || v.moyen} · {v.reference}
                              {v.note && <div className="cvc-fil-quand">{v.note}</div>}
                              <div className="cvc-fil-quand">{quandRelatif(v.cree_le)}</div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td><strong style={{ color: l.reste > 0.005 ? "var(--cvc-accent-texte)" : undefined }}>{montant(l.reste, l.devise)}</strong></td>
                  <td>
                    {l.signaux.length === 0 ? <span className="cvc-fil-quand">—</span>
                      : l.signaux.map((s) => <div key={s}><span className="cvc-badge" data-ton="alerte">{SIGNAUX[s] || s}</span></div>)}
                  </td>
                  <td>
                    <div className="cvc-actions">
                      {l.etat === "en_attente" ? (
                        <>
                          <button type="button" className="cvc-bouton" data-ton="principal"
                            onClick={() => setFenetre({ type: "approbation", ligne: l, decision: "approuver" })}>Approuver</button>
                          <button type="button" className="cvc-bouton" data-ton="danger"
                            onClick={() => setFenetre({ type: "approbation", ligne: l, decision: "refuser" })}>Refuser</button>
                        </>
                      ) : (
                        <>
                          {!l.versements_bloques && l.compte.statut === "actif" && l.reste > 0.005 && (
                            <button type="button" className="cvc-bouton" data-ton="principal"
                              onClick={() => setFenetre({ type: "versement", ligne: l })}>Noter un versement</button>
                          )}
                          <button type="button" className="cvc-bouton" data-ton={l.versements_bloques ? undefined : "danger"}
                            onClick={() => setFenetre({ type: "blocage", ligne: l })}>
                            {l.versements_bloques ? "Débloquer" : "Bloquer"}
                          </button>
                          {l.verse > 0 && (
                            <button type="button" className="cvc-bouton"
                              onClick={() => setFenetre({ type: "versement", ligne: l })}>Corriger</button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {fenetre?.type === "approbation" && (
        <FenetreApprobation ligne={fenetre.ligne} decision={fenetre.decision} onFermer={() => setFenetre(null)}
          onFait={fait(fenetre.decision === "approuver" ? "Cagnotte approuvée : elle est ouverte aux invités." : "Cagnotte refusée.")} />
      )}
      {fenetre?.type === "versement" && (
        <FenetreVersement ligne={fenetre.ligne} onFermer={() => setFenetre(null)} onFait={fait("Versement noté.")} />
      )}
      {fenetre?.type === "blocage" && (
        <FenetreBlocage ligne={fenetre.ligne} onFermer={() => setFenetre(null)}
          onFait={fait(fenetre.ligne.versements_bloques ? "Versements débloqués." : "Versements bloqués.")} />
      )}
    </div>
  );
}
