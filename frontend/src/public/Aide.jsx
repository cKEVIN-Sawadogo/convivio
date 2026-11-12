// AIDE (maquette Aide ; ADR-007 phase 2).
//
// Tout ce que la maquette montre agit vraiment :
// - « Je suis » choisit les questions de l'organisateur, de l'invité ou de
//   l'artisan ;
// - un thème filtre les questions ;
// - la recherche filtre dans les questions et les réponses, sans
//   distinguer accents ni majuscules ;
// - « Écrire à l'équipe » ouvre un formulaire qui passe par /api/contact
//   (rien n'est enregistré, voir backend/contact.py).
// Écart assumé : la maquette envoie les thèmes vers les écrans de
// l'organisateur ; une page d'aide répond sur place, donc les thèmes filtrent.
// Le numéro WhatsApp n'est pas décidé : valeurs.support.whatsapp. Tant qu'il
// est vide, le bouton n'apparaît pas (il affichait « [NUMÉRO] » ; retiré avant
// le premier déploiement, 2026-11-12) ; de même, sans délai de vérification
// décidé, la réponse sur les artisans n'en promet aucun.
import "./public.css";
import "./aide.css";
import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useT } from "../i18n";
import { useAuth } from "../auth/AuthContext";
import { envoyerContact } from "../api/client";
import { Bouton, Champ, Icone, Onglets, PagePublique } from "../ui";
import { valeur } from "../valeurs";

// Les questions, par public puis par thème. L'ordre de la maquette en tête.
export const QUESTIONS = {
  orga: [
    ["renvoyer", "inviter"], ["reseau", "jourj"], ["papier", "inviter"], ["artisanContact", "plan"],
    ["ajouter", "inviter"], ["import", "inviter"], ["langues", "carte"], ["moments", "carte"],
    ["allergies", "plan"], ["equipe", "jourj"], ["payer", "paiement"], ["facture", "paiement"],
    ["qui", "compte"], ["supprimer", "compte"],
  ],
  invite: [["compteInvite", "compte"], ["changerReponse", "inviter"], ["carteEntree", "jourj"], ["photos", "compte"], ["papier", "inviter"]],
  artisan: [["artisanInscrire", "compte"], ["artisanPaiement", "paiement"], ["artisanAvis", "compte"], ["artisanContact", "inviter"]],
};
const THEMES = [["carte", "carte"], ["inviter", "groupe"], ["jourj", "qr"], ["plan", "tables"], ["paiement", "carte-bancaire"], ["compte", "cadenas"]];

