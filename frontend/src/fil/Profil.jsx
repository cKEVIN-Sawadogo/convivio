// « QUI VIENT », « MOI » et la BIENVENUE du fil (maquettes Fil-invites,
// Fil-moi, Fil-entree).
// - Bienvenue : à la première visite du fil, l'invité dit comment il y
//   paraît ; apparaître dans « Qui vient » est NON par défaut.
// - Qui vient : seulement ceux qui l'ont accepté ; ni contact ni table.
// - Moi : son profil, ses réglages, sa carte, sa réponse, et « quitter le
//   fil » qui efface ce qu'il y a mis.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useT, LANGUES } from "../i18n";
import { Avatar, Bouton, Champ, Icone, Interrupteur } from "../ui";
import { Chargement } from "../etats/Etats";
import { useInvite } from "../invite/EspaceInvite";
import { apiFil } from "./api";
import "./fil.css";
import NotificationsInvite from "./NotificationsInvite";

const IDENTS = ["oui", "demander", "jamais"];

/** Le formulaire du profil, partagé par la bienvenue et « Moi ». */
function FormProfil({ profil, onEnregistrer, bouton }) {
  const { t } = useT();
  const [f, setF] = useState(() => ({ ...profil }));
  const champ = (c) => ({ value: f[c] || "", onChange: (e) => setF((x) => ({ ...x, [c]: e.target.value })) });
  return (
    <div className="fe-form">
      <Champ label={t("bv.nom")} maxLength={80} {...champ("nom_affiche")} />
      <Champ label={t("bv.lien")} placeholder={t("bv.lienExemple")} maxLength={80} {...champ("lien_hotes")} />
      <Champ label={t("bv.ville")} maxLength={80} {...champ("ville")} />
      <Interrupteur libelle={t("bv.liste")} precision={t("bv.listeAide")} actif={!!f.dans_liste} onChange={(v) => setF((x) => ({ ...x, dans_liste: v }))} />
      <Champ label={t("bv.ident")} {...champ("identification")} choix={IDENTS.map((v) => ({ valeur: v, libelle: t(`bv.ident.${v}`) }))} />
      <Champ label={t("moi.langue")} {...champ("langue")} choix={[{ valeur: "", libelle: "—" }, ...LANGUES.map((l) => ({ valeur: l.code, libelle: l.nom }))]} />
      <Bouton large onClick={() => onEnregistrer(f)}>{bouton}</Bouton>
    </div>
  );
}

export function Bienvenue({ profil, onFini }) {
  const { t } = useT();
  const { jeton } = useInvite();
  const [erreur, setErreur] = useState("");
  async function enregistrer(f) {
    try { await apiFil.profil(jeton, { ...f, accueilli: true }); onFini(); } catch (x) { setErreur(x.message || t("moi.erreur")); }
  }
  return (
    <section className="fl-bienvenue" aria-labelledby="bv-titre">
      <h2 id="bv-titre" className="fl-titre">{t("bv.titre")}</h2>
      <p className="cv-doux cv-petit">{t("bv.aide")}</p>
      <FormProfil profil={profil} onEnregistrer={enregistrer} bouton={t("bv.entrer")} />
      {erreur && <p role="alert" className="cv-petit">{erreur}</p>}
    </section>
  );
}

