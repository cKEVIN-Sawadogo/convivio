// ÉTAPE 3 — LES INVITÉS (maquette Creation-3-invites).
// Importer un fichier, lire ses contacts (si le navigateur le permet), ajouter
// à la main ; la grille « qui est convié à quoi » (groupes × moments) ; la
// liste, avec le canal par lequel chaque carte partira.
import { useEffect, useMemo, useState } from "react";
import { useT } from "../../i18n";
import { api, importerApercu, importerConfirmer, modifierInvite } from "../../api/client";
import { Bouton, Champ } from "../../ui";
import { ListeVide } from "../../etats/Etats";
import { canal, cleNombre, placesDe } from "./logique";
import { PiedEtape } from "./Creation";
import { plier } from "../../public/Aide";

const PAR_PAGE = 25;

function masquer(v) {
  const s = String(v || "");
  if (s.includes("@")) { const [a, d] = s.split("@"); return `${a.slice(0, 5)}@•••.${d.split(".").pop()}`; }
  return s.length > 6 ? `${s.slice(0, 4)} ••• ${s.slice(-4)}` : s;
}

function Ajout({ evId, groupes, onAjoute, onAnnuler }) {
  const { t } = useT();
  const [f, setF] = useState({ prenom: "", nom: "", cote: groupes[0] || "", telephone: "", courriel: "", accompagnants_max: 0 });
  const [erreur, setErreur] = useState("");
  const maj = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const envoyer = async (e) => {
    e.preventDefault();
    if (!f.nom.trim()) { setErreur(t("c3.form.err.nom")); return; }
    try {
      const inv = await api.ajouterInvite(evId, { ...f, accompagnants_max: Number(f.accompagnants_max) || 0 });
      onAjoute(inv);
      setF((x) => ({ ...x, prenom: "", nom: "", telephone: "", courriel: "", accompagnants_max: 0 }));
      setErreur("");
    } catch (er) { setErreur(er.message); }
  };
  return (
    <form className="c3-ajout cr-bloc" onSubmit={envoyer} noValidate>
      <div className="cr-grille-3">
        <Champ label={t("c3.form.prenom")} value={f.prenom} onChange={maj("prenom")} autoFocus />
        <Champ label={t("c3.form.nom")} value={f.nom} onChange={maj("nom")} erreur={erreur} />
        <Champ label={t("c3.form.groupe")} value={f.cote} onChange={maj("cote")} list="c3-groupes" />
        <Champ label={t("c3.form.telephone")} type="tel" value={f.telephone} onChange={maj("telephone")} autoComplete="off" />
        <Champ label={t("c3.form.courriel")} type="email" value={f.courriel} onChange={maj("courriel")} autoComplete="off" />
        <Champ label={t("c3.form.places")} type="number" min="0" max="20" value={f.accompagnants_max} onChange={maj("accompagnants_max")} />
      </div>
      <datalist id="c3-groupes">{groupes.map((g) => <option key={g} value={g} />)}</datalist>
      <div className="c3-ajout__boutons">
        <Bouton type="submit" variante="prune">{t("c3.form.enregistrer")}</Bouton>
        <Bouton variante="lien" onClick={onAnnuler}>{t("c3.form.annuler")}</Bouton>
      </div>
    </form>
  );
}

function Import({ evId, onFini, onAnnuler }) {
  const { t } = useT();
  const [apercu, setApercu] = useState(null);
  const [erreur, setErreur] = useState("");
  const lire = async (e) => {
    const fichier = e.target.files?.[0];
    if (!fichier) return;
    try { setApercu(await importerApercu(evId, fichier)); setErreur(""); } catch (er) { setErreur(er.message); }
  };
  const confirmer = async () => {
    try { await importerConfirmer(evId, apercu.invites); onFini(); } catch (er) { setErreur(er.message); }
  };
  return (
    <section className="cr-bloc c3-import" aria-labelledby="t-import">
      <h2 id="t-import" className="cv-titre--section">{t("c3.import.titre")}</h2>
      <label className="cv-champ">{t("c3.import.choisir")}<input type="file" accept=".xlsx,.xls,.csv" onChange={lire} className="cv-saisie" /></label>
      {erreur && <p role="alert" className="cv-champ__erreur">{erreur}</p>}
      {apercu && (
        <>
          <p>{t("c3.import.apercu", { n: apercu.invites.length })}</p>
          {(apercu.avertissements || []).slice(0, 5).map((a) => <p key={a} className="cv-doux cv-petit">{a}</p>)}
          <Bouton variante="prune" onClick={confirmer} disabled={!apercu.invites.length}>{t("c3.import.confirmer", { n: apercu.invites.length })}</Bouton>
        </>
      )}
      <Bouton variante="lien" onClick={onAnnuler}>{t("c3.form.annuler")}</Bouton>
    </section>
  );
}

