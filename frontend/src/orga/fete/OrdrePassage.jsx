// L'ORDRE DE PASSAGE (dot, délégations — lot V2 de la vitrine, 2026-11-23).
// Sous la liste des invités : les groupes, qu'on range d'un toucher ; chaque
// invité lit ensuite sur sa page sa délégation, son rang et qui passe avant.
// Rien ne s'affiche aux invités tant que l'ordre n'est pas enregistré.
import { useEffect, useState } from "react";
import { useT } from "../../i18n";
import { api } from "../../api/client";
import { Bouton, Carte } from "../../ui";
import { deplacer, fusion } from "../../organisateur/ordre";

export default function OrdrePassage({ id, ev, groupes, onChange }) {
  const { t } = useT();
  const [liste, setListe] = useState(() => fusion(ev?.ordre_passage, groupes));
  const [etat, setEtat] = useState("");
  const actif = (ev?.ordre_passage || []).length > 0;
  useEffect(() => { setListe(fusion(ev?.ordre_passage, groupes)); }, [ev?.ordre_passage, groupes]);
  // Un ordre n'a de sens qu'à partir de deux groupes.
  if (groupes.length < 2) return null;

  async function enregistrer(nouvelle) {
    setEtat("");
    try {
      await api.modifierEvenement(id, { ordre_passage: nouvelle });
      setEtat(nouvelle.length ? t("op.enregistre") : t("op.retire"));
      onChange?.();
    } catch { setEtat(t("gi.erreur")); }
  }
  const bouger = (i, d) => setListe((l) => deplacer(l, i, d));

  return (
    <Carte titre={t("op.titre")}>
      <p className="cv-doux cv-petit">{t("op.aide")}</p>
      <ol className="cv-liste op-liste">
        {liste.map((g, i) => (
          <li key={g} className="op-ligne">
            <span><b>{i + 1}.</b> {g}</span>
            <span className="op-fleches">
              <Bouton variante="lien" taille="petit" disabled={i === 0} onClick={() => bouger(i, -1)}
                aria-label={t("op.monter", { groupe: g })}>↑</Bouton>
              <Bouton variante="lien" taille="petit" disabled={i === liste.length - 1} onClick={() => bouger(i, 1)}
                aria-label={t("op.descendre", { groupe: g })}>↓</Bouton>
            </span>
          </li>
        ))}
      </ol>
      <div className="fe-boutons">
        <Bouton variante="prune" onClick={() => enregistrer(liste)}>{t(actif ? "op.enregistrer" : "op.activer")}</Bouton>
        {actif && <Bouton variante="contour" onClick={() => enregistrer([])}>{t("op.retirer")}</Bouton>}
      </div>
      <p role="status" className="cv-petit fe-etat">{etat}</p>
    </Carte>
  );
}
