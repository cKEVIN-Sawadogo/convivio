// LES TROIS FORMULES DES MAQUETTES (Essentiel, Signature, Prestige),
// décisions 12 et 10 de l'ADR-007, et règle de Christian : aucune formule
// mise en avant, les trois ont le même poids.
//
// Le prix d'Essentiel et de Prestige vient de la grille du serveur
// (/api/tarifs, la grille qui débite la carte). Signature est nouvelle : son
// prix vient de valeurs/valeurs.json ; vide, elle s'affiche « [PRIX] ».
import { useEffect, useState } from "react";
import { deviseDuVisiteur, formaterPrix, grilleTarifaire } from "../tarifs";
import { valeur } from "../valeurs";

export const FORMULES = ["essentiel", "signature", "prestige"];

/** Le prix affiché d'une formule, ou « [PRIX] » s'il n'est pas décidé. */
export function prixFormule(cle, grille, devise, langue) {
  if (cle === "signature") {
    const v = valeur(`prix.formules.signature.prix_${String(devise).toLowerCase()}`);
    return v == null || v === "" ? "[PRIX]" : formaterPrix(Number(v), devise, langue);
  }
  const plan = (grille?.plans || []).find((p) => p.id === cle);
  const montant = plan?.prix?.[devise];
  return montant == null ? "[PRIX]" : formaterPrix(montant, devise, langue);
}

/** Les prix des trois formules dans la devise du visiteur. */
export function usePrixFormules(langue) {
  const [prix, setPrix] = useState({ essentiel: "[PRIX]", signature: "[PRIX]", prestige: "[PRIX]" });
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

/** Le nombre d'invités d'une formule : la grille du serveur, ou valeurs.json pour Signature. */
export function quotaFormule(cle, grille) {
  if (cle === "signature") {
    const v = valeur("prix.formules.signature.invites");
    return v == null || v === "" ? null : Number(v);
  }
  const q = (grille?.plans || []).find((p) => p.id === cle)?.quota;
  return q == null ? null : q;
}

/** Prix ET quotas des trois formules, dans la devise du visiteur. */
export function useFormules(langue) {
  const [etat, setEtat] = useState({ prix: { essentiel: "[PRIX]", signature: "[PRIX]", prestige: "[PRIX]" }, quotas: {} });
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
