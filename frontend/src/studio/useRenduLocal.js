// LE RENDU INSTANTANÉ — la carte dessinée dans le navigateur (ADR-005).
//
// Trois états, et le troisième n'est pas une erreur :
//
//   « chargement »   fabric et le module partagé arrivent (un chunk à part) ;
//   « pret »         chaque modification redessine la carte, sans réseau ;
//   « indisponible » le moteur n'a pas pu démarrer, OU une police de la carte
//                    ne s'applique pas. L'appelant retombe alors sur l'aperçu
//                    SERVEUR : lent, mais juste. On préfère une carte vraie
//                    toutes les 400 ms à une carte fausse en continu — une
//                    police de repli déplace chaque retour à la ligne.
//
// Les règles du chemin serveur valent ici aussi : un rendu à la fois, la
// DERNIÈRE demande gagne, et un échec n'efface pas la carte affichée.
import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE, fetchImageObjectURL } from "../api/client";
import { personnaliser, registreDepuisPalette } from "./personnaliser";
import { creerChargeur, environnementNavigateur, policesDe } from "./polices";
import { clesImages, rendreCarte, ressourcesDepuisPalette } from "./moteur";

// Le moteur n'entre que dans le chunk de cette page, et seulement quand elle
// en a besoin : ni le tableau de bord, ni un invité ne le téléchargent.
const chargerMoteur = () => Promise.all([import("fabric"), import("@moteur-carte")]);

/**
 * La seule forme de clé que le studio sait aller chercher : une image
 * déposée pour CET événement (`studio.deposer_image`). Le serveur revérifie
 * (`/carte/images/<nom>`, locataire et nom) ; ceci évite d'émettre une
 * requête qu'il refuserait.
 */
export function nomImage(id, cle) {
  const prefixe = `${id}/carte/`;
  if (!cle.startsWith(prefixe)) return null;
  const nom = cle.slice(prefixe.length);
  return /^[0-9a-f]{32}\.jpg$/.test(nom) ? nom : null;
}

export default function useRenduLocal({ id, doc, face, palette, personnalisation, largeurPx, canvasRef }) {
  const [etat, setEtat] = useState("chargement");
  const [raison, setRaison] = useState("");
  const [erreur, setErreur] = useState("");
  const [ajustements, setAjustements] = useState([]);
  const [dessine, setDessine] = useState(false);

  const outilsRef = useRef(null);
  const imagesRef = useRef(new Map());    // clé → Promise<url d'objet>
  const demandeRef = useRef(null);
  const enVolRef = useRef(false);
  const vivantRef = useRef(true);

  const demarrer = useCallback(async () => {
    setEtat("chargement");
    try {
      if (typeof window.FontFace !== "function" || !document.fonts) {
        throw new Error("chargement de polices non pris en charge par ce navigateur");
      }
      if (!outilsRef.current) {
        const [fabric, moteur] = await chargerMoteur();
        outilsRef.current = {
          fabric, moteur,
          charger: creerChargeur(environnementNavigateur(API_BASE)),
          ressources: ressourcesDepuisPalette(palette),
          registre: registreDepuisPalette(palette),
        };
      }
      if (vivantRef.current) { setRaison(""); setEtat("pret"); }
    } catch (e) {
      if (vivantRef.current) { setRaison(String(e?.message || e)); setEtat("indisponible"); }
    }
  }, [palette]);

  useEffect(() => {
    vivantRef.current = true;
    demarrer();
    return () => { vivantRef.current = false; };
  }, [demarrer]);

  useEffect(() => () => {
    for (const p of imagesRef.current.values()) {
      p.then((u) => URL.revokeObjectURL(u)).catch(() => {});
    }
  }, []);

  const image = useCallback((cle) => {
    if (!imagesRef.current.has(cle)) {
      const nom = nomImage(id, cle);
      const p = nom
        ? fetchImageObjectURL(`/api/evenements/${id}/carte/images/${nom}`)
        : Promise.reject(new Error("image hors de cet événement"));
      // Un échec ne reste pas en cache : une coupure ne doit pas condamner
      // la photo pour la session.
      p.catch(() => imagesRef.current.delete(cle));
      imagesRef.current.set(cle, p);
    }
    return imagesRef.current.get(cle);
  }, [id]);

  const pomper = useCallback(async () => {
    if (enVolRef.current || !demandeRef.current) return;
    const d = demandeRef.current;
    demandeRef.current = null;
    enVolRef.current = true;
    const o = outilsRef.current;
    let r = null;
    try {
      const { valeurs = {}, langue = "fr" } = d.personnalisation || {};
      const perso = personnaliser(d.doc, d.face, valeurs, langue, o.registre);
      const { polices } = policesDe([perso], palette.polices || []);
      const { echecs, nouvelles } = await o.charger(polices);
      if (echecs.length) {
        // Une police qui ne s'applique pas n'est pas une erreur de CE rendu :
        // c'est le rendu local entier qui n'est plus digne de confiance.
        setRaison(echecs.map((e) => `${e.jeton} : ${e.raison}`).join(" ; "));
        setEtat("indisponible");
        return;
      }
      // LE CACHE DE CHASSES DE FABRIC. fabric mémorise la largeur de chaque
      // caractère par famille, et ne l'oublie jamais. Une mesure prise un
      // jour avec une fonte de repli resterait fausse pour toute la session.
      // On ne mesure qu'après chargement, mais on vide quand même à chaque
      // police nouvelle : c'est gratuit, et la règle ne dépend plus de
      // l'ordre des appels.
      if (nouvelles) o.fabric.cache?.clearFontCache?.();
      const images = Object.fromEntries(await Promise.all(
        clesImages(perso, d.face).map(async (c) => [c, await image(c)])));
      r = await rendreCarte({
        fabric: o.fabric, moteur: o.moteur,
        creerCanevas: () => document.createElement("canvas"),
        document: d.doc, face: d.face, ressources: o.ressources, registre: o.registre,
        personnalisation: d.personnalisation, images, largeurPx: d.largeurPx,
      });
      const visible = canvasRef.current;
      if (visible && vivantRef.current) {
        // D'un seul coup : la carte précédente reste à l'écran jusqu'ici.
        visible.width = r.largeur;
        visible.height = r.hauteur;
        visible.getContext("2d").drawImage(r.element, 0, 0);
        setAjustements(r.ajustements);
        setDessine(true);
        setErreur("");
      }
    } catch (e) {
      // ON N'EFFACE RIEN : la dernière carte dessinée reste à l'écran.
      if (vivantRef.current) setErreur(String(e?.message || e));
    } finally {
      r?.liberer();
      enVolRef.current = false;
      if (demandeRef.current && vivantRef.current) pomper();
    }
  }, [palette, image, canvasRef]);

  useEffect(() => {
    if (etat !== "pret" || !largeurPx) return;
    demandeRef.current = { doc, face, personnalisation, largeurPx };
    pomper();
  }, [etat, doc, face, personnalisation, largeurPx, pomper]);

  return { etat, raison, erreur, ajustements, dessine, reessayer: demarrer };
}
