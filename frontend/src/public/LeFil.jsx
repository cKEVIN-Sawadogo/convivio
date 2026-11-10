// LA VITRINE DU FIL (maquette Le-fil ; ADR-007 phase 2).
// Le fil lui-même est la phase 7. « Voir un fil en exemple » mène à
// l'invitation de démonstration en attendant le fil de démonstration
// (lien à rebrancher, noté au journal de l'ADR-007).
import "./public.css";
import "./lefil.css";
import { useT } from "../i18n";
import { useAuth } from "../auth/AuthContext";
import { Avatar, Bouton, Icone, PagePublique, chemins } from "../ui";

const MOMENTS = [["avant", "I."], ["pendant", "II."], ["apres", "III."]];
const VILLES = [["Montréal", "21 h 10", 98], ["Paris", "3 h 10", 23], ["Ouagadougou", "1 h 10", 14], ["Accra", "1 h 10", 9], ["Lagos", "2 h 10", 6]];
const GARANTIES = [["cadenas", 1], ["bouclier", 2], ["moi", 3], ["discussion", 4]];

export default function LeFil() {
  const { t } = useT();
  const { estConnecte } = useAuth();
  return (
    <PagePublique ambiance="nuit" actif="fil" connecte={estConnecte}>
      <header className="lf-ouverture">
        <div className="lf-deux">
          <div className="lf-colonne">
            <span className="cv-surtitre">{t("lf.surtitre")}</span>
            <h1 className="cv-titre pub-h1">{t("lf.titre")} <em>{t("lf.titreEm")}</em></h1>
            <p className="pub-chapeau">{t("lf.chapeau")}</p>
            <div className="lf-boutons">
              <Bouton vers={chemins.creer()}>{t("lf.creer")}</Bouton>
              <Bouton vers="/demo" variante="contour">{t("lf.exemple")}</Bouton>
            </div>
          </div>
          <div role="img" aria-label={t("lf.image")} className="lf-collage">
            <div className="lf-photos"><span /><span /><span /><span /><span /><span /></div>
            {[["Kwame Mensah", "Kwame, Accra", 1], ["Fatou Diallo", "Fatou, Paris", 2], ["Aïcha Ouédraogo", "Aïcha, Ouagadougou", 3]].map(([nom, qui, n]) => (
              <div key={n} className={`lf-bulle lf-bulle--${n}`}>
                <Avatar nom={nom} taille={28} />
                <span><strong>{qui}</strong> {t(`lf.msg.${n}`)}</span>
              </div>
            ))}
          </div>
        </div>
      </header>

      <section aria-labelledby="t-moments" className="lf-section">
        <div className="pub-contenu pub-contenu--large">
          <h2 id="t-moments" className="cv-titre pub-h2">{t("lf.moments.titre")} <em>{t("lf.moments.titreEm")}</em></h2>
          <div className="lf-trois">
            {MOMENTS.map(([m, num]) => (
              <article key={m} className={`lf-moment lf-moment--${m}`}>
                <span className="lf-moment__image" aria-hidden="true" />
                <div className="lf-moment__corps">
                  <span className="lf-moment__num" aria-hidden="true">{num}</span>
                  <h3 className="pub-h3">{t(`lf.${m}`)}</h3>
                  <ul className="pub-coches">
                    {[1, 2, 3, 4].map((i) => <li key={i}><Icone nom="valider" taille={16} />{t(`lf.${m}.${i}`)}</li>)}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="t-loin" className="lf-section lf-section--violet">
        <div className="lf-deux">
          <div className="lf-colonne">
            <span className="cv-surtitre">{t("lf.loin.surtitre")}</span>
            <h2 id="t-loin" className="cv-titre pub-h2">{t("lf.loin.titre")} <em>{t("lf.loin.titreEm")}</em></h2>
            <p className="pub-chapeau">{t("lf.loin.texte")}</p>
          </div>
          <div className="lf-direct">
            <span className="lf-direct__tete"><span className="lf-direct__badge">{t("lf.direct")}</span>{t("lf.direct.titre")}</span>
            <ul>
              {VILLES.map(([ville, heure, n]) => (
                <li key={ville}><span>{ville}</span><span className="cv-doux">{t("lf.direct.ligne", { heure, n })}</span></li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="t-main" className="lf-section">
        <div className="pub-contenu pub-contenu--large">
          <h2 id="t-main" className="cv-titre pub-h2">{t("lf.main.titre")} <em>{t("lf.main.titreEm")}</em></h2>
          <div className="lf-quatre">
            {GARANTIES.map(([icone, n]) => (
              <div key={n} className="lf-garantie">
                <Icone nom={icone} taille={20} />
                <span className="pub-h3 lf-garantie__titre">{t(`lf.main.${n}`)}</span>
                <span className="cv-doux cv-petit">{t(`lf.main.${n}t`)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="t-cta-fil" className="lf-section lf-fin">
        <div className="pub-contenu pub-contenu--etroit pub-centre">
          <h2 id="t-cta-fil" className="cv-titre pub-h1">{t("lf.inclus.titre")} <em>{t("lf.inclus.titreEm")}</em></h2>
          <p className="pub-chapeau">{t("lf.inclus.texte")}</p>
          <div className="lf-boutons">
            <Bouton vers={chemins.creer()}>{t("lf.creer")}</Bouton>
            <Bouton vers={chemins.tarifs()} variante="contour">{t("lf.comparer")}</Bouton>
          </div>
        </div>
      </section>
    </PagePublique>
  );
}
