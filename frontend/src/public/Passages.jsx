// TROIS PAGES DE PASSAGE (retrait 2), refaites dans l'habit de la refonte :
// - /paiement/retour : la VÉRITÉ est côté serveur (webhook). On interroge le
//   vrai statut et on n'annonce JAMAIS un succès non confirmé ;
// - /livraison/:jeton : l'écran du photographe. Plus simple qu'un
//   WeTransfer : pas de compte, il choisit ses fichiers, c'est fini. Une
//   phrase le paie de sa peine : combien de personnes ENTRÉES verront ses
//   photos ;
// - /a-ton-tour/:jeton : le cadeau d'un couple à un proche. Elle ne dit
//   jamais « Convivio vous offre » : ce sont les hôtes qui donnent. La marque
//   reste discrète, sans navigation.
import "./public.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useT } from "../i18n";
import { api, deposerLivraison, voirDon, voirLivraison } from "../api/client";
import { Bouton, Logo, PagePublique, Progression, chemins } from "../ui";

function Sobre({ children }) {
  return (
    <PagePublique ambiance="ivoire" entete={<header className="ps-entete"><Logo trait="or" titre="" /></header>} pied={false}>
      <section className="ps">{children}</section>
    </PagePublique>
  );
}

export function PaiementRetour() {
  const { t } = useT();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const ref = params.get("ref") || "";
  const annule = params.get("annule") === "1";
  const [etat, setEtat] = useState(annule ? "failed" : "checking");
  const interroger = useCallback(async () => {
    if (!ref || annule) return;
    try {
      const r = await api.statutPaiement(ref);
      if (r.statut === "reussi") {
        // Un paiement lancé depuis la création revient à la confirmation de
        // SA fête (orga/creation/Paiement.jsx).
        try {
          const retour = JSON.parse(sessionStorage.getItem("convivio.paiement") || "null");
          if (retour && retour.ref === ref && retour.suite) { sessionStorage.removeItem("convivio.paiement"); nav(retour.suite, { replace: true }); return; }
        } catch { /* sans retour noté : l'écran habituel */ }
        setEtat("confirmed");
      } else if (r.statut === "echoue") setEtat("failed");
    } catch { setEtat("pending"); }
  }, [ref, annule, nav]);
  // Sonde ~20 s (le webhook arrive en quelques secondes), puis « en attente ».
  useEffect(() => {
    if (annule) return undefined;
    interroger();
    let n = 0;
    const id = setInterval(() => {
      n += 1;
      if (n > 6) { clearInterval(id); setEtat((e) => (e === "checking" ? "pending" : e)); return; }
      interroger();
    }, 3000);
    return () => clearInterval(id);
  }, [interroger, annule]);
  const titre = { checking: "pay.checking", confirmed: "pay.thanks", pending: "pay.checking", failed: "pay.failed" }[etat];
  const corps = { confirmed: "pay.confirmed", pending: "pay.pending" }[etat];
  return (
    <Sobre>
      <h1 className="cv-titre cv-titre--1" role="status">{t(titre)}</h1>
      {corps && <p>{t(corps)}</p>}
      {ref && <p className="cv-doux cv-petit">{t("pay.refLabel")} <b>{ref}</b></p>}
      <div><Bouton vers={chemins.mesFetes()}>{etat === "failed" ? t("pay.retry") : t("pay.back")}</Bouton></div>
    </Sobre>
  );
}

export function Livraison() {
  const { t } = useT();
  const { jeton } = useParams();
  const champ = useRef(null);
  const [infos, setInfos] = useState(null);
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(null); // { faits, total }
  const charger = useCallback(() => voirLivraison(jeton).then(setInfos).catch((x) => setErreur(x.message)), [jeton]);
  useEffect(() => { charger(); }, [charger]);
  async function choisis(e) {
    const fichiers = Array.from(e.target.files || []);
    e.target.value = "";
    if (!fichiers.length) return;
    setErreur(""); setEnvoi({ faits: 0, total: fichiers.length });
    for (let i = 0; i < fichiers.length; i += 1) {
      // On s'arrête au premier refus (couloir plein, lien fermé) : insister
      // ne ferait qu'empiler des erreurs identiques.
      try { await deposerLivraison(jeton, fichiers[i]); } catch (x) { setErreur(x.message); break; }
      setEnvoi({ faits: i + 1, total: fichiers.length });
    }
    setEnvoi(null);
    charger();
  }
  if (!infos) return <Sobre>{erreur ? <p role="alert">{erreur}</p> : <p role="status">{t("etat.chargement")}</p>}</Sobre>;
  return (
    <Sobre>
      <p className="cv-doux cv-petit">{infos.nom}</p>
      <h1 className="cv-titre cv-titre--1">{infos.evenement}</h1>
      {/* Le nombre de gens ENTRÉS, pas d'invités ni de « oui ». */}
      {infos.venus > 0 && <p>{t("livr.audience", { n: infos.venus })}</p>}
      {erreur && <p role="alert">{erreur}</p>}
      {envoi ? (
        <div role="status">
          <p className="cv-doux">{t("livr.sending", { n: envoi.faits, total: envoi.total })}</p>
          <Progression libelle={t("livr.sending", { n: envoi.faits, total: envoi.total })} legende={false}
            segments={[{ cle: "faits", valeur: envoi.faits, couleur: "--or" }, { cle: "reste", valeur: envoi.total - envoi.faits, couleur: "--filet" }]} />
        </div>
      ) : (
        <div className="ps-actions">
          <Bouton large onClick={() => champ.current?.click()} disabled={infos.restantes <= 0}>{t("livr.choose")}</Bouton>
          <p className="cv-doux cv-petit">{infos.restantes > 0 ? t("livr.remaining", { n: infos.restantes }) : t("livr.full")}</p>
        </div>
      )}
      <input ref={champ} type="file" accept="image/*" multiple hidden onChange={choisis} />
      {infos.deposees > 0 && <p role="status">{t("livr.delivered", { n: infos.deposees })}</p>}
    </Sobre>
  );
}

export function ATonTour() {
  const { t } = useT();
  const { jeton } = useParams();
  const nav = useNavigate();
  const [don, setDon] = useState(null);
  const [erreur, setErreur] = useState("");
  useEffect(() => { voirDon(jeton).then(setDon).catch((x) => setErreur(x.message)); }, [jeton]);
  return (
    <Sobre>
      {erreur ? <p role="alert">{erreur}</p> : !don ? <p role="status">{t("etat.chargement")}</p> : (
        <>
          {/* La phrase entière de l'idée : c'est elle, le produit. */}
          <h1 className="cv-titre cv-titre--1">{don.pour ? t("don.blessingNamed", { de: don.de, pour: don.pour }) : t("don.blessing", { de: don.de })}</h1>
          <p><b>{t("don.giftLine")}</b></p>
          {/* Le jeton voyage jusqu'à la création du compte, où il se rattache
              (dons.reclamer) ; il ne se consomme qu'au premier événement. */}
          <Bouton large onClick={() => nav(`/inscription?don=${encodeURIComponent(jeton)}`)}>{t("don.accept")}</Bouton>
          <p className="cv-doux cv-petit">{t("don.noCard")}</p>
        </>
      )}
    </Sobre>
  );
}
