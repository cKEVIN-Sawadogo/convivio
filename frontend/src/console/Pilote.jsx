// LE PILOTE MESURÉ (ADR-010) — la vue de la console.
//
// Ce que l'ADR-010 demande de mesurer sur 5 à 10 vraies fêtes avant
// l'ouverture : le passage de l'étape 2 (la carte) et ce qu'on y choisit,
// les envois, les ouvertures, le taux de réponse et son délai, les scans à
// la porte. Des COMPTES seulement (backend/pilote.py) : aucun invité n'est
// nommé ici. Une fête entre au pilote avec l'accord de son organisateur,
// recueilli hors du produit (RUNBOOK_OPS).
import { useCallback, useEffect, useState } from "react";
import { apiConsole } from "../api/client";

const pc = (x) => (x == null ? "—" : `${Math.round(x * 100)} %`);
const heures = (h) => (h == null ? "—" : h < 48 ? `${h} h` : `${Math.round(h / 24)} j`);

export default function Pilote() {
  const [donnees, setDonnees] = useState(null);
  const [q, setQ] = useState("");
  const [trouvees, setTrouvees] = useState([]);
  const [erreur, setErreur] = useState("");

  const charger = useCallback(async () => {
    setErreur("");
    try { setDonnees(await apiConsole.pilote()); } catch (e) { setErreur(e.message); }
  }, []);
  useEffect(() => { charger(); }, [charger]);

  async function chercher(e) {
    e.preventDefault();
    setErreur("");
    try { setTrouvees(await apiConsole.chercherPilote(q)); } catch (x) { setErreur(x.message); }
  }
  async function changer(id, pilote) {
    try {
      await apiConsole.changerPilote(id, pilote);
      setTrouvees((l) => l.map((f) => (f.id === id ? { ...f, pilote } : f)));
      await charger();
    } catch (x) { setErreur(x.message); }
  }

  const e = donnees?.ensemble;
  return (
    <div className="cvc-carte">
      <div className="cvc-carte-entete">
        <div>
          <h2 className="cvc-carte-titre">Pilote</h2>
          <p className="cvc-carte-sous">5 à 10 fêtes suivies avant l'ouverture. Des chiffres, aucun nom d'invité.</p>
        </div>
        <form className="cvc-filtres" onSubmit={chercher}>
          <label className="sr-only" htmlFor="cvc-p-q">Ajouter une fête</label>
          <input id="cvc-p-q" className="cvc-recherche" placeholder="Adresse du compte ou identifiant de la fête…"
            value={q} onChange={(x) => setQ(x.target.value)} />
          <button type="submit" className="cvc-bouton">Chercher</button>
        </form>
      </div>
      {erreur && <div className="cvc-message" role="alert">{erreur}</div>}
      {trouvees.length > 0 && (
        <ul className="cvc-fil">
          {trouvees.map((f) => (
            <li key={f.id}>
              <span className="cvc-fil-texte">{f.titre || f.id} · {f.date || "sans date"}</span>
              <button type="button" className="cvc-lien" onClick={() => changer(f.id, !f.pilote)}>
                {f.pilote ? "Retirer du pilote" : "Ajouter au pilote"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {e && (
        <p className="cvc-aide" role="status">
          {e.fetes} fête(s) · étape 2 passée : {e.etape2_passee}/{e.fetes} · {e.envoyes} invitations envoyées ·
          taux de réponse {pc(e.taux_reponse)} · {e.entrees} entrées scannées
        </p>
      )}
      <div className="cvc-tableau-cadre">
        <table className="cvc-tableau">
          <thead>
            <tr><th>Fête</th><th>Étape 2</th><th>Carte</th><th>Envoyées</th><th>Ouvertes</th>
              <th>Réponses</th><th>Délai médian</th><th>Entrées</th><th></th></tr>
          </thead>
          <tbody>
            {!donnees || donnees.fetes.length === 0 ? (
              <tr><td colSpan={9} className="cvc-vide">Aucune fête au pilote. Cherchez-en une ci-dessus.</td></tr>
            ) : donnees.fetes.map((f) => (
              <tr key={f.id}>
                <td><strong>{f.titre || f.id}</strong><small> {f.type} · {f.date || "sans date"}</small></td>
                <td>{f.creation.etape2_passee ? "passée" : `en cours (${f.creation.etape || "—"})`}</td>
                <td><small>{f.carte.ambiance}{f.carte.ambiance_choisie ? "" : " (défaut)"} · {f.carte.tete} · formule {f.carte.formule} · {f.carte.ouverture}</small></td>
                <td>{f.envoyes}/{f.invites}</td>
                <td>{f.ouverts}</td>
                <td>{f.repondus} ({pc(f.taux_reponse)}) · {f.presents} oui, {f.absents} non</td>
                <td>{heures(f.delai_median_h)}</td>
                <td>{f.scans.entrees}{f.scans.forces ? ` · ${f.scans.forces} forcé(s)` : ""}{f.scans.hors_ligne ? ` · ${f.scans.hors_ligne} hors ligne` : ""}</td>
                <td><button type="button" className="cvc-lien" onClick={() => changer(f.id, false)}>Retirer</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
