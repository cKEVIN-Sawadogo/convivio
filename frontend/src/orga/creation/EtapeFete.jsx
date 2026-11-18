// ÉTAPE 1 — LA FÊTE (maquette Creation-1-fete).
// Le genre, les prénoms (ou le nom de la fête), la date, la ville, le nombre
// d'invités à peu près, les moments de la journée et un style pour commencer.
import { useEffect, useState } from "react";
import { useT } from "../../i18n";
import { api } from "../../api/client";
import { AlerteFormulaire, Champ, Groupe, Icone, chemins } from "../../ui";
import { Vignette, useCatalogue } from "../../public/catalogue";
import { AUTRES, FOURCHETTES, UNIVERS, corpsFete, deuxNoms, depuisAdresse, erreursEtape1, momentsProposes } from "./logique";
import { PiedEtape } from "./Creation";
import ReglePorte from "../ReglePorte";

/** Le nom d'un genre « autre fête » (les textes de la page Autres fêtes). */
export function libelleGenre(t, a) {
  if (a === "hommage") return t("af.hommage.titre");
  if (a === "autre") return t("af.blanc.bouton");
  return t(`af.${a}`);
}

const aujourdhuiIso = () => new Date().toISOString().slice(0, 10);

function etatInitial(ev, params, t) {
  if (!ev) {
    const d = depuisAdresse(params);
    return { ...d, ville: "", combien: "", porte: "avertir",
      moments: momentsProposes(d.univers).map(([cle, coche]) => ({ cle, nom: t(`m.${cle}`), coche })) };
  }
  const univers = ev.genre ? "autre" : (UNIVERS.includes(ev.type) ? ev.type : "autre");
  return {
    univers, autre: ev.genre || "", noms: [ev.nom_marie, ev.nom_mariee].filter(Boolean).join(" & ") || ev.titre || "",
    date: ev.date_ceremonie || "", ville: ev.ville || "", modele: "",
    combien: (FOURCHETTES.find((q) => q.valeur === ev.invites_prevus) || {}).cle || "", moments: null,
    porte: ev.porte_sans_oui || "avertir",
  };
}

