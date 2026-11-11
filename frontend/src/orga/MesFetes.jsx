// MES FÊTES (maquette Mes-fetes ; ADR-007 phase 3). Les données viennent de
// /api/mes-fetes (backend/mes_fetes.py) : en préparation (la prochaine en
// grand, les brouillons en pointillés), « vous aidez à organiser » (phase 5),
// les fêtes passées vers leurs souvenirs.
import "./orga.css";
import { useEffect, useState } from "react";
import { useT } from "../i18n";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";
import { Bouton, EspaceCompte, Photo, chemins } from "../ui";
import { Chargement, Erreur500 } from "../etats/Etats";
import { dateLongue } from "./dates";

/** « Mariage », « Fiançailles »… : le genre s'il y en a un, sinon l'univers. */
export function nomFete(t, f) {
  const cle = f.genre ? `af.${f.genre}` : `univ.${f.type}`;
  const nom = t(cle);
  return nom === cle ? "" : nom;
}

function Prochaine({ f }) {
  const { t, langue } = useT();
  const total = f.total || 0;
  const pct = (n) => (total ? `${(100 * n) / total}%` : "0");
  const [a, b] = f.titre.split(" & ");
  return (
    <article className="mf-prochaine" data-ambiance="nuit">
      <div className="mf-prochaine__gauche">
        <span className="cv-surtitre">{[nomFete(t, f), dateLongue(f.date, langue)].filter(Boolean).join(" · ")}</span>
        <h3 className="mf-prochaine__titre">{a}{b && <> <em>&amp;</em> {b}</>}</h3>
        <span className="cv-doux">
          {f.jours_restants != null && t(f.jours_restants === 0 ? "mf.aujourdhui" : "mf.plusQue", { n: f.jours_restants })}
          {(f.lieu || f.ville) && ` · ${[f.lieu, f.ville].filter(Boolean).join(", ")}`}
        </span>
      </div>
      <div className="mf-prochaine__droite">
        <div className="mf-ligne"><span>{t("mf.positives", { n: f.acceptees, total })}</span><span className="mf-or">{t("mf.attente", { n: f.attente })}</span></div>
        <div role="img" aria-label={t("mf.repartition", { oui: f.acceptees, att: f.attente, non: f.declinees })} className="mf-barre">
          <span style={{ width: pct(f.acceptees) }} className="mf-barre__oui" /><span style={{ width: pct(f.attente) }} className="mf-barre__att" /><span style={{ width: pct(f.declinees) }} className="mf-barre__non" />
        </div>
        <div className="mf-pastilles">
          {f.a_placer > 0 && <span>{t("mf.aPlacer", { n: f.a_placer })}</span>}
        </div>
        <Bouton vers={chemins.fete(f.id)}>{t("mf.ouvrir")}</Bouton>
      </div>
    </article>
  );
}

function Brouillon({ f }) {
  const { t } = useT();
  const etapes = ["fete", "carte", "invites", "envoi"];
  const n = Math.max(1, etapes.indexOf(f.etape) + 1);
  return (
    <a href={chemins.creation(f.id, f.etape || "fete")} className="mf-brouillon">
      <span className="mf-brouillon__texte">
        <span className="mf-petit">{[t("mf.brouillon"), nomFete(t, f)].filter(Boolean).join(" · ")}</span>
        <span className="mf-brouillon__titre">{f.titre || t("mf.sansTitre")}</span>
        <span className="cv-doux cv-petit">{t("mf.etape", { n })}</span>
      </span>
      <span className="mf-reprendre">{t("mf.reprendre")}</span>
    </a>
  );
}

export default function MesFetes() {
  const { t, langue } = useT();
  const { compte } = useAuth();
  const [d, setD] = useState(null);
  const [erreur, setErreur] = useState(false);
  useEffect(() => { api.mesFetes().then(setD).catch(() => setErreur(true)); }, []);
  if (erreur) return <Erreur500 onReessayer={() => window.location.reload()} />;
  const prenom = compte?.prenom || (compte?.nom || "").split(" ")[0] || "";
  const enCours = d?.preparation.filter((f) => f.statut === "en_cours") || [];
  const brouillons = d?.preparation.filter((f) => f.statut === "brouillon") || [];
  const vide = d && !d.preparation.length && !d.passees.length && !d.aide.length;
  return (
    <EspaceCompte>
      <div className="mf-tete">
        <h1 className="cv-titre cv-titre--1 mf-h1">{prenom ? t("mf.bonjour", { prenom }) : t("mf.bonjourSans")} <em>{t("mf.voici")}</em></h1>
        <Bouton vers={chemins.creer()} variante="prune">{t("mf.nouvelle")}</Bouton>
      </div>
      {!d && <Chargement quoi={t("nav.mesFetes")} blocs={2} />}
      {vide && (
        <section className="mf-vide" aria-labelledby="t-vide-mf">
          <h2 id="t-vide-mf" className="cv-titre cv-titre--2">{t("mf.vide")}</h2>
          <p className="cv-doux">{t("mf.videTexte")}</p>
          <Bouton vers={chemins.creer()}>{t("mf.premiere")}</Bouton>
        </section>
      )}
      {d && (enCours.length > 0 || brouillons.length > 0) && (
        <section aria-labelledby="t-cours" className="mf-section">
          <h2 id="t-cours" className="cv-surtitre">{t("mf.preparation")}</h2>
          {enCours.map((f) => <Prochaine key={f.id} f={f} />)}
          {brouillons.map((f) => <Brouillon key={f.id} f={f} />)}
        </section>
      )}
      {d && d.aide.length > 0 && (
        <section aria-labelledby="t-aide-orga" className="mf-section">
          <h2 id="t-aide-orga" className="cv-surtitre">{t("mf.aide")}</h2>
          {d.aide.map((f) => (
            <a key={f.id} href={chemins.fete(f.id)} className="mf-aide">
              <span><span className="mf-brouillon__titre">{f.titre}</span><span className="cv-doux cv-petit">{dateLongue(f.date, langue)} · {t(`mf.role.${f.role}`)}</span></span>
            </a>
          ))}
        </section>
      )}
      {d && d.passees.length > 0 && (
        <section aria-labelledby="t-passees" className="mf-section">
          <h2 id="t-passees" className="cv-surtitre">{t("mf.passees")}</h2>
          <div className="mf-passees">
            {d.passees.map((f) => (
              <a key={f.id} href={chemins.fete(f.id, "souvenirs")} className="mf-passee">
                <Photo hauteur={120} className="mf-passee__photo" />
                <span className="mf-passee__texte"><span className="mf-brouillon__titre">{f.titre}</span><span className="cv-doux cv-petit">{dateLongue(f.date, langue)} · {t("mf.souvenirs", { n: f.souvenirs })}</span></span>
              </a>
            ))}
          </div>
        </section>
      )}
    </EspaceCompte>
  );
}
