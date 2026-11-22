// La console de contrôle (ADR-006 §2.4, lot 2) — /console.
//
// Trois vues : l'aperçu (chiffres, rythme sur 14 jours, activité récente), le
// journal (qui s'est connecté, d'où, avec quel résultat) et les comptes
// (suspendre, bannir, réactiver — toujours avec un motif).
//
// Le serveur décide de tout : cette page ne fait qu'afficher et demander. Un
// compte non admin reçoit 404 de l'API, et la page le dit sans rien montrer.
//
// Chargée À LA DEMANDE (routes/prefetch.js) : un invité ou un organisateur ne
// télécharge jamais le code de la console.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { apiConsole } from "../api/client";
import {
  quandRelatif, initiales, echelleCommune, tonAction, STATUTS, motifValable,
} from "./format";
import Cagnottes from "./Cagnottes";
import Pilote from "./Pilote";
import Monogramme from "../components/Monogramme";
import "./console.css";

// --- Icônes (traits, 24×24, héritent de la couleur) ---------------------------
const I = {
  apercu: <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
  journal: <path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5" />,
  comptes: <path d="M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 19v-1a4 4 0 0 0-3-3.87M15 3.13a3.5 3.5 0 0 1 0 6.75" />,
  retour: <path d="M15 18l-6-6 6-6" />,
  soleil: <path d="M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" />,
  lune: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  menu: <path d="M3 6h18M3 12h18M3 18h18" />,
  actualiser: <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" />,
  connexion: <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />,
  alerte: <path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />,
  fete: <path d="M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />,
  cagnottes: <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />,
  pilote: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
};
function Icone({ nom }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{I[nom]}</svg>
  );
}

// La police du gabarit, chargée par la console seule : le reste du site n'a
// pas à la télécharger (la typographie du site sera décidée au lot 3).
function usePoliceConsole() {
  useEffect(() => {
    const id = "police-console";
    if (document.getElementById(id)) return;
    const l = document.createElement("link");
    l.id = id;
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&display=swap";
    document.head.appendChild(l);
  }, []);
}

// Le thème est une préférence de CE navigateur : localStorage suffit, et peut
// manquer (navigation privée) sans rien casser.
function lireTheme() {
  try { return localStorage.getItem("console_theme") || "dark"; } catch { return "dark"; }
}
function ecrireTheme(t) {
  try { localStorage.setItem("console_theme", t); } catch { /* sans importance */ }
}

// --- Aperçu ---------------------------------------------------------------------
function Chiffre({ titre, valeur, note, tonNote, icone, tonIcone }) {
  return (
    <div className="cvc-carte">
      <div className="cvc-chiffre">
        <div>
          <h3>{titre}</h3>
          <div className="cvc-chiffre-valeur">{valeur ?? "—"}</div>
          {note && <span className="cvc-chiffre-note" data-ton={tonNote}>{note}</span>}
        </div>
        <div className="cvc-chiffre-icone" data-ton={tonIcone}><Icone nom={icone} /></div>
      </div>
    </div>
  );
}

function Rythme({ resume }) {
  const [a, b] = useMemo(
    () => echelleCommune(resume.serie_connexions || [], resume.serie_inscriptions || []),
    [resume]);
  const jours = a.map((p) => new Date(`${p.jour}T12:00:00`).getDate());
  return (
    <div className="cvc-carte">
      <div className="cvc-carte-entete">
        <div>
          <h2 className="cvc-carte-titre">Rythme des 14 derniers jours</h2>
          <p className="cvc-carte-sous">Connexions et inscriptions, sur la même échelle</p>
        </div>
        <div className="cvc-legende" aria-hidden="true">
          <span><i style={{ background: "var(--cvc-champagne)" }} />Connexions</span>
          <span><i style={{ background: "var(--cvc-rose)" }} />Inscriptions</span>
        </div>
      </div>
      <div className="cvc-graphique" role="img"
        aria-label={`Connexions par jour : ${a.map((p) => p.n).join(", ")}. Inscriptions par jour : ${b.map((p) => p.n).join(", ")}.`}>
        {a.map((p, i) => (
          <div className="cvc-colonne" key={p.jour} title={`${p.jour} — ${p.n} connexion(s), ${b[i].n} inscription(s)`}>
            <div className="cvc-barre-g" data-serie="a" style={{ height: `${p.pct}%` }} />
            <div className="cvc-barre-g" data-serie="b" style={{ height: `${b[i].pct}%` }} />
          </div>
        ))}
      </div>
      <div className="cvc-axe" aria-hidden="true">{jours.map((j, i) => <span key={i}>{j}</span>)}</div>
    </div>
  );
}

