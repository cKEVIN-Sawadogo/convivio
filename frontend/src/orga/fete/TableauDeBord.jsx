// LE TABLEAU DE BORD (maquettes Tableau-de-bord, Mobile-tableau-de-bord).
// Tout est calculé par le serveur (backend/tableau_bord.py) ; ici on dit.
//   - les réponses : acceptées / sans réponse / déclinées, et la barre ;
//   - à faire : chaque tâche ouvre l'écran qui la règle ;
//   - en direct : les dernières réponses, avec leur mot ;
//   - pour le traiteur : des ASSIETTES (menus par personne, phase 4) et
//     les foyers qui signalent une allergie (gardée avec accord).
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useT } from "../../i18n";
import { carteImportee, telechargerFichier } from "../../api/client";
import { Avatar, Bouton, Carte, Progression, chemins } from "../../ui";
import { useAuth } from "../../auth/AuthContext";
import { aujourdhui, ilYa } from "../../organisateur/temps";
import { premierDuMois } from "../../invite/outils";
import { dateLongue } from "../dates";
import { useFete } from "./EspaceFete";
import Notifications from "./Notifications";

/** Une tâche du serveur -> son libellé, sa précision et l'écran qui la règle. */
export function tache(x, id, t) {
  const f = (s) => chemins.fete(id, s);
  switch (x.cle) {
    case "placer": return { titre: t("tb.t.placer", { n: x.n }), aide: t("tb.t.placerAide", { sur: x.sur }), lien: t("tb.a.plan"), vers: f("plan-de-table") };
    case "sans_contact": return { titre: t("tb.t.sansContact", { n: x.n }), aide: t("tb.t.sansContactAide"), lien: t("tb.a.completer"), vers: f("invites") };
    case "relancer": return { titre: t("tb.t.relancer", { n: x.n }), aide: t("tb.t.relancerAide"), lien: t("tb.a.message"), vers: f("messages") };
    case "porte": return { titre: t("tb.t.porte"), aide: t("tb.t.porteAide"), lien: t("tb.a.equipe"), vers: f("accueil") };
    case "cartes": return { titre: t("tb.t.cartes", { n: x.n }), lien: t("tb.a.envoyer"), vers: chemins.creation(id, "envoi") };
    case "message": return { titre: t("tb.t.message", { titre: x.titre, n: x.n }), lien: t("tb.a.message"), vers: f("messages") };
    case "infos": return { titre: t("tb.t.infos"), lien: t("tb.a.completer"), vers: chemins.creation(id, "fete") };
    default: return null;
  }
}

function Compte({ n, libelle, aide }) {
  return (
    <div className="fe-compte">
      <span className="fe-compte__n">{n}</span>
      <span>{libelle}</span>
      {aide && <span className="cv-doux cv-petit">{aide}</span>}
    </div>
  );
}

