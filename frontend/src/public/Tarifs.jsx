// TARIFS (maquette Tarifs ; ADR-007 phase 2).
//
// Trois formules à égalité : même carte, même bouton, aucune mise en avant
// (règle de Christian et REFONTE.md §6). Prix et nombres d'invités viennent
// de la grille du serveur ou de valeurs/valeurs.json (public/formules.js) ;
// ce qui n'est pas décidé reste entre crochets, comme dans la maquette.
// Signature ne peut pas être achetée tant que son prix n'existe pas :
// le bouton mène à la création, qui ne propose que les formules achetables.
import "./public.css";
import { useT } from "../i18n";
import { useAuth } from "../auth/AuthContext";
import { Bouton, Icone, PagePublique, chemins } from "../ui";
import { FORMULES, useFormules } from "./formules";
import { ouEmplacement } from "../valeurs";

const POINTS = { essentiel: 3, signature: 4, prestige: 4 };

export default function Tarifs() {
  const { t, langue } = useT();
  const { estConnecte } = useAuth();
  const { prix, quotas } = useFormules(langue);
  const nombre = (f) => (quotas[f] == null ? "[NOMBRE]" : quotas[f].toLocaleString(langue));
  const aDecider = (chemin) => ouEmplacement(chemin, "À DÉCIDER");
  const inclus = t("tar.inclus");
  const non = t("tar.non");
  const prixAlbum = ouEmplacement("album_imprime.prix", "PRIX");
  // Une ligne : libellé, puis la valeur des trois formules.
  const lignes = [
    ["invites", t("tar.jusqua", { n: nombre("essentiel") }), t("tar.jusqua", { n: nombre("signature") }), t("tar.sansLimite")],
    ["moments", t("tar.illimites"), t("tar.illimites"), t("tar.illimitesJours")],
    ["langues", "1", "2", t("tar.toutes")],
    ["envoi", inclus, inclus, inclus],
    ["reponses", inclus, inclus, inclus],
    ["scan", non, inclus, inclus],
    ["plan", non, inclus, inclus],
    ["mur", non, inclus, inclus],
    ["fil", inclus, inclus, inclus],
    ["direct", ...FORMULES.map((f) => aDecider(`prix.formules.${f}.direct`))],
    ["espace", ...FORMULES.map(() => ouEmplacement("prix.quota_espace", "QUOTA"))],
    ["salle", ...FORMULES.map((f) => aDecider(`prix.formules.${f}.mur_de_salle`))],
    ["album", prixAlbum, prixAlbum, prixAlbum],
    ["cartes", t("tar.laCarte", { prix: "[PRIX]" }), t("tar.laCarte", { prix: "[PRIX]" }), inclus],
    ["accompagnement", non, non, inclus],
  ];
  return (
    <PagePublique ambiance="ivoire" actif="tarifs" connecte={estConnecte}>
      <header className="pub-ouverture">
        <div className="pub-ouverture__contenu">
          <h1 className="cv-titre pub-h1">{t("tar.titre")} <em>{t("tar.titreEm")}</em></h1>
          <p className="pub-chapeau">{t("tar.chapeau")}</p>
        </div>
      </header>

      <section aria-label={t("tar.formules")} className="pub-section" style={{ paddingTop: 16 }}>
        <div className="pub-contenu">
          <div className="pub-offres">
            {FORMULES.map((f) => (
              <article key={f} className="pub-offre">
                <h2 className="pub-offre__nom">{t(`formule.${f}`)}</h2>
                <p className="cv-doux cv-petit">{t(`tar.${f}.pour`, { n: nombre(f) })}</p>
                <p className="pub-offre__prix">{prix[f]}</p>
                <ul className="pub-coches">
                  {Array.from({ length: POINTS[f] }, (_, i) => (
                    <li key={i}><Icone nom="valider" taille={16} />{t(`tar.${f}.${i + 1}`)}</li>
                  ))}
                </ul>
                <Bouton vers={`${chemins.creer()}?formule=${f}`} variante="contour">{t("tar.commencer", { formule: t(`formule.${f}`) })}</Bouton>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="t-comparer" className="pub-section pub-section--blanc">
        <div className="pub-contenu">
          <h2 id="t-comparer" className="cv-titre pub-h2">{t("tar.comparer")}</h2>
          <div className="pub-tableau-cadre" tabIndex={0} aria-labelledby="t-comparer">
            <table className="pub-tableau">
              <thead>
                <tr>
                  <th scope="col"><span className="cv-invisible">{t("tar.fonction")}</span></th>
                  {FORMULES.map((f) => <th key={f} scope="col">{t(`formule.${f}`)}</th>)}
                </tr>
              </thead>
              <tbody>
                {lignes.map(([cle, ...valeurs]) => (
                  <tr key={cle}>
                    <th scope="row">{t(`tar.l.${cle}`)}</th>
                    {valeurs.map((v, i) => <td key={i} className={v === non ? "pub-non" : undefined}>{v}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pub-bandeau-sombre">
            <span>{t("tar.pro")} <span className="cv-doux">{t("tar.proDevis")}</span></span>
            <Bouton vers={chemins.univers("gala")} variante="contour" className="pub-bouton-gala">{t("tar.proLien")}</Bouton>
          </div>
        </div>
      </section>

      <section aria-labelledby="t-q-ta" className="pub-section">
        <div className="pub-contenu pub-contenu--etroit">
          <h2 id="t-q-ta" className="cv-titre pub-h2" style={{ textAlign: "center" }}>{t("tar.q.titre")}</h2>
          <div className="pub-faq">
            {[1, 2, 3, 4].map((n) => (
              <details key={n} open={n === 1}>
                <summary>{t(`tar.q.${n}`)}</summary>
                <div>{t(`tar.q.${n}r`)}</div>
              </details>
            ))}
          </div>
        </div>
      </section>
    </PagePublique>
  );
}
