// UNIVERS GALA & ENTREPRISE — Convivio Pro (maquette Univers-gala ; ADR-007).
// Sa structure : le texte et l'outil côte à côte, une bande de cas d'usage,
// six fonctions en grille, le déroulé en quatre étapes, la liste comme dans
// l'outil, des modèles sobres, une vraie demande de démo. La nuit violette,
// des titres sans empattement, la lavande.
//
// La demande de démo passe par /api/contact (motif « demo ») : rien n'est
// enregistré, le message part à l'équipe (backend/contact.py).
import "./gala.css";
import { useState } from "react";
import { useT } from "../../i18n";
import { envoyerContact } from "../../api/client";
import { Bouton, Champ, Icone, PagePublique, chemins } from "../../ui";
import { valeur } from "../../valeurs";
import { GalerieUnivers, NavUnivers } from "./commun";

function Demo() {
  const { t } = useT();
  const [f, setF] = useState({ nom: "", email: "", org: "", taille: "100-300", date: "", site: "" });
  const [erreurs, setErreurs] = useState({});
  const [etat, setEtat] = useState("");
  const maj = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const envoyer = async (e) => {
    e.preventDefault();
    const er = {};
    if (f.nom.trim().length < 2) er.nom = t("aide.contact.erreurNom");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) er.email = t("cx.err.courriel");
    if (f.org.trim().length < 2) er.org = t("ug.demo.erreurOrg");
    setErreurs(er);
    if (Object.keys(er).length) return;
    setEtat("envoi");
    try {
      await envoyerContact({
        nom: f.nom.trim(), email: f.email.trim(), motif: "demo", sujet: `Démo Convivio Pro · ${f.org.trim()}`, site: f.site,
        message: `Organisation : ${f.org.trim()}\nInvités attendus : ${t(`ug.demo.t.${f.taille}`)}\nDate prévue : ${f.date.trim() || "—"}`,
      });
      setEtat("envoye");
    } catch (err) {
      setErreurs({ email: err.message || t("cx.err.reseau") });
      setEtat("");
    }
  };
  if (etat === "envoye") return <p role="status" className="ug-formulaire cv-bandeau cv-bandeau--succes">{t("ug.demo.envoye")}</p>;
  return (
    <form className="ug-formulaire" onSubmit={envoyer} noValidate>
      <Champ label={t("ug.demo.nom")} value={f.nom} onChange={maj("nom")} erreur={erreurs.nom} autoComplete="name" />
      <Champ label={t("ug.demo.email")} type="email" value={f.email} onChange={maj("email")} erreur={erreurs.email} autoComplete="email" />
      <Champ label={t("ug.demo.org")} value={f.org} onChange={maj("org")} erreur={erreurs.org} autoComplete="organization" />
      <div className="ug-deux-champs">
        <Champ label={t("ug.demo.taille")} value={f.taille} onChange={maj("taille")}
          choix={["100-300", "300-1000", "1000+"].map((v) => ({ valeur: v, libelle: t(`ug.demo.t.${v}`) }))} />
        <Champ label={t("ug.demo.date")} value={f.date} onChange={maj("date")} placeholder={t("ug.demo.dateEx")} />
      </div>
      <input type="text" name="site" value={f.site} onChange={maj("site")} tabIndex={-1} autoComplete="off" aria-hidden="true" className="cv-invisible" />
      <Bouton type="submit" large className="ug-bouton" disabled={etat === "envoi"}>{t("ug.demo.bouton")}</Bouton>
    </form>
  );
}

