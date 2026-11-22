// « MA PROPRE CARTE » (ADR-010, D7 ; lot 4) — le panneau de l'étape 2.
//
// L'organisateur importe sa carte (recto, verso facultatif), lit les
// avertissements (image petite, QR déjà présent, moments différents selon les
// groupes), est prévenu que l'image sera visible par qui a le lien, puis
// CONFIRME que sa carte dit la même chose que Convivio (date, heure, lieux).
// Seule une carte confirmée peut être montrée aux invités (le serveur refuse
// sinon, 409). Si une information confirmée change ensuite, l'alerte
// « votre carte indique sans doute encore… » s'affiche ici (décision de
// Christian du 2026-11-19 : alerter l'organisateur seulement).
import { useEffect, useState } from "react";
import { useT } from "../../i18n";
import { api, carteImportee, deposerCarteImportee } from "../../api/client";
import { Bouton } from "../../ui";
import { dateLongue } from "../dates";

const ACCEPTE = ".jpg,.jpeg,.png,.webp,.heic,.heif,.pdf,image/jpeg,image/png,image/webp,image/heic,application/pdf";

export default function MaCarte({ ev, moments, montree, onMontrer, onChange }) {
  const { t, langue } = useT();
  const [etat, setEtat] = useState(null);
  const [encours, setEncours] = useState("");
  const [erreur, setErreur] = useState("");
  const [pages, setPages] = useState({});
  const [fichiers, setFichiers] = useState({});

  useEffect(() => { carteImportee.lire(ev.id).then(setEtat).catch(() => setEtat({})); }, [ev.id]);
  const maj = (e) => { setEtat(e); onChange?.(); };

  const deposer = async (face, fichier, page) => {
    if (!fichier) return;
    setErreur(""); setEncours(face);
    try {
      const r = await deposerCarteImportee(ev.id, face, fichier, page);
      setFichiers((f) => ({ ...f, [face]: fichier }));
      setPages((p) => ({ ...p, [face]: r.pages || 0 }));
      maj(r);
    } catch (x) { setErreur(x.message); } finally { setEncours(""); }
  };
  const retirer = async (face) => { try { maj(await carteImportee.retirer(ev.id, face)); } catch (x) { setErreur(x.message); } };
  const confirmer = async () => { try { maj(await carteImportee.confirmer(ev.id)); } catch (x) { setErreur(x.message); } };
  // L'assistant de lecture (lecture_carte.py) : il PROPOSE. La seule action
  // offerte est de reprendre la date lue, d'un geste de l'organisateur.
  const [lecture, setLecture] = useState(null);
  const lire = async () => {
    setErreur(""); setLecture({ encours: true });
    try { setLecture(await carteImportee.lireTexte(ev.id)); } catch (x) { setLecture(null); setErreur(x.message); }
  };
  const reprendreDate = async (d) => {
    try { await api.modifierEvenement(ev.id, { date_ceremonie: d }); setLecture(null); onChange?.(); } catch (x) { setErreur(x.message); }
  };
  const cadrer = async (v) => { try { maj(await carteImportee.cadrage(ev.id, v)); } catch { /* le curseur reste où il est */ } };

  if (!etat) return null;
  const avert = (face) => (etat.avertissements?.[face] || []);
  const lieux = (moments || []).map((m) => [m.nom, [m.heure, m.lieu].filter(Boolean).join(" · ")].filter(Boolean).join(" : ")).filter(Boolean);

  return (
    <div className="c2-macarte">
      <p className="cv-doux cv-petit">{t("pi.aide")}</p>
      <p className="c2-macarte__visible" role="note">{t("pi.visible")}</p>

      {["recto", "verso"].map((face) => (
        <div key={face} className="c2-macarte__face">
          <span className="c2-macarte__libelle">{t(`pi.${face}`)}</span>
          {etat[face] ? (
            <span className="cv-petit">{etat[face].largeur} × {etat[face].hauteur} px · <button type="button" className="cr-lien" onClick={() => retirer(face)}>{t("pi.retirer")}</button></span>
          ) : null}
          <label className="c2-photo">
            <input type="file" accept={ACCEPTE} className="cv-invisible" onChange={(e) => deposer(face, e.target.files?.[0])} aria-label={`${t(`pi.${face}`)} — ${t("pi.choisir")}`} />
            <span className="c2-photo__titre">{encours === face ? t("pi.envoi") : t("pi.choisir")}</span>
          </label>
          {pages[face] > 1 && (
            <label className="c2-voir">
              <span className="cv-petit">{t("pi.page")}</span>
              <select className="cv-saisie" defaultValue="1" onChange={(e) => deposer(face, fichiers[face], e.target.value)}>
                {Array.from({ length: pages[face] }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
              </select>
            </label>
          )}
          {avert(face).map((a) => <p key={a} className="c2-macarte__avert" role="status">{t(`pi.av.${a}`)}</p>)}
        </div>
      ))}
      {etat.moments_par_groupe && etat.recto && <p className="c2-macarte__avert" role="status">{t("pi.av.groupes")}</p>}
      {erreur && <p role="alert" className="cv-petit">{erreur}</p>}

      {etat.recto && (
        <div className="c2-macarte__lecture">
          <button type="button" className="cr-lien" onClick={lire} disabled={lecture?.encours}>
            {lecture?.encours ? t("pi.lire.encours") : t("pi.lire")}
          </button>
          <p className="cv-doux cv-petit">{t("pi.lire.aide")}</p>
          {lecture?.comparaison && (
            <ul className="c2-macarte__comparaison" role="status">
              {lecture.comparaison.map((c) => (
                <li key={c.champ} data-accord={c.accord === null ? "rien" : String(c.accord)}>
                  <strong>{t(`pi.lire.${c.champ}`)}</strong>{" "}
                  {c.accord === null ? t("pi.lire.rien")
                    : c.accord ? t("pi.lire.accord")
                    : t("pi.lire.ecart", { carte: (Array.isArray(c.carte) ? c.carte : [c.carte]).join(", ") || "—",
                        convivio: (Array.isArray(c.convivio) ? c.convivio : [c.convivio]).join(", ") || "—" })}
                  {c.champ === "date" && c.accord === false && c.carte.length === 1 && (
                    <> <button type="button" className="cr-lien" onClick={() => reprendreDate(c.carte[0])}>{t("pi.lire.reprendre")}</button></>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {etat.recto && !etat.confirmee_le && (
        <div className="c2-macarte__confirmer">
          <p className="c2-macarte__libelle">{t("pi.confirmer.question")}</p>
          <ul>
            {ev.date_ceremonie && <li>{dateLongue(ev.date_ceremonie, langue, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</li>}
            {lieux.length ? lieux.map((l) => <li key={l}>{l}</li>) : [ev.heure_ceremonie, ev.lieu_ceremonie, ev.ville].filter(Boolean).map((x) => <li key={x}>{x}</li>)}
          </ul>
          <p className="cv-doux cv-petit">{t("pi.confirmer.aide")}</p>
          <Bouton variante="contour" onClick={confirmer}>{t("pi.confirmer")}</Bouton>
        </div>
      )}

      {etat.confirmee_le && (
        <>
          <p className="cv-doux cv-petit">{t("pi.confirmee", { date: dateLongue(etat.confirmee_le.slice(0, 10), langue) })}</p>
          {!montree && <Bouton onClick={onMontrer}>{t("pi.montrer")}</Bouton>}
          <label className="c2-macarte__cadrage">
            <span className="cv-petit">{t("pi.cadrage")}</span>
            <input type="range" min="0" max="100" step="5" defaultValue={etat.cadrage ?? 30} onChange={(e) => cadrer(Number(e.target.value))} />
          </label>
        </>
      )}

      {(etat.perimee || []).length > 0 && (
        <div className="c2-macarte__perimee" role="alert">
          <p className="c2-macarte__libelle">{t("pi.perimee")}</p>
          <ul>{etat.perimee.map((p, i) => <li key={i}>{p.moment ? `${p.moment} — ` : ""}{t("pi.perimeeLigne", { avant: p.avant || "—", apres: p.apres || "—" })}</li>)}</ul>
          <p className="cv-petit">{t("pi.perimeeAide")}</p>
        </div>
      )}
    </div>
  );
}
