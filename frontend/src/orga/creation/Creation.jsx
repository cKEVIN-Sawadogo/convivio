// LA CRÉATION D'UNE FÊTE (maquettes Creation-1 à 4, Paiement, Paiement-confirme ;
// ADR-007 phase 3).
//
//   /creer/fete                 étape 1, fête pas encore créée
//   /creer/:id/:etape           fete | carte | invites | envoi | paiement | confirmation
//
// La fête est créée en quittant l'étape 1 ; ensuite tout s'enregistre au fil
// de l'eau (l'en-tête dit « Brouillon enregistré »). La dernière étape franchie
// est notée (`creation_etape`) : « Reprendre » dans Mes fêtes y ramène.
import "./creation.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useT } from "../../i18n";
import { api } from "../../api/client";
import { EspaceCompte, chemins } from "../../ui";
import { Chargement, Introuvable } from "../../etats/Etats";
import { ETAPES, ETAPES_FIN } from "./logique";
import EtapeFete from "./EtapeFete";
import EtapeCarte from "./EtapeCarte";
import EtapeInvites from "./EtapeInvites";
import EtapeEnvoi from "./EtapeEnvoi";
import Paiement from "./Paiement";
import Confirmation from "./Confirmation";

function Etapes({ etape, id, accessible }) {
  const { t } = useT();
  const nav = useNavigate();
  const i = ETAPES.indexOf(etape);
  return (
    <nav aria-label={t("cr.etapes")} className="cr-etapes" tabIndex={0}>
      {/* Audit visuel (2026-11-21) : elle défile à l'horizontale sur un petit
          écran ; le clavier doit pouvoir y venir (WCAG 2.1.1, règle axe
          scrollable-region-focusable). */}
      <ol>
        {ETAPES.map((e, n) => {
          const etat = n < i ? "fait" : n === i ? "actif" : "avenir";
          const cliquable = id && accessible && n !== i && (n < i || n <= accessible);
          return (
            <li key={e} className={`cr-etape cr-etape--${etat}`}>
              <button type="button" disabled={!cliquable} aria-current={n === i ? "step" : undefined}
                onClick={() => cliquable && nav(chemins.creation(id, e))}>
                <span className="cr-etape__num" aria-hidden="true">{n + 1}</span>{t(`cr.e.${e}`)}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export default function Creation() {
  const { t } = useT();
  const { id, etape: etapeUrl } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const etape = id ? etapeUrl || "fete" : "fete";
  const [ev, setEv] = useState(null);
  const [introuvable, setIntrouvable] = useState(false);
  const [enregistre, setEnregistre] = useState("");

  // Accessibilité et utilisabilité (2026-11-23, outils/audit-usage.mjs) : à
  // chaque nouvelle étape, le focus va sur SON titre. Sans cela, il repartait
  // du haut de page : au clavier, on retraversait l'en-tête et les étapes
  // (58 Tab pour créer une fête), et un lecteur d'écran n'annonçait pas
  // qu'on avait changé d'étape. Pas au premier affichage (arrivée normale).
  const etapeAnnoncee = useRef(etape);
  useEffect(() => {
    if (etapeAnnoncee.current === etape) return;
    const titre = document.querySelector("main h1");
    if (!titre) return;
    titre.setAttribute("tabindex", "-1");
    titre.focus();
    etapeAnnoncee.current = etape;
  }, [etape, ev]);

  useEffect(() => {
    if (!id) { setEv(null); return; }
    api.voirEvenement(id).then(setEv).catch(() => setIntrouvable(true));
  }, [id]);

  // Enregistre des champs de la fête ; renvoie la fête à jour (ou lève).
  const enregistrer = useCallback(async (champs) => {
    setEnregistre(t("cr.enregistrement"));
    const nouveau = await api.modifierEvenement(id, champs);
    setEv(nouveau);
    setEnregistre(t("cr.enregistre"));
    return nouveau;
  }, [id, t]);

  // Passe à une étape et note la dernière franchie (pour « Reprendre »).
  const aller = useCallback(async (suivante, idFete = id) => {
    if (ETAPES.includes(suivante) && idFete) {
      try { await api.modifierEvenement(idFete, { creation_etape: suivante }); } catch { /* sans gravité */ }
    }
    nav(chemins.creation(idFete, suivante));
    window.scrollTo(0, 0);
  }, [id, nav]);

  if (introuvable) return <Introuvable />;
  if (![...ETAPES, ...ETAPES_FIN].includes(etape)) return <Introuvable />;
  const titre = ev ? [ev.nom_marie, ev.nom_mariee].filter(Boolean).join(" & ") || ev.titre : "";
  const atteinte = ev ? Math.max(ETAPES.indexOf(ev.creation_etape), ETAPES.indexOf(etape)) : 0;
  const fin = ETAPES_FIN.includes(etape);

  return (
    <EspaceCompte className="cr" libelle={titre || t("cr.nouvelle")} etat={enregistre || (ev ? t("cr.enregistre") : "")}
      sousBarre={!fin && <Etapes etape={etape} id={id} accessible={atteinte} />}>
      {id && !ev ? <Chargement quoi={t("cr.nouvelle")} blocs={2} /> : (
        <>
          {etape === "fete" && <EtapeFete ev={ev} params={params} onCree={(nouveau) => aller("carte", nouveau.id)} onEnregistrer={enregistrer} onSuivant={() => aller("carte")} />}
          {etape === "carte" && <EtapeCarte ev={ev} onEnregistrer={enregistrer} onRetour={() => aller("fete")} onSuivant={() => aller("invites")} />}
          {etape === "invites" && <EtapeInvites ev={ev} onRetour={() => aller("carte")} onSuivant={() => aller("envoi")} />}
          {etape === "envoi" && <EtapeEnvoi ev={ev} params={params} onEnregistrer={enregistrer} onRetour={() => aller("invites")} />}
          {etape === "paiement" && <Paiement ev={ev} params={params} />}
          {etape === "confirmation" && <Confirmation ev={ev} />}
        </>
      )}
    </EspaceCompte>
  );
}

/** Le pied collant des étapes : où l'on en est, et le bouton pour avancer. */
export function PiedEtape({ n, onRetour, onSuivant, libelle, desactive, aide }) {
  const { t } = useT();
  return (
    <div className="cr-pied">
      <div className="cr-pied__contenu">
        {onRetour ? <button type="button" className="cv-bouton cv-bouton--lien" onClick={onRetour}>{t("cr.retour")}</button>
          : <span className="cv-doux cv-petit">{t("cr.etapeSur", { n })}</span>}
        {aide && <span className="cv-doux cv-petit cr-pied__aide">{aide}</span>}
        {onSuivant && <button type="button" className="cv-bouton cv-bouton--prune cr-pied__suivant" disabled={desactive} onClick={onSuivant}>{libelle}</button>}
      </div>
    </div>
  );
}