export default function EtapeInvites({ ev, onRetour, onSuivant }) {
  const { t, langue } = useT();
  const [invites, setInvites] = useState(null);
  const [moments, setMoments] = useState([]);
  const [mode, setMode] = useState("");
  const [q, setQ] = useState("");
  const [nb, setNb] = useState(PAR_PAGE);
  const [message, setMessage] = useState("");
  const recharger = () => api.listerInvites(ev.id).then(setInvites);
  useEffect(() => { recharger(); api.lireMoments(ev.id).then((r) => setMoments(r.moments)); }, [ev.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const groupes = useMemo(() => {
    const c = new Map();
    for (const i of invites || []) c.set(i.cote || "", (c.get(i.cote || "") || 0) + 1);
    return [...c.entries()].sort((a, b) => (a[0] === "") - (b[0] === "") || b[1] - a[1]);
  }, [invites]);
  const liste = useMemo(() => {
    const p = plier(q);
    return (invites || []).filter((i) => !p || plier(`${i.prenom} ${i.nom}`).includes(p));
  }, [invites, q]);
  const aCompleter = (invites || []).filter((i) => !canal(i)).length;
  const places = (invites || []).reduce((n, i) => n + placesDe(i), 0);

  // « Qui est convié à quoi » : cocher une case ouvre le moment à ce groupe.
  // Un moment sans aucun groupe coché est ouvert à tous : on l'affiche coché
  // pour tous les groupes, et le premier décochage fixe la liste explicite.
  const estConvie = (m, g) => !m.groupes.length || m.groupes.includes(g);
  const basculer = async (m, g) => {
    const tous = groupes.map(([x]) => x).filter(Boolean);
    const actuels = m.groupes.length ? m.groupes : tous;
    const suivants = actuels.includes(g) ? actuels.filter((x) => x !== g) : [...actuels, g];
    const nouveaux = moments.map((x) => (x.id === m.id ? { ...x, groupes: suivants.length === tous.length ? [] : suivants } : x));
    setMoments(nouveaux);
    try { setMoments((await api.remplacerMoments(ev.id, nouveaux)).moments); } catch (er) { setMessage(er.message); }
  };
  const contacts = async () => {
    if (!("contacts" in navigator) || !navigator.contacts?.select) { setMessage(t("c3.contactsNon")); return; }
    try {
      const choisis = await navigator.contacts.select(["name", "tel", "email"], { multiple: true });
      for (const c of choisis) {
        const nom = (c.name?.[0] || "").trim();
        if (!nom) continue;
        const [prenom, ...reste] = nom.split(" ");
        await api.ajouterInvite(ev.id, { prenom: reste.length ? prenom : "", nom: reste.join(" ") || prenom, telephone: c.tel?.[0] || "", courriel: c.email?.[0] || "" });
      }
      recharger();
    } catch { /* la personne a fermé le sélecteur */ }
  };
  const completer = async (i) => {
    const v = window.prompt(t("c3.ajouterContact"), "");
    if (!v) return;
    try { await modifierInvite(ev.id, i.id, v.includes("@") ? { courriel: v } : { telephone: v }); recharger(); } catch (er) { setMessage(er.message); }
  };

  return (
    <>
      <div className="cr-tete cr-tete--ligne">
        <div>
          <h1 className="cv-titre cr-h1">{t("c3.titre")}</h1>
          {invites && (() => {
            const n = invites.length, g = groupes.filter(([x]) => x).length;
            return <p className="cv-doux">{t(cleNombre("c3.r.invites", n, langue), { n })} {t(cleNombre("c3.r.groupes", g, langue), { n: g })} · {t(cleNombre("c3.r.places", places, langue), { n: places })}</p>;
          })()}
        </div>
        <div className="c3-actions">
          <Bouton variante="contour" onClick={() => setMode("import")}>{t("c3.importer")}</Bouton>
          <Bouton variante="contour" onClick={contacts}>{t("c3.contacts")}</Bouton>
          <Bouton variante="prune" onClick={() => setMode("ajout")}>{t("c3.ajouter")}</Bouton>
        </div>
      </div>
      {message && <p role="status" className="cv-bandeau cv-bandeau--attente">{message}</p>}
      {mode === "ajout" && <Ajout evId={ev.id} groupes={groupes.map(([g]) => g).filter(Boolean)} onAjoute={(inv) => setInvites((l) => [...(l || []), inv])} onAnnuler={() => setMode("")} />}
      {mode === "import" && <Import evId={ev.id} onFini={() => { setMode(""); recharger(); }} onAnnuler={() => setMode("")} />}

      {invites && invites.length === 0 && !mode && (
        <ListeVide onImporter={() => setMode("import")} onAjouter={() => setMode("ajout")} />
      )}

      {invites && invites.length > 0 && moments.length > 0 && (
        <section aria-labelledby="t-groupes-c3" className="cr-bloc">
          <div className="cr-section__tete">
            <h2 id="t-groupes-c3" className="cv-titre--section">{t("c3.qui")}</h2>
            <span className="cv-doux cv-petit">{t("c3.quiAide")}</span>
          </div>
          <div className="pub-tableau-cadre" tabIndex={0} aria-labelledby="t-groupes-c3">
            <table className="pub-tableau c3-grille">
              <thead><tr><th scope="col">{t("c3.groupe")}</th>{moments.map((m) => <th key={m.id} scope="col">{m.nom}{m.heure ? ` · ${m.heure.replace(":", " h ")}` : ""}</th>)}</tr></thead>
              <tbody>
                {groupes.filter(([g]) => g).map(([g, n]) => (
                  <tr key={g}>
                    <th scope="row">{g} <span className="cv-doux">· {n}</span></th>
                    {moments.map((m) => (
                      <td key={m.id}><label className="c3-case"><input type="checkbox" checked={estConvie(m, g)} onChange={() => basculer(m, g)} aria-label={t("c3.case", { groupe: g, moment: m.nom })} /></label></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {invites && invites.length > 0 && (
        <section aria-labelledby="t-liste-c3" className="cr-bloc">
          <div className="cr-section__tete">
            <h2 id="t-liste-c3" className="cv-titre--section">{t("c3.liste")}</h2>
            <div className="c3-recherche">
              <Champ label={t("c3.chercher")} type="search" placeholder={t("c3.chercherEx")} value={q} onChange={(e) => setQ(e.target.value)} className="c3-recherche__champ" />
              {aCompleter > 0 && <span className="cv-pastille cv-pastille--attention">{t("c3.aCompleter", { n: aCompleter })}</span>}
            </div>
          </div>
          <div className="pub-tableau-cadre" tabIndex={0} aria-labelledby="t-liste-c3">
            <table className="pub-tableau c3-liste">
              <thead><tr>{["invite", "groupe", "envoi", "places", "langue"].map((c) => <th key={c} scope="col">{t(`c3.col.${c}`)}</th>)}</tr></thead>
              <tbody>
                {liste.slice(0, nb).map((i) => {
                  const c = canal(i);
                  return (
                    <tr key={i.id}>
                      <th scope="row">{[i.prenom, i.nom].filter(Boolean).join(" ")}</th>
                      <td>{i.cote ? <span className="cv-pastille">{i.cote}</span> : <span className="cv-doux">{t("c3.sansGroupe")}</span>}</td>
                      <td>{c === "courriel" ? `${t("ok.courriel")} · ${masquer(i.courriel)}` : c === "whatsapp" ? `WhatsApp · ${masquer(i.telephone)}`
                        : <button type="button" className="cv-bouton cv-bouton--lien" onClick={() => completer(i)}>{t("c3.ajouterContact")}</button>}</td>
                      <td>{placesDe(i)}</td>
                      <td>{(i.langue || ev.langue || "fr").toUpperCase()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {liste.length > nb && <Bouton variante="lien" onClick={() => setNb((x) => x + 100)}>{t("c3.plus", { n: liste.length - nb })}</Bouton>}
        </section>
      )}

      <PiedEtape n={3} onRetour={onRetour} libelle={t("cr.continuer.envoi")} onSuivant={onSuivant} desactive={!invites?.length} />
    </>
  );
}

