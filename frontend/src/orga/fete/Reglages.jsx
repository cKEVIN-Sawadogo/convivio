// LES RÉGLAGES DE LA FÊTE (maquette Reglages-fete).
//
// Chaque carte s'enregistre seule (PATCH /api/evenements/:id, déjà validé
// côté serveur). Ce que la maquette montre et qui n'existe pas encore n'est
// pas simulé : l'équipe de la fête (co-organisateurs, modérateurs) arrive
// avec le fil (phase 7), l'accès d'accueil du jour J a sa page, et les
// réglages du fil, des notifications et de l'« espace qui dure » attendent
// leurs fonctions. Les questions aux invités vivent ici : la question
// « menu » est celle que la page de l'invité pose pour chaque personne.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useT, LANGUES } from "../../i18n";
import { api, cagnotteSuivi } from "../../api/client";
import { argent } from "../../invite/outils";
import { Bouton, Carte, Champ, Interrupteur, chemins } from "../../ui";
import { titreFete } from "../../organisateur/sections";
import { useFete } from "./EspaceFete";
import VenirDeLoin from "./VenirDeLoin";
import CoOrganisateurs from "./CoOrganisateurs";
import Notifications from "./Notifications";

const DEVISES = ["CAD", "USD", "EUR", "XOF", "XAF"];
const PAR_CARTE = ["CAD", "USD", "EUR"];

function useCarte(id, recharger) {
  const { t } = useT();
  const [etat, setEtat] = useState("");
  const enregistrer = async (champs) => {
    setEtat("");
    try { await api.modifierEvenement(id, champs); setEtat(t("rg.enregistre")); await recharger(); } catch (x) { setEtat(x?.message || t("rg.erreur")); }
  };
  return [etat, enregistrer];
}

const Etat = ({ texte }) => <p role="status" className="cv-petit fe-etat">{texte}</p>;

function LaFete({ id, ev, recharger }) {
  const { t } = useT();
  const [f, setF] = useState({ titre: ev.titre || "", date_ceremonie: ev.date_ceremonie || "", lieu_ceremonie: ev.lieu_ceremonie || "",
    ville: ev.ville || "", date_limite_reponse: ev.date_limite_reponse || "" });
  const [etat, enregistrer] = useCarte(id, recharger);
  const champ = (c) => ({ value: f[c], onChange: (e) => setF((x) => ({ ...x, [c]: e.target.value })) });
  return (
    <Carte titre={t("rg.fete")}>
      <div className="fe-form fe-form--deux">
        <Champ label={t("rg.nom")} maxLength={160} {...champ("titre")} />
        <Champ label={t("rg.date")} type="date" {...champ("date_ceremonie")} />
        <Champ label={t("rg.lieu")} maxLength={255} {...champ("lieu_ceremonie")} />
        <Champ label={t("rg.ville")} maxLength={120} {...champ("ville")} />
        <Champ label={t("rg.limite")} type="date" {...champ("date_limite_reponse")} />
      </div>
      <a className="fe-lien" href={chemins.creation(id, "fete")}>{t("rg.programme")}</a>
      <div className="fe-boutons"><Bouton variante="prune" onClick={() => enregistrer(f)}>{t("rg.enregistrer")}</Bouton></div>
      <Etat texte={etat} />
    </Carte>
  );
}

function Langues({ id, ev, recharger }) {
  const { t } = useT();
  const [l, setL] = useState(ev.langues?.length ? ev.langues : [ev.langue || "fr"]);
  const [etat, enregistrer] = useCarte(id, recharger);
  // Décision 21 : la formule borne le nombre de langues (1, 2, toutes) ; on
  // l'empêche ici plutôt que de laisser le serveur refuser à l'enregistrement.
  const maxi = ev.droits?.langues_max ?? null;
  const [trop, setTrop] = useState(false);
  const basculer = (code) => {
    setTrop(false);
    setL((x) => {
      if (x.includes(code)) return x.length > 1 ? x.filter((y) => y !== code) : x;
      if (maxi != null && x.length >= maxi) { setTrop(true); return x; }
      return [...x, code];
    });
  };
  const principale = (code) => setL((x) => [code, ...x.filter((y) => y !== code)]);
  return (
    <Carte titre={t("rg.langues")}>
      <p className="cv-doux cv-petit">{t("rg.languesAide")}</p>
      <ul className="fe-langues">
        {LANGUES.map((x) => (
          <li key={x.code}>
            <label className="cv-case"><input type="checkbox" checked={l.includes(x.code)} onChange={() => basculer(x.code)} /><span lang={x.code}>{x.nom}</span></label>
            {l[0] === x.code ? <span className="fe-pastille">{t("rg.principale")}</span>
              : l.includes(x.code) && <button type="button" className="fe-action" onClick={() => principale(x.code)}>{t("rg.rendrePrincipale")}</button>}
          </li>
        ))}
      </ul>
      {trop && <p role="status" className="cv-petit">{t("vr.langues", { n: maxi, formule: t(maxi < 2 ? "formule.signature" : "formule.prestige") })}</p>}
      <div className="fe-boutons"><Bouton variante="prune" onClick={() => enregistrer({ langues: l })}>{t("rg.enregistrer")}</Bouton></div>
      <Etat texte={etat} />
    </Carte>
  );
}