function FilActivite({ lignes }) {
  return (
    <div className="cvc-carte">
      <div className="cvc-carte-entete">
        <div>
          <h2 className="cvc-carte-titre">Activité récente</h2>
          <p className="cvc-carte-sous">Les dernières lignes du journal</p>
        </div>
      </div>
      {lignes.length === 0 ? <p className="cvc-vide">Rien pour l'instant.</p> : (
        <ul className="cvc-fil">
          {lignes.map((l) => (
            <li key={l.id}>
              <div className="cvc-avatar" data-ton={tonAction(l.action)}>{initiales("", l.email)}</div>
              <div>
                <div className="cvc-fil-texte"><strong>{l.libelle}</strong>{l.email ? ` — ${l.email}` : ""}</div>
                <div className="cvc-fil-quand">{quandRelatif(l.quand)}{l.appareil ? ` · ${l.appareil}` : ""}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Apercu({ resume, recents }) {
  if (!resume) return <p className="cvc-vide">Chargement…</p>;
  const alertes = (resume.echecs_24h || 0) + (resume.refus_24h || 0);
  return (
    <>
      <div className="cvc-chiffres">
        <Chiffre titre="Connexions · 24 h" valeur={resume.connexions_24h} icone="connexion"
          note={`${resume.comptes} comptes au total`} />
        <Chiffre titre="Échecs et refus · 24 h" valeur={alertes} icone="alerte" tonIcone="rose"
          note={alertes ? "À regarder dans le journal" : "Rien d'anormal"} tonNote={alertes ? "alerte" : "ok"} />
        <Chiffre titre="Nouveaux comptes · 7 j" valeur={resume.comptes_7j} icone="comptes" tonIcone="prune"
          note={resume.suspendus + resume.bannis ? `${resume.suspendus} suspendu(s), ${resume.bannis} banni(s)` : "Aucun compte suspendu"}
          tonNote={resume.suspendus + resume.bannis ? "danger" : "ok"} />
        <Chiffre titre="Fêtes à venir" valeur={resume.evenements_a_venir} icone="fete"
          note={resume.cagnottes_en_attente
            ? `${resume.cagnottes_en_attente} cagnotte(s) à approuver`
            : `Liste d'attente : ${resume.attente_confirmes} confirmé(s)`}
          tonNote={resume.cagnottes_en_attente ? "alerte" : undefined} />
      </div>
      <div className="cvc-grille-2">
        <Rythme resume={resume} />
        <FilActivite lignes={recents} />
      </div>
    </>
  );
}

// --- Journal --------------------------------------------------------------------
const FILTRES_JOURNAL = [
  ["", "Toutes les actions"],
  ["sensibles", "À surveiller"],
  ["connexion", "Connexions"],
  ["connexion_echec", "Échecs de connexion"],
  ["connexion_refusee", "Connexions refusées"],
  ["inscription", "Inscriptions"],
  ["compte_suspendu", "Suspensions"],
  ["compte_banni", "Bannissements"],
  ["compte_reactive", "Réactivations"],
];

function Journal() {
  const [action, setAction] = useState("");
  const [q, setQ] = useState("");
  const [lignes, setLignes] = useState([]);
  const [fin, setFin] = useState(false);
  const [erreur, setErreur] = useState("");

  const charger = useCallback(async (suite = false) => {
    setErreur("");
    try {
      const avant = suite && lignes.length ? lignes[lignes.length - 1].quand : "";
      const nouv = await apiConsole.journal({ action, q, avant, limite: 50 });
      setLignes(suite ? [...lignes, ...nouv] : nouv);
      setFin(nouv.length < 50);
    } catch (e) { setErreur(e.message); }
  }, [action, q, lignes]);

  // Recharger quand un filtre change (pas à chaque frappe : délai de 300 ms).
  useEffect(() => {
    const t = setTimeout(() => charger(false), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action, q]);

  return (
    <div className="cvc-carte">
      <div className="cvc-carte-entete">
        <div>
          <h2 className="cvc-carte-titre">Journal des connexions et actions</h2>
          <p className="cvc-carte-sous">Conservé 90 jours. Rien du contenu : ni mot de passe, ni donnée d'invité.</p>
        </div>
        <div className="cvc-filtres">
          <label className="sr-only" htmlFor="cvc-j-action">Filtrer par action</label>
          <select id="cvc-j-action" className="cvc-select" value={action} onChange={(e) => setAction(e.target.value)}>
            {FILTRES_JOURNAL.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <label className="sr-only" htmlFor="cvc-j-q">Rechercher une adresse ou une IP</label>
          <input id="cvc-j-q" className="cvc-recherche" placeholder="Adresse e-mail ou IP…"
            value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      {erreur && <div className="cvc-message" role="alert">{erreur}</div>}
      <div className="cvc-tableau-cadre">
        <table className="cvc-tableau">
          <thead><tr><th>Quand</th><th>Action</th><th>Qui</th><th>IP</th><th>Appareil</th></tr></thead>
          <tbody>
            {lignes.length === 0 ? (
              <tr><td colSpan={5} className="cvc-vide">Aucune ligne pour ce filtre.</td></tr>
            ) : lignes.map((l) => (
              <tr key={l.id}>
                <td title={l.quand}>{quandRelatif(l.quand)}</td>
                <td>
                  <span className="cvc-badge" data-ton={tonAction(l.action)}>{l.libelle}</span>
                  {l.details?.motif && <div className="cvc-fil-quand">Motif : {l.details.motif}</div>}
                </td>
                <td>{l.email || "—"}</td>
                <td className="cvc-mono">{l.ip || "—"}</td>
                <td>{l.appareil || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!fin && lignes.length > 0 && (
        <div style={{ textAlign: "center", marginTop: 16 }}>
          <button type="button" className="cvc-bouton" onClick={() => charger(true)}>Plus ancien</button>
        </div>
      )}
    </div>
  );
}

// --- Comptes --------------------------------------------------------------------
const DECISIONS = {
  suspendu: { titre: "Suspendre ce compte", bouton: "Suspendre", ton: "danger-plein",
    texte: "Le compte ne pourra plus se connecter et ses sessions ouvertes tombent tout de suite. Ses invités gardent l'accès à leurs liens. Réversible." },
  banni: { titre: "Bannir ce compte", bouton: "Bannir", ton: "danger-plein",
    texte: "Pour un abus avéré (fraude, pourriel). Le compte ne se connecte plus ET ses fêtes sont annulées : ses invités verront « Désolé, cet événement n'est plus disponible ». Rien n'est effacé — réactiver rend tout." },
  actif: { titre: "Réactiver ce compte", bouton: "Réactiver", ton: "principal",
    texte: "Le compte pourra de nouveau se connecter, et ses fêtes redeviennent visibles s'il était banni. Le motif est effacé ; le journal garde la trace." },
};

function FenetreDecision({ compte, statut, onFermer, onFait }) {
  const d = DECISIONS[statut];
  const [motif, setMotif] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const valable = motifValable(statut, motif);

  useEffect(() => {
    const fermer = (e) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", fermer);
    return () => window.removeEventListener("keydown", fermer);
  }, [onFermer]);

  async function confirmer() {
    setEnvoi(true);
    setErreur("");
    try {
      onFait(await apiConsole.changerStatut(compte.id, statut, motif));
    } catch (e) {
      setErreur(e.message);
      setEnvoi(false);
    }
  }

  return (
    <div className="cvc-voile" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <div className="cvc-fenetre" role="dialog" aria-modal="true" aria-labelledby="cvc-dec-titre">
        <h2 id="cvc-dec-titre">{d.titre}</h2>
        <p><strong>{compte.email}</strong><br />{d.texte}</p>
        {statut !== "actif" && (
          <>
            <label htmlFor="cvc-motif" className="cvc-section-titre" style={{ marginLeft: 0 }}>Motif (obligatoire)</label>
            <textarea id="cvc-motif" className="cvc-zone" autoFocus maxLength={500} value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder="Ex. : paiement frauduleux signalé par Stripe le 8 novembre" />
            <div className="cvc-aide">Gardé dans le journal. Il n'est pas montré au titulaire du compte.</div>
          </>
        )}
        {erreur && <div className="cvc-message" role="alert">{erreur}</div>}
        <div className="cvc-actions">
          <button type="button" className="cvc-bouton" onClick={onFermer}>Annuler</button>
          <button type="button" className="cvc-bouton" data-ton={d.ton}
            disabled={!valable || envoi} onClick={confirmer}>{envoi ? "…" : d.bouton}</button>
        </div>
      </div>
    </div>
  );
}

function Comptes({ moiId }) {
  const [q, setQ] = useState("");
  const [statut, setStatut] = useState("");
  const [comptes, setComptes] = useState([]);
  const [erreur, setErreur] = useState("");
  const [succes, setSucces] = useState("");
  const [decision, setDecision] = useState(null);

  const charger = useCallback(async () => {
    setErreur("");
    try { setComptes(await apiConsole.comptes({ q, statut, limite: 100 })); }
    catch (e) { setErreur(e.message); }
  }, [q, statut]);

  useEffect(() => {
    const t = setTimeout(charger, 300);
    return () => clearTimeout(t);
  }, [charger]);

  function fait(maj) {
    setComptes((liste) => liste.map((c) => (c.id === maj.id ? maj : c)));
    setSucces(`${maj.email} : ${STATUTS[maj.statut].libelle.toLowerCase()}.`);
    setDecision(null);
  }

  return (
    <div className="cvc-carte">
      <div className="cvc-carte-entete">
        <div>
          <h2 className="cvc-carte-titre">Comptes</h2>
          <p className="cvc-carte-sous">Chaque suspension est motivée et inscrite au journal.</p>
        </div>
        <div className="cvc-filtres">
          <label className="sr-only" htmlFor="cvc-c-statut">Filtrer par statut</label>
          <select id="cvc-c-statut" className="cvc-select" value={statut} onChange={(e) => setStatut(e.target.value)}>
            <option value="">Tous les statuts</option>
            <option value="actif">Actifs</option>
            <option value="suspendu">Suspendus</option>
            <option value="banni">Bannis</option>
          </select>
          <label className="sr-only" htmlFor="cvc-c-q">Rechercher un compte</label>
          <input id="cvc-c-q" className="cvc-recherche" placeholder="Nom ou adresse e-mail…"
            value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      {erreur && <div className="cvc-message" role="alert">{erreur}</div>}
      {succes && <div className="cvc-message" data-ton="ok" role="status">{succes}</div>}
      <div className="cvc-tableau-cadre">
        <table className="cvc-tableau">
          <thead><tr><th>Compte</th><th>Statut</th><th>Fêtes</th><th>Dernière connexion</th><th>Inscrit</th><th>Décision</th></tr></thead>
          <tbody>
            {comptes.length === 0 ? (
              <tr><td colSpan={6} className="cvc-vide">Aucun compte pour ce filtre.</td></tr>
            ) : comptes.map((c) => {
              const s = STATUTS[c.statut] || STATUTS.actif;
              const admin = c.role === "admin";
              return (
                <tr key={c.id}>
                  <td>
                    <div className="cvc-qui">
                      <div className="cvc-avatar" data-ton={c.statut === "actif" ? undefined : s.ton}>{initiales(c.nom, c.email)}</div>
                      <div><strong>{c.nom || "Sans nom"}</strong><small>{c.email}</small></div>
                    </div>
                  </td>
                  <td>
                    <span className="cvc-badge" data-ton={s.ton}>{s.libelle}</span>
                    {admin && <> <span className="cvc-badge" data-ton="admin">Admin</span></>}
                    {c.statut_motif && <div className="cvc-fil-quand">{c.statut_motif}</div>}
                  </td>
                  <td>{c.evenements}</td>
                  <td>{quandRelatif(c.derniere_connexion)}</td>
                  <td>{quandRelatif(c.cree_le)}</td>
                  <td>
                    {admin || c.id === moiId ? <span className="cvc-fil-quand">—</span> : (
                      <div className="cvc-actions">
                        {c.statut === "actif" ? (
                          <>
                            <button type="button" className="cvc-bouton" data-ton="danger" onClick={() => setDecision({ compte: c, statut: "suspendu" })}>Suspendre</button>
                            <button type="button" className="cvc-bouton" data-ton="danger" onClick={() => setDecision({ compte: c, statut: "banni" })}>Bannir</button>
                          </>
                        ) : (
                          <button type="button" className="cvc-bouton" onClick={() => setDecision({ compte: c, statut: "actif" })}>Réactiver</button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {decision && <FenetreDecision {...decision} onFermer={() => setDecision(null)} onFait={fait} />}
    </div>
  );
}

// --- La page --------------------------------------------------------------------
const VUES = [
  ["apercu", "Aperçu", "Ce qui se passe sur Convivio"],
  ["journal", "Journal", "Qui se connecte, d'où, avec quel résultat"],
  ["comptes", "Comptes", "Suspendre, bannir, réactiver"],
  ["cagnottes", "Cagnottes", "Approuver, verser, bloquer"],
  ["pilote", "Pilote", "Les fêtes suivies avant l'ouverture (ADR-010)"],
];

export default function Console() {
  usePoliceConsole();
  const { compte } = useAuth();
  const nav = useNavigate();
  const [vue, setVue] = useState("apercu");
  const [theme, setTheme] = useState(lireTheme);
  const [barreOuverte, setBarreOuverte] = useState(false);
  const [resume, setResume] = useState(null);
  const [recents, setRecents] = useState([]);
  const [interdit, setInterdit] = useState(false);
  const [erreur, setErreur] = useState("");

  const charger = useCallback(async () => {
    setErreur("");
    try {
      const [r, j] = await Promise.all([apiConsole.resume(), apiConsole.journal({ limite: 8 })]);
      setResume(r);
      setRecents(j);
    } catch (e) {
      if (e.statut === 404) setInterdit(true);
      else setErreur(e.message);
    }
  }, []);
  useEffect(() => { charger(); }, [charger]);

  function basculerTheme() {
    const t = theme === "dark" ? "light" : "dark";
    setTheme(t);
    ecrireTheme(t);
  }

  const alertes = resume ? (resume.echecs_24h || 0) + (resume.refus_24h || 0) : 0;
  const [, titre, sousTitre] = VUES.find(([v]) => v === vue);

  if (interdit) {
    return (
      <div className="cvc" data-theme={theme}>
        <div className="cvc-fond" />
        <main className="cvc-contenu" style={{ marginLeft: 0, display: "grid", placeItems: "center" }}>
          <div className="cvc-carte" style={{ maxWidth: 420, textAlign: "center" }}>
            <h1 className="cvc-titre" style={{ fontSize: 22 }}>Page introuvable</h1>
            <p className="cvc-sous-titre" style={{ margin: "8px 0 18px" }}>Cette adresse n'existe pas.</p>
            <button type="button" className="cvc-bouton" onClick={() => nav("/")}>Retour à l'accueil</button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="cvc" data-theme={theme}>
      <div className="cvc-fond" />
      <div className="cvc-halo cvc-halo-1" />
      <div className="cvc-halo cvc-halo-2" />
      <div className="cvc-halo cvc-halo-3" />

      <aside className="cvc-barre" data-ouverte={barreOuverte} aria-label="Navigation de la console">
        <div className="cvc-marque">
          <div className="cvc-logo"><Monogramme taille={30} trait="#e9c77b" /></div>
          <div className="cvc-marque-texte">Convivio<small>Console</small></div>
        </div>
        <div className="cvc-section-titre">Contrôle</div>
        <ul className="cvc-nav">
          {VUES.map(([v, libelle]) => (
            <li key={v}>
              <button type="button" className="cvc-nav-lien" aria-current={vue === v ? "page" : undefined}
                onClick={() => { setVue(v); setBarreOuverte(false); }}>
                <Icone nom={v} />{libelle}
                {v === "journal" && alertes > 0 && <span className="cvc-pastille" title="Échecs et refus des dernières 24 h">{alertes}</span>}
                {v === "cagnottes" && resume?.cagnottes_en_attente > 0 && (
                  <span className="cvc-pastille" title="Cagnottes qui attendent votre approbation">{resume.cagnottes_en_attente}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
        <div className="cvc-section-titre">Application</div>
        <ul className="cvc-nav">
          <li>
            <button type="button" className="cvc-nav-lien" onClick={() => nav("/")}>
              <Icone nom="retour" />Mon tableau de bord
            </button>
          </li>
        </ul>
        <div className="cvc-barre-pied">
          <div className="cvc-moi">
            <div className="cvc-avatar">{initiales(compte?.nom, compte?.email)}</div>
            <div style={{ minWidth: 0 }}>
              <div className="cvc-moi-nom">{compte?.nom || compte?.email}</div>
              <div className="cvc-moi-role">Administrateur</div>
            </div>
          </div>
        </div>
      </aside>

      <main className="cvc-contenu">
        <header className="cvc-entete">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button type="button" className="cvc-bouton-icone cvc-menu-mobile" aria-label="Ouvrir le menu"
              aria-expanded={barreOuverte} onClick={() => setBarreOuverte((o) => !o)}>
              <Icone nom="menu" />
            </button>
            <div>
              <h1 className="cvc-titre">{titre}</h1>
              <p className="cvc-sous-titre">{sousTitre}</p>
            </div>
          </div>
          <div className="cvc-entete-droite">
            <button type="button" className="cvc-bouton-icone" aria-label="Actualiser" onClick={charger}>
              <Icone nom="actualiser" />
            </button>
            <button type="button" className="cvc-bouton-icone"
              aria-label={theme === "dark" ? "Passer en thème clair" : "Passer en thème sombre"} onClick={basculerTheme}>
              <Icone nom={theme === "dark" ? "soleil" : "lune"} />
            </button>
          </div>
        </header>

        {erreur && <div className="cvc-message" role="alert">{erreur}</div>}
        {vue === "apercu" && <Apercu resume={resume} recents={recents} />}
        {vue === "journal" && <Journal />}
        {vue === "comptes" && <Comptes moiId={compte?.id} />}
        {vue === "cagnottes" && <Cagnottes onChange={charger} />}
        {vue === "pilote" && <Pilote />}
      </main>
    </div>
  );
}
