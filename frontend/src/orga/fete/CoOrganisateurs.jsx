// LES CO-ORGANISATEURS (lot V2 de la vitrine, 2026-11-23 ; serveur :
// backend/coorganisation.py). Le créateur invite par courriel et retire ;
// un co-organisateur voit la liste et peut se retirer lui-même. Ce qu'il ne
// peut pas faire (supprimer, payer, la cagnotte, inviter) est dit ici.
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useT } from "../../i18n";
import { apiCoorganisation } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { Bouton, Carte, Champ, chemins } from "../../ui";

export default function CoOrganisateurs({ id }) {
  const { t } = useT();
  const { compte } = useAuth();
  const navigate = useNavigate();
  const [d, setD] = useState(null);
  const [courriel, setCourriel] = useState("");
  const [etat, setEtat] = useState("");
  const charger = useCallback(() => apiCoorganisation.lister(id).then(setD).catch(() => setD({ coorganisateurs: [] })), [id]);
  useEffect(() => { charger(); }, [charger]);
  if (!d) return null;
  const createur = d.mon_role === "proprietaire";

  async function inviter() {
    setEtat("");
    try { setD({ ...d, ...(await apiCoorganisation.inviter(id, courriel)) }); setCourriel(""); setEtat(t("co.invite")); }
    catch (x) { setEtat(x?.message || t("co.erreur")); }
  }
  async function retirer(c) {
    setEtat("");
    try {
      await apiCoorganisation.retirer(id, c.id);
      if (!createur) { navigate(chemins.mesFetes()); return; }
      charger();
    } catch (x) { setEtat(x?.message || t("co.erreur")); }
  }

  return (
    <Carte titre={t("co.titre")}>
      <p className="cv-doux cv-petit">{t(createur ? "co.aide" : "co.aideCo")}</p>
      {d.coorganisateurs.length > 0 && (
        <ul className="cv-liste">
          {d.coorganisateurs.map((c) => {
            const moi = (compte?.email || "").toLowerCase() === c.courriel;
            return (
              <li key={c.id} className="op-ligne">
                <span>{c.courriel} · <span className="cv-doux cv-petit">{t(c.accepte ? "co.accepte" : "co.attente")}</span></span>
                {(createur || moi) && (
                  <Bouton variante="lien" onClick={() => retirer(c)}>{t(moi ? "co.meRetirer" : "co.retirer")}</Bouton>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {createur && (
        <>
          <Champ label={t("co.courriel")} type="email" autoComplete="off" maxLength={255} value={courriel}
            onChange={(e) => setCourriel(e.target.value)} />
          <div className="fe-boutons"><Bouton variante="prune" onClick={inviter} disabled={!courriel.includes("@")}>{t("co.inviter")}</Bouton></div>
        </>
      )}
      <p role="status" className="cv-petit fe-etat">{etat}</p>
    </Carte>
  );
}
