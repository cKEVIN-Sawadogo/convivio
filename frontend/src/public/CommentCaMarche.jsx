// COMMENT ÇA MARCHE (maquette Comment-ca-marche ; ADR-007 phase 2).
//
// Écart assumé : la maquette envoie le visiteur vers l'éditeur, le tableau de
// bord, l'écran de scan et le mur de souvenirs, qui sont réservés aux
// organisateurs connectés. Un visiteur y tomberait sur la connexion. Les liens
// mènent donc à ce qu'il peut vraiment voir : commencer sa carte (gratuit),
// l'invitation de démonstration, la page mariage (jour J) et le fil.
import "./public.css";
import "./comment.css";
import { useT } from "../i18n";
import { useAuth } from "../auth/AuthContext";
import { Bouton, Icone, Lanterne, PagePublique, chemins } from "../ui";

export default function CommentCaMarche() {
  const { t } = useT();
  const { estConnecte } = useAuth();
  const ancres = ["composez", "invitez", "accueillez", "revivez"];
  return (
    <PagePublique ambiance="ivoire" actif="comment" connecte={estConnecte}>
      <header className="pub-ouverture">
        <div className="pub-ouverture__contenu">
          <p className="cv-surtitre">{t("ccm.surtitre")}</p>
          <h1 className="cv-titre pub-h1">{t("ccm.titre")} <em>{t("ccm.titreEm")}</em></h1>
          <p className="pub-chapeau">{t("ccm.chapeau")}</p>
          <nav aria-label={t("ccm.sommaire")}>
            <ol className="ccm-sommaire">
              {ancres.map((a, i) => <li key={a}><a href={`#${a}`}>{["I.", "II.", "III.", "IV."][i]} {t(`ccm.${i + 1}`)}</a></li>)}
            </ol>
          </nav>
        </div>
      </header>

      <section id="composez" aria-labelledby="t-i-cm" className="pub-section">
        <div className="pub-contenu ccm-deux">
          <div className="ccm-texte">
            <span className="ccm-numero" aria-hidden="true">I.</span>
            <h2 id="t-i-cm" className="cv-titre pub-h2">{t("ccm.1.titre")}</h2>
            <p className="cv-doux">{t("ccm.1.texte")}</p>
            <ul className="ccm-points">
              {["a", "b", "c"].map((k) => <li key={k}>{t(`ccm.1.${k}`)}</li>)}
            </ul>
            <a href={chemins.creer()} className="ccm-lien">{t("ccm.1.lien")}</a>
          </div>
          <div role="img" aria-label={t("ccm.1.image")} className="ccm-editeur">
            <span className="ccm-editeur__reglages">
              <span className="ccm-barre" /><span className="ccm-champ">Awa &amp; Kofi</span>
              <span className="ccm-barre ccm-barre--courte" />
              <span className="ccm-pastilles"><span /><span /><span /></span>
              <span className="ccm-barre" /><span className="ccm-champ ccm-champ--vide" />
            </span>
            <span className="ccm-editeur__carte">
              <Lanterne couleur="or" x="calc(50% - 6px)" y="28px" largeur={12} halo={20} />
              <span className="ccm-editeur__noms">Awa <em>&amp;</em> Kofi</span>
              <span className="ccm-editeur__date">12 juin 2027</span>
            </span>
          </div>
        </div>
      </section>

      <section id="invitez" aria-labelledby="t-ii-cm" className="pub-section pub-section--blanc">
        <div className="pub-contenu ccm-deux ccm-deux--inverse">
          <div role="img" aria-label={t("ccm.2.image")} className="ccm-envois">
            {[["182", "whatsapp"], ["41", "courriel"], ["9", "sms"], ["16", "papier"]].map(([n, c]) => (
              <span key={c} className="ccm-envoi"><span className="ccm-envoi__n">{n}</span><span className="cv-doux cv-petit">{t(`ccm.2.${c}`)}</span></span>
            ))}
            <span className="ccm-envoi-reponse">{t("ccm.2.reponse")} <span>{t("ccm.2.reponseDetail")}</span></span>
          </div>
          <div className="ccm-texte">
            <span className="ccm-numero" aria-hidden="true">II.</span>
            <h2 id="t-ii-cm" className="cv-titre pub-h2">{t("ccm.2.titre")}</h2>
            <p className="cv-doux">{t("ccm.2.texte")}</p>
            <a href="/demo" className="ccm-lien">{t("ccm.2.lien")}</a>
          </div>
        </div>
      </section>

      <section id="accueillez" aria-labelledby="t-iii-cm" className="pub-section">
        <div className="pub-contenu ccm-deux">
          <div className="ccm-texte">
            <span className="ccm-numero" aria-hidden="true">III.</span>
            <h2 id="t-iii-cm" className="cv-titre pub-h2">{t("ccm.3.titre")}</h2>
            <p className="cv-doux">{t("ccm.3.texte")}</p>
            <a href={chemins.univers("mariage")} className="ccm-lien">{t("ccm.3.lien")}</a>
          </div>
          <div className="ccm-scan-cadre">
            <div role="img" aria-label={t("ccm.3.image")} className="ccm-scan">
              <span className="ccm-scan__ok"><Icone nom="valider" taille={30} epaisseur={2.2} /></span>
              <span className="ccm-scan__bienvenue">{t("ccm.3.bienvenue")}</span>
              <span className="ccm-scan__nom">Mariam Koné</span>
              <span className="cv-petit">{t("acc.jourj.table")}</span>
            </div>
          </div>
        </div>
      </section>

      <section id="revivez" aria-labelledby="t-iv-cm" className="pub-section ccm-sombre" data-ambiance="nuit">
        <div className="pub-contenu ccm-deux ccm-deux--inverse">
          <div role="img" aria-label={t("ccm.4.image")} className="ccm-mur">
            <span className="ccm-mur__1" /><span className="ccm-mur__2" /><span className="ccm-mur__3" />
            <span className="ccm-mur__4" /><span className="ccm-mur__5" /><span className="ccm-mur__plus">+ 1 240</span>
          </div>
          <div className="ccm-texte">
            <span className="ccm-numero" aria-hidden="true">IV.</span>
            <h2 id="t-iv-cm" className="cv-titre pub-h2">{t("ccm.4.titre")} <em>{t("ccm.4.titreEm")}</em></h2>
            <p className="cv-doux">{t("ccm.4.texte")}</p>
            <a href={chemins.leFil()} className="ccm-lien">{t("ccm.4.lien")}</a>
          </div>
        </div>
      </section>

      <section aria-labelledby="t-invites-cm" className="pub-section">
        <div className="pub-contenu pub-centre">
          <h2 id="t-invites-cm" className="cv-titre pub-h2">{t("ccm.inv.titre")} <em>{t("ccm.inv.titreEm")}</em></h2>
          <div className="ccm-trois">
            {[1, 2, 3].map((n) => (
              <div key={n} className="ccm-encart"><span className="pub-h3">{t(`ccm.inv.${n}`)}</span><span className="cv-doux cv-petit">{t(`ccm.inv.${n}t`)}</span></div>
            ))}
          </div>
          <div className="ccm-boutons">
            <Bouton vers={chemins.creer()} variante="prune">{t("ccm.creer")}</Bouton>
            <Bouton vers="/demo" variante="contour">{t("ccm.2.lien")}</Bouton>
          </div>
        </div>
      </section>
    </PagePublique>
  );
}
