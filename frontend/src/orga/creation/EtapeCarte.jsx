// ÉTAPE 2 — LA CARTE (maquette Creation-2-carte).
// À gauche les réglages (textes, couleurs, photo, moments et lieux, langues),
// à droite l'aperçu en direct : sur téléphone, ce que verra un invité ; sur
// papier, la carte. Tout s'enregistre au fil de la frappe (700 ms).
// La composition fine de la carte imprimée reste au studio, à un clic.
import { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n";
import { api, televerserPhoto } from "../../api/client";
import { Bouton, Champ, Groupe, Icone } from "../../ui";
import { dateLongue } from "../dates";
import { LANGUES_CARTE, PALETTES, deuxNoms, prenomsDepuis } from "./logique";
import { PiedEtape } from "./Creation";
import { LANGUES } from "../../i18n";

export default function EtapeCarte({ ev, onEnregistrer, onRetour, onSuivant }) {
  const { t, langue } = useT();
  const deux = deuxNoms(ev.genre ? "autre" : ev.type, ev.genre);
  const [noms, setNoms] = useState(deux ? [ev.nom_marie, ev.nom_mariee].filter(Boolean).join(" & ") : ev.titre || "");
  const [phrase, setPhrase] = useState(ev.texte_intro || "");
  const [limite, setLimite] = useState(ev.date_limite_reponse || "");
  const [langues, setLangues] = useState(ev.langues || [ev.langue || "fr"]);
  const [moments, setMoments] = useState([]);
  const [format, setFormat] = useState("telephone");
  const [photo, setPhoto] = useState("");
  const minuterie = useRef(null);
  const enAttente = useRef({});
  const momentsAttente = useRef(null);

  useEffect(() => { api.lireMoments(ev.id).then((r) => setMoments(r.moments)); }, [ev.id]);

  // Regroupe les frappes et n'envoie que ce qui a changé.
  const vider = async () => {
    const champs = enAttente.current;
    enAttente.current = {};
    if (Object.keys(champs).length) { try { await onEnregistrer(champs); } catch { /* l'en-tête le dira au prochain essai */ } }
    if (momentsAttente.current) {
      const m = momentsAttente.current; momentsAttente.current = null;
      try { await api.remplacerMoments(ev.id, m); } catch { /* idem */ }
    }
  };
  const planifier = () => { clearTimeout(minuterie.current); minuterie.current = setTimeout(vider, 700); };
  useEffect(() => () => { clearTimeout(minuterie.current); vider(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const changer = (champs) => { Object.assign(enAttente.current, champs); planifier(); };

  const changerNoms = (v) => {
    setNoms(v);
    changer(deux ? prenomsDepuis(v) : { titre: v });
  };
  const changerMoment = (id, k, v) => {
    const liste = moments.map((m) => (m.id === id ? { ...m, [k]: v } : m));
    setMoments(liste);
    momentsAttente.current = liste;
    planifier();
  };
  const basculerLangue = (l) => {
    const liste = langues.includes(l) ? langues.filter((x) => x !== l) : [...langues, l];
    if (!liste.length) return;
    setLangues(liste);
    changer({ langues: liste });
  };
  const palette = Object.entries(PALETTES).find(([, [p, s]]) => p === ev.couleur_primaire && s === ev.couleur_secondaire)?.[0] || "";
  const [teinte, setTeinte] = useState(palette);
  const choisirTeinte = (cle) => {
    setTeinte(cle);
    const [p, s] = PALETTES[cle];
    changer({ couleur_primaire: p, couleur_secondaire: s });
  };
  const deposer = async (e) => {
    const fichier = e.target.files?.[0];
    if (!fichier) return;
    try { await televerserPhoto(ev.id, fichier); setPhoto(fichier.name); } catch (err) { setPhoto(err.message); }
  };

  const [premier] = moments;
  const [a, b] = deux ? noms.split(/\s*&\s*/) : [noms];
  const [couleurP, couleurS] = teinte ? PALETTES[teinte] : [ev.couleur_primaire, ev.couleur_secondaire];

  return (
    <div className="c2">
      <aside aria-label={t("c2.reglages")} className="c2-reglages">
        <section aria-labelledby="t-textes-c2" className="cr-bloc">
          <h2 id="t-textes-c2" className="cv-titre--section">{t("c2.textes")}</h2>
          <Champ label={deux ? t("c2.prenoms") : t("c1.intitule")} value={noms} onChange={(e) => changerNoms(e.target.value)} />
          <Champ label={t("c2.phrase")} multiligne rows={2} value={phrase} onChange={(e) => { setPhrase(e.target.value); changer({ texte_intro: e.target.value }); }} />
          <Champ label={t("c2.delai")} type="date" value={limite} onChange={(e) => { setLimite(e.target.value); changer({ date_limite_reponse: e.target.value }); }} />
        </section>
        <Groupe legende={t("c2.couleurs")} className="cr-bloc">
          <div className="c2-teintes">
            {Object.entries(PALETTES).map(([cle, [p, s]]) => (
              <label key={cle} className="c2-teinte">
                <input type="radio" name="teinte" checked={teinte === cle} onChange={() => choisirTeinte(cle)} aria-label={t(`c2.p.${cle}`)} />
                <span aria-hidden="true" style={{ "--m-fond": s, "--m-filet": p }} />
              </label>
            ))}
          </div>
        </Groupe>
        <section aria-labelledby="t-photo-c2" className="cr-bloc">
          <h2 id="t-photo-c2" className="cv-titre--section">{t("c2.photo")}</h2>
          <label className="c2-photo">
            <input type="file" accept="image/*" className="cv-invisible" onChange={deposer} />
            <Icone nom="appareil" taille={22} />
            <span><span className="c2-photo__titre">{photo ? t("c2.photoOk") : t("c2.ajouterPhoto")}</span><span className="cv-doux cv-petit">{photo || t("c2.photoAide")}</span></span>
          </label>
        </section>
        <section aria-labelledby="t-moments-c2" className="cr-bloc">
          <h2 id="t-moments-c2" className="cv-titre--section">{t("c2.moments")}</h2>
          <ul className="c2-moments">
            {moments.map((m) => (
              <li key={m.id}>
                <span className="c2-moments__nom">{m.nom}</span>
                <span className="c2-moments__champs">
                  <input type="time" aria-label={t("c2.heure", { nom: m.nom })} value={m.heure} onChange={(e) => changerMoment(m.id, "heure", e.target.value)} className="cv-saisie" />
                  <input type="text" aria-label={t("c2.lieu", { nom: m.nom })} value={m.lieu} onChange={(e) => changerMoment(m.id, "lieu", e.target.value)} className="cv-saisie" />
                </span>
              </li>
            ))}
          </ul>
        </section>
        <Groupe legende={t("c2.langues")} className="cr-bloc">
          <div className="cr-puces">
            {LANGUES_CARTE.map((l) => (
              <label key={l} className="cr-puce"><input type="checkbox" checked={langues.includes(l)} onChange={() => basculerLangue(l)} />{(LANGUES.find((x) => x.code === l) || {}).nom}</label>
            ))}
          </div>
        </Groupe>
        <Bouton vers={`/evenements/${ev.id}/studio`} variante="contour">{t("c2.studio")}</Bouton>
      </aside>

      <section aria-labelledby="t-apercu-c2" className="c2-apercu">
        <div className="c2-apercu__tete">
          <h2 id="t-apercu-c2" className="cv-titre--section">{t("c2.apercu", { prenom: "Mariam" })}</h2>
          <div role="group" aria-label={t("c2.format")} className="c2-format">
            {["telephone", "papier"].map((x) => <button key={x} type="button" aria-pressed={format === x} onClick={() => setFormat(x)}>{t(`c2.${x}`)}</button>)}
          </div>
        </div>
        {format === "telephone" ? (
          <div role="img" aria-label={t("c2.apercuImage")} className="c2-tel">
            <div className="c2-tel__ecran" style={{ "--m-filet": couleurP }}>
              <span className="c2-tel__lanterne" aria-hidden="true" />
              <span className="c2-tel__petit">{t("c2.invitee", { prenom: "Mariam" })}</span>
              <span className="c2-tel__noms">{a}{b && <> <em>&amp;</em> {b}</>}</span>
              <span className="c2-tel__phrase">{phrase}</span>
              <span className="c2-tel__infos">
                <span><span className="c2-tel__petit">{t("c2.quand")}</span>{dateLongue(ev.date_ceremonie, langue, { weekday: "short", day: "numeric", month: "long", year: "numeric" })}</span>
                <span><span className="c2-tel__petit">{t("c2.ou")}</span>{premier?.lieu || ev.ville}</span>
              </span>
              <span className="c2-tel__oui">{t("c2.serai")}</span>
              <span className="c2-tel__non">{t("c2.pourrai")}</span>
            </div>
          </div>
        ) : (
          <div role="img" aria-label={t("c2.apercuPapier")} className="c2-papier" style={{ "--m-fond": couleurS, "--m-filet": couleurP }}>
            <span className="c2-tel__petit">{phrase}</span>
            <span className="c2-tel__noms">{a}{b && <> <em>&amp;</em> {b}</>}</span>
            <span className="c2-papier__trait" />
            <span className="c2-tel__petit">{dateLongue(ev.date_ceremonie, langue)}</span>
            <span className="c2-papier__lieu">{premier?.lieu || ev.ville}</span>
          </div>
        )}
        <p className="cv-doux cv-petit">{t("c2.chacun")}</p>
      </section>

      <PiedEtape n={2} onRetour={onRetour} libelle={t("cr.continuer.invites")} onSuivant={async () => { clearTimeout(minuterie.current); await vider(); onSuivant(); }} />
    </div>
  );
}