function Questions({ id, ev, recharger }) {
  const { t } = useT();
  const [q, setQ] = useState(() => (ev.questions_rsvp || []).map((x) => ({ ...x, optionsTexte: (x.options || []).join(", ") })));
  const [etat, enregistrer] = useCarte(id, recharger);
  const changer = (i, c, v) => setQ((l) => l.map((x, j) => (j === i ? { ...x, [c]: v } : x)));
  const envoyer = () => enregistrer({ questions_rsvp: q.map(({ optionsTexte, ...x }) => ({
    ...x, options: x.type === "choix" ? optionsTexte.split(",").map((o) => o.trim()).filter(Boolean) : [] })) });
  return (
    <Carte titre={t("rg.questions")}>
      <p className="cv-doux cv-petit">{t("rg.questionsAide")}</p>
      {q.map((x, i) => (
        <div key={x.id || i} className="fe-question">
          <Champ label={t("rg.question", { n: i + 1 })} value={x.label} maxLength={120} onChange={(e) => changer(i, "label", e.target.value)} />
          <Champ label={t("rg.type")} value={x.type} onChange={(e) => changer(i, "type", e.target.value)}
            choix={[{ valeur: "texte", libelle: t("rg.type.texte") }, { valeur: "choix", libelle: t("rg.type.choix") }]} />
          {x.type === "choix" && <Champ label={t("rg.options")} value={x.optionsTexte} onChange={(e) => changer(i, "optionsTexte", e.target.value)} />}
          <Bouton variante="lien" taille="petit" onClick={() => setQ((l) => l.filter((_, j) => j !== i))}>{t("rg.retirerQuestion")}</Bouton>
        </div>
      ))}
      <div className="fe-boutons">
        {q.length < 10 && <Bouton variante="contour" icone="ajouter" onClick={() => setQ((l) => [...l, { label: "", type: "texte", optionsTexte: "" }])}>{t("rg.ajouterQuestion")}</Bouton>}
        <Bouton variante="prune" onClick={envoyer}>{t("rg.enregistrer")}</Bouton>
      </div>
      <Etat texte={etat} />
    </Carte>
  );
}

function Cagnotte({ id, ev, recharger }) {
  const { t } = useT();
  const [f, setF] = useState({ cagnotte_active: !!ev.cagnotte_active, cagnotte_titre: ev.cagnotte_titre || "", cagnotte_message: ev.cagnotte_message || "",
    cagnotte_objectif: ev.cagnotte_objectif || "", devise: ev.devise || "CAD", cagnotte_frais_donateur: ev.cagnotte_frais_donateur !== false });
  const [etat, enregistrer] = useCarte(id, recharger);
  const champ = (c) => ({ value: f[c], onChange: (e) => setF((x) => ({ ...x, [c]: e.target.value })) });
  return (
    <Carte titre={t("rg.cagnotte")}>
      <Interrupteur libelle={t("rg.cagnotteActive")} actif={f.cagnotte_active} onChange={(v) => setF((x) => ({ ...x, cagnotte_active: v }))} />
      {ev.cagnotte_en_validation && <p className="cv-petit fe-note">{t("rg.cagnotteValidation")}</p>}
      <div className="fe-form">
        <Champ label={t("rg.cagnotteTitre")} maxLength={120} {...champ("cagnotte_titre")} />
        <Champ label={t("rg.cagnotteMessage")} multiligne {...champ("cagnotte_message")} />
        <Champ label={t("rg.objectif")} type="number" min={0} inputMode="decimal" {...champ("cagnotte_objectif")} />
        <Champ label={t("rg.devise")} {...champ("devise")} choix={DEVISES.map((d) => ({ valeur: d, libelle: t(`cg.devise.${d}`) === `cg.devise.${d}` ? d : t(`cg.devise.${d}`) }))}
          aide={PAR_CARTE.includes(f.devise) ? t("rg.moyen.carte") : t("rg.moyen.mobile")} />
      </div>
      <Interrupteur libelle={t("rg.fraisDonateur")} precision={t("rg.fraisAide")} actif={f.cagnotte_frais_donateur}
        onChange={(v) => setF((x) => ({ ...x, cagnotte_frais_donateur: v }))} />
      <div className="fe-boutons"><Bouton variante="prune" onClick={() => enregistrer({ ...f, cagnotte_objectif: Number(f.cagnotte_objectif) || 0 })}>{t("rg.enregistrer")}</Bouton></div>
      <Etat texte={etat} />
    </Carte>
  );
}