export default function Gala() {
  const { t } = useT();
  const fonctions = [["badge", 1], ["etoile", 2], ["groupe", 3], ["qr", 4], ["graphique", 5], ["facture", 6]];
  const lignes = [
    ["Diane Ouellet", true, "Groupe Boréal", "1", ["ok", "ug.l.confirmee"], "18 h 42"],
    ["Karim Benali", false, "Cabinet Benali", "4", ["ok", "ug.l.confirmeePlus"], "18 h 41"],
    ["Sophie Lavoie", false, "Ville de Laval", "9", ["ok", "ug.l.confirmee"], "18 h 40"],
    ["Thomas Nguyen", false, "Fondation Horizon", "2", ["attente", "ug.l.relance"], t("ug.l.enAttente")],
    ["Élise Morin", false, "Banque Laurentide", "6", ["non", "ug.l.declinee"], t("ug.l.libere")],
  ];
  return (
    <PagePublique ambiance="nuit" className="ug" entete={<NavUnivers actif="gala" ambiance="nuit" trait="gala" flamme="gala" />}>
      <section className="un-section ug-ouverture" aria-labelledby="t-ug">
        <div className="un-contenu un-deux">
          <div className="un-colonne">
            <p className="cv-surtitre ug-surtitre">{t("ug.surtitre")}</p>
            <h1 id="t-ug" className="ug-h1">{t("ug.titre")} <em>{t("ug.titreEm")}</em></h1>
            <p className="pub-chapeau">{t("ug.chapeau")}</p>
            <div className="ug-boutons">
              <Bouton href="#demo" className="ug-bouton">{t("ug.demo.bouton")}</Bouton>
              <Bouton href="#deroule" variante="contour">{t("ug.deroule")}</Bouton>
            </div>
          </div>
          <div role="img" aria-label={t("ug.tab.image")} className="ug-tableau">
            <div className="ug-tableau__tete"><span>Gala Fondation Horizon</span><span className="ug-ouvert"><span aria-hidden="true" />{t("ug.tab.ouvert")}</span></div>
            <div className="ug-tableau__chiffres">
              {[["312", "ug.tab.arrives"], ["14", "ug.tab.vip"], ["3", "ug.tab.portes"]].map(([n, l]) => <div key={l}><span className="ug-chiffre">{n}</span><span className="cv-doux cv-petit">{t(l)}</span></div>)}
            </div>
            <div className="ug-tableau__lignes">
              <div><span>Diane Ouellet <span className="cv-doux">· Groupe Boréal</span></span><span className="ug-vip">VIP</span><span className="cv-doux">18 h 42</span></div>
              <div><span>Karim Benali <span className="cv-doux">· {t("ug.tab.accompagnante")}</span></span><span className="ug-table">Table 4</span><span className="cv-doux">18 h 41</span></div>
              <div><span>Sophie Lavoie <span className="cv-doux">· Ville de Laval</span></span><span className="ug-table">Table 9</span><span className="cv-doux">18 h 40</span></div>
            </div>
          </div>
        </div>
      </section>

      <section aria-label={t("ug.types")} className="ug-bande">
        <ul>{[1, 2, 3, 4, 5, 6].map((n) => <li key={n}>{t(`ug.type.${n}`)}</li>)}</ul>
      </section>

      <section className="un-section" aria-labelledby="t-fonctions-ug">
        <div className="un-contenu">
          <h2 id="t-fonctions-ug" className="ug-h2">{t("ug.f.titre")} <em>{t("ug.f.titreEm")}</em></h2>
          <div className="ug-grille">
            {fonctions.map(([icone, n]) => (
              <div key={n} className="ug-fonction"><Icone nom={icone} taille={20} /><span className="ug-fonction__nom">{t(`ug.f.${n}`)}</span><span className="cv-doux cv-petit">{t(`ug.f.${n}t`)}</span></div>
            ))}
          </div>
        </div>
      </section>

      <section id="deroule" className="un-section ug-bande-sombre" aria-labelledby="t-deroule-ug">
        <div className="un-contenu">
          <h2 id="t-deroule-ug" className="ug-h2">{t("ug.d.titre")} <em>{t("ug.d.titreEm")}</em></h2>
          <ol className="ug-etapes">
            {[1, 2, 3, 4].map((n) => <li key={n}><span className="ug-num">{n}</span><span className="ug-fonction__nom">{t(`ug.d.${n}`)}</span><span className="cv-doux cv-petit">{t(`ug.d.${n}t`)}</span></li>)}
          </ol>
        </div>
      </section>

      <section className="un-section" aria-labelledby="t-liste-ug">
        <div className="un-contenu">
          <div className="un-tete-ligne">
            <div className="un-colonne"><h2 id="t-liste-ug" className="ug-h2">{t("ug.l.titre")} <em>{t("ug.l.titreEm")}</em></h2><p className="cv-doux">{t("ug.l.texte")}</p></div>
            <span className="cv-doux cv-petit">{t("ug.l.exemple")}</span>
          </div>
          <div className="pub-tableau-cadre ug-liste" tabIndex={0} aria-labelledby="t-liste-ug">
            <table className="pub-tableau">
              <thead><tr>{["invite", "org", "table", "reponse", "entree"].map((c) => <th key={c} scope="col">{t(`ug.l.${c}`)}</th>)}</tr></thead>
              <tbody>
                {lignes.map(([nom, vip, org, table, [ton, rep], entree]) => (
                  <tr key={nom}><th scope="row">{nom} {vip && <span className="ug-vip">VIP</span>}</th><td>{org}</td><td>{table}</td><td className={`ug-rep ug-rep--${ton}`}>{t(rep)}</td><td>{entree}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="un-section ug-bande-sombre" aria-labelledby="t-modeles-ug">
        <div className="un-contenu">
          <div className="un-tete-ligne">
            <h2 id="t-modeles-ug" className="ug-h2">{t("ug.m.titre")} <em>{t("ug.m.titreEm")}</em></h2>
            <a href={chemins.modeles()} className="un-lien-seul">{t("um.mod.tous")}</a>
          </div>
          <GalerieUnivers type="gala" nb={4} noms={[["Gala annuel"], ["Soirée clients"], ["Lancement · 2027"], ["M. et Mme Tremblay"]]} />
        </div>
      </section>

      <section id="demo" className="un-section" aria-labelledby="t-demo-ug">
        <div className="un-contenu un-deux">
          <div className="un-colonne">
            <span className="ug-lune" aria-hidden="true" />
            <h2 id="t-demo-ug" className="ug-h2">{t("ug.demo.titre")} <em>{t("ug.demo.titreEm")}</em></h2>
            <p className="cv-doux">{t("ug.demo.texte")}</p>
            {/* Sans seuil décidé (valeurs.json), la phrase se tait plutôt que
                d'afficher « [NOMBRE] » (2026-11-12). */}
            {valeur("prix.pro_devis_a_partir_de") != null && <p className="cv-doux cv-petit">{t("ug.demo.devis", { n: valeur("prix.pro_devis_a_partir_de") })}</p>}
          </div>
          <Demo />
        </div>
      </section>
    </PagePublique>
  );
}
