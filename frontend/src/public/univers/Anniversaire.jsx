// UNIVERS ANNIVERSAIRE (maquette Univers-anniversaire ; ADR-007 phase 2).
// Sa structure : deux cartes posées l'une sur l'autre à droite de l'ouverture,
// une rangée de modèles sur fond sable, quatre fonctions propres à
// l'anniversaire, des artisans en cartes, la fin sur fond prune. Le corail.
import "./anniversaire.css";
import { useT } from "../../i18n";
import { Bouton, Lanterne, PagePublique, chemins } from "../../ui";
import { GalerieUnivers, NavUnivers } from "./commun";

const vers = `${chemins.creer()}?fete=anniversaire`;

export default function Anniversaire() {
  const { t } = useT();
  const artisans = [["un.m.dj", "DJ Kora Nights", "Toronto · Ottawa"], ["un.m.traiteur", "La Table de Mama Aïssa", "Paris · Île-de-France"],
    ["un.m.decor", "Atelier Bougainvillée", "Montréal · Laval"], ["un.m.salle", "Le Grenier des Saules", t("ua.art.grenier")]];
  return (
    <PagePublique ambiance="ivoire" entete={<NavUnivers actif="anniversaire" flamme="anniversaire" />} className="ua">
      <section className="un-section ua-ouverture" aria-labelledby="t-ua">
        <div className="un-contenu un-deux">
          <div className="un-colonne">
            <p className="cv-surtitre ua-surtitre">{t("ua.surtitre")}</p>
            <h1 id="t-ua" className="cv-titre ua-h1">{t("ua.titre")} <em>{t("ua.titreEm")}</em></h1>
            <p className="pub-chapeau">{t("ua.chapeau")}</p>
            <div className="ua-boutons">
              <Bouton vers={vers} className="ua-bouton">{t("ua.creer")}</Bouton>
              <Bouton vers={chemins.modeles()} variante="contour">{t("ua.voirModeles")}</Bouton>
            </div>
            <p className="cv-doux cv-petit">{t("ua.surprise")}</p>
          </div>
          <div className="ua-cartes">
            <div role="img" aria-label={t("ua.c1.image")} className="ua-carte ua-carte--sombre">
              <span className="ua-petit">{t("ua.c1.venez")}</span><span className="ua-chiffre">50</span>
              <span className="ua-script">{t("ua.c1.ans")}</span><span className="ua-petit ua-petit--clair">{t("ua.c1.date")}</span>
            </div>
            <div role="img" aria-label={t("ua.c2.image")} className="ua-carte ua-carte--claire">
              <span className="ua-petit">{t("ua.c2.chut")}</span><span className="ua-nom">Amina</span>
              <span className="ua-script ua-script--corail">{t("ua.c2.ans")}</span><span className="ua-petit ua-petit--encre">{t("ua.c2.date")}</span>
            </div>
          </div>
        </div>
      </section>

      <section id="modeles" className="un-section ua-modeles" aria-labelledby="t-modeles-ua">
        <div className="un-contenu">
          <div className="un-colonne">
            <p className="cv-surtitre ua-surtitre">{t("ua.mod.surtitre")}</p>
            <h2 id="t-modeles-ua" className="cv-titre un-h2">{t("ua.mod.titre")} <em>{t("ua.mod.titreEm")}</em></h2>
            <a href={chemins.modeles()} className="un-lien-seul">{t("um.mod.tous")}</a>
          </div>
          <GalerieUnivers type="anniversaire" noms={[["40"], ["Léo, 7 ans"], ["Soirée des 60 ans"], ["Mama Rose · 80"], ["Nos 25 ans"], ["Inès, 18"]]} />
        </div>
      </section>

      <section className="un-section" aria-labelledby="t-inclus">
        <div className="un-contenu">
          <h2 id="t-inclus" className="cv-titre un-h2 ua-h2-etroit">{t("ua.inclus.titre")} <em>{t("ua.inclus.titreEm")}</em></h2>
          <div className="ua-quatre">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="ua-fonction"><span className="pub-h3">{t(`ua.inclus.${n}`)}</span><span className="cv-doux cv-petit">{t(`ua.inclus.${n}t`)}</span></div>
            ))}
          </div>
        </div>
      </section>

      <section className="un-section pub-section--blanc" aria-labelledby="t-artisans-ua">
        <div className="un-contenu">
          <div className="un-tete-ligne">
            <h2 id="t-artisans-ua" className="cv-titre un-h2">{t("ua.art.titre")} <em>{t("ua.art.titreEm")}</em></h2>
            <a href={chemins.artisans()} className="un-lien-seul">{t("un.tousArtisans")}</a>
          </div>
          <div className="ua-artisans">
            {artisans.map(([m, nom, ou]) => (
              <a key={nom} href={chemins.artisans()} className="ua-artisan">
                <span className="ua-petit">{t(m)}</span><span className="ua-artisan__nom">{nom}</span><span className="cv-doux cv-petit">{ou}</span>
              </a>
            ))}
          </div>
          <p className="cv-doux cv-petit">{t("un.exemples")}</p>
        </div>
      </section>

      <section id="creer" className="un-section ua-fin" data-ambiance="nuit" aria-labelledby="t-cta-ua">
        <div className="un-contenu un-centre">
          <Lanterne couleur="anniversaire" x="calc(50% - 13px)" y="40px" largeur={26} halo={60} />
          <h2 id="t-cta-ua" className="cv-titre un-h2">{t("ua.fin")} <em>{t("ua.finEm")}</em></h2>
          <Bouton vers={vers} className="ua-bouton-corail">{t("ua.creer")}</Bouton>
        </div>
      </section>
    </PagePublique>
  );
}
