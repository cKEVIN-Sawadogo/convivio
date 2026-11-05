// L'ÉTAT D'UNE CARTE EN COURS D'ÉDITION — partagé par les deux éditeurs.
//
// Extrait d'`EditeurCarte` le 2026-10-29 (ADR-005, P0). Le studio plein écran
// et l'éditeur en panneau vivent côte à côte jusqu'à la fin de P1 ; s'ils
// tenaient chacun leur pile d'annulation et leur enregistrement, le défaut
// corrigé dans l'un (l'annulation qui empilait `null`, 2026-10-28) resterait
// dans l'autre. Les gestes, l'annulation, l'enregistrement et le conflit
// vivent donc ICI, une fois. Ce que chaque éditeur garde pour lui, c'est sa
// façon de MONTRER la carte : rendu serveur pour le panneau, rendu navigateur
// pour le studio.
//
// `version` augmente à chaque modification ACHEVÉE (fin de geste, annulation,
// rétablissement). L'éditeur qui rend par le serveur s'y abonne pour ne pas
// demander un rendu par pixel parcouru ; celui qui rend dans le navigateur
// suit `doc` directement, ce qui lui fait suivre le doigt.
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import { arrondi, propre } from "./geometrie";
import * as ops from "./operations";

export const PILE_MAX = 50;

const copie = (o) => JSON.parse(JSON.stringify(o));

