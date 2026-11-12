// LE PLAN DE TABLE (maquette Plan-de-table).
//
// Trois colonnes : « À placer » (les confirmés sans table, par groupe —
// organisateur/plan.js), la salle (les tables en ronds, par espace), et la
// table choisie, personne par personne avec son menu (plan.js).
// Placer : on choisit un nom puis une table — au clavier comme au doigt —
// ou on glisse le nom sur la table. Le placement automatique par groupe
// et la création « 24 tables de 10 » sont ceux du lot 6·c (serveur).
// Le nom de la table est ce que l'invité voit au scan le jour J.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useT } from "../../i18n";
import {
  affecterTable, creerTablesLot, listerTables, modifierTable, placerAuto, supprimerTable,
} from "../../api/client";
import { Bouton, Champ, FeuilleBas, Icone } from "../../ui";
import { Chargement } from "../../etats/Etats";
import { aPlacer, espaces, etatTable, nomInvite, totaux } from "../../organisateur/plan";
import { convives, numero } from "./plan";
import { useFete } from "./EspaceFete";
import { permis } from "./Verrou";

function FeuilleTables({ id, ouverte, onFermer, onChange }) {
  const { t } = useT();
  const [f, setF] = useState({ nombre: 10, capacite: 10, espace: "" });
  const [erreur, setErreur] = useState(false);
  async function creer() {
    try { await creerTablesLot(id, { nombre: Number(f.nombre), capacite: Number(f.capacite), espace: f.espace.trim() }); onFermer(); onChange(); } catch { setErreur(true); }
  }
  const champ = (cle) => ({ value: f[cle], onChange: (e) => setF((x) => ({ ...x, [cle]: e.target.value })) });
  return (
    <FeuilleBas ouverte={ouverte} onFermer={onFermer} ambiance="ivoire" titre={t("pt.ajouter")}>
      <div className="fe-form">
        <Champ label={t("pt.nombre")} type="number" min={1} max={100} inputMode="numeric" {...champ("nombre")} />
        <Champ label={t("pt.capacite")} type="number" min={1} max={50} inputMode="numeric" {...champ("capacite")} />
        <Champ label={t("pt.espace")} maxLength={40} {...champ("espace")} />
      </div>
      {erreur && <p role="alert" className="cv-petit">{t("gi.erreur")}</p>}
      <Bouton large onClick={creer}>{t("pt.creer")}</Bouton>
    </FeuilleBas>
  );
}

