// LES PAGES LÉGALES (maquette Confidentialite ; ADR-007 phase 2).
// /confidentialite?onglet=confidentialite|conditions|temoins
//
// - Confidentialité : la structure de la maquette (« brouillon à faire valider
//   par un juriste »). Ses valeurs DÉJÀ décidées (date, responsable, courriel,
//   hébergement, durées) viennent de valeurs/valeurs.json, où elles ont été
//   reprises de la politique en vigueur. Ce qui n'est pas décidé reste entre
//   crochets. La politique en vigueur, complète, reste lisible en dessous, mot
//   pour mot : tant qu'un juriste n'a pas validé le nouveau texte, c'est elle
//   qui fait foi.
// - Conditions : les conditions en vigueur, mot pour mot.
// - Témoins : ce que le site enregistre vraiment dans le navigateur.
//   Contentsquare a été débranché le 2026-11-11 (décision 18) : la politique
//   en vigueur dit « aucun traceur tiers », la liste le confirme.
import "./public.css";
import "./legal.css";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useT } from "../i18n";
import { useAuth } from "../auth/AuthContext";
import { Onglets, PagePublique, chemins } from "../ui";
import { ouEmplacement } from "../valeurs";
import ConditionsEnVigueur from "./legal/ConditionsEnVigueur";
import PolitiqueEnVigueur from "./legal/PolitiqueEnVigueur";

const ONGLETS = ["confidentialite", "conditions", "temoins"];
const SECTIONS = ["bref", "recueil", "qui", "fil", "duree", "ou", "droits", "responsable"];

