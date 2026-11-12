// UNE DEMANDE ENTRE UN HÔTE ET UN ARTISAN (backend/demandes.py) : la fête
// (date, ville, lieu, places — jamais la liste ni un contact), le besoin, et
// la conversation. Partagé par l'espace de l'artisan et « Mes artisans ».
// Aucune réservation ni paiement : le tarif se règle entre eux.
import { useState } from "react";
import { useT } from "../i18n";
import { api } from "../api/client";
import { Bouton, Champ } from "../ui";
import { premierDuMois } from "../invite/outils";
import { dateLongue } from "../orga/dates";
import { ilYa } from "../organisateur/temps";

export default function Demande({ d, cote, onChange }) {
  const { t, langue } = useT();
  const [texte, setTexte] = useState("");
  const [etat, setEtat] = useState("");
  const date = d.fete.date ? premierDuMois(dateLongue(d.fete.date, langue), langue) : "";
  async function faire(promesse) {
    setEtat("");
    try { onChange(await promesse); setTexte(""); } catch (x) { setEtat(x.message || t("dm2.erreur")); }
  }
  return (
    <section className="cv-carte dm2" aria-label={cote === "artisan" ? d.fete.titre : d.artisan.nom}>
      <header className="dm2-tete">
        <div>
          <span className={`dm2-etat dm2-etat--${d.etat}`}>{t(`dm2.e.${d.etat}`)}</span>
          <h2 className="dm2-titre">{cote === "artisan" ? d.fete.titre || t("dm2.fete") : d.artisan.nom}</h2>
        </div>
        <span className="cv-doux cv-petit">{ilYa(d.cree_le, langue)}</span>
      </header>
      <dl className="dm2-fete">
        <div><dt>{t("dm2.date")}</dt><dd>{date || "—"}</dd></div>
        <div><dt>{t("dm2.lieu")}</dt><dd>{[d.fete.lieu, d.fete.ville].filter(Boolean).join(", ") || "—"}</dd></div>
        <div><dt>{t("dm2.places")}</dt><dd>{d.fete.places || "—"}</dd></div>
      </dl>
      <blockquote className="dm2-besoin">« {d.besoin} »</blockquote>
      {d.messages.length > 0 && (
        <ol className="sl-messages dm2-messages">
          {d.messages.map((m) => (
            <li key={m.id} className={m.de_moi ? "sl-msg sl-msg--moi" : "sl-msg"}>
              <span className="sl-bulle"><span className="sl-texte">{m.texte}</span><span className="sl-heure">{ilYa(m.cree_le, langue)}</span></span>
            </li>
          ))}
        </ol>
      )}
      {d.etat !== "close" && (
        <>
          <Champ label={cote === "artisan" ? t("dm2.repondreHote") : t("dm2.ecrireArtisan")} multiligne maxLength={2000} value={texte} onChange={(e) => setTexte(e.target.value)} />
          <div className="fe-boutons">
            {cote === "artisan" && d.etat === "nouvelle" ? (
              <>
                <Bouton variante="prune" onClick={() => faire(api.demandeRepondre(d.id, true, texte))}>{t("dm2.disponible")}</Bouton>
                <Bouton variante="contour" onClick={() => faire(api.demandeRepondre(d.id, false, texte))}>{t("dm2.pasDisponible")}</Bouton>
              </>
            ) : <Bouton variante="prune" disabled={!texte.trim()} onClick={() => faire(api.demandeEcrire(d.id, texte))}>{t("dm2.envoyer")}</Bouton>}
            <Bouton variante="lien" onClick={() => faire(api.demandeClore(d.id))}>{t("dm2.clore")}</Bouton>
          </div>
        </>
      )}
      {etat && <p role="alert" className="cv-petit">{etat}</p>}
    </section>
  );
}
