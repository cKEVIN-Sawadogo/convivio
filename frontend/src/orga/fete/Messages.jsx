// LES MESSAGES (maquette Messages).
//
// À gauche : les messages à envoyer puis ceux déjà partis (regrouper,
// organisateur/messages.js). À droite : le message choisi — à qui, le texte
// avec ses champs ({prenom}, {lien}…, rendus par le SERVEUR), quand, et
// l'aperçu dans un téléphone (le vrai texte du premier destinataire).
// « Quand » : une date de rappel (Convivio le rappelle sur le tableau de
// bord ; aucun envoi ne part seul, faute de tâche planifiée en production)
// ou « maintenant » : le courriel part d'un coup, par lots ; WhatsApp et
// SMS se font d'un geste par invité (décision 5).
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "../../i18n";
import { apiMessages } from "../../api/client";
import { Bouton, Champ, Logo } from "../../ui";
import { Chargement } from "../../etats/Etats";
import { CHAMPS, REPONSES, inserer, regrouper } from "../../organisateur/messages";
import { lienSms, lienWhatsApp } from "../../organisateur/invites";
import { titreFete } from "../../organisateur/sections";
import { premierDuMois } from "../../invite/outils";
import { dateLongue } from "../dates";
import { useFete } from "./EspaceFete";