function Confidentialite() {
  const { t } = useT();
  const [complete, setComplete] = useState(false);
  const v = (chemin, etiquette) => ouEmplacement(chemin, etiquette);
  const qui = [
    ["l1", "oui", "qui.jourJ", "non"], ["l2", "oui", "non", "non"], ["l3", "oui", "qui.allergiesSeules", "qui.sansContact"],
    ["l4", "qui.selonChoix", "non", "non"], ["l5", "oui", "non", "non"], ["l6", "oui", "non", "qui.siAccepte"],
  ];
  return (
    <div className="leg-grille">
      <aside aria-label={t("leg.sommaire")} className="leg-sommaire">
        <span className="cv-surtitre">{t("leg.sommaire")}</span>
        {SECTIONS.map((s) => <a key={s} href={`#${s}`}>{t(`leg.s.${s}`)}</a>)}
      </aside>
      <div className="leg-corps">
        <div className="leg-tete">
          <span className="cv-pastille cv-pastille--attention">{t("leg.brouillon")}</span>
          <h1 className="cv-titre pub-h1">{t("leg.titre")} <em>{t("leg.titreEm")}</em></h1>
          <p className="cv-doux">{t("leg.maj", { date: v("legal.date_mise_a_jour", "DATE") })}</p>
        </div>
        <section id="bref" aria-labelledby="t-bref">
          <h2 id="t-bref" className="leg-h2">{t("leg.s.bref")}</h2>
          <ul className="leg-liste">{[1, 2, 3].map((n) => <li key={n}>{t(`leg.bref.${n}`)}</li>)}</ul>
        </section>
        <section id="recueil" aria-labelledby="t-recueil">
          <h2 id="t-recueil" className="leg-h2">{t("leg.recueil.titre")}</h2>
          {["orga", "invite", "artisan"].map((k) => (
            <div key={k}><h3 className="leg-h3">{t(`leg.recueil.${k}`)}</h3><p>{t(`leg.recueil.${k}T`)}</p></div>
          ))}
        </section>
        <section id="qui" aria-labelledby="t-qui">
          <h2 id="t-qui" className="leg-h2">{t("leg.qui.titre")}</h2>
          <div className="pub-tableau-cadre" tabIndex={0} aria-labelledby="t-qui">
            <table className="pub-tableau leg-tableau">
              <thead><tr>{["info", "orga", "accueil", "traiteur"].map((c) => <th key={c} scope="col">{t(`leg.qui.${c}`)}</th>)}</tr></thead>
              <tbody>
                {qui.map(([l, ...cases]) => (
                  <tr key={l}><th scope="row">{t(`leg.qui.${l}`)}</th>{cases.map((c, i) => <td key={i}>{t(`leg.${c}`)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section id="fil" aria-labelledby="t-fil">
          <h2 id="t-fil" className="leg-h2">{t("leg.fil.titre")}</h2>
          <ul className="leg-liste">
            {[1, 2, 3].map((n) => <li key={n}>{t(`leg.fil.${n}`)}</li>)}
            <li>{t("leg.fil.4", { regle: v("legal.regle_photos_enfants", "RÈGLE À VALIDER PAR LE JURISTE") })}</li>
            <li>{t("leg.fil.carte")}</li>
            <li>{t("leg.fil.5", { fournisseur: v("legal.fournisseur_traduction", "FOURNISSEUR ET PAYS À PRÉCISER") })}</li>
            <li>{t("leg.fil.6", { duree: v("legal.duree_album", "DURÉE") })}</li>
          </ul>
        </section>
        <section id="duree" aria-labelledby="t-duree">
          <h2 id="t-duree" className="leg-h2">{t("leg.duree.titre")}</h2>
          <p>{t("leg.duree.texte", { allergies: v("legal.duree_allergies", "DURÉE"), contacts: v("legal.duree_contacts", "DURÉE"), album: v("legal.duree_album", "DURÉE") })}</p>
        </section>
        <section id="ou" aria-labelledby="t-ou">
          <h2 id="t-ou" className="leg-h2">{t("leg.ou.titre")}</h2>
          <p>{t("leg.ou.texte", { pays: v("legal.hebergement_pays_ou_region", "PAYS OU RÉGION À PRÉCISER") })}</p>
        </section>
        <section id="droits" aria-labelledby="t-droits">
          <h2 id="t-droits" className="leg-h2">{t("leg.droits.titre")}</h2>
          <p>{t("leg.droits.texte")}</p>
          <a href={chemins.aide()} className="leg-lien-seul">{t("leg.droits.demande")}</a>
        </section>
        <section id="responsable" aria-labelledby="t-resp">
          <h2 id="t-resp" className="leg-h2">{t("leg.resp.titre")}</h2>
          <p>{v("legal.responsable_nom", "NOM")} · {v("legal.responsable_courriel", "COURRIEL")} · {v("legal.adresse_postale", "ADRESSE POSTALE")}</p>
        </section>
        <div className="leg-en-vigueur">
          <p className="cv-doux">{t("leg.enVigueur")}</p>
          <button type="button" className="cv-bouton cv-bouton--lien" aria-expanded={complete} onClick={() => setComplete((c) => !c)}>{t("leg.enVigueurLien")}</button>
          {complete && <PolitiqueEnVigueur />}
        </div>
      </div>
    </div>
  );
}

function Temoins() {
  const { t } = useT();
  const lignes = [
    ["jeton, compte", t("leg.tem.session"), t("leg.tem.sessionD")],
    ["langue", t("leg.tem.langue"), t("leg.tem.langueD")],
    ["scan", t("leg.tem.scan"), t("leg.tem.scanD")],
    ["Umami", t("leg.tem.umami"), t("leg.tem.aucun")],
  ];
  return (
    <div className="leg-corps leg-corps--seul">
      <h1 className="cv-titre pub-h1">{t("leg.tem.titre")}</h1>
      <p className="cv-doux">{t("leg.tem.intro")}</p>
      <div className="pub-tableau-cadre" tabIndex={0} aria-label={t("leg.tem.titre")}>
        <table className="pub-tableau leg-tableau">
          <thead><tr><th scope="col">{t("leg.tem.nom")}</th><th scope="col">{t("leg.tem.role")}</th><th scope="col">{t("leg.tem.duree")}</th></tr></thead>
          <tbody>{lignes.map(([n, r, d]) => <tr key={n}><th scope="row">{n}</th><td>{r}</td><td>{d}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

export default function Legal() {
  const { t } = useT();
  const { estConnecte } = useAuth();
  const [params, setParams] = useSearchParams();
  const onglet = ONGLETS.includes(params.get("onglet")) ? params.get("onglet") : "confidentialite";
  return (
    <PagePublique ambiance="ivoire" connecte={estConnecte}>
      <div className="pub-section leg">
        <div className="pub-contenu pub-contenu--large">
          <Onglets libelle={t("leg.onglets")} actif={onglet} idPanneau="leg-panneau"
            onChange={(o) => setParams(o === "confidentialite" ? {} : { onglet: o }, { replace: true })}
            onglets={ONGLETS.map((o) => ({ cle: o, libelle: t(`leg.${o}`) }))} />
          <div id="leg-panneau" role="tabpanel" aria-labelledby={`onglet-${onglet}`}>
            {/* La politique EN VIGUEUR est la page (2026-11-12, avant le premier
                déploiement) : le brouillon de la maquette, marqué « brouillon »
                et plein de « [RÈGLE À VALIDER PAR LE JURISTE] », ne se montre
                qu'avec ?brouillon=1, pour la relecture du juriste. */}
            {onglet === "confidentialite" && (params.get("brouillon") === "1" ? <Confidentialite /> : (
              <div className="leg-corps leg-corps--seul">
                {/* Audit visuel (2026-11-22) : l'onglet n'avait pas de titre de
                    page (h1), contrairement à « Conditions ». */}
                <h1 className="cv-titre pub-h1">{t("leg.pol.titre")}</h1>
                <PolitiqueEnVigueur />
              </div>
            ))}
            {onglet === "conditions" && (
              <div className="leg-corps leg-corps--seul">
                <h1 className="cv-titre pub-h1">{t("leg.cond.titre")}</h1>
                <ConditionsEnVigueur />
              </div>
            )}
            {onglet === "temoins" && <Temoins />}
          </div>
        </div>
      </div>
    </PagePublique>
  );
}
