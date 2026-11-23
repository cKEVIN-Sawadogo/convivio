// VENIR DE LOIN (lot V2 de la vitrine, 2026-11-23 ; serveur : backend/hebergement.py).
// Les adresses recommandées par les hôtes (montrées dans le Programme de
// chaque invité) et l'ouverture du salon de covoiturage du fil.
// Convivio ne réserve rien : il montre ce que les hôtes recommandent.
import { useEffect, useState } from "react";
import { useT } from "../../i18n";
import { api } from "../../api/client";
import { Bouton, Carte, Champ, Interrupteur } from "../../ui";

const VIDE = { nom: "", adresse: "", lien: "", code: "", note: "" };
const MAX = 8;

export default function VenirDeLoin({ id, ev, recharger }) {
  const { t } = useT();
  const [liste, setListe] = useState(ev.hebergements || []);
  const [etat, setEtat] = useState("");
  useEffect(() => { setListe(ev.hebergements || []); }, [ev.hebergements]);

  async function enregistrer(champs) {
    setEtat("");
    try { await api.modifierEvenement(id, champs); setEtat(t("rg.enregistre")); await recharger(); }
    catch (x) { setEtat(x?.message || t("rg.erreur")); }
  }
  const maj = (i, cle) => (e) => setListe((l) => l.map((x, j) => (j === i ? { ...x, [cle]: e.target.value } : x)));

  return (
    <Carte titre={t("vl.titre")}>
      <p className="cv-doux cv-petit">{t("vl.aide")}</p>
      {liste.map((h, i) => (
        <fieldset key={i} className="vl-fiche">
          <legend className="cv-invisible">{t("vl.fiche", { n: i + 1 })}</legend>
          <Champ label={t("vl.nom")} maxLength={80} value={h.nom} onChange={maj(i, "nom")} />
          <Champ label={t("vl.adresse")} maxLength={200} value={h.adresse} onChange={maj(i, "adresse")} />
          <Champ label={t("vl.lien")} type="url" inputMode="url" placeholder="https://" maxLength={300} value={h.lien} onChange={maj(i, "lien")} />
          <div className="fe-form fe-form--deux">
            <Champ label={t("vl.code")} maxLength={40} value={h.code} onChange={maj(i, "code")} />
            <Champ label={t("vl.note")} maxLength={200} value={h.note} onChange={maj(i, "note")} />
          </div>
          <Bouton variante="lien" onClick={() => setListe((l) => l.filter((_, j) => j !== i))}>{t("vl.retirer")}</Bouton>
        </fieldset>
      ))}
      <div className="fe-boutons">
        {liste.length < MAX && <Bouton variante="contour" icone="ajouter" onClick={() => setListe((l) => [...l, { ...VIDE }])}>{t("vl.ajouter")}</Bouton>}
        <Bouton variante="prune" onClick={() => enregistrer({ hebergements: liste })}>{t("vl.enregistrer")}</Bouton>
      </div>
      <Interrupteur libelle={t("vl.covoiturage")} precision={t("vl.covoiturageAide")} actif={!!ev.covoiturage}
        onChange={(v) => enregistrer({ covoiturage: v })} />
      <p role="status" className="cv-petit fe-etat">{etat}</p>
    </Carte>
  );
}