// Les cadeaux reçus : la vue des hôtes (montants compris, frais et net) —
// la vue publique les tait (phase 4).
function Recus({ id }) {
  const { t, langue } = useT();
  const [c, setC] = useState(null);
  useEffect(() => { cagnotteSuivi(id).then(setC).catch(() => setC(null)); }, [id]);
  if (!c) return null;
  const a = (x) => argent(x, c.devise, langue, true);
  return (
    <Carte titre={t("rg.recus")}>
      {c.nb_contributions ? (
        <>
          <p>{t("rg.recusTotal", { total: a(c.total), n: c.nb_contributions })}</p>
          <p className="cv-doux cv-petit">{t("rg.recusNet", { net: a(c.net), frais: a(c.frais) })}</p>
          <ul className="cv-liste">
            {c.contributions.map((x) => (
              <li key={x.id}><span><b>{x.donateur}</b>{x.message && <span className="fe-mot"> « {x.message} »</span>}</span><span>{a(x.montant)}</span></li>
            ))}
          </ul>
        </>
      ) : <p className="cv-doux">{t("rg.recusVide")}</p>}
    </Carte>
  );
}

function Confidentialite({ id, ev, recharger }) {
  const { t } = useT();
  const [etat, enregistrer] = useCarte(id, recharger);
  const actif = ev.galerie_active === null || ev.galerie_active === undefined ? true : !!ev.galerie_active;
  return (
    <Carte titre={t("rg.confidentialite")}>
      <Interrupteur libelle={t("rg.photos")} precision={t("rg.photosAide")} actif={actif} onChange={(v) => enregistrer({ galerie_active: v })} />
      {/* Le mode surprise (lot V2, backend/surprise.py). Passer en surprise
          cache aussi « Qui vient » ; on peut la rouvrir juste en dessous. */}
      <Interrupteur libelle={t("rg.surprise")} precision={t("rg.surpriseAide")} actif={!!ev.surprise}
        onChange={(v) => enregistrer({ surprise: v })} />
      <Interrupteur libelle={t("rg.quiVient")} precision={t("rg.quiVientAide")} actif={ev.qui_vient_visible !== false}
        onChange={(v) => enregistrer({ qui_vient_visible: v })} />
      <Etat texte={etat} />
    </Carte>
  );
}

function Sensible({ id, ev }) {
  const { t } = useT();
  const navigate = useNavigate();
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState("");
  const [etat, setEtat] = useState("");
  const nom = titreFete(ev);
  async function supprimer() {
    try { await api.supprimerEvenement(id); navigate(chemins.mesFetes()); } catch { setEtat(t("rg.erreur")); }
  }
  return (
    <Carte titre={t("rg.sensible")} className="fe-sensible">
      <p className="cv-doux cv-petit">{t("rg.supprimerAide")}</p>
      {!ouvert ? <Bouton variante="danger" onClick={() => setOuvert(true)}>{t("rg.supprimer")}</Bouton> : (
        <>
          <Champ label={t("rg.confirmer", { nom })} value={saisie} onChange={(e) => setSaisie(e.target.value)} autoComplete="off" />
          <Bouton variante="danger" disabled={saisie.trim() !== nom} onClick={supprimer}>{t("rg.supprimerVraiment")}</Bouton>
        </>
      )}
      <Etat texte={etat} />
    </Carte>
  );
}

export default function Reglages() {
  const { t } = useT();
  const { id, ev, recharger } = useFete();
  const props = { id, ev, recharger };
  // Co-organisateur (lot V2) : ni la cagnotte ni la suppression (refusées par
  // le serveur, backend/coorganisation.py) ne sont montrées.
  const createur = ev.mon_role !== "coorganisateur";
  return (
    <div className="fe fe--large">
      <div className="fe-tete">
        <h1 className="cv-titre cv-titre--1 fe-h1">{t("rg.titre")}</h1>
      </div>
      <div className="fe-colonnes">
        <div className="fe-colonne">
          <LaFete {...props} />
          <Langues {...props} />
          <Questions {...props} />
          <VenirDeLoin {...props} />
          {createur && <Cagnotte {...props} />}
        </div>
        <div className="fe-colonne">
          <Notifications />
          <CoOrganisateurs id={id} />
          <Recus id={id} />
          <Confidentialite {...props} />
          <Carte titre={t("rg.telecharger")}>
            <p className="cv-doux cv-petit">{t("rg.telechargerAide")}</p>
            <Bouton variante="contour" vers={chemins.fete(id, "telecharger")}>{t("rg.ouvrirTelecharger")}</Bouton>
          </Carte>
          <Carte titre={t("rg.formule")}>
            <p className="cv-doux cv-petit">{t("rg.formuleAide")}</p>
            <Bouton variante="contour" vers={chemins.tarifs()}>{t("rg.changerFormule")}</Bouton>
          </Carte>
          {createur && <Sensible {...props} />}
        </div>
      </div>
    </div>
  );
}