export default function EtapeFete({ ev, params, onCree, onEnregistrer, onSuivant }) {
  const { t, langue } = useT();
  const [f, setF] = useState(() => etatInitial(ev, params, t));
  const [erreurs, setErreurs] = useState({});
  const [general, setGeneral] = useState("");
  const [encours, setEncours] = useState(false);
  const [nouveau, setNouveau] = useState(null);
  const catalogue = useCatalogue();
  const maj = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  // Une fête existante : ses moments viennent du serveur.
  useEffect(() => {
    if (ev && f.moments === null) {
      api.lireMoments(ev.id).then((r) => setF((x) => ({ ...x, moments: r.moments.map((m) => ({ ...m, cle: m.id, coche: true })) })));
    }
  }, [ev]); // eslint-disable-line react-hooks/exhaustive-deps

  const choisirUnivers = (u) => setF((x) => ({
    ...x, univers: u,
    // Pour une fête neuve, les moments proposés suivent le genre choisi.
    moments: ev ? x.moments : momentsProposes(u).map(([cle, coche]) => ({ cle, nom: t(`m.${cle}`), coche })),
  }));
  const basculer = (cle) => setF((x) => ({ ...x, moments: x.moments.map((m) => (m.cle === cle ? { ...m, coche: !m.coche } : m)) }));
  const ajouterMoment = () => {
    const nom = (nouveau || "").trim();
    if (!nom) return;
    setF((x) => ({ ...x, moments: [...x.moments, { cle: `n${Date.now()}`, nom, coche: true }] }));
    setNouveau(null);
  };

  const continuer = async () => {
    const er = erreursEtape1({ ...f, moments: f.moments || [] }, ev ? "" : aujourdhuiIso());
    setErreurs(er);
    if (Object.keys(er).length) return;
    setEncours(true); setGeneral("");
    const corps = corpsFete(f, langue, Intl.DateTimeFormat().resolvedOptions().timeZone || "");
    const moments = f.moments.filter((m) => m.coche).map((m) => ({ id: m.id || "", nom: m.nom, heure: m.heure || "", lieu: m.lieu || "", groupes: m.groupes || [] }));
    try {
      if (ev) {
        const { type, genre, langue: _l, fuseau: _f, ...champs } = corps;
        await onEnregistrer(champs);
        await api.remplacerMoments(ev.id, moments);
        onSuivant();
      } else {
        const cree = await api.creerEvenement(corps);
        await api.remplacerMoments(cree.id, moments);
        if (f.modele) { try { await api.carteDepuisModele(cree.id, f.modele, false); } catch { /* le studio reprendra */ } }
        onCree(cree);
      }
    } catch (e) {
      setGeneral(e.message);
    } finally {
      setEncours(false);
    }
  };

  const deux = deuxNoms(f.univers, f.autre);
  const modeles = (catalogue || []).filter((m) => m.types.includes(UNIVERS.includes(f.univers) ? f.univers : "anniversaire")).slice(0, 5);
  const nomsVignette = (f.noms || "Awa & Kofi").split(/\s*&\s*/).slice(0, 2);
  const listeErreurs = Object.fromEntries(Object.entries(erreurs).map(([k, v]) => [`c1-${k}`, { libelle: t(v) }]));

  return (
    <>
      <div className="cr-tete">
        <h1 className="cv-titre cr-h1">{t("c1.titre")}</h1>
        <p className="cv-doux">{t("c1.sous")}</p>
      </div>
      <AlerteFormulaire erreurs={listeErreurs} titre={(n) => t("cr.erreurs", { n })} />
      {general && <p role="alert" className="cv-alerte"><span className="cv-alerte__titre">{general}</span></p>}

      <Groupe legende={t("c1.genre")}>
        <div className="cr-tuiles">
          {[...UNIVERS, "autre"].map((u) => (
            <label key={u} className={`cr-tuile${f.univers === u ? " cr-tuile--actif" : ""}`}>
              <input type="radio" name="univers" checked={f.univers === u} onChange={() => choisirUnivers(u)} />
              <span className="cr-tuile__texte"><span className="cr-tuile__nom">{u === "autre" ? t("c1.autre") : t(`univ.${u}`)}</span>
                <span className="cv-doux cv-petit">{t(`c1.aide.${u}`)}</span></span>
            </label>
          ))}
        </div>
        {f.univers === "autre" && (
          <Champ label={t("c1.laquelle")} value={f.autre} onChange={maj("autre")} className="cr-champ-court"
            choix={[{ valeur: "", libelle: "—" }, ...AUTRES.map((a) => ({ valeur: a, libelle: libelleGenre(t, a) }))]} />
        )}
      </Groupe>

      <div className="cr-grille-3">
        <Champ id="c1-noms" label={deux ? t("c1.prenoms") : t("c1.intitule")} placeholder={deux ? t("c1.prenomsEx") : t("c1.intituleEx")}
          value={f.noms} onChange={maj("noms")} erreur={erreurs.noms && t(erreurs.noms)} />
        <Champ id="c1-date" label={t("c1.date")} type="date" value={f.date} onChange={maj("date")} erreur={erreurs.date && t(erreurs.date)} />
        <Champ id="c1-ville" label={t("c1.ville")} value={f.ville} onChange={maj("ville")} autoComplete="address-level2" />
        <Champ label={t("c1.combien")} value={f.combien} onChange={maj("combien")}
          choix={[{ valeur: "", libelle: "—" }, ...FOURCHETTES.map((q) => ({ valeur: q.cle, libelle: t(`c1.f.${q.cle}`) }))]} />
      </div>

      <Groupe legende={t("c1.moments")} id="c1-moments">
        <div className="cr-puces">
          {(f.moments || []).map((m) => (
            <label key={m.cle} className="cr-puce"><input type="checkbox" checked={m.coche} onChange={() => basculer(m.cle)} />{m.nom}</label>
          ))}
          {nouveau === null ? (
            <button type="button" className="cr-puce cr-puce--ajout" onClick={() => setNouveau("")}>{t("c1.ajouterMoment")}</button>
          ) : (
            <span className="cr-puce cr-puce--saisie">
              <label className="cv-invisible" htmlFor="c1-nouveau">{t("c1.nouveauMoment")}</label>
              <input id="c1-nouveau" autoFocus value={nouveau} placeholder={t("c1.nouveauMoment")} onChange={(e) => setNouveau(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); ajouterMoment(); } if (e.key === "Escape") setNouveau(null); }} />
              <button type="button" onClick={ajouterMoment}>{t("c1.ajouter")}</button>
            </span>
          )}
        </div>
        {erreurs.moments && <span className="cv-champ__erreur"><Icone nom="fermer" taille={16} />{t(erreurs.moments)}</span>}
      </Groupe>

      {/* ADR-009 : la carte d'entrée suit le « oui » ; ce choix dit quoi
          faire de qui se présente sans. */}
      <ReglePorte valeur={f.porte} onChange={(porte) => setF((x) => ({ ...x, porte }))} />

      {!ev && modeles.length > 0 && (
        <section aria-labelledby="t-modele-c1" className="cr-section">
          <div className="cr-section__tete">
            <h2 id="t-modele-c1" className="cv-titre--section">{t("c1.style")}</h2>
            <a href={chemins.modeles()} className="cr-lien">{t("c1.voirModeles")}</a>
          </div>
          <div className="cr-styles">
            {modeles.map((m) => (
              <button key={m.id} type="button" aria-pressed={f.modele === m.id} className="cr-style"
                onClick={() => setF((x) => ({ ...x, modele: x.modele === m.id ? "" : m.id }))}>
                <Vignette m={m} noms={nomsVignette} libelle="" />
                <span className="cr-style__nom">{m.habillage_nom}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <PiedEtape n={1} libelle={t("cr.continuer.carte")} onSuivant={continuer} desactive={encours} />
    </>
  );
}