export default function useEditionCarte({ id, etat, onEnregistre }) {
  const [doc, setDoc] = useState(() => copie(etat.document));
  const [majLe, setMajLe] = useState(etat.maj_le);
  const [zone, setZone] = useState(etat.zone_interdite || null);
  const [face, setFaceBrute] = useState(etat.zone_interdite?.face || "recto");
  const [selection, setSelection] = useState(null);
  const [avertissements, setAvertissements] = useState(etat.avertissements || []);

  const [sale, setSale] = useState(false);
  const [enregistre, setEnregistre] = useState(false);
  const [conflit, setConflit] = useState("");
  const [erreur, setErreur] = useState("");
  const [version, setVersion] = useState(0);

  const [pile, setPile] = useState([]);
  const [refait, setRefait] = useState([]);
  const baseRef = useRef(null);        // le document AVANT le geste en cours
  const docRef = useRef(doc);
  docRef.current = doc;

  const objets = doc.faces?.[face]?.objets || [];

  const setFace = useCallback((f) => { setSelection(null); setFaceBrute(f); }, []);

  const salir = () => { setSale(true); setEnregistre(false); };

  // --- Les modifications ----------------------------------------------------

  const changer = useCallback((index, neuf) => {
    if (baseRef.current === null) baseRef.current = copie(docRef.current);
    setDoc((d) => {
      const n = copie(d);
      n.faces[face].objets[index] = neuf;
      return n;
    });
    salir();
  }, [face]);

  const gesteFini = useCallback(() => {
    // LA VALEUR EST LUE ICI, PAS DANS LA FONCTION DE MISE À JOUR.
    //
    // C'était `setPile((p) => [...p, baseRef.current])` suivi de
    // `baseRef.current = null`. React n'exécute la fonction de mise à jour
    // qu'au rendu suivant — APRÈS la remise à `null`. Chaque geste empilait
    // donc `null`, et la première annulation remplaçait la carte par `null` :
    // l'éditeur entier s'effondrait. L'annulation n'a jamais fonctionné entre
    // son déploiement et le 2026-10-28, où un test du geste complet l'a
    // trouvée. Même famille de piège que celui documenté sous `annuler`.
    const base = baseRef.current;
    if (base) {
      baseRef.current = null;
      setPile((p) => [...p, base].slice(-PILE_MAX));
      setRefait([]);
    }
    setVersion((v) => v + 1);
  }, []);

  // AUCUN EFFET DE BORD DANS UN `setState(fn)`.
  //
  // Première écriture : `setPile(p => { setRefait(...); setDoc(...); ... })`.
  // Ça marche — jusqu'au mode strict de React 18, qui appelle DEUX FOIS les
  // fonctions de mise à jour pour débusquer exactement ce genre de code. La
  // pile de rétablissement aurait reçu deux entrées par annulation, et le
  // rendu aurait été programmé deux fois.
  // ABANDONNER LE GESTE OUVERT, ET LUI SEUL. Échap dans la zone d'écriture
  // sur la carte (P1·a) : la frappe s'en va. Sans geste ouvert — on a ouvert
  // la zone puis Échap sans rien taper — RIEN ne se passe : appeler
  // `annuler` ici défairait le geste d'AVANT (l'ajout du texte, par exemple),
  // que personne n'a demandé à défaire. L'abandon passe par la pile de
  // rétablissement : ce n'est pas une perte, « Rétablir » rend la frappe.
  const abandonner = useCallback(() => {
    const ouvert = baseRef.current;
    if (!ouvert) return false;
    baseRef.current = null;
    setDoc(ouvert);
    setRefait([...refait, copie(docRef.current)].slice(-PILE_MAX));
    salir();
    setVersion((v) => v + 1);
    return true;
  }, [refait]);

  const annuler = useCallback(() => {
    // UN GESTE ENCORE OUVERT s'annule en premier. Ctrl+Z pendant qu'on tape
    // (le champ n'a pas encore été quitté) doit défaire la FRAPPE — pas le
    // geste d'avant en gardant la frappe orpheline, dont la base traînerait
    // ensuite dans le geste suivant.
    if (abandonner()) return;
    if (!pile.length) return;
    setDoc(pile[pile.length - 1]);
    setPile(pile.slice(0, -1));
    setRefait([...refait, copie(docRef.current)].slice(-PILE_MAX));
    salir();
    setVersion((v) => v + 1);
  }, [pile, refait, abandonner]);

  const refaire = useCallback(() => {
    if (!refait.length) return;
    setDoc(refait[refait.length - 1]);
    setRefait(refait.slice(0, -1));
    setPile([...pile, copie(docRef.current)].slice(-PILE_MAX));
    salir();
    setVersion((v) => v + 1);
  }, [pile, refait]);

  // --- L'enregistrement -----------------------------------------------------

  const enregistrer = useCallback(async () => {
    try {
      const neuf = await api.carteEnregistrer(id, docRef.current, majLe);
      setMajLe(neuf.maj_le);
      setZone(neuf.zone_interdite || null);
      setAvertissements(neuf.avertissements || []);
      setSale(false);
      setEnregistre(true);
      onEnregistre && onEnregistre(neuf);
      return true;
    } catch (e) {
      // 409 : quelqu'un d'autre a écrit. On ne réessaie PAS en écrasant.
      if (/409|conflit|modifi/i.test(e.message)) setConflit(e.message);
      else setErreur(e.message);
      return false;
    }
  }, [id, majLe, onEnregistre]);

  // Ctrl/Cmd+Z, Ctrl/Cmd+Maj+Z, Ctrl/Cmd+S — ce que la main fait sans y
  // penser. Dépendances explicites : sans elles, l'écouteur serait réinstallé
  // à chaque rendu, c'est-à-dire à chaque millimètre parcouru.
  useEffect(() => {
    const auClavier = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === "z") { e.preventDefault(); if (e.shiftKey) refaire(); else annuler(); }
      else if (k === "y") { e.preventDefault(); refaire(); }
      else if (k === "s") { e.preventDefault(); if (sale) enregistrer(); }
    };
    window.addEventListener("keydown", auClavier);
    return () => window.removeEventListener("keydown", auClavier);
  }, [annuler, refaire, enregistrer, sale]);

  // On ne surprend jamais l'utilisateur avec une perte (EXCELLENCE.md §2).
  useEffect(() => {
    if (!sale) return undefined;
    const avant = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", avant);
    return () => window.removeEventListener("beforeunload", avant);
  }, [sale]);

  // --- La photo (lot 2.1) ---------------------------------------------------
  //
  // L'emplacement est inséré AU FOND de la pile (indice 0), pas au-dessus :
  // posé au-dessus, il masquerait le texte qu'il recouvre, sans bruit. Au
  // fond, il ne cache rien, et le serveur signale tout texte posé dessus
  // (registre B, `_textes_sur_photos`).
  const [depot, setDepot] = useState(false);

  const ajouterPhoto = useCallback(() => {
    const f = docRef.current.format;
    const m = f.marge ?? 6;
    baseRef.current = copie(docRef.current);
    setDoc((d) => {
      const n = copie(d);
      n.faces[face].objets.unshift({
        t: "image", cle: "", x: m, y: m,
        largeur: propre(arrondi(f.largeur - 2 * m)),
        hauteur: propre(arrondi(f.hauteur * 0.35)),
        cadrage: "couvrir", zoom: 1, decalage_x: 50, decalage_y: 50, opacite: 1,
      });
      return n;
    });
    setSelection(0);
    salir();
    gesteFini();
  }, [face, gesteFini]);

  const deposer = useCallback(async (fichier) => {
    if (!fichier || selection === null) return;
    setDepot(true);
    try {
      // Le serveur renvoie une CLÉ, il ne touche pas au document : la clé
      // entre dans la copie de travail comme n'importe quel geste, et repart
      // au serveur à l'enregistrement, par `valider`.
      const r = await api.carteImage(id, fichier);
      if (baseRef.current === null) baseRef.current = copie(docRef.current);
      changer(selection, { ...docRef.current.faces[face].objets[selection], cle: r.cle });
      gesteFini();
    } catch (e) {
      setErreur(e.message);
    } finally {
      setDepot(false);
    }
  }, [id, selection, face, changer, gesteFini]);

  // On ne retire que les PHOTOS : ce sont les seuls éléments que l'éditeur
  // sait ajouter (supprimer un texte arrive avec P1).
  const retirer = useCallback(() => {
    if (selection === null || objets[selection]?.t !== "image") return;
    baseRef.current = copie(docRef.current);
    setDoc((d) => {
      const n = copie(d);
      n.faces[face].objets.splice(selection, 1);
      return n;
    });
    setSelection(null);
    salir();
    gesteFini();
  }, [selection, objets, face, gesteFini]);

  // Un réglage continu : la valeur suit le doigt, la fin du geste attend le
  // relâchement — sinon un curseur glissé ferait un geste par pixel.
  const regler = useCallback((cle, fini) => (e, v) => {
    if (selection === null) return;
    if (baseRef.current === null) baseRef.current = copie(docRef.current);
    changer(selection, { ...docRef.current.faces[face].objets[selection], [cle]: v });
    if (fini) gesteFini();
  }, [selection, face, changer, gesteFini]);

  // Une valeur tapée au clavier, en millimètres, au dixième. C'est le seul
  // moyen d'atteindre une hauteur de ZÉRO, que les filets des structures
  // utilisent et que les poignées s'interdisent volontairement.
  const saisir = useCallback((cle, brut) => {
    const v = Number(brut);
    if (selection === null || !Number.isFinite(v)) return;
    if (baseRef.current === null) baseRef.current = copie(docRef.current);
    changer(selection, { ...docRef.current.faces[face].objets[selection],
                         [cle]: propre(arrondi(v)) });
    gesteFini();
  }, [selection, face, changer, gesteFini]);

  // --- Les opérations du studio plein écran (P1) ----------------------------
  //
  // Une opération pure (`operations.js`) devient UN geste : un pas
  // d'annulation, la sélection qui suit l'objet. Une opération sans effet
  // (bornes, limite d'éléments) renvoie le MÊME document : rien n'est empilé,
  // et « Annuler » n'annule pas un geste qui n'a rien fait.
  const appliquer = useCallback((operation) => {
    const avant = docRef.current;
    const { doc: apres, index } = operation(avant);
    if (apres === avant) return false;
    // Une frappe encore ouverte se CLÔT d'abord : sans ça, sa base serait
    // écrasée par celle de l'opération, et la frappe fondue dedans — un seul
    // « Annuler » défaisant les deux.
    if (baseRef.current !== null) gesteFini();
    baseRef.current = copie(avant);
    setDoc(apres);
    setSelection(index);
    salir();
    gesteFini();
    return true;
  }, [gesteFini]);

  const ajouterTexte = useCallback((palette, contenu) =>
    appliquer((d) => ops.ajouterTexte(d, face, palette, contenu)), [appliquer, face]);
  const dupliquer = useCallback(() =>
    appliquer((d) => ops.dupliquer(d, face, selection)), [appliquer, face, selection]);
  const supprimer = useCallback(() =>
    appliquer((d) => ops.supprimer(d, face, selection)), [appliquer, face, selection]);
  const deplacerCalque = useCallback((sens) =>
    appliquer((d) => ops.deplacerCalque(d, face, selection, sens)), [appliquer, face, selection]);

  // Modifier l'objet sélectionné. `fini` : le geste s'achève (un pas
  // d'annulation). Une frappe au clavier n'est PAS un geste fini — sinon
  // « Annuler » retirerait une lettre à la fois ; le champ appelle
  // `gesteFini` quand on le quitte.
  const modifier = useCallback((patch, fini = true) => {
    if (selection === null) return;
    if (baseRef.current === null) baseRef.current = copie(docRef.current);
    changer(selection, { ...docRef.current.faces[face].objets[selection], ...patch });
    if (fini) gesteFini();
  }, [selection, face, changer, gesteFini]);

  const vides = Object.values(doc.faces || {})
    .reduce((n, f) => n + f.objets.filter((o) => o.t === "image" && !o.cle).length, 0);

  return {
    doc, face, setFace, objets, selection, setSelection,
    objet: selection !== null ? objets[selection] : null,
    zone, avertissements, setAvertissements, vides,
    sale, enregistre, conflit, setConflit, erreur, setErreur, version,
    peutAnnuler: pile.length > 0 || baseRef.current !== null, peutRefaire: refait.length > 0,
    changer, gesteFini, annuler, abandonner, refaire, enregistrer,
    depot, ajouterPhoto, deposer, retirer, regler, saisir,
    ajouterTexte, dupliquer, supprimer, deplacerCalque, modifier,
  };
}
