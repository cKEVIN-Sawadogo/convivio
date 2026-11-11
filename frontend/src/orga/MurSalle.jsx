// LE MUR DE LA SALLE (maquette Mur-salle) — /f/:id/mur, plein écran.
// Sur l'ordinateur relié à l'écran, derrière la session des hôtes : les
// dernières photos PUBLIÉES et le dernier mot. Il se rafraîchit seul.
// La maquette montrait un QR « Partagez vos photos » : un QR commun à toute
// la salle ouvrirait un envoi public, ce que le fil interdit. Le mur dit
// donc où partager : depuis son invitation, onglet Le fil.
import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useT } from "../i18n";
import { api, imageAuthentifiee } from "../api/client";
import { titreFete } from "../organisateur/sections";
import { dateLongue } from "./dates";
import "./mur.css";

function Photo({ id, mid }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let url = "";
    imageAuthentifiee(`/api/evenements/${id}/fil/photo/${mid}`).then((u) => { url = u; setSrc(u); }).catch(() => {});
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [id, mid]);
  return src ? <img src={src} alt="" /> : <span />;
}

export default function MurSalle() {
  const { t, langue } = useT();
  const { id } = useParams();
  const [ev, setEv] = useState(null);
  const [m, setM] = useState(null);
  const charger = useCallback(() => api.filMur(id).then(setM).catch(() => {}), [id]);
  useEffect(() => { api.voirEvenement(id).then(setEv).catch(() => {}); }, [id]);
  useEffect(() => { charger(); const x = setInterval(charger, 20000); return () => clearInterval(x); }, [charger]);
  const d = ev ? dateLongue(ev.date_ceremonie, langue) : "";
  return (
    <div className="mur" data-ambiance="nuit">
      <div className={`mur-photos mur-photos--${Math.min((m?.photos || []).length, 7)}`}>
        {(m?.photos || []).map((x) => <Photo key={x.id} id={id} mid={x.id} />)}
        {m && !m.photos.length && <p className="mur-vide">{t("mur.vide")}</p>}
      </div>
      <aside className="mur-cote">
        <p className="mur-sur">{t("mur.sur")}</p>
        <h1 className="mur-noms">{ev && ev.nom_marie && ev.nom_mariee ? <>{ev.nom_marie} <em>&amp;</em> {ev.nom_mariee}</> : ev && titreFete(ev)}</h1>
        <p className="mur-date">{d ? d.charAt(0).toUpperCase() + d.slice(1) : ""}</p>
        <div className="mur-partager">
          <p className="mur-partager__titre">{t("mur.partager")}</p>
          <p>{t("mur.partagerAide")}</p>
        </div>
        {m?.dernier_mot && (
          <div className="mur-mot">
            <p className="mur-sur">{t("mur.dernierMot", { auteur: m.dernier_mot.auteur })}</p>
            <p>« {m.dernier_mot.texte} »</p>
          </div>
        )}
        {m && <p className="mur-compte">{t("mur.photos", { n: m.nb_photos })}</p>}
      </aside>
    </div>
  );
}
