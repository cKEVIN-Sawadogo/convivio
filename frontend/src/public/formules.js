// LES TROIS FORMULES DES MAQUETTES (Essentiel, Signature, Prestige),
// décisions 12 et 10 de l'ADR-007, et règle de Christian : aucune formule
// mise en avant, les trois ont le même poids.
//
// Les prix et les quotas des trois formules viennent de la grille du serveur
// (/api/tarifs, la grille qui débite la carte). Décision 21 (2026-11-12) :
// Signature y est entrée ; elle ne vient plus de valeurs.json. Un prix
// absent de la grille s'affiche « [PRIX] » et la formule ne s'achète pas.
import { useEffect, useState } from "react";
import { deviseDuVisiteur, formaterPrix, grilleTarifaire } from "../tarifs";

export const FORMULES = ["essentiel", "signature", "prestige"];

/** Le prix affiché d'une formule, ou « [PRIX] » s'il n'est pas décidé. */
export function prixFormule(cle, grille, devise, langue) {
  const plan = (grille?.plans || []).find((p) => p.id === cle);
  const montant = plan?.prix?.[devise];
  return montant == null ? "[PRIX]" : formaterPrix(montant, devise, langue);
}

/** Les prix des trois formules dans la devise du visiteur. */
// Pendant le chargement : « … », jamais « [PRIX] » (qui ne sert qu'à dire
// « pas de prix dans la grille », et rend la formule non achetable).
export function usePrixFormules(langue) {
  const [prix, setPrix] = useState({ essentiel: "…", signature: "…", prestige: "…" });
  useEffect(() => {
    let vivant = true;
    grilleTarifaire().then((g) => {
      if (!vivant) return;
      const devise = deviseDuVisiteur(g);
      setPrix(Object.fromEntries(FORMULES.map((f) => [f, prixFormule(f, g, devise, langue)])));
    });
    return () => { vivant = false; };
  }, [langue]);
  return prix;
}

/** Le nombre d'invités d'une formule, selon la grille du serveur. */
export function quotaFormule(cle, grille) {
  const q = (grille?.plans || []).find((p) => p.id === cle)?.quota;
  return q == null ? null : q;
}

/** Prix ET quotas des trois formules, dans la devise du visiteur. */
export function useFormules(langue) {
  const [etat, setEtat] = useState({ prix: { essentiel: "…", signature: "…", prestige: "…" }, quotas: {} });
  useEffect(() => {
    let vivant = true;
    grilleTarifaire().then((g) => {
      if (!vivant) return;
      const devise = deviseDuVisiteur(g);
      setEtat({
        prix: Object.fromEntries(FORMULES.map((f) => [f, prixFormule(f, g, devise, langue)])),
        quotas: Object.fromEntries(FORMULES.map((f) => [f, quotaFormule(f, g)])),
      });
    });
    return () => { vivant = false; };
  }, [langue]);
  return etat;
}
