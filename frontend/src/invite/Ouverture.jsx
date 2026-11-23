// L'OUVERTURE DE LA PAGE INVITÉ (ADR-010 §9, validée par Christian le
// 2026-11-19 sur le prototype) : une animation par fête, jouée à la première
// visite seulement (Invitation.jsx le décide).
//
// Les règles, pour toutes : un seul geste (toucher, Entrée, Espace — c'est un
// vrai <button>) ; « Passer » toujours là ; moins de deux secondes ; aucun
// son ; un simple fondu si le téléphone demande moins de mouvement.
// L'hommage ne demande AUCUN geste : une lumière, le nom, puis la carte.
import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n";
import { rendreLeResteInerte } from "../ui/modale";
import "./page.css";

export const DUREES = { enveloppe: 1600, bougie: 1300, voile: 1300, rideau: 1250, pagne: 1600, parchemin: 1500, lumiere: 1900 };

const mouvementReduit = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Dessin({ type, sceau }) {
  switch (type) {
    case "enveloppe":
      return (
        <div className="pg-env" aria-hidden="true">
          <div className="pg-env__dos" /><div className="pg-env__lettre" /><div className="pg-env__poche" />
          <div className="pg-env__rabat" /><div className="pg-env__sceau">{sceau}</div>
        </div>
      );
    case "bougie":
      return <div className="pg-bougie" aria-hidden="true"><div className="pg-bougie__cire" /><div className="pg-bougie__meche" /><div className="pg-bougie__fumee" /><div className="pg-bougie__flamme" /></div>;
    case "pagne":
      return <div className="pg-pagne" aria-hidden="true"><div className="pg-pagne__pan" /><div className="pg-pagne__pan pg-pagne__pan--2" /><div className="pg-pagne__pan pg-pagne__pan--3" /></div>;
    case "parchemin":
      return <div className="pg-parchemin" aria-hidden="true"><div className="pg-parchemin__rouleau" /><div className="pg-parchemin__ruban" /><div className="pg-parchemin__feuille" /></div>;
    default:
      return null;
  }
}

// La vraie page invité (son espace a un <main>) — et non l'aperçu incrusté
// dans la création, où la page autour doit rester maîtresse du focus.
function surLaPageInvite(el) {
  const espace = el?.closest(".cv-invite");
  return !!espace && !!espace.querySelector(":scope > .cv-invite__colonne > main");
}

export default function Ouverture({ type, prenom, sceau, nom, onOuverte }) {
  const { t } = useT();
  const [ouvre, setOuvre] = useState(false);
  const bouton = useRef(null);
  const seuil = useRef(null);
  // Accessibilité (2026-11-23, outils/audit-acces.mjs) : l'enveloppe couvre
  // l'écran ; derrière, les onglets restaient atteignables au clavier. Sur la
  // VRAIE page invité seulement (son espace a un <main>) : dans l'aperçu de
  // la création (incrusté), la page autour doit rester utilisable.
  // Dans l'aperçu, ce n'est PAS une boîte de dialogue : se déclarer modale
  // y ferait ignorer toute la page de création par un lecteur d'écran
  // (défaut de la première version de ce correctif, même audit).
  const [modale, setModale] = useState(false);
  useEffect(() => {
    if (!surLaPageInvite(seuil.current)) return undefined;
    setModale(true);
    return rendreLeResteInerte(seuil.current);
  }, []);
  const fini = useRef(false);
  const terminer = () => { if (!fini.current) { fini.current = true; onOuverte(); } };
  const duree = (d) => (mouvementReduit() ? 60 : d);

  useEffect(() => {
    if (type === "lumiere") {
      // L'hommage vient seul : rien à toucher.
      setOuvre(true);
      const m = setTimeout(terminer, duree(DUREES.lumiere));
      return () => clearTimeout(m);
    }
    // Le focus sur « Ouvrir » : sur la VRAIE page invité seulement. Dans
    // l'aperçu de la création, il volait le focus de la page autour (le titre
    // de l'étape) — vu par outils/audit-usage.mjs, 2026-11-23.
    if (surLaPageInvite(seuil.current)) bouton.current?.focus();
    return undefined;
  }, [type]); // eslint-disable-line react-hooks/exhaustive-deps

  const ouvrir = () => {
    if (ouvre) return;
    setOuvre(true);
    setTimeout(terminer, duree(DUREES[type] || 0));
  };

  const pour = prenom ? t("pg.pour", { prenom }) : t("pg.pourVous");
  return (
    <div ref={seuil} className={`pg-seuil pg-seuil--${type}${ouvre ? " pg-ouvre" : ""}`} data-testid="ouverture"
      {...(modale ? { role: "dialog", "aria-modal": "true", "aria-labelledby": "pg-seuil-titre" } : {})}>
      {/* Le titre de l'écran (un seul h1 par page) : l'enveloppe en est un —
          sur la vraie page seulement ; l'aperçu vit sous le h1 de la création. */}
      {modale && <h1 id="pg-seuil-titre" className="cv-invisible">{nom}</h1>}
      {type === "voile" && <div className="pg-voile" aria-hidden="true" />}
      {type === "rideau" && <><div className="pg-rideau pg-rideau--g" aria-hidden="true" /><div className="pg-rideau pg-rideau--d" aria-hidden="true" /></>}
      {type === "lumiere" ? (
        <div className="pg-hommage" role="status"><div className="pg-lumiere" aria-hidden="true" /><p className="pg-hommage__nom">{nom}</p></div>
      ) : (
        <>
          <button ref={bouton} type="button" className="pg-ouvrir" onClick={ouvrir} aria-label={`${t("pg.ouvrir")} — ${pour}`}>
            <Dessin type={type} sceau={sceau} />
            <span className="pg-pour">{pour}</span>
            <span className="pg-toucher">{t(`pg.toucher.${type}`)}</span>
          </button>
          <button type="button" className="pg-passer" onClick={terminer}>{t("pg.passer")}</button>
        </>
      )}
    </div>
  );
}
