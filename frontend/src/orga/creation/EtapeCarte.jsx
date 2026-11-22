// ÉTAPE 2 — LA CARTE, c'est la page de l'invité (ADR-010, D4 et D6).
//
// À gauche les réglages : les textes, l'AMBIANCE (une fiche de couleurs et de
// polices, ambiances/ambiances.json), la tête (ornement ou photo), la FORMULE
// d'accueil (proposée, libre par langue, ou aucune), l'OUVERTURE (celle de
// la fête, ou la carte directement), les moments et lieux, les langues.
// À droite, l'aperçu est la VRAIE page de l'invité (EspaceInviteAvec), nourrie
// par /api/evenements/<id>/apercu-invite — la réponse exacte que recevrait
// l'invité choisi dans « Voir comme », ou un invité d'exemple. Plus
// d'imitation CSS du téléphone ni de la carte papier (D6).
//
// Tout s'enregistre au fil de la frappe (700 ms) ; l'aperçu se recharge
// après chaque enregistrement.
import { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n";
import { api, televerserPhoto } from "../../api/client";
import { Champ, Groupe, Icone } from "../../ui";
import { LANGUES_CARTE, deuxNoms, prenomsDepuis } from "./logique";
import { PiedEtape } from "./Creation";
import { LANGUES } from "../../i18n";
import { EspaceInviteAvec } from "../../invite/EspaceInvite";
import MaCarte from "./MaCarte";
import REGISTRE from "../../../../ambiances/ambiances.json" with { type: "json" };

const AMBIANCES = REGISTRE.ambiances;
const FORMULES = Object.fromEntries(Object.entries(REGISTRE.formules).filter(([k]) => !k.startsWith("_")));

export default function EtapeCarte({ ev, onEnregistrer, onRetour, onSuivant }) {
  const { t, langue } = useT();
  const deux = deuxNoms(ev.genre ? "autre" : ev.type, ev.genre);
  const reglages = ev.carte || {};
  const [noms, setNoms] = useState(deux ? [ev.nom_marie, ev.nom_mariee].filter(Boolean).join(" & ") : ev.titre || "");
  const [phrase, setPhrase] = useState(ev.texte_intro || "");
  const [limite, setLimite] = useState(ev.date_limite_reponse || "");
  const [langues, setLangues] = useState(ev.langues || [ev.langue || "fr"]);
  const [moments, setMoments] = useState([]);
  const [photo, setPhoto] = useState("");
  const [ambiance, setAmbiance] = useState(reglages.ambiance_effective || "");
  const [tete, setTete] = useState(reglages.tete || "ornement");
  const [formule, setFormule] = useState(reglages.formule || { mode: "proposee", cle: "voici" });
  const [ouverture, setOuverture] = useState(reglages.ouverture || "auto");
  const [voirComme, setVoirComme] = useState("");
  const [invites, setInvites] = useState([]);
  const [version, setVersion] = useState(0);
  const minuterie = useRef(null);
  const enAttente = useRef({});
  const momentsAttente = useRef(null);

  useEffect(() => { api.lireMoments(ev.id).then((r) => setMoments(r.moments)); }, [ev.id]);

  // Regroupe les frappes et n'envoie que ce qui a changé ; puis l'aperçu se recharge.
  const vider = async () => {
    const champs = enAttente.current;
    enAttente.current = {};
    if (Object.keys(champs).length) { try { await onEnregistrer(champs); } catch { /* l'en-tête le dira au prochain essai */ } }
    if (momentsAttente.current) {
      const m = momentsAttente.current; momentsAttente.current = null;
      try { await api.remplacerMoments(ev.id, m); } catch { /* idem */ }
    }
    setVersion((v) => v + 1);
  };
  const planifier = () => { clearTimeout(minuterie.current); minuterie.current = setTimeout(vider, 700); };
  useEffect(() => () => { clearTimeout(minuterie.current); vider(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const changer = (champs) => { Object.assign(enAttente.current, champs); planifier(); };

  const changerNoms = (v) => { setNoms(v); changer(deux ? prenomsDepuis(v) : { titre: v }); };
  const changerMoment = (id, k, v) => {
    const liste = moments.map((m) => (m.id === id ? { ...m, [k]: v } : m));
    setMoments(liste); momentsAttente.current = liste; planifier();
  };
  const basculerLangue = (l) => {
    const liste = langues.includes(l) ? langues.filter((x) => x !== l) : [...langues, l];
    if (!liste.length) return;
    setLangues(liste); changer({ langues: liste });
  };
  const deposer = async (e) => {
    const fichier = e.target.files?.[0];
    if (!fichier) return;
    try { await televerserPhoto(ev.id, fichier); setPhoto(fichier.name); setVersion((v) => v + 1); } catch (err) { setPhoto(err.message); }
  };
  const choisirFormule = (f) => {
    setFormule(f);
    // Une formule libre vide n'est pas encore une formule : on attend un mot.
    if (f.mode !== "libre" || Object.values(f.textes || {}).some((x) => x.trim())) changer({ formule: f });
  };
  const textesLibres = formule.mode === "libre" ? formule.textes || {} : {};

  // La page d'aperçu : la vraie, avec une source qui lit l'aperçu du serveur.
  const source = useRef(null);
  if (!source.current) source.current = { apercu: true, repondre: async () => ({ ok: true }), benir: async () => ({ ok: true }), contribuer: async () => ({ demo: true }) };
  source.current.info = () => api.apercuInvite(ev.id, voirComme).then((d) => { setInvites(d.invites || []); return d; });
  const nomOuverture = reglages.ouverture_fete || "directe";
  const nomLangue = (l) => (LANGUES.find((x) => x.code === l) || {}).nom || l;

  return (
    <div className="c2">
      {/* Le titre de l'étape (audit visuel, 2026-11-22 : la page n'avait pas de
          h1) — pour la lecture ; la barre des étapes le dit déjà à l'œil. */}
      <h1 className="cv-invisible">{t("cr.e.carte")}</h1>
      <aside aria-label={t("c2.reglages")} className="c2-reglages">
        <section aria-labelledby="t-textes-c2" className="cr-bloc">
          <h2 id="t-textes-c2" className="cv-titre--section">{t("c2.textes")}</h2>
          <Champ label={deux ? t("c2.prenoms") : t("c1.intitule")} value={noms} onChange={(e) => changerNoms(e.target.value)} />
          <Champ label={t("c2.phrase")} multiligne rows={2} value={phrase} onChange={(e) => { setPhrase(e.target.value); changer({ texte_intro: e.target.value }); }} />
          <Champ label={t("c2.delai")} type="date" value={limite} onChange={(e) => { setLimite(e.target.value); changer({ date_limite_reponse: e.target.value }); }} />
        </section>

        <Groupe legende={t("pc.ambiance")} className="cr-bloc">
          <div className="c2-ambiances">
            {Object.entries(AMBIANCES).map(([id, a]) => (
              <label key={id} className="c2-ambiance">
                <input type="radio" name="ambiance" checked={ambiance === id} onChange={() => { setAmbiance(id); changer({ ambiance: id }); }} />
                <span className="c2-ambiance__nuancier" aria-hidden="true" style={{ "--m-fond": a.fond, "--m-encre": a.encre, "--m-filet": a.accent }}>{a.ornement}</span>
                <span className="c2-ambiance__nom">{a.nom[langue] || a.nom.en}</span>
              </label>
            ))}
          </div>
        </Groupe>

        <Groupe legende={t("pc.tete")} className="cr-bloc">
          {["ornement", "photo"].map((x) => (
            <label key={x} className="cv-case"><input type="radio" name="tete" checked={tete === x} onChange={() => { setTete(x); changer({ tete: x }); }} />{t(`pc.tete.${x}`)}</label>
          ))}
          {/* « Ma propre carte » ne s'enregistre comme tête qu'une fois la
              carte importée ET confirmée (D7) : le choix ouvre le panneau. */}
          <label className="cv-case"><input type="radio" name="tete" checked={tete === "importee"} onChange={() => setTete("importee")} />{t("pc.tete.importee")}</label>
          {tete === "photo" && !photo && !ev.a_photo && <p className="cv-doux cv-petit">{t("pc.tete.photoAbsente")}</p>}
          {tete === "importee" && (
            <MaCarte ev={ev} moments={moments} montree={reglages.tete === "importee"}
              onMontrer={() => changer({ tete: "importee" })} onChange={() => setVersion((v) => v + 1)} />
          )}
        </Groupe>

        <Groupe legende={t("pc.formule")} className="cr-bloc">
          {Object.entries(FORMULES).map(([cle, f]) => (
            <label key={cle} className="cv-case"><input type="radio" name="formule" checked={formule.mode === "proposee" && formule.cle === cle}
              onChange={() => choisirFormule({ mode: "proposee", cle })} />{(f[langue] || f.fr).replace("{prenom}", "Mariam")}</label>
          ))}
          <label className="cv-case"><input type="radio" name="formule" checked={formule.mode === "libre"} onChange={() => choisirFormule({ mode: "libre", textes: textesLibres })} />{t("pc.formule.libre")}</label>
          {formule.mode === "libre" && (
            <div className="c2-libre">
              <p className="cv-doux cv-petit">{t("pc.formule.libreAide")}</p>
              {langues.map((l) => (
                <Champ key={l} label={t("pc.formule.langue", { langue: nomLangue(l) })} maxLength={140} dir={l === "ar" ? "rtl" : undefined}
                  value={textesLibres[l] || ""} onChange={(e) => choisirFormule({ mode: "libre", textes: { ...textesLibres, [l]: e.target.value } })} />
              ))}
            </div>
          )}
          <label className="cv-case"><input type="radio" name="formule" checked={formule.mode === "aucune"} onChange={() => choisirFormule({ mode: "aucune" })} />{t("pc.formule.aucune")}</label>
        </Groupe>

        <Groupe legende={t("pc.ouverture")} className="cr-bloc">
          <label className="cv-case"><input type="radio" name="ouverture" checked={ouverture === "auto"} onChange={() => { setOuverture("auto"); changer({ ouverture: "auto" }); }} />
            {t("pc.ouverture.auto", { nom: t(`pc.ouv.${nomOuverture}`) })}</label>
          <label className="cv-case"><input type="radio" name="ouverture" checked={ouverture === "directe"} onChange={() => { setOuverture("directe"); changer({ ouverture: "directe" }); }} />{t("pc.ouverture.directe")}</label>
          <p className="cv-doux cv-petit">{t("pc.ouverture.aide")}</p>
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
              <label key={l} className="cr-puce"><input type="checkbox" checked={langues.includes(l)} onChange={() => basculerLangue(l)} />{nomLangue(l)}</label>
            ))}
          </div>
        </Groupe>
      </aside>

      <section aria-labelledby="t-apercu-c2" className="c2-apercu">
        <div className="c2-apercu__tete">
          <h2 id="t-apercu-c2" className="cv-titre--section">{t("pc.apercu")}</h2>
          <label className="c2-voir">
            <span className="cv-doux cv-petit">{t("pc.voirComme")}</span>
            <select value={voirComme} onChange={(e) => { setVoirComme(e.target.value); setVersion((v) => v + 1); }} className="cv-saisie">
              <option value="">{t("pc.exemple")}</option>
              {invites.map((i) => <option key={i.code} value={i.code}>{[i.prenom, i.nom].filter(Boolean).join(" ") || i.code}</option>)}
            </select>
          </label>
          <button type="button" className="cr-lien" onClick={() => setVersion((v) => v + 1)}>{t("pc.rejouer")}</button>
        </div>
        {/* Le cadre est le bloc conteneur des éléments « fixed » de la page
            (l'ouverture couvre l'écran de l'INVITÉ, pas celui de l'organisateur). */}
        <div className="c2-cadre">
          <EspaceInviteAvec key={`${version}-${voirComme}`} jeton={`${ev.id}-${voirComme || "exemple"}`} section="" source={source.current} incruste />
        </div>
        <p className="cv-doux cv-petit">{t("pc.apercuAide")}</p>
      </section>

      <PiedEtape n={2} onRetour={onRetour} libelle={t("cr.continuer.invites")} onSuivant={async () => { clearTimeout(minuterie.current); await vider(); onSuivant(); }} />
    </div>
  );
}