/** Minuscules, sans accents : « Réseau » trouve « reseau ». */
export const plier = (s) => String(s || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function Contact({ code }) {
  const { t } = useT();
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState(code ? `${t("aide.contact.code", { code })}\n\n` : "");
  const [site, setSite] = useState("");
  const [erreurs, setErreurs] = useState({});
  const [etat, setEtat] = useState("");
  const envoyer = async (e) => {
    e.preventDefault();
    const er = {};
    if (nom.trim().length < 2) er.nom = t("aide.contact.erreurNom");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) er.email = t("cx.err.courriel");
    if (message.trim().length < 10) er.message = t("aide.contact.erreurMessage");
    setErreurs(er);
    if (Object.keys(er).length) return;
    setEtat("envoi");
    try {
      await envoyerContact({ nom: nom.trim(), email: email.trim(), message: message.trim(), motif: "question", sujet: code ? `Incident ${code}` : "Aide", site });
      setEtat("envoye");
    } catch (err) {
      setErreurs({ message: err.message || t("cx.err.reseau") });
      setEtat("");
    }
  };
  if (etat === "envoye") return <p role="status" className="cv-bandeau cv-bandeau--succes">{t("aide.contact.envoye")}</p>;
  return (
    <form className="aide-form" onSubmit={envoyer} noValidate>
      <Champ label={t("aide.contact.nom")} value={nom} onChange={(e) => setNom(e.target.value)} erreur={erreurs.nom} autoComplete="name" />
      <Champ label={t("aide.contact.courriel")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} erreur={erreurs.email} autoComplete="email" />
      <Champ label={t("aide.contact.message")} multiligne rows={5} value={message} onChange={(e) => setMessage(e.target.value)} erreur={erreurs.message} />
      {/* Le piège à robots : invisible pour les humains, rempli par les robots. */}
      <input type="text" name="site" value={site} onChange={(e) => setSite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="cv-invisible" />
      <Bouton type="submit" variante="prune" disabled={etat === "envoi"}>{t("aide.contact.envoyer")}</Bouton>
    </form>
  );
}

export default function Aide() {
  const { t } = useT();
  const { estConnecte } = useAuth();
  const [params] = useSearchParams();
  const code = params.get("code") || "";
  const [public_, setPublic] = useState("orga");
  const [theme, setTheme] = useState("");
  const [saisie, setSaisie] = useState("");
  const [q, setQ] = useState("");
  const [ecrire, setEcrire] = useState(Boolean(code));
  const refFaq = useRef(null);
  const whatsapp = valeur("support.whatsapp");
  const jours = valeur("durees.verification_artisan_jours");
  const delaiArtisan = jours == null ? null : t("aide.jours", { n: jours });

  const liste = useMemo(() => {
    const base = QUESTIONS[public_].filter(([, th]) => !theme || th === theme);
    if (!q) return base;
    const cherche = plier(q);
    return QUESTIONS[public_].filter(([cle]) => plier(t(`aide.q.${cle}`) + " " + t(`aide.r.${cle}`)).includes(cherche));
  }, [public_, theme, q, t]);

  const chercher = (e) => { e.preventDefault(); setQ(saisie.trim()); setTheme(""); refFaq.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const titreFaq = q ? t("aide.resultats", { n: liste.length, q }) : theme ? t("aide.faqTheme", { theme: t(`aide.th.${theme}`) }) : t("aide.faq");

  return (
    <PagePublique ambiance="ivoire" actif="aide" connecte={estConnecte}>
      <header className="pub-ouverture aide-ouverture">
        <div className="pub-ouverture__contenu">
          <h1 className="cv-titre pub-h1">{t("aide.titre")} <em>{t("aide.titreEm")}</em></h1>
          <form role="search" className="aide-recherche" onSubmit={chercher}>
            <label htmlFor="ai-q" className="cv-invisible">{t("aide.question")}</label>
            <Icone nom="chercher" taille={20} />
            <input id="ai-q" type="search" className="aide-recherche__champ" placeholder={t("aide.exemple")} value={saisie}
              onChange={(e) => { setSaisie(e.target.value); if (!e.target.value) setQ(""); }} />
            <Bouton type="submit" variante="prune">{t("aide.chercher")}</Bouton>
          </form>
          <Onglets libelle={t("aide.jeSuis")} actif={public_} onChange={(p) => { setPublic(p); setTheme(""); }}
            onglets={[{ cle: "orga", libelle: t("aide.orga") }, { cle: "invite", libelle: t("aide.invite") }, { cle: "artisan", libelle: t("aide.artisan") }]} className="aide-publics" />
        </div>
      </header>

      {public_ === "orga" && !q && (
        <section aria-labelledby="t-themes-ai" className="pub-section" style={{ paddingTop: 24 }}>
          <div className="pub-contenu">
            <h2 id="t-themes-ai" className="cv-titre pub-h2">{t("aide.themes")}</h2>
            <div className="aide-themes">
              {THEMES.map(([cle, icone]) => (
                <button key={cle} type="button" className="aide-theme" aria-pressed={theme === cle}
                  onClick={() => { setTheme(theme === cle ? "" : cle); refFaq.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
                  <Icone nom={icone} taille={24} />
                  <span className="aide-theme__texte"><span className="aide-theme__nom">{t(`aide.th.${cle}`)}</span><span className="cv-doux cv-petit">{t(`aide.th.${cle}.d`)}</span></span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      <section aria-labelledby="t-faq-ai" className="pub-section pub-section--blanc" ref={refFaq}>
        <div className="pub-contenu pub-contenu--etroit">
          <div className="aide-faq-tete">
            <h2 id="t-faq-ai" className="cv-titre pub-h2" aria-live="polite">{titreFaq}</h2>
            {(theme || q) && <Bouton variante="lien" onClick={() => { setTheme(""); setQ(""); setSaisie(""); }}>{t("aide.th.tout")}</Bouton>}
          </div>
          {liste.length ? (
            <div className="pub-faq">
              {liste.map(([cle], i) => (
                <details key={`${public_}-${cle}`} open={i === 0 && !q}>
                  <summary>{t(`aide.q.${cle}`)}</summary>
                  <div>{t(cle === "artisanInscrire" && !delaiArtisan ? "aide.r.artisanInscrireSansDelai" : `aide.r.${cle}`, { delai: delaiArtisan })}</div>
                </details>
              ))}
            </div>
          ) : (
            <p className="cv-doux">{t("aide.aucune", { q })}</p>
          )}
        </div>
      </section>

      <section aria-labelledby="t-contact-ai" className="pub-section">
        <div className="pub-contenu aide-contact">
          <div className="aide-contact__texte">
            <h2 id="t-contact-ai" className="cv-titre pub-h2">{t("aide.contact.titre")} <em>{t("aide.contact.titreEm")}</em></h2>
            <p className="cv-doux">{t("aide.contact.texte")}</p>
          </div>
          <div className="aide-contact__actions">
            {!ecrire && <Bouton variante="prune" onClick={() => setEcrire(true)}>{t("aide.contact.ecrire")}</Bouton>}
            {whatsapp && <Bouton href={`https://wa.me/${String(whatsapp).replace(/\D/g, "")}`} variante="contour" icone="whatsapp" target="_blank" rel="noopener noreferrer">{t("aide.contact.whatsapp")}</Bouton>}
          </div>
          {ecrire && <Contact code={code} />}
        </div>
      </section>
    </PagePublique>
  );
}
