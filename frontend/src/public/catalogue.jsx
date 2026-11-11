// Le catalogue des modèles, partagé par la page Modèles et les pages
// d'univers : le chargement (/api/modeles/vitrine) et la vignette dessinée
// avec les couleurs de l'habillage et les prénoms donnés.
import "./modeles.css";
import { useEffect, useState } from "react";
import { API_BASE } from "../api/client";

let _promesse = null;
/** Une seule requête par visite : le catalogue ne change qu'au déploiement. */
export function chargerCatalogue() {
  if (!_promesse) {
    _promesse = fetch(`${API_BASE}/api/modeles/vitrine`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => d.modeles || [])
      .catch((e) => { _promesse = null; throw e; });
  }
  return _promesse;
}

/** null pendant le chargement, false si le serveur ne répond pas. */
export function useCatalogue() {
  const [modeles, setModeles] = useState(null);
  useEffect(() => {
    let vivant = true;
    chargerCatalogue().then((m) => vivant && setModeles(m)).catch(() => vivant && setModeles(false));
    return () => { vivant = false; };
  }, []);
  return modeles;
}

export function Vignette({ m, noms, libelle, surtitre, date = "12 · 06 · 2027" }) {
  const serif = /garamond|cormorant|playfair|serif/i.test(m.police);
  const [a, b] = noms;
  return (
    <span role="img" aria-label={libelle}
      className={`mo-vignette mo-vignette--${m.structure}${m.cadre ? " mo-vignette--cadre" : ""}`}
      style={{ "--m-fond": m.fond, "--m-encre": m.encre, "--m-filet": m.filet, fontFamily: serif ? "var(--police-titres)" : "var(--police-texte)" }}>
      {surtitre && <span className="mo-vignette__petit">{surtitre}</span>}
      <span className="mo-vignette__noms">{a}{b && <> <em>&amp;</em> {b}</>}</span>
      <span className="mo-vignette__trait" />
      <span className="mo-vignette__petit">{date}</span>
    </span>
  );
}
