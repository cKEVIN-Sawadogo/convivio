// UNIVERS BAPTÊME (maquette Univers-bapteme ; ADR-007 phase 2).
// Sa structure : une arche douce qui abrite l'invitation, un chemin
// pointillé entre la cérémonie et le repas, l'entourage de l'enfant, le
// téléphone de la famille au loin, des modèles arrondis, les questions des
// parents, des artisans en pastilles, un appel final clair (pas de nuit ici).
// Le bleu tendre.
import "./bapteme.css";
import { useT } from "../../i18n";
import { Avatar, Bouton, Lanterne, PagePublique, chemins } from "../../ui";
import { GalerieUnivers, NavUnivers } from "./commun";

const vers = `${chemins.creer()}?fete=bapteme`;

export default function Bapteme() {
  const { t } = useT();
  const entourage = [["Aïcha David", "Aïcha et David", "ub.ent.parents"], ["Mariam Sow", "Mariam Sow", "ub.ent.marraine"], ["Julien Bergeron", "Julien Bergeron", "ub.ent.parrain"]];
  const artisans = [["Les Douceurs de Fatou", "ub.art.1"], ["Studio Lumière d'Ébène", "ub.art.2"], ["Le Jardin d'Adèle", "ub.art.3"], ["La Table de Mama Aïssa", "ub.art.4"]];
  return (
    <PagePublique ambiance="ivoire" entete={<NavUnivers actif="bapteme" trait="bapteme" flamme="bapteme" />} className="ub">
      <section className="un-section ub-ouverture" aria-labelledby="t-ub">
        <div className="un-contenu un-deux">
          <div className="un-colonne">
            <span className="ub-etiquette">{t("ub.surtitre")}</span>
            <h1 id="t-ub" className="cv-titre ub-h1">{t("ub.titre")} <em>{t("ub.titreEm")}</em></h1>
            <p className="pub-chapeau">{t("ub.chapeau")}</p>
            <div className="ub-boutons">
              <Bouton vers={vers} className="ub-bouton">{t("ub.creer")}</Bouton>
              <Bouton href="#questions" variante="contour">{t("ub.questions")}</Bouton>
            </div>
          </div>
          <div className="ub-arche-zone">
            <span className="ub-bulle ub-bulle--rose" aria-hidden="true" />
            <span className="ub-bulle ub-bulle--jaune" aria-hidden="true" />
            <div className="ub-arche">
              <div role="img" aria-label={t("ub.inv.image")} className="ub-invitation">
                <span className="ub-petit">{t("ub.inv.joie")}</span><span className="ub-prenom">Lina</span>
                <span className="ub-baptisee">{t("ub.inv.baptisee")}</span><span className="ub-trait" />
                <span className="ub-petit ub-petit--encre">{t("ub.inv.date")}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="un-section ub-blanc" aria-labelledby="t-lieux-ub">
        <div className="un-contenu un-centre">
          <h2 id="t-lieux-ub" className="cv-titre un-h2">{t("ub.lieux.titre")} <em>{t("ub.lieux.titreEm")}</em></h2>
          <p className="pub-chapeau">{t("ub.lieux.texte")}</p>
          <div className="ub-chemin">
            <div className="ub-lieu ub-lieu--bleu"><span className="ub-petit">{t("ub.lieux.1")}</span><span className="ub-lieu__nom">Église Saint-Jean</span><span className="cv-doux cv-petit">12, rue des Érables, Gatineau</span></div>
            <svg className="ub-pointilles" viewBox="0 0 200 40" aria-hidden="true"><path d="M8 30 C 70 0, 130 0, 192 26" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 5" /><circle cx="8" cy="30" r="4" className="ub-p1" /><circle cx="192" cy="26" r="4" className="ub-p2" /></svg>
            <div className="ub-lieu ub-lieu--rose"><span className="ub-petit ub-petit--rose">{t("ub.lieux.2")}</span><span className="ub-lieu__nom">Le Jardin d'Adèle</span><span className="cv-doux cv-petit">{t("ub.lieux.2.ou")}</span></div>
          </div>
        </div>
      </section>

      <section className="un-section ub-blanc" aria-labelledby="t-entourage-ub" style={{ paddingTop: 0 }}>
        <div className="un-contenu ub-entourage">
          <div className="un-colonne">
            <h2 id="t-entourage-ub" className="cv-titre un-h2">{t("ub.ent.titre")} <em>{t("ub.ent.titreEm")}</em></h2>
            <p className="cv-doux">{t("ub.ent.texte")}</p>
          </div>
          <ul className="ub-personnes">
            {entourage.map(([cle, nom, role]) => (
              <li key={cle}><Avatar nom={cle} taille={34} /><span className="ub-personne"><span>{nom}</span><span className="cv-doux cv-petit">{t(role)}</span></span></li>
            ))}
          </ul>
        </div>
      </section>

      <section className="un-section" aria-labelledby="t-loin-ub">
        <div className="un-contenu un-deux">
          <div className="ub-tel-zone">
            <div role="img" aria-label={t("ub.loin.image")} className="ub-tel">
              <div className="ub-tel__video"><span className="ub-direct">{t("ub.loin.direct")}</span></div>
              <div className="ub-tel__fil">
                <span className="cv-doux cv-petit">{t("ub.loin.connectes")}</span>
                <span className="ub-msg ub-msg--bleu"><strong>Mamie Awa</strong> · Dakar<br />{t("ub.loin.msg1")}</span>
                <span className="ub-msg ub-msg--rose"><strong>Tonton Issa</strong> · Paris<br />{t("ub.loin.msg2")}</span>
              </div>
            </div>
          </div>
          <div className="un-colonne">
            <h2 id="t-loin-ub" className="cv-titre un-h2">{t("ub.loin.titre")} <em>{t("ub.loin.titreEm")}</em></h2>
            <p className="cv-doux">{t("ub.loin.texte")}</p>
          </div>
        </div>
      </section>

      <section id="modeles" className="un-section ub-voile" aria-labelledby="t-modeles-ub">
        <div className="un-contenu">
          <div className="un-tete-ligne">
            <h2 id="t-modeles-ub" className="cv-titre un-h2">{t("ub.mod.titre")} <em>{t("ub.mod.titreEm")}</em></h2>
            <a href={chemins.modeles()} className="un-lien-seul">{t("um.mod.tous")}</a>
          </div>
          <GalerieUnivers type="bapteme" nb={4} noms={[["Maëlle"], ["Gabriel"], ["Adam"], ["Sara"]]} />
        </div>
      </section>

      <section id="questions" className="un-section" aria-labelledby="t-questions-ub">
        <div className="un-contenu un-contenu--etroit">
          <h2 id="t-questions-ub" className="cv-titre un-h2" style={{ textAlign: "center" }}>{t("ub.q.titre")} <em>{t("ub.q.titreEm")}</em></h2>
          <div className="ub-faq">
            {[1, 2, 3, 4].map((n) => (
              <details key={n} open={n === 1}><summary>{t(`ub.q.${n}`)}</summary><div>{t(`ub.q.${n}r`)}</div></details>
            ))}
          </div>
        </div>
      </section>

      <section className="un-section" aria-labelledby="t-artisans-ub" style={{ paddingTop: 0 }}>
        <div className="un-contenu un-centre">
          <h2 id="t-artisans-ub" className="cv-titre un-h2">{t("ub.art.titre")} <em>{t("ub.art.titreEm")}</em></h2>
          <div className="ub-pastilles">
            {artisans.map(([nom, d]) => <a key={nom} href={chemins.artisans()}><strong>{nom}</strong> · {t(d)}</a>)}
          </div>
          <p className="cv-doux cv-petit">{t("un.exemples")} <a href={chemins.artisans()}>{t("un.tousArtisans")}</a></p>
        </div>
      </section>

      <section id="creer" className="un-section" aria-labelledby="t-cta-ub">
        <div className="ub-fin">
          <Lanterne couleur="bapteme" x="calc(50% - 11px)" y="40px" largeur={22} halo={44} />
          <h2 id="t-cta-ub" className="cv-titre un-h2">{t("ub.fin")} <em>{t("ub.finEm")}</em></h2>
          <Bouton vers={vers} className="ub-bouton">{t("ub.creer")}</Bouton>
        </div>
      </section>
    </PagePublique>
  );
}