export function QuiVient() {
  const { t } = useT();
  const { jeton, vers } = useInvite();
  const [q] = useSearchParams();
  const pid = q.get("p");
  const [l, setL] = useState(null);
  const [filtre, setFiltre] = useState("tous");
  const [cherche, setCherche] = useState("");
  const [profil, setProfil] = useState(null);
  useEffect(() => { apiFil.invites(jeton).then(setL).catch(() => setL([])); }, [jeton]);
  useEffect(() => { setProfil(null); if (pid) apiFil.invite(jeton, pid).then(setProfil).catch(() => setProfil(false)); }, [jeton, pid]);
  const visibles = useMemo(() => (l || []).filter((x) => (filtre === "tous" || x.ma_table)
    && (!cherche.trim() || `${x.nom} ${x.ville} ${x.lien_hotes}`.toLowerCase().includes(cherche.trim().toLowerCase()))), [l, filtre, cherche]);

  if (pid) {
    if (profil === null) return <Chargement quoi="" blocs={2} />;
    return (
      <div className="iv fl">
        <div className="iv-retour"><Link to={vers("invites")}><Icone nom="precedent" taille={18} />{t("qv.retour")}</Link></div>
        {profil ? (
          <div className="fl-profil">
            <Avatar nom={profil.nom} taille={88} />
            <h1 className="fl-titre">{profil.nom}</h1>
            <p className="cv-doux">{[profil.lien_hotes, profil.ville].filter(Boolean).join(" · ")}</p>
            {profil.ma_table && <span className="fl-etiquette">{t("qv.aVotreTable")}</span>}
            {profil.ma_table && <Bouton variante="contour" vers={`${vers("salons")}`}>{t("qv.salonTable")}</Bouton>}
            <h2 className="iv-sur">{t("qv.publications", { n: profil.publications })}</h2>
            <div className="fl-grille">
              {profil.photos.map((m) => <img key={m} src={apiFil.photo(jeton, m)} alt={t("qv.photoDe", { nom: profil.nom })} loading="lazy" />)}
            </div>
          </div>
        ) : <p>{t("fl.introuvable")}</p>}
      </div>
    );
  }
  if (!l) return <Chargement quoi="" blocs={3} />;
  return (
    <div className="iv fl">
      <h1 className="fl-titre">{t("qv.titre")}</h1>
      <label className="cv-champ"><span className="cv-invisible">{t("qv.chercher")}</span>
        <input type="search" className="cv-saisie" placeholder={t("qv.chercher")} value={cherche} onChange={(e) => setCherche(e.target.value)} />
      </label>
      <div className="fe-filtres fl-filtres" role="group" aria-label={t("qv.titre")}>
        <button type="button" aria-pressed={filtre === "tous"} onClick={() => setFiltre("tous")}>{t("qv.tous", { n: l.length })}</button>
        <button type="button" aria-pressed={filtre === "table"} onClick={() => setFiltre("table")}>{t("qv.maTable")}</button>
      </div>
      {visibles.length ? (
        <ul className="sl-liste">
          {visibles.map((x) => (
            <li key={x.id}>
              <Link to={`${vers("invites")}?p=${encodeURIComponent(x.id)}`}>
                <Avatar nom={x.nom} taille={42} />
                <span className="sl-ligne"><b>{x.nom}{x.moi && <span className="cv-doux cv-petit"> · {t("qv.vous")}</span>}</b>
                  <span className="cv-doux cv-petit">{[x.lien_hotes, x.ville, x.ma_table ? t("qv.aVotreTable") : ""].filter(Boolean).join(" · ")}</span></span>
                <Icone nom="suivant" taille={18} />
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="cv-doux">{t("qv.vide")}</p>}
      <p className="cv-doux cv-petit">{t("qv.aide")}</p>
    </div>
  );
}

export function Moi() {
  const { t } = useT();
  const { jeton, vers, donnees } = useInvite();
  const [d, setD] = useState(null);
  const [etat, setEtat] = useState("");
  const [quitter, setQuitter] = useState(false);
  const charger = useCallback(() => apiFil.lire(jeton).then(setD).catch(() => setD(false)), [jeton]);
  useEffect(() => { charger(); }, [charger]);
  if (d === null) return <Chargement quoi="" blocs={3} />;
  if (!d) return <p>{t("fl.introuvable")}</p>;
  const miennes = d.publications.filter((p) => p.de_moi).length;
  async function enregistrer(f) {
    setEtat("");
    try { await apiFil.profil(jeton, f); setEtat(t("moi.enregistre")); charger(); } catch (x) { setEtat(x.message || t("moi.erreur")); }
  }
  async function effacer() {
    try { await apiFil.quitter(jeton); setEtat(t("moi.quitte")); setQuitter(false); charger(); } catch { setEtat(t("moi.erreur")); }
  }
  const inv = donnees.invite;
  return (
    <div className="iv fl">
      <div className="fl-moi">
        <Avatar nom={d.profil.nom_affiche} taille={72} />
        <div>
          <h1 className="fl-titre">{d.profil.nom_affiche}</h1>
          <p className="cv-doux cv-petit">{[d.profil.lien_hotes, d.profil.ville].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <p className="fl-chiffre"><b>{miennes}</b> {t(miennes === 1 ? "moi.publications.un" : "moi.publications")}</p>
      <nav className="sl-liste" aria-label={t("moi.titre")}>
        {inv.rsvp_reponse === "present" && <Link to={vers("entree")}><Icone nom="qr" taille={20} /><span className="sl-ligne"><b>{t("moi.carte")}</b></span><Icone nom="suivant" taille={18} /></Link>}
        <Link to={vers(inv.rsvp_reponse === "absent" ? "absent" : "reponse")}><Icone nom="crayon" taille={20} /><span className="sl-ligne"><b>{t("moi.reponse")}</b></span><Icone nom="suivant" taille={18} /></Link>
      </nav>
      <NotificationsInvite jeton={jeton} />
      <h2 className="iv-sur">{t("moi.reglages")}</h2>
      <FormProfil key={JSON.stringify(d.profil)} profil={d.profil} onEnregistrer={enregistrer} bouton={t("moi.enregistrer")} />
      <p role="status" className="cv-petit">{etat}</p>
      <div className="fl-quitter">
        <p className="cv-doux cv-petit">{t("moi.quitterAide")}</p>
        {quitter
          ? <Bouton variante="danger" large onClick={effacer}>{t("moi.quitterConfirmer")}</Bouton>
          : <Bouton variante="lien" onClick={() => setQuitter(true)}>{t("moi.quitter")}</Bouton>}
      </div>
    </div>
  );
}
