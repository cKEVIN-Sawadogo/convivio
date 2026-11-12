// ÉTAPE 4 — L'ENVOI (maquette Creation-4-envoi).
//
// Ce que la maquette promet, et ce qui se passe vraiment (décision 5) :
// - par courriel, Convivio envoie lui-même ;
// - par WhatsApp (et SMS), c'est l'organisateur, d'un toucher par invité,
//   depuis Invités : aucun fournisseur n'envoie à sa place ;
// - « Programmer » attend la tâche planifiée du serveur : affiché « bientôt ».
// Les trois formules ont le même poids (règle de Christian). Si la formule de
// la fête couvre déjà la liste, on envoie sans payer. Décision 21 : une fête
// neuve n'a plus d'envoi gratuit (quota 0) ; celles créées avant gardent
// leurs 25 invités.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useT } from "../../i18n";
import { api } from "../../api/client";
import { Bouton, Case, Groupe, Interrupteur, chemins, jetonInvite } from "../../ui";
import { FORMULES, useFormules } from "../../public/formules";
import { actionEnvoi, compterCanaux, formuleConseillee, formuleSuffit } from "./logique";
import { PiedEtape } from "./Creation";

const RAPPELS = ["relance", "veille", "lendemain"];

export default function EtapeEnvoi({ ev, params, onEnregistrer, onRetour }) {
  const { t, langue } = useT();
  const nav = useNavigate();
  const [invites, setInvites] = useState(null);
  const [rappels, setRappels] = useState(ev.rappels?.length ? ev.rappels : RAPPELS);
  const { prix, quotas } = useFormules(langue);
  const [formule, setFormule] = useState(params.get("formule") || "");
  useEffect(() => { api.listerInvites(ev.id).then(setInvites); }, [ev.id]);
  useEffect(() => { if (!ev.rappels?.length) onEnregistrer({ rappels: RAPPELS }).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const nb = invites?.length || 0;
  const canaux = compterCanaux(invites || []);
  // Décision 21 : la carte peut exiger une formule (langues, plusieurs jours).
  const requis = ev.droits?.requis || "essentiel";
  const conseillee = formuleConseillee(nb, quotas, requis);
  const choisie = (formule && formuleSuffit(formule, requis) ? formule : "") || conseillee || "";
  const achetable = (f) => prix[f] !== "[PRIX]" && quotas[f] != null && formuleSuffit(f, requis);
  const action = actionEnvoi(ev, nb, achetable(choisie) ? choisie : "");
  const basculer = (r) => {
    const liste = rappels.includes(r) ? rappels.filter((x) => x !== r) : [...rappels, r];
    setRappels(liste);
    onEnregistrer({ rappels: liste }).catch(() => {});
  };
  const premier = (invites || [])[0];

  const agir = () => {
    if (action === "envoyer") nav(chemins.creation(ev.id, "confirmation"));
    else if (action === "payer") nav(`${chemins.creation(ev.id, "paiement")}?formule=${choisie}`);
  };

  return (
    <div className="c4">
      <div className="c4-gauche">
        <div className="cr-tete">
          <h1 className="cv-titre cr-h1">{t("c4.titre")}</h1>
          <p className="cv-doux">{t("c4.sous", { n: nb })}</p>
        </div>
        <section aria-labelledby="t-canaux-c4" className="cr-bloc">
          <h2 id="t-canaux-c4" className="cv-titre--section">{t("c4.canaux")}</h2>
          <div className="c4-canaux">
            <div><span className="c4-chiffre">{canaux.courriel}</span><span className="cv-doux cv-petit">{t("c4.courriel")}</span></div>
            <div><span className="c4-chiffre">{canaux.whatsapp}</span><span className="cv-doux cv-petit">{t("c4.whatsapp")}</span></div>
            {canaux.aucun > 0 && <div><span className="c4-chiffre">{canaux.aucun}</span><span className="cv-doux cv-petit">{t("c4.sansContact")}</span></div>}
          </div>
          {premier && <a href={chemins.invite(jetonInvite(ev.id, premier.code))} target="_blank" rel="noopener noreferrer" className="cr-lien">{t("c4.essai")}</a>}
        </section>
        <Groupe legende={t("c4.quand")} className="cr-bloc">
          <Case type="radio" name="quand" defaultChecked libelle={t("c4.maintenant")} />
          <Case type="radio" name="quand" disabled libelle={`${t("c4.programmer")} · ${t("c4.bientot")}`} />
        </Groupe>
        <Groupe legende={t("c4.rappels")} className="cr-bloc">
          {RAPPELS.map((r) => <Interrupteur key={r} libelle={t(`c4.r.${r}`)} actif={rappels.includes(r)} onChange={() => basculer(r)} />)}
          <p className="cv-doux cv-petit">{t("c4.rappelsAide")}</p>
        </Groupe>
      </div>

      <aside aria-labelledby="t-recap-c4" className="c4-recap">
        <h2 id="t-recap-c4" className="cv-titre--section">{t("c4.formule")}</h2>
        <Groupe legende={t("c4.choisir")} className="c4-formules">
          {FORMULES.map((f) => (
            <label key={f} className={`c4-formule${choisie === f ? " c4-formule--actif" : ""}`}>
              <span className="c4-formule__nom">
                <input type="radio" name="formule" checked={choisie === f} disabled={!achetable(f)} onChange={() => setFormule(f)} />
                {t(`formule.${f}`)}
              </span>
              <span>{achetable(f) ? prix[f] : `${prix[f]} · ${t("c4.indispo")}`}</span>
            </label>
          ))}
        </Groupe>
        {choisie && quotas[choisie] != null && nb > quotas[choisie] && <p className="cv-champ__erreur">{t("c4.depasse", { n: nb, q: quotas[choisie] })}</p>}
        <a href={chemins.tarifs()} className="cr-lien" target="_blank" rel="noopener noreferrer">{t("c4.comparer")}</a>
        {action === "envoyer" ? (
          <p className="cv-doux">{ev.plan === "gratuit" ? t("c4.gratuit", { n: ev.quota_invites }) : t("c4.formuleLigne", { nom: t(`formule.${ev.plan}`) })}</p>
        ) : (
          <dl className="c4-total">
            {/* Le prix de la formule ; le total exact (la différence si la fête
                a déjà payé une formule) est sur la page de paiement, calculé
                par le serveur. Plus de « [MONTANT] » ni de « [TOTAL] ». */}
            <dt>{t("c4.formuleLigne", { nom: t(`formule.${choisie || "essentiel"}`) })}</dt><dd>{prix[choisie] || "[PRIX]"}</dd>
          </dl>
        )}
        <Bouton variante="prune" large disabled={action === "aucune" || !nb} onClick={agir}>
          {action === "envoyer" ? t("c4.envoyer") : t("c4.payer")}
        </Bouton>
        <p className="cv-doux cv-petit">{t("c4.securise")}</p>
      </aside>

      <PiedEtape n={4} onRetour={onRetour} aide={t("cr.ajoutApres")} />
    </div>
  );
}