function Envoi({ id, m, onChange }) {
  const { t } = useT();
  const [dest, setDest] = useState(null);
  const [faits, setFaits] = useState(() => new Set());
  const [courriel, setCourriel] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => { apiMessages.destinataires(id, m.id).then(setDest).catch(() => setDest([])); }, [id, m.id]);
  if (!dest) return <Chargement quoi="" blocs={1} />;
  if (!dest.length) return <p className="cv-doux">{t("ms.sansDest")}</p>;
  const parCourriel = dest.filter((d) => d.courriel && !d.envoye_par).length;
  const parTelephone = dest.filter((d) => d.telephone);
  async function courriels() {
    setEnvoi(true);
    try { setCourriel(await apiMessages.courriels(id, m.id)); onChange(); } catch { setCourriel({ erreur: true }); }
    setEnvoi(false);
  }
  const toucher = (d, canal) => { apiMessages.envoi(id, m.id, d.invite_id, canal); setFaits((s) => new Set(s).add(d.invite_id)); };
  return (
    <div className="fe-envoi">
      {courriel && !courriel.erreur ? (
        <p role="status">{t("ms.courrielsFait", { n: courriel.envoyes })}{courriel.restants ? ` ${t("ms.restants", { n: courriel.restants })}` : ""}</p>
      ) : parCourriel > 0 && <Bouton onClick={courriels} disabled={envoi}>{t("ms.courriels", { n: parCourriel })}</Bouton>}
      {courriel?.erreur && <p role="alert" className="cv-petit">{t("ms.erreur")}</p>}
      {parTelephone.length > 0 && <h3 className="fe-sur">{t("ms.gestes")}</h3>}
      <ul className="cv-liste fe-relances">
        {parTelephone.map((d) => (
          <li key={d.invite_id}>
            <span>{d.nom}{(d.envoye_par || faits.has(d.invite_id)) && <span className="cv-doux cv-petit"> · {t("ms.fait")}</span>}</span>
            <span className="fe-relances__gestes">
              <Bouton taille="petit" variante="contour" icone="whatsapp" href={lienWhatsApp(d.telephone, d.texte)} target="_blank"
                rel="noopener noreferrer" onClick={() => toucher(d, "whatsapp")}>{t("gi.canal.whatsapp")}</Bouton>
              <Bouton taille="petit" variante="contour" href={lienSms(d.telephone, d.texte)} onClick={() => toucher(d, "sms")}>{t("gi.canal.sms")}</Bouton>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Editeur({ id, m, groupes, onChange, onSupprime }) {
  const { t, langue } = useT();
  const { ev } = useFete();
  const [titre, setTitre] = useState(m.titre);
  const [texte, setTexte] = useState(m.texte);
  const [cible, setCible] = useState(m.cible);
  const [quand, setQuand] = useState(m.rappel_le ? "rappel" : "maintenant");
  const [rappel, setRappel] = useState(m.rappel_le || "");
  const [apercu, setApercu] = useState(null);
  const [etat, setEtat] = useState("");
  const zone = useRef(null);

  useEffect(() => {
    const minuterie = setTimeout(() => { apiMessages.apercu(id, texte, cible).then(setApercu).catch(() => {}); }, 400);
    return () => clearTimeout(minuterie);
  }, [id, texte, cible]);

  function insererChamp(c) {
    const el = zone.current;
    const r = inserer(texte, el?.selectionStart, el?.selectionEnd, c);
    setTexte(r.texte);
    requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(r.curseur, r.curseur); } });
  }
  async function enregistrer() {
    try {
      await apiMessages.modifier(id, m.id, { titre, texte, cible, rappel_le: quand === "rappel" ? rappel : "" });
      setEtat(t("ms.enregistre")); onChange();
    } catch { setEtat(t("ms.erreur")); }
  }
  async function supprimer() {
    try { await apiMessages.supprimer(id, m.id); onSupprime(); } catch { setEtat(t("ms.erreur")); }
  }
  const basculerGroupe = (g) => setCible((c) => ({ ...c, groupes: c.groupes.includes(g) ? c.groupes.filter((x) => x !== g) : [...c.groupes, g] }));
  const vides = apercu?.champs_vides || [];

  return (
    <section className="cv-carte fe-message" aria-labelledby="ms-titre">
      <div className="fe-message__corps">
        <h2 id="ms-titre" className="fe-message__titre">{titre || m.titre}</h2>
        {!m.modele && <Champ label={t("ms.nomMessage")} value={titre} maxLength={120} onChange={(e) => setTitre(e.target.value)} />}
        <div className="fe-bloc">
          <Champ label={t("ms.aQui")} value={cible.reponses}
            onChange={(e) => setCible((c) => ({ ...c, reponses: e.target.value }))}
            choix={REPONSES.map((r) => ({ valeur: r, libelle: t(`ms.r.${r}`) }))} />
          {groupes.length > 0 && (
            <div className="fe-filtres" role="group" aria-label={t("ms.groupes")}>
              {groupes.map((g) => <button key={g} type="button" aria-pressed={cible.groupes.includes(g)} onClick={() => basculerGroupe(g)}>{g}</button>)}
            </div>
          )}
          <p className="cv-doux cv-petit">{t("ms.ligne", { n: m.destinataires, e: m.envoyes })}</p>
        </div>
        <label className="cv-champ">
          {t("ms.leMessage")}
          <textarea ref={zone} className="cv-saisie fe-message__texte" rows={6} maxLength={2000} value={texte} onChange={(e) => setTexte(e.target.value)} />
        </label>
        <div className="fe-inserer">
          <span className="cv-doux cv-petit">{t("ms.inserer")}</span>
          {CHAMPS.map((c) => <button key={c} type="button" onClick={() => insererChamp(c)}>{t(`ms.c.${c}`)}</button>)}
        </div>
        {vides.length > 0 && <p className="cv-petit fe-alerte">{t("ms.vides", { champs: vides.map((c) => t(`ms.c.${c}`)).join(", ") })}</p>}
        <fieldset className="fe-bloc">
          <legend className="fe-legende-champ">{t("ms.quand")}</legend>
          <label className="cv-case"><input type="radio" name="quand" checked={quand === "rappel"} onChange={() => setQuand("rappel")} />
            <span>{t("ms.rappel")}</span></label>
          {quand === "rappel" && <Champ label={t("ms.rappel")} type="date" value={rappel} onChange={(e) => setRappel(e.target.value)}
            aide={rappel ? premierDuMois(dateLongue(rappel, langue), langue) : t("ms.rappelAide")} />}
          <label className="cv-case"><input type="radio" name="quand" checked={quand === "maintenant"} onChange={() => setQuand("maintenant")} />
            <span>{t("ms.maintenant")}</span></label>
        </fieldset>
        <div className="fe-boutons">
          <Bouton variante="prune" onClick={enregistrer}>{t("ms.enregistrer")}</Bouton>
          {!m.modele && <Bouton variante="lien" onClick={supprimer}>{t("ms.supprimer")}</Bouton>}
        </div>
        <p role="status" className="cv-petit">{etat}</p>
        {quand === "maintenant" && texte.trim() && <Envoi id={id} m={m} onChange={onChange} />}
      </div>
      <figure className="fe-tel" aria-label={apercu ? t("ms.apercu", { prenom: apercu.prenom }) : undefined}>
        <figcaption className="cv-doux cv-petit">{apercu ? t("ms.apercu", { prenom: apercu.prenom }) : ""}</figcaption>
        <div className="fe-tel__ecran">
          <div className="fe-tel__bulle">
            <p>{apercu?.texte || texte}</p>
            <div className="fe-tel__carte" data-ambiance="nuit">
              <Logo trait="or" nom={false} taille={22} titre="" />
              <span className="fe-tel__noms">{titreFete(ev)}</span>
              <span className="fe-or cv-petit">{t("ms.ouvrir")}</span>
            </div>
          </div>
        </div>
      </figure>
    </section>
  );
}

export default function Messages() {
  const { t, langue } = useT();
  const { id, recharger: rechargerFete } = useFete();
  const [d, setD] = useState(null);
  const [choisi, setChoisi] = useState(null);
  const [erreur, setErreur] = useState(false);
  const charger = useCallback(() => apiMessages.lister(id).then((x) => { setD(x); return x; }).catch(() => setErreur(true)), [id]);
  useEffect(() => { charger().then((x) => { if (x && !choisi) setChoisi(regrouper(x.messages).aEnvoyer[0]?.id || x.messages[0]?.id || null); }); }, [charger]); // eslint-disable-line react-hooks/exhaustive-deps
  const apres = useCallback(() => { charger(); rechargerFete().catch(() => {}); }, [charger, rechargerFete]);

  if (erreur) return <p role="alert">{t("ms.erreur")}</p>;
  if (!d) return <Chargement quoi="" blocs={3} />;
  const { aEnvoyer, envoyes } = regrouper(d.messages);
  const m = d.messages.find((x) => x.id === choisi);
  async function nouveau() {
    try { const r = await apiMessages.creer(id, t("ms.nouveau")); await charger(); setChoisi(r.id); } catch { setErreur(true); }
  }
  const Ligne = ({ x }) => (
    <li>
      <button type="button" className="fe-msg" aria-pressed={x.id === choisi} onClick={() => setChoisi(x.id)}>
        <span className="fe-msg__haut"><b>{x.titre}</b>{x.rappel_le && <span className="cv-doux cv-petit">{premierDuMois(dateLongue(x.rappel_le, langue, { day: "numeric", month: "short" }), langue)}</span>}</span>
        <span className="cv-doux cv-petit">{t("ms.ligne", { n: x.destinataires, e: x.envoyes })} · {t(`ms.r.${x.cible.reponses}`)}</span>
      </button>
    </li>
  );
  return (
    <div className="fe fe--large">
      <div className="fe-tete">
        <h1 className="cv-titre cv-titre--1 fe-h1">{t("ms.titre")}</h1>
        <Bouton icone="ajouter" onClick={nouveau}>{t("ms.ecrire")}</Bouton>
      </div>
      <div className="fe-messages">
        <nav aria-label={t("ms.titre")} className="fe-messages__liste">
          {!d.messages.length && <p className="cv-doux">{t("ms.aucun")}</p>}
          {aEnvoyer.length > 0 && <><h2 className="fe-sur">{t("ms.programmes")}</h2><ul>{aEnvoyer.map((x) => <Ligne key={x.id} x={x} />)}</ul></>}
          {envoyes.length > 0 && <><h2 className="fe-sur">{t("ms.envoyes")}</h2><ul className="fe-msg--fini">{envoyes.map((x) => <Ligne key={x.id} x={x} />)}</ul></>}
        </nav>
        {m ? <Editeur key={m.id} id={id} m={m} groupes={d.groupes} onChange={apres} onSupprime={() => { setChoisi(null); apres(); }} />
          : <p className="cv-doux">{t("ms.choisir")}</p>}
      </div>
    </div>
  );
}