export default function TableauDeBord() {
  const { t, langue } = useT();
  const { compte } = useAuth();
  const { id, ev, resume: r } = useFete();
  const [erreurDl, setErreurDl] = useState(false);
  // « Ma propre carte » (ADR-010, D7) : si une information confirmée a changé
  // depuis, l'organisateur est ALERTÉ ici (décision du 2026-11-19 : on
  // n'écrit pas aux invités, leur page affiche déjà le bandeau).
  const [perimee, setPerimee] = useState([]);
  const montree = ev?.carte?.tete === "importee";
  useEffect(() => {
    if (montree) carteImportee.lire(id).then((e) => setPerimee(e.perimee || [])).catch(() => {});
  }, [id, montree]);
  if (!r) return null;
  const rep = r.reponses;
  const prenom = compte?.prenom || "";
  const j = r.jours_restants;
  const accroche = j === null || j === undefined ? "" : j > 0 ? t("tb.plusQue", { n: j }) : j === 0 ? t("tb.cestAujourdhui") : t("tb.passee");
  const limite = r.date_limite && premierDuMois(dateLongue(r.date_limite, langue, { day: "numeric", month: "long" }), langue);
  const jl = r.jours_avant_limite;
  const taches = [...(!ev.date_ceremonie || !ev.lieu_ceremonie ? [{ cle: "infos" }] : []), ...r.a_faire]
    .map((x) => tache(x, id, t)).filter(Boolean);
  const menu = (r.traiteur || []).find((q) => q.type === "choix");

  async function listeTraiteur() {
    setErreurDl(false);
    try { await telechargerFichier(`/api/evenements/${id}/export-traiteur.csv`, `traiteur_${id}.csv`); } catch { setErreurDl(true); }
  }

  return (
    <div className="fe">
      <div className="fe-tete">
        <div>
          <p className="cv-doux cv-petit">{aujourdhui(langue)}</p>
          <h1 className="cv-titre cv-titre--1 fe-h1">{prenom ? t("tb.bonjour", { prenom }) : t("tb.bonjourSans")} <em>{accroche}</em></h1>
        </div>
        {r.apercu_jeton && <Bouton vers={`${chemins.invite(r.apercu_jeton)}?apercu=1`} variante="contour">{t("orga.voirCarte")}</Bouton>}
      </div>

      {r.donnees_purgees && <p className="fe-note">{t("tb.purge")}</p>}
      {perimee.length > 0 && (
        <div className="fe-note" role="alert">
          <p>{t("pi.perimee")}</p>
          <ul>{perimee.map((p, i) => <li key={i}>{p.moment ? `${p.moment} — ` : ""}{t("pi.perimeeLigne", { avant: p.avant || "—", apres: p.apres || "—" })}</li>)}</ul>
          <p className="cv-petit">{t("pi.perimeeAide")} <Link to={chemins.creation(id, "carte")}>{t("pi.titre")}</Link></p>
        </div>
      )}

      <Carte titre={t("tb.reponses")} action={limite ? (
        <span className="cv-doux cv-petit">{jl > 0 ? t("tb.limite", { date: limite, n: jl }) : jl === 0 ? t("tb.limiteJour") : t("tb.limitePassee", { date: limite })}</span>
      ) : null}>
        <div className="fe-comptes">
          <Compte n={rep.acceptees} libelle={t("tb.acceptees", { n: rep.acceptees })} aide={t("tb.places", { n: rep.places_confirmees })} />
          <Compte n={rep.sans_reponse} libelle={t("tb.sansReponse")} />
          <Compte n={rep.declinees} libelle={t("tb.declinees", { n: rep.declinees })} aide={rep.declinees_avec_mot ? t("tb.avecMot", { n: rep.declinees_avec_mot }) : null} />
        </div>
        {rep.total > 0 && (
          <Progression libelle={t("tb.repartition", { a: rep.acceptees, s: rep.sans_reponse, d: rep.declinees })} segments={[
            { cle: "a", valeur: rep.acceptees, couleur: "--reponse-oui", libelle: t("tb.l.acceptees") },
            { cle: "s", valeur: rep.sans_reponse, couleur: "--reponse-attente", libelle: t("tb.l.sans") },
            { cle: "d", valeur: rep.declinees, couleur: "--reponse-non", libelle: t("tb.l.declinees") },
          ]} />
        )}
      </Carte>

      <Notifications compacte />

      <div className="fe-deux">
        <Carte titre={t("tb.afaire")}>
          {taches.length ? (
            <ul className="cv-liste fe-taches">
              {taches.map((x) => (
                <li key={x.titre}>
                  <span><span className="fe-tache__titre">{x.titre}</span>{x.aide && <span className="cv-doux cv-petit">{x.aide}</span>}</span>
                  <Link to={x.vers}>{x.lien}</Link>
                </li>
              ))}
            </ul>
          ) : <p className="cv-doux">{t("tb.rien")}</p>}
        </Carte>
        <Carte titre={t("tb.direct")}>
          {r.en_direct.length ? (
            <ul className="cv-liste fe-direct">
              {r.en_direct.map((x) => (
                <li key={x.le + x.nom}>
                  <Avatar nom={x.nom} taille={36} />
                  <span className="fe-direct__texte">
                    <span><b>{x.nom}</b> {x.reponse === "present" ? t(x.nb ? "tb.vientAvec" : "tb.vient", { n: 1 + x.nb }) : t("tb.vientPas")}</span>
                    {x.mot && <span className="fe-mot">« {x.mot} »</span>}
                    <span className="cv-doux cv-petit">{ilYa(x.le, langue)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="cv-doux">{t("tb.directVide")}</p>}
          <Link to={chemins.fete(id, "invites")} className="fe-lien">{t("tb.toutes")}</Link>
        </Carte>
      </div>

      {(menu || r.allergies > 0) && (
        <section className="fe-traiteur" data-ambiance="nuit" aria-labelledby="fe-traiteur">
          <div>
            <h2 id="fe-traiteur" className="fe-traiteur__titre">{t("tb.traiteur")}</h2>
            <p className="cv-doux cv-petit">{t("tb.traiteurAide")}</p>
          </div>
          <dl className="fe-traiteur__chiffres">
            {(menu?.options || []).map((o) => <div key={o.option}><dt>{o.option}</dt><dd>{o.n}</dd></div>)}
            <div className="fe-traiteur__allergies"><dt>{t("tb.allergies")}</dt><dd>{r.allergies || 0}</dd></div>
          </dl>
          <Bouton onClick={listeTraiteur}>{t("tb.listeTraiteur")}</Bouton>
          {erreurDl && <p role="alert" className="cv-petit">{t("tb.erreurTelechargement")}</p>}
        </section>
      )}
    </div>
  );
}
