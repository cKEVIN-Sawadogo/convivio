// UNIVERS MARIAGE (maquette Univers-mariage ; ADR-007 phase 2).
// Sa structure : une ouverture composée comme un faire-part, la papeterie en
// trois pièces, une frise du programme, la salle vue d'en haut, la galerie,
// un carnet d'adresses. L'or foncé et l'ivoire.
import { useT } from "../../i18n";
import { Bouton, Lanterne, PagePublique, chemins } from "../../ui";
import { Carnet, GalerieUnivers, NavUnivers } from "./commun";

const vers = `${chemins.creer()}?fete=mariage`;

export default function Mariage() {
  const { t } = useT();
  const moments = [["13 h", 1], ["15 h", 2], ["18 h", 3], ["20 h", 4]];
  return (
    <PagePublique ambiance="ivoire" entete={<NavUnivers actif="mariage" />} className="um">
      <section className="um-ouverture" aria-labelledby="t-um">
        <div className="um-cadre">
          <span className="um-monogramme" aria-hidden="true">L<span>&amp;</span>M</span>
          <p className="cv-surtitre">{t("um.surtitre")}</p>
          <h1 id="t-um" className="cv-titre um-h1">{t("um.titre")} <em>{t("um.titreEm")}</em></h1>
          <p className="pub-chapeau">{t("um.chapeau")}</p>
          <div className="un-boutons">
            <Bouton vers={vers} className="um-bouton-or">{t("um.creer")}</Bouton>
            <Bouton href="#programme" variante="contour">{t("um.comment")}</Bouton>
          </div>
          <p className="um-note">{t("um.ceremonies")}</p>
        </div>
      </section>

      <section className="un-section" aria-labelledby="t-suite-um">
        <div className="un-contenu un-centre">
          <p className="cv-surtitre">{t("um.papeterie")}</p>
          <h2 id="t-suite-um" className="cv-titre un-h2">{t("um.suite")} <em>{t("um.suiteEm")}</em></h2>
          <div className="um-suite">
            <figure>
              <div role="img" aria-label={t("um.std.image")} className="um-std">
                <span className="um-petit">Save the date</span><span className="um-std__date">19 · 06 · 27</span><span className="um-std__noms">Léa &amp; Marc</span>
              </div>
              <figcaption><span className="un-legende">{t("um.std")}</span><span className="cv-doux cv-petit">{t("um.std.d")}</span></figcaption>
            </figure>
            <figure>
              <div role="img" aria-label={t("um.fp.image")} className="um-fp">
                <span className="um-petit">{t("um.fp.familles")}</span><span className="um-fp__nom">Léa</span><span className="um-fp__et">&amp;</span><span className="um-fp__nom">Marc</span>
                <span className="um-trait" /><span className="um-petit um-petit--encre">{t("um.fp.date")}</span>
              </div>
              <figcaption><span className="un-legende">{t("um.fp")}</span><span className="cv-doux cv-petit">{t("um.fp.d")}</span></figcaption>
            </figure>
            <figure>
              <div role="img" aria-label={t("um.menu.image")} className="um-menu">
                <span className="um-petit">{t("um.menu.diner")}</span>
                <span className="um-menu__plats">{t("um.menu.plats")}</span>
                <span className="um-petit um-petit--encre">Table 7 · Famille Koné</span>
              </div>
              <figcaption><span className="un-legende">{t("um.menu")}</span><span className="cv-doux cv-petit">{t("um.menu.d")}</span></figcaption>
            </figure>
          </div>
        </div>
      </section>

      <section id="programme" className="un-section um-programme" data-ambiance="nuit" aria-labelledby="t-prog-um">
        <div className="un-contenu un-deux">
          <div className="un-colonne">
            <p className="cv-surtitre">{t("um.prog.surtitre")}</p>
            <h2 id="t-prog-um" className="cv-titre un-h2">{t("um.prog.titre")} <em>{t("um.prog.titreEm")}</em></h2>
            <p className="cv-doux">{t("um.prog.texte")}</p>
          </div>
          <ol className="um-frise">
            {moments.map(([h, n]) => (
              <li key={n}>
                <span className="um-frise__point" aria-hidden="true" />
                <span className="um-frise__heure">{h}</span>
                <span className="um-frise__nom">{t(`um.prog.${n}`)}</span>
                <span className="cv-doux cv-petit">{t(`um.prog.${n}.ou`)}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="un-section" aria-labelledby="t-plan-um">
        <div className="un-contenu un-deux">
          <div role="img" aria-label={t("um.plan.image")} className="um-salle">
            <div className="um-salle__honneur">{t("um.plan.honneur")}</div>
            <div className="um-salle__tables">{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <span key={n} className={n === 7 ? "um-actif" : ""}>{n}</span>)}</div>
            <div className="um-salle__pied"><span><strong>Table 7</strong> · {t("um.plan.table7")}</span><span className="um-or">{t("um.plan.libres")}</span></div>
          </div>
          <div className="un-colonne">
            <p className="cv-surtitre">{t("um.plan.surtitre")}</p>
            <h2 id="t-plan-um" className="cv-titre un-h2">{t("um.plan.titre")} <em>{t("um.plan.titreEm")}</em></h2>
            <p className="cv-doux">{t("um.plan.texte")}</p>
            <ul className="um-losanges">{[1, 2, 3].map((n) => <li key={n}><span aria-hidden="true">◆</span>{t(`um.plan.${n}`)}</li>)}</ul>
          </div>
        </div>
      </section>

      <section id="modeles" className="un-section um-modeles" aria-labelledby="t-modeles-um">
        <div className="un-contenu">
          <div className="un-tete-ligne">
            <h2 id="t-modeles-um" className="cv-titre un-h2">{t("um.mod.titre")} <em>{t("um.mod.titreEm")}</em></h2>
            <a href={chemins.modeles()} className="un-lien-seul">{t("um.mod.tous")}</a>
          </div>
          <GalerieUnivers type="mariage" noms={[["Léa", "Marc"], ["Inès", "Sam"], ["Ama", "Kwame"], ["Claire", "Hugo"], ["Awa", "Kofi"], ["Nina", "Théo"]]} />
        </div>
      </section>

      <section className="un-section" aria-labelledby="t-artisans-um">
        <div className="un-contenu un-contenu--etroit">
          <div className="un-tete-ligne">
            <h2 id="t-artisans-um" className="cv-titre un-h2">{t("um.carnet")} <em>{t("um.carnetEm")}</em></h2>
            <a href={chemins.artisans()} className="un-lien-seul">{t("un.tousArtisans")}</a>
          </div>
          <Carnet lignes={[[t("un.m.photographe"), "Studio Lumière d'Ébène", "Montréal"], [t("un.m.salle"), "Domaine des Trois Chênes", "Québec"],
            [t("un.m.traiteur"), "La Table de Mama Aïssa", "Paris"], [t("un.m.fleuriste"), "Atelier Bougainvillée", "Laval"]]} />
        </div>
      </section>

      <section id="creer" className="un-section um-fin" data-ambiance="nuit" aria-labelledby="t-cta-um">
        <div className="un-contenu un-centre">
          <Lanterne couleur="or" x="calc(50% - 15px)" y="40px" largeur={30} halo={60} />
          <h2 id="t-cta-um" className="cv-titre un-h2 um-fin__titre">{t("um.fin")} <em>{t("um.finEm")}</em></h2>
          <Bouton vers={vers}>{t("um.creer")}</Bouton>
        </div>
      </section>
    </PagePublique>
  );
}
