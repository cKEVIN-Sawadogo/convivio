// LES MODÈLES (maquette Modeles ; ADR-007 phase 2).
//
// La galerie montre le VRAI catalogue (/api/modeles/vitrine) : chaque modèle
// est une mise en page (structure) et un habillage (couleurs, police).
// Écart assumé avec la maquette : elle range par styles « Wax et kente »,
// « Floral », « Avec photo », qui n'existent pas encore au catalogue. Les
// filtres portent donc sur ce qui existe : l'univers, la mise en page et la
// couleur. Les modèles wax, floraux et avec photo sont du travail de création
// à commander (signalé à Christian).
//
// « À vos prénoms » : chaque vignette est dessinée avec les couleurs et la
// police de l'habillage, et les prénoms du visiteur. L'aperçu exact, rendu
// par le moteur, vient à la création.
import "./public.css";
import "./modeles.css";
import { useEffect, useMemo, useState } from "react";
import { useT } from "../i18n";
import { useAuth } from "../auth/AuthContext";
import { API_BASE } from "../api/client";
import { Bouton, Case, Champ, Groupe, PagePublique, chemins } from "../ui";

const UNIVERS = ["mariage", "anniversaire", "bapteme", "gala", "autres"];
const PAGE = 9;
// Les types du registre qui ne sont pas l'un des quatre univers.
const universDe = (types) => {
  const u = new Set(types.filter((t) => UNIVERS.includes(t)));
  if (types.some((t) => !UNIVERS.includes(t))) u.add("autres");
  return u;
};

export function filtrer(modeles, { univers, structure, habillage }) {
  return modeles.filter((m) => {
    const u = universDe(m.types);
    if (univers.length && !univers.some((x) => u.has(x))) return false;
    if (structure && m.structure !== structure) return false;
    if (habillage && m.habillage !== habillage) return false;
    return true;
  });
}

function Vignette({ m, noms, t, surtitre }) {
  const serif = /garamond|cormorant|playfair|serif/i.test(m.police);
  const [a, b] = noms;
  return (
    <span role="img" aria-label={t("mo.modele", { nom: `${m.structure_nom}, ${m.habillage_nom}` })}
      className={`mo-vignette mo-vignette--${m.structure}${m.cadre ? " mo-vignette--cadre" : ""}`}
      style={{ "--m-fond": m.fond, "--m-encre": m.encre, "--m-filet": m.filet, fontFamily: serif ? "var(--police-titres)" : "var(--police-texte)" }}>
      {surtitre && <span className="mo-vignette__petit">{surtitre}</span>}
      <span className="mo-vignette__noms">{a}{b && <> <em>&amp;</em> {b}</>}</span>
      <span className="mo-vignette__trait" />
      <span className="mo-vignette__petit">12 · 06 · 2027</span>
    </span>
  );
}

