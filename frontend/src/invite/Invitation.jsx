// L'INVITATION REÇUE — la carte, c'est la page de l'invité (ADR-010, D5 ;
// cible : docs/maquettes/page-invite-prototype.html).
//
// D'abord l'OUVERTURE de la fête (enveloppe, bougie, voile…), à la première
// visite seulement ; puis la carte : la tête (ornement de l'ambiance ou photo),
// la formule d'accueil déjà rendue par le serveur pour CET invité, les noms,
// la phrase, la date, la ville, répondre, et trois liens discrets.
// AUCUN bloc d'infos pratiques sous la carte (D5) : le programme et les lieux
// ont leur page.
import { useState } from "react";
import { Link } from "react-router-dom";
import { useT } from "../i18n";
import { API_BASE } from "../api/client";
import { Bouton, Logo, chemins } from "../ui";
import { useInvite } from "./EspaceInvite";
import { ChoixLangue, heureLisible, jourMois } from "./commun";
import { dateLongue } from "../orga/dates";
import Ouverture from "./Ouverture";
import { dejaOuverte, initiales, noterOuverte } from "./ambiance";
import "./page.css";

const stockage = () => { try { return window.localStorage; } catch { return null; } };

function CarteImportee({ faces, alt, t }) {
  const [face, setFace] = useState("recto");
  const f = faces[face] || faces.recto;
  return (
    <figure className="pg-importee">
      <img src={`${API_BASE}${f.url}`} alt={alt} width={f.largeur} height={f.hauteur} />
      {faces.verso && (
        <button type="button" className="pg-non" onClick={() => setFace(face === "recto" ? "verso" : "recto")}>
          {t(face === "recto" ? "pi.voirVerso" : "pi.voirRecto")}
        </button>
      )}
    </figure>
  );
}

