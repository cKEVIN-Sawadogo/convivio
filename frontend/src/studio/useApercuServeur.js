// L'APERÇU PAR LE SERVEUR — le chemin lent, et vrai.
//
// Extrait d'`EditeurCarte` le 2026-10-29 : l'éditeur en panneau ne montre la
// carte que par lui, et le studio plein écran y retombe quand le rendu
// navigateur est indisponible (fabric non chargé, police non appliquée).
// Une seule implémentation de ses trois règles :
//
//   · UNE requête en vol ; un geste qui arrive pendant la fait refaire, et la
//     DERNIÈRE demande gagne — les intermédiaires, personne ne les verra ;
//   · 400 ms après la dernière modification ACHEVÉE (`version`), jamais une
//     par pixel parcouru : un aperçu est un rendu Node complet, l'appel le
//     plus cher du produit ;
//   · un échec n'EFFACE RIEN : la dernière image valable reste à l'écran
//     (EXCELLENCE.md §2, fiabilité dégradée).
import { useCallback, useEffect, useRef, useState } from "react";
import { carteApercu } from "../api/client";

export const ATTENTE_MS = 400;

export default function useApercuServeur({
  id, doc, face, version, actif = true, onAvertissements, onErreur,
}) {
  const [apercu, setApercu] = useState(null);
  const [ajustements, setAjustements] = useState([]);
  const [rendEnCours, setRendEnCours] = useState(false);

  const urlRef = useRef(null);
  const minuterieRef = useRef(null);
  const enVolRef = useRef(false);
  const encoreRef = useRef(false);
  const docRef = useRef(doc);
  docRef.current = doc;
  const rappels = useRef({ onAvertissements, onErreur });
  rappels.current = { onAvertissements, onErreur };

  const rendre = useCallback(async () => {
    if (enVolRef.current) { encoreRef.current = true; return; }
    enVolRef.current = true;
    setRendEnCours(true);
    try {
      const r = await carteApercu(id, { document: docRef.current, face });
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = r.url;
      setApercu(r.url);
      setAjustements(r.ajustements || []);
      rappels.current.onAvertissements?.(r.avertissements || []);
      rappels.current.onErreur?.("");
    } catch (e) {
      // Un refus de registre A (« un élément recouvre le QR ») arrive ici,
      // déjà écrit en langage humain par le serveur.
      rappels.current.onErreur?.(e.message);
    } finally {
      enVolRef.current = false;
      setRendEnCours(false);
      if (encoreRef.current) { encoreRef.current = false; rendre(); }
    }
  }, [id, face]);

  // Au montage, à chaque changement de face, et quand on (re)devient actif.
  useEffect(() => { if (actif) rendre(); }, [actif, rendre]);

  useEffect(() => {
    if (!actif || !version) return undefined;
    clearTimeout(minuterieRef.current);
    minuterieRef.current = setTimeout(rendre, ATTENTE_MS);
    return undefined;
  }, [actif, version, rendre]);

  useEffect(() => () => {
    clearTimeout(minuterieRef.current);
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);

  return { apercu, ajustements, rendEnCours, rendre };
}