export default function Modeles() {
  const { t } = useT();
  const { estConnecte } = useAuth();
  const [modeles, setModeles] = useState(null);
  const [saisie, setSaisie] = useState("Awa & Kofi");
  const [prenoms, setPrenoms] = useState("Awa & Kofi");
  const [univers, setUnivers] = useState(["mariage"]);
  const [structure, setStructure] = useState("");
  const [habillage, setHabillage] = useState("");
  const [tri, setTri] = useState("conseil");
  const [nb, setNb] = useState(PAGE);

  useEffect(() => {
    fetch(`${API_BASE}/api/modeles/vitrine`).then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setModeles(d.modeles || [])).catch(() => setModeles(false));
  }, []);
  useEffect(() => setNb(PAGE), [univers, structure, habillage, tri]);

  const noms = useMemo(() => prenoms.split(/\s*(?:&|\+| et | and )\s*/i).map((x) => x.trim()).filter(Boolean).slice(0, 2), [prenoms]);
  const liste = useMemo(() => {
    if (!modeles) return [];
    const f = filtrer(modeles, { univers, structure, habillage });
    return tri === "nom" ? [...f].sort((x, y) => x.habillage_nom.localeCompare(y.habillage_nom) || x.structure_nom.localeCompare(y.structure_nom)) : f;
  }, [modeles, univers, structure, habillage, tri]);
  const compte = (u) => (modeles ? filtrer(modeles, { univers: [u], structure: "", habillage: "" }).length : 0);
  const structures = useMemo(() => (modeles ? [...new Map(modeles.map((m) => [m.structure, m.structure_nom])).entries()] : []), [modeles]);
  const habillages = useMemo(() => (modeles ? [...new Map(modeles.map((m) => [m.habillage, m])).values()] : []), [modeles]);
  const basculer = (u) => setUnivers((l) => (l.includes(u) ? l.filter((x) => x !== u) : [...l, u]));
  const nomUnivers = (u) => (u === "autres" ? t("mo.autres") : t(`univ.${u}`));
  const titreGalerie = univers.length === 1
    ? t("mo.compteDe", { n: liste.length, univers: nomUnivers(univers[0]).toLocaleLowerCase() })
    : t("mo.compte", { n: liste.length });

  return (
    <PagePublique ambiance="ivoire" actif="modeles" connecte={estConnecte}>
      <header className="mo-ouverture">
        <div className="mo-ouverture__contenu">
          <div className="mo-ouverture__texte">
            <h1 className="cv-titre pub-h1">{t("mo.titre")} <em>{t("mo.titreEm")}</em></h1>
            <p className="pub-chapeau">{t("mo.chapeau")}</p>
          </div>
          <form className="mo-prenoms" onSubmit={(e) => { e.preventDefault(); setPrenoms(saisie); }}>
            <Champ label={t("mo.prenoms")} value={saisie} onChange={(e) => { setSaisie(e.target.value); setPrenoms(e.target.value); }} />
            <Bouton type="submit" variante="prune">{t("mo.appliquer")}</Bouton>
          </form>
        </div>
      </header>

      <div className="pub-section mo-corps">
        <div className="mo-grille">
          <aside aria-label={t("mo.filtres")} className="mo-filtres">
            <Groupe legende={t("mo.univers")}>
              {UNIVERS.map((u) => (
                <Case key={u} checked={univers.includes(u)} onChange={() => basculer(u)}
                  libelle={<>{nomUnivers(u)} <span className="cv-doux">· {compte(u)}</span></>} />
              ))}
            </Groupe>
            <Groupe legende={t("mo.style")}>
              <div className="mo-puces">
                <button type="button" aria-pressed={!structure} onClick={() => setStructure("")}>{t("mo.tous")}</button>
                {structures.map(([id, nom]) => <button key={id} type="button" aria-pressed={structure === id} onClick={() => setStructure(structure === id ? "" : id)}>{nom}</button>)}
              </div>
            </Groupe>
            <Groupe legende={t("mo.couleur")}>
              <div className="mo-teintes">
                {habillages.map((h) => (
                  <button key={h.habillage} type="button" aria-label={h.habillage_nom} title={h.habillage_nom} aria-pressed={habillage === h.habillage}
                    onClick={() => setHabillage(habillage === h.habillage ? "" : h.habillage)}
                    style={{ "--m-fond": h.fond, "--m-filet": h.filet }} className="mo-teinte" />
                ))}
              </div>
            </Groupe>
          </aside>

          <section aria-labelledby="t-galerie" className="mo-galerie">
            <div className="mo-galerie__tete">
              <h2 id="t-galerie" className="cv-titre pub-h3" aria-live="polite">{modeles ? titreGalerie : ""}</h2>
              <Champ className="mo-tri" label={t("mo.trier")} value={tri} onChange={(e) => setTri(e.target.value)}
                choix={[{ valeur: "conseil", libelle: t("mo.tri.conseil") }, { valeur: "nom", libelle: t("mo.tri.nom") }]} />
            </div>
            {modeles === false && <p role="alert" className="cv-bandeau cv-bandeau--hors-ligne">{t("mo.indispo")}</p>}
            {modeles && !liste.length && (
              <p className="cv-doux">{t("mo.aucun")} <Bouton variante="lien" onClick={() => { setUnivers([]); setStructure(""); setHabillage(""); }}>{t("mo.effacer")}</Bouton></p>
            )}
            <div className="mo-cartes">
              {liste.slice(0, nb).map((m) => (
                <a key={m.id} href={`${chemins.creer()}?modele=${encodeURIComponent(m.id)}&prenoms=${encodeURIComponent(prenoms)}`}
                  className="mo-carte" aria-label={t("mo.choisir", { nom: `${m.structure_nom}, ${m.habillage_nom}` })}>
                  <Vignette m={m} noms={noms.length ? noms : ["Awa", "Kofi"]} t={t}
                    surtitre={univers.length === 1 && univers[0] === "mariage" ? t("mo.nousMarions") : ""} />
                  <span className="mo-carte__legende"><span>{m.habillage_nom}</span><span className="cv-doux cv-petit">{m.structure_nom}</span></span>
                </a>
              ))}
            </div>
            {liste.length > nb && (
              <Bouton variante="contour" onClick={() => setNb((n) => n + PAGE * 2)}>{t("mo.plus", { n: liste.length - nb })}</Bouton>
            )}
            <p className="cv-doux cv-petit">{t("mo.aide")}</p>
          </section>
        </div>
      </div>
    </PagePublique>
  );
}