export default function Invitation() {
  const { t, langue } = useT();
  const { donnees, vers, demo, source, jeton, evenementId } = useInvite();
  const { evenement: ev, invite: inv, carte = {}, phase } = donnees;
  const a = ev.nom_marie, b = ev.nom_mariee;
  const repondu = inv.rsvp_reponse;
  const ouvertureFete = carte.ouverture || "directe";
  // En aperçu (« Voir comme »), l'organisateur revoit l'ouverture à chaque
  // fois et rien n'est noté : ce n'est pas la visite de l'invité.
  const [ouverte, setOuverte] = useState(
    () => ouvertureFete === "directe" || (!source.apercu && !demo && dejaOuverte(jeton, stockage())));
  const finir = () => {
    if (!source.apercu && !demo) noterOuverte(jeton, stockage());
    setOuverte(true);
  };

  const noms = a && b ? <>{a}<em>&amp;</em>{b}</> : ev.titre;
  if (!ouverte) {
    return (
      <Ouverture type={ouvertureFete} prenom={inv.prenom} sceau={initiales(a, b, ev.titre)}
        nom={a && b ? `${a} & ${b}` : ev.titre} onOuverte={finir} />
    );
  }

  const photo = carte.tete === "photo" && !demo;
  // D5 : avec une carte importée, ni les prénoms ni la phrase ne sont
  // répétés — la carte en tête, puis les boutons. Le texte réel reste là pour
  // les lecteurs d'écran (accessibilité : une image ne se lit pas).
  const importee = carte.tete === "importee" && carte.importee?.recto;
  const nomsTexte = a && b ? `${a} & ${b}` : ev.titre;
  return (
    <div className="iv pg">
      <div className="iv-haut">
        <Logo trait="or" nom={false} taille={26} titre="Convivio" />
        <ChoixLangue langues={ev.langues} />
      </div>
      {importee ? (
        <CarteImportee faces={carte.importee} alt={t("pi.alt", { noms: nomsTexte })} t={t} />
      ) : photo ? (
        <div className="pg-tete pg-tete--photo"><img src={`${API_BASE}/api/public/evenement/${evenementId}/cover`} alt="" /></div>
      ) : (
        <div className="pg-tete" aria-hidden="true">{carte.ambiance?.ornement || "✦"}</div>
      )}
      <div className={importee ? "cv-invisible" : undefined}>
        {carte.formule && <p className="pg-formule">{carte.formule}</p>}
        <h1 className="pg-noms">{noms}</h1>
        {ev.texte_intro && <p className="pg-phrase">{ev.texte_intro}</p>}
        <div className="pg-filet" aria-hidden="true" />
        {ev.date && <p className="pg-date">{dateLongue(ev.date, langue, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>}
        {ev.ville && <p className="pg-lieu">{ev.ville}</p>}
      </div>
      {/* Le mode surprise (lot V2, backend/surprise.py) : la consigne de
          discrétion, dans la langue de l'invité, venue du serveur. */}
      {ev.chut && <p className="pg-chut" role="note">{ev.chut}</p>}
      {/* D5 : un bandeau SEULEMENT si une information a changé après que
          l'invitation est partie (backend/mises_a_jour.py). */}
      {(donnees.changements || []).length > 0 && (
        <div className="pg-change" role="status">
          <p className="pg-change__titre">{t("pg.maj")}</p>
          <ul>
            {donnees.changements.map((c, i) => {
              const valeur = /date/.test(c.champ) ? dateLongue(c.apres, langue, { weekday: "long", day: "numeric", month: "long" })
                : /heure/.test(c.champ) ? heureLisible(c.apres, langue) : c.apres;
              return <li key={i}>{t(`pg.maj.${c.champ}`, { valeur, moment: c.moment || "" })}</li>;
            })}
          </ul>
        </div>
      )}

      <div className="pg-repondre">
        {repondu ? (
          <>
            <p>{repondu === "present" ? t("iv.dejaOui") : t("iv.dejaNon")}</p>
            {repondu === "present" && <Bouton vers={vers("entree")} large>{t("iv.voirCarte")}</Bouton>}
            <Link className="pg-non" to={vers(repondu === "present" ? "reponse" : "absent")}>{t("iv.modifier")}</Link>
            {/* CHANGER D'AVIS DANS LES DEUX SENS (2026-12-02). Défaut trouvé à
                l'essai en production : après un « oui », aucun geste ne menait
                à la page d'absence ; « Modifier ma réponse » rouvrait le
                formulaire du « oui ». L'invité empêché ne pouvait pas prévenir
                (et sa carte d'entrée restait valable). Après un « non », le
                retour au « oui » n'avait pas de lien non plus. */}
            <Link className="pg-non" to={vers(repondu === "present" ? "absent" : "reponse")}>
              {repondu === "present" ? t("iv.plusVenir") : t("iv.finalementOui")}
            </Link>
          </>
        ) : (
          <>
            {ev.date_limite && <p className="cv-doux cv-petit">{t("iv.repondreAvant", { date: jourMois(ev.date_limite, langue) })}</p>}
            <Bouton vers={vers("reponse")} large>{t("iv.oui")}</Bouton>
            <Link className="pg-non" to={vers("absent")}>{t("iv.non")}</Link>
          </>
        )}
      </div>

      <nav aria-label={t("pg.autour")} className="pg-autour">
        <Link to={vers("programme")}>{t("pg.programme")}</Link>
        <Link to={`${vers("programme")}#lieux`}>{t("pg.lieux")}</Link>
        {ev.cagnotte_active && <Link to={vers("cagnotte")}>{t("pg.cagnotte")}</Link>}
        {phase === "apres" && ev.galerie_active && ev.souvenirs !== false && !demo && !source.apercu && <Link to={vers("souvenirs")}>{t("pg.souvenirs")}</Link>}
      </nav>
      <p className="iv-cree cv-doux cv-petit">{t("iv.cree")} <Link to={chemins.accueil()}>{t("iv.creeLien")}</Link></p>
    </div>
  );
}