export default function PlanDeTable() {
  const { t } = useT();
  const { id, ev, recharger: rechargerFete } = useFete();
  // Décision 21 : hors formule, le plan préparé pendant l'essai se LIT et
  // s'imprime ; il ne se modifie plus (le serveur refuse, 402). Sans table,
  // il n'y a rien à lire : le verrou au-dessus suffit.
  const fige = !permis(ev, "plan_de_table");
  const [d, setD] = useState(null);
  const [espace, setEspace] = useState(null);
  const [tableId, setTableId] = useState(null);
  const [choisi, setChoisi] = useState(null);       // l'invité à placer
  const [nomTable, setNomTable] = useState("");
  const [annonce, setAnnonce] = useState("");
  const [ajout, setAjout] = useState(false);
  const [erreur, setErreur] = useState(false);

  const charger = useCallback(() => listerTables(id).then(setD).catch(() => setErreur(true)), [id]);
  useEffect(() => { charger(); }, [charger]);
  const apres = useCallback(() => { charger(); rechargerFete().catch(() => {}); }, [charger, rechargerFete]);
  const fermerAjout = useCallback(() => setAjout(false), []);

  const lesEspaces = useMemo(() => (d ? espaces(d.tables) : []), [d]);
  const courant = espace ?? lesEspaces[0] ?? "";
  const table = d?.tables.find((x) => x.id === tableId) || null;
  useEffect(() => { setNomTable(table?.nom || ""); }, [table?.id, table?.nom]);

  if (erreur) return <p role="alert">{t("gi.erreur")}</p>;
  if (!d) return <Chargement quoi="" blocs={3} />;
  if (fige && !d.tables.length) return null;

  const ap = aPlacer(d.non_places);
  const tot = totaux(d.tables, d.non_places);
  const dansEspace = d.tables.filter((x) => (x.espace || "") === courant);
  const honneur = dansEspace.filter((x) => x.honneur);
  const rondes = dansEspace.filter((x) => !x.honneur);

  async function placer(inviteId, tid) {
    try {
      await affecterTable(id, inviteId, tid);
      setChoisi(null); setTableId(tid); apres();
    } catch { setErreur(true); }
  }
  function toucherTable(x) {
    if (choisi) placer(choisi.id, x.id);
    else setTableId(x.id);
  }
  async function auto() {
    try {
      const r = await placerAuto(id);
      setAnnonce([t("pt.autoFait", { n: r.places }), r.personnes_restantes ? t("pt.autoReste", { n: r.personnes_restantes }) : ""].filter(Boolean).join(" "));
      apres();
    } catch { setErreur(true); }
  }
  async function renommer() {
    if (!table || !nomTable.trim() || nomTable.trim() === table.nom) return;
    try { await modifierTable(id, table.id, { nom: nomTable.trim() }); apres(); } catch { setErreur(true); }
  }
  async function supprimer() {
    try { await supprimerTable(id, table.id); setTableId(null); apres(); } catch { setErreur(true); }
  }

  const etiquette = (x, rang) => (x.honneur ? x.nom : t("pt.table", { n: numero(x, rang) }));
  const Rond = ({ x, rang }) => {
    const etat = etatTable(x);
    const libelle = t("pt.tableEtat", { nom: x.nom, o: x.occupation, c: x.capacite });
    return (
      <button type="button" className={`fe-rond fe-rond--${etat}`} aria-pressed={tableId === x.id} aria-label={libelle}
        onClick={() => toucherTable(x)} onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); const iid = e.dataTransfer.getData("text/plain"); if (iid && !fige) placer(iid, x.id); }}>
        {x.honneur ? <span className="fe-rond__honneur">{t("pt.honneur", { c: x.capacite })}</span> : <span className="fe-rond__n">{numero(x, rang)}</span>}
        {!x.honneur && <span className="fe-rond__o">{x.occupation}/{x.capacite}</span>}
      </button>
    );
  };

  return (
    <div className="fe fe--large">
      <div className="fe-tete">
        <div>
          <h1 className="cv-titre cv-titre--1 fe-h1">{t("pt.titre")}</h1>
          <p className="cv-doux cv-petit fe-resume">{t("pt.resume", { p: tot.places, a: tot.attendus, t: tot.tables })} · {t("pt.aide")}</p>
        </div>
        <div className="fe-boutons">
          {!fige && <Bouton variante="contour" onClick={() => setAjout(true)} icone="ajouter">{t("pt.ajouter")}</Bouton>}
          {!fige && d.tables.length > 0 && <Bouton variante="contour" onClick={auto}>{t("pt.auto")}</Bouton>}
          {d.tables.length > 0 && <Bouton variante="prune" onClick={() => window.print()}>{t("pt.imprimer")}</Bouton>}
        </div>
      </div>
      <p role="status" className="fe-annonce">{choisi ? t("pt.choisi", { nom: nomInvite(choisi) }) : annonce}</p>

      {!d.tables.length ? <p className="fe-note">{t("pt.aucuneTable")}</p> : (
        <div className="fe-plan">
          <section className="cv-carte fe-plan__liste" aria-labelledby="pt-a-placer">
            <h2 id="pt-a-placer" className="cv-titre--section">{t("pt.aPlacer", { n: ap.personnes })}</h2>
            {!ap.groupes.length && <p className="cv-doux">{t("pt.rienAPlacer")}</p>}
            {ap.groupes.map((g) => (
              <div key={g.groupe || "-"} className="fe-plan__groupe">
                <h3 className="fe-sur">{g.groupe || t("pt.sansGroupe")} · {g.places}</h3>
                <ul>
                  {g.invites.map((i) => (
                    <li key={i.id}>
                      <button type="button" draggable={!fige} disabled={fige} aria-pressed={choisi?.id === i.id} className="fe-puce"
                        onDragStart={(e) => e.dataTransfer.setData("text/plain", i.id)}
                        onClick={() => setChoisi(choisi?.id === i.id ? null : i)}>{nomInvite(i)} · {i.places}</button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {choisi && <Bouton taille="petit" variante="lien" onClick={() => setChoisi(null)}>{t("pt.annuler")}</Bouton>}
          </section>

          <section className="cv-carte fe-plan__salle" aria-labelledby="pt-salle">
            <div className="cv-carte__tete">
              <h2 id="pt-salle" className="cv-titre--section">{courant ? t("pt.salle", { espace: courant, n: dansEspace.length }) : t("pt.salleSans", { n: dansEspace.length })}</h2>
              {lesEspaces.length > 1 && (
                <div className="fe-segments" role="group" aria-label={t("pt.espaces")}>
                  {lesEspaces.map((e) => <button key={e || "-"} type="button" aria-pressed={e === courant} onClick={() => { setEspace(e); setTableId(null); }}>{e || t("pt.salleSans", { n: "" }).replace(/ · $/, "")}</button>)}
                </div>
              )}
            </div>
            {honneur.map((x) => <Rond key={x.id} x={x} rang={0} />)}
            <div className="fe-ronds">{rondes.map((x, k) => <Rond key={x.id} x={x} rang={k} />)}</div>
            <p className="fe-legende cv-petit" aria-hidden="true">
              <span><i className="fe-puce-l fe-puce-l--complete" />{t("pt.l.complete")}</span>
              <span><i className="fe-puce-l fe-puce-l--libre" />{t("pt.l.libre")}</span>
              <span><i className="fe-puce-l fe-puce-l--choisie" />{t("pt.l.choisie")}</span>
            </p>
          </section>

          <section className="fe-plan__table" data-ambiance="nuit" aria-labelledby="pt-table" aria-live="polite">
            {table ? (
              <>
                <div className="fe-plan__tete">
                  <h2 id="pt-table" className="fe-plan__titre">{etiquette(table, rondes.indexOf(table))}</h2>
                  <span className="fe-or cv-petit">{t("pt.sur", { o: table.occupation, c: table.capacite })}</span>
                </div>
                {table.occupation > table.capacite && <p className="cv-petit fe-or">{t("pt.deborde")}</p>}
                {!fige && <Champ label={t("pt.nomTable")} value={nomTable} maxLength={80} onChange={(e) => setNomTable(e.target.value)} onBlur={renommer} />}
                <ul className="fe-convives">
                  {table.invites.flatMap((i) => convives(i, d.questions)).map((c) => (
                    <li key={c.cle}>
                      <span>{c.nom}</span>
                      <span className={c.allergies ? "fe-or cv-petit" : "cv-doux cv-petit"}>{[c.menu, c.allergies].filter(Boolean).join(" · ")}</span>
                      {!fige && c.cle.endsWith("-0") && (
                        <button type="button" className="fe-retirer" aria-label={t("pt.retirer", { nom: nomInvite(c.invite) })} onClick={() => placer(c.invite.id, null)}>
                          <Icone nom="fermer" taille={16} />
                        </button>
                      )}
                    </li>
                  ))}
                  {Array.from({ length: Math.max(0, table.capacite - table.occupation) }, (_, k) => (
                    <li key={`libre-${k}`} className="fe-convives__libre">{t("pt.placeLibre")}</li>
                  ))}
                </ul>
                <p className="cv-doux cv-petit">{t("pt.jourJ", { nom: table.nom })}</p>
                {!fige && <Bouton variante="danger" taille="petit" onClick={supprimer}>{t("pt.supprimerTable")}</Bouton>}
              </>
            ) : <p id="pt-table" className="cv-doux">{t("pt.choisirTable")}</p>}
          </section>
        </div>
      )}

      {/* La version imprimée : chaque table et ses convives. */}
      <div className="fe-impression" aria-hidden="true">
        {d.tables.map((x) => (
          <div key={x.id}><h2>{x.nom}</h2><ol>{x.invites.flatMap((i) => convives(i, d.questions)).map((c) => <li key={c.cle}>{c.nom}{c.menu ? ` — ${c.menu}` : ""}</li>)}</ol></div>
        ))}
      </div>
      <FeuilleTables id={id} ouverte={ajout} onFermer={fermerAjout} onChange={apres} />
    </div>
  );
}
