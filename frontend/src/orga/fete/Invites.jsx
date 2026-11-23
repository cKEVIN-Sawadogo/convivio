// INVITÉS ET RÉPONSES (maquettes Invites-suivi, Mobile-invites).
//
// La logique est celle du lot 6·b, pure et déjà testée (organisateur/
// invites.js : filtres, recherche sans accents, état de la carte, places,
// liens WhatsApp et SMS). Ici : la vue de la refonte.
//   - relancer : le courriel part tout seul (le seul canal que Convivio
//     envoie, décision 5) ; WhatsApp et SMS s'ouvrent message déjà écrit ;
//   - noter une réponse (invités sur papier), changer de groupe, modifier,
//     retirer de la liste.
// Sur téléphone, le tableau devient une liste de cartes (fete.css).
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useT } from "../../i18n";
import {
  api, changerGroupe, listerRelances, modifierInvite, noterEnvoi, noterReponse, supprimerInvite, telechargerFichier,
} from "../../api/client";
import { AlerteFormulaire, Bouton, Case, Champ, FeuilleBas, chemins, couleurAvatar } from "../../ui";
import { Chargement } from "../../etats/Etats";
import {
  FILTRES, compter, etatCarte, filtrer, groupes, lienSms, lienWhatsApp, nomComplet, peutRelancer, places,
} from "../../organisateur/invites";
import { ilYa } from "../../organisateur/temps";
import { useFete } from "./EspaceFete";
import OrdrePassage from "./OrdrePassage";

function Groupe({ nom }) {
  if (!nom) return <span className="cv-doux">—</span>;
  return <span className="fe-groupe" style={{ "--avatar-fond": `var(--avatar-${couleurAvatar(nom)})` }}>{nom}</span>;
}

function etatTexte(i, t, langue) {
  const e = etatCarte(i);
  const quand = e.le ? ilYa(e.le, langue) : "";
  switch (e.cle) {
    case "ouverte": return t("gi.e.ouverte", { n: e.n, quand });
    case "repondu": return t("gi.e.repondu");
    case "papier": return t("gi.e.papier", { quand });
    case "envoyee": return t("gi.e.envoyee");
    default: return t("gi.e.pasEnvoyee");
  }
}

const reponseTexte = (i, t) => (i.rsvp_reponse === "present" ? t("gi.r.present") : i.rsvp_reponse === "absent" ? t("gi.r.absent") : t("gi.r.attente"));

/* ---------- Relancer ---------- */
function FeuilleRelance({ id, cibles, onFermer, onChange }) {
  const { t } = useT();
  const [messages, setMessages] = useState(null);
  const [faits, setFaits] = useState(() => new Set());
  const [courriel, setCourriel] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  const aRelancer = (cibles || []).filter(peutRelancer);
  const parCourriel = (cibles || []).filter((i) => (i.courriel || "").trim() && !i.rsvp_reponse);
  useEffect(() => {
    if (!cibles) return;
    setFaits(new Set()); setCourriel(null);
    listerRelances(id).then((r) => setMessages(Object.fromEntries(r.invites.map((x) => [x.id, x.message])))).catch(() => setMessages({}));
  }, [cibles, id]);
  const toucher = (i, canal) => { noterEnvoi(id, i.id, canal); setFaits((s) => new Set(s).add(i.id)); };
  async function courriels() {
    setEnvoi(true);
    try { setCourriel(await api.relancerParCourriel(id, parCourriel.map((i) => i.id))); } catch { setCourriel({ erreur: true }); }
    setEnvoi(false);
  }
  const fermer = () => { onFermer(); if (faits.size || courriel) onChange(); };
  return (
    <FeuilleBas ouverte={!!cibles} onFermer={fermer} ambiance="ivoire" titre={cibles ? t("gi.rl.titre", { n: cibles.length }) : ""}>
      <p className="cv-doux cv-petit">{t("gi.rl.aide")}</p>
      {parCourriel.length > 0 && (
        courriel && !courriel.erreur
          ? <p role="status">{t("gi.rl.courrielFait", { n: courriel.envoyes })}</p>
          : <Bouton large onClick={courriels} disabled={envoi}>{t("gi.rl.courriel", { n: parCourriel.length })}</Bouton>
      )}
      {courriel?.erreur && <p role="alert" className="cv-petit">{t("gi.erreur")}</p>}
      {aRelancer.length > 0 ? (
        <ul className="cv-liste fe-relances">
          {aRelancer.map((i) => {
            const msg = messages?.[i.id];
            return (
              <li key={i.id}>
                <span>{nomComplet(i)}{faits.has(i.id) && <span className="cv-doux cv-petit"> · {t("gi.rl.fait")}</span>}</span>
                <span className="fe-relances__gestes">
                  <Bouton taille="petit" variante="contour" icone="whatsapp" href={msg ? lienWhatsApp(i.telephone, msg) : undefined}
                    target="_blank" rel="noopener noreferrer" aria-disabled={!msg} onClick={() => toucher(i, "whatsapp")}>{t("gi.canal.whatsapp")}</Bouton>
                  <Bouton taille="petit" variante="contour" href={msg ? lienSms(i.telephone, msg) : undefined}
                    aria-disabled={!msg} onClick={() => toucher(i, "sms")}>{t("gi.canal.sms")}</Bouton>
                </span>
              </li>
            );
          })}
        </ul>
      ) : !parCourriel.length && <p>{t("gi.rl.rien")}</p>}
      <Bouton variante="contour" large onClick={fermer}>{t("gi.fermer")}</Bouton>
    </FeuilleBas>
  );
}

/* ---------- Changer de groupe ---------- */
function FeuilleGroupe({ id, cibles, tous, onFermer, onChange }) {
  const { t } = useT();
  const [choix, setChoix] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [erreur, setErreur] = useState(false);
  const liste = groupes(tous);
  async function enregistrer() {
    try {
      await changerGroupe(id, cibles.map((i) => i.id), nouveau.trim() || choix);
      onFermer(); onChange();
    } catch { setErreur(true); }
  }
  return (
    <FeuilleBas ouverte={!!cibles} onFermer={onFermer} ambiance="ivoire" titre={cibles ? t("gi.gr.titre", { n: cibles.length }) : ""}>
      <Champ label={t("gi.gr.choisir")} value={choix} onChange={(e) => setChoix(e.target.value)}
        choix={[{ valeur: "", libelle: t("gi.gr.aucun") }, ...liste.map((g) => ({ valeur: g, libelle: g }))]} />
      <Champ label={t("gi.gr.nouveau")} value={nouveau} maxLength={20} onChange={(e) => setNouveau(e.target.value)} />
      {erreur && <p role="alert" className="cv-petit">{t("gi.erreur")}</p>}
      <Bouton large onClick={enregistrer}>{t("gi.enregistrer")}</Bouton>
    </FeuilleBas>
  );
}

/* ---------- Noter une réponse ---------- */
function FeuilleReponse({ id, invite: i, onFermer, onChange }) {
  const { t } = useT();
  const [rep, setRep] = useState("present");
  const [nb, setNb] = useState(0);
  const [erreur, setErreur] = useState(false);
  useEffect(() => { if (i) { setRep(i.rsvp_reponse || "present"); setNb(i.rsvp_nb || 0); } }, [i]);
  async function enregistrer() {
    try { await noterReponse(id, i.id, rep, rep === "present" ? Number(nb) || 0 : 0); onFermer(); onChange(); } catch { setErreur(true); }
  }
  return (
    <FeuilleBas ouverte={!!i} onFermer={onFermer} ambiance="ivoire" titre={i ? t("gi.nr.titre", { nom: nomComplet(i) }) : ""}>
      <div className="fe-choix" role="radiogroup" aria-label={i ? t("gi.nr.titre", { nom: nomComplet(i) }) : ""}>
        {[["present", t("gi.nr.vient")], ["absent", t("gi.nr.vientPas")]].map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={rep === v} onClick={() => setRep(v)}>{l}</button>
        ))}
      </div>
      {rep === "present" && (i?.accompagnants_max || 0) > 0 && (
        <Champ label={t("gi.nr.accompagnants", { n: i.accompagnants_max })} type="number" min={0} max={i.accompagnants_max}
          inputMode="numeric" value={nb} onChange={(e) => setNb(e.target.value)} />
      )}
      {erreur && <p role="alert" className="cv-petit">{t("gi.erreur")}</p>}
      <Bouton large onClick={enregistrer}>{t("gi.enregistrer")}</Bouton>
    </FeuilleBas>
  );
}

/* ---------- Modifier ---------- */
function FeuilleInvite({ id, invite: i, onFermer, onChange }) {
  const { t } = useT();
  const [f, setF] = useState({});
  const [erreurs, setErreurs] = useState({});
  const [confirmer, setConfirmer] = useState(false);
  useEffect(() => {
    if (!i) return;
    setF({ prenom: i.prenom || "", nom: i.nom || "", cote: i.cote || "", telephone: i.telephone || "", courriel: i.courriel || "", accompagnants_max: i.accompagnants_max || 0, marque: !!i.marque });
    setErreurs({}); setConfirmer(false);
  }, [i]);
  const champ = (cle) => ({ value: f[cle] ?? "", onChange: (e) => setF((x) => ({ ...x, [cle]: e.target.value })) });
  async function enregistrer() {
    try {
      await modifierInvite(id, i.id, { ...f, accompagnants_max: Number(f.accompagnants_max) || 0 });
      onFermer(); onChange();
    } catch (x) {
      setErreurs({ [x?.champ === "courriel" ? "ed-courriel" : "ed-nom"]: { libelle: x?.message || t("gi.erreur") } });
    }
  }
  async function retirer() {
    try { await supprimerInvite(id, i.id); onFermer(); onChange(); } catch { setErreurs({ "ed-nom": { libelle: t("gi.erreur") } }); }
  }
  return (
    <FeuilleBas ouverte={!!i} onFermer={onFermer} ambiance="ivoire" titre={i ? t("gi.ed.titre", { nom: nomComplet(i) }) : ""}>
      <AlerteFormulaire erreurs={erreurs} titre={(n) => t("iv.erreurs", { n })} />
      <div className="fe-form">
        <Champ label={t("gi.ed.prenom")} maxLength={120} {...champ("prenom")} />
        <Champ id="ed-nom" label={t("gi.ed.nom")} maxLength={120} {...champ("nom")} />
        <Champ label={t("gi.ed.groupe")} maxLength={20} {...champ("cote")} />
        <Champ label={t("gi.ed.telephone")} type="tel" maxLength={40} {...champ("telephone")} />
        <Champ id="ed-courriel" label={t("gi.ed.courriel")} type="email" maxLength={255} {...champ("courriel")} erreur={erreurs["ed-courriel"]?.libelle} />
        <Champ label={t("gi.ed.accompagnants")} type="number" min={0} max={20} inputMode="numeric" {...champ("accompagnants_max")} />
        {/* L'invité de marque (lot V1) : annoncé à l'accueil par le scanner. */}
        <Case libelle={t("gi.ed.marque")} precision={t("gi.ed.marqueAide")} checked={!!f.marque}
          onChange={(e) => setF((x) => ({ ...x, marque: e.target.checked }))} />
      </div>
      <Bouton large onClick={enregistrer}>{t("gi.enregistrer")}</Bouton>
      {/* ADR-009 : pour qui vient sans téléphone, le passe papier — seulement
          après un « oui » (le serveur le refuse sinon). */}
      {i?.rsvp_reponse === "present" && (
        <>
          <Bouton variante="contour" large icone="qr"
            onClick={() => telechargerFichier(`/api/evenements/${id}/invites/${i.id}/passe.pdf`, `carte-entree-${i.code}.pdf`)
              .catch(() => setErreurs({ "ed-nom": { libelle: t("gi.erreur") } }))}>{t("po.passe")}</Bouton>
          <p className="cv-doux cv-petit">{t("po.passeAide")}</p>
        </>
      )}
      {confirmer ? (
        <div className="fe-confirmer" role="alert">
          <p>{i && t("gi.ed.confirmer", { nom: nomComplet(i) })}</p>
          <Bouton variante="danger" onClick={retirer}>{t("gi.ed.supprimer")}</Bouton>
        </div>
      ) : <Bouton variante="danger" large onClick={() => setConfirmer(true)}>{t("gi.ed.supprimer")}</Bouton>}
    </FeuilleBas>
  );
}

export default function Invites() {
  const { t, langue } = useT();
  const { id, ev, recharger: rechargerFete } = useFete();
  const [tous, setTous] = useState(null);
  const [filtre, setFiltre] = useState("tous");
  const [q, setQ] = useState("");
  const [choisis, setChoisis] = useState(() => new Set());
  const [relance, setRelance] = useState(null);
  const [groupe, setGroupe] = useState(null);
  const [reponse, setReponse] = useState(null);
  const [edition, setEdition] = useState(null);
  const [erreur, setErreur] = useState(false);

  const charger = useCallback(() => api.listerInvites(id).then(setTous).catch(() => setErreur(true)), [id]);
  useEffect(() => { charger(); }, [charger]);
  const apres = useCallback(() => { charger(); rechargerFete().catch(() => {}); setChoisis(new Set()); }, [charger, rechargerFete]);
  const fermer = useCallback(() => { setRelance(null); setGroupe(null); setReponse(null); setEdition(null); }, []);

  const n = useMemo(() => (tous ? compter(tous) : {}), [tous]);
  const visibles = useMemo(() => (tous ? filtrer(tous, filtre, q) : []), [tous, filtre, q]);
  const lesGroupes = useMemo(() => (tous ? groupes(tous) : []), [tous]);
  if (erreur) return <p role="alert">{t("gi.erreur")}</p>;
  if (!tous) return <Chargement quoi="" blocs={3} />;

  const selection = tous.filter((i) => choisis.has(i.id));
  const totalPlaces = tous.reduce((s, i) => s + places(i), 0);
  const basculer = (iid) => setChoisis((s) => { const x = new Set(s); if (x.has(iid)) x.delete(iid); else x.add(iid); return x; });
  const toutCoche = visibles.length > 0 && visibles.every((i) => choisis.has(i.id));

  function action(i) {
    if (peutRelancer(i) || ((i.courriel || "").trim() && !i.rsvp_reponse)) return { texte: t("gi.a.relancer"), faire: () => setRelance([i]) };
    if (!i.rsvp_reponse || i.reponse_par === "organisateur") return { texte: t("gi.a.noter"), faire: () => setReponse(i) };
    return { texte: t("gi.a.modifier"), faire: () => setEdition(i) };
  }

  return (
    <div className="fe">
      <div className="fe-tete">
        <div>
          <h1 className="cv-titre cv-titre--1 fe-h1">{t("gi.titre")}</h1>
          <p className="cv-doux cv-petit fe-resume">{t("gi.resume", { n: tous.length, p: totalPlaces })}</p>
        </div>
        <div className="fe-boutons">
          <Bouton variante="contour" onClick={() => telechargerFichier(`/api/evenements/${id}/export-invites.csv`, `invites_${id}.csv`).catch(() => setErreur(true))}>{t("gi.exporter")}</Bouton>
          <Bouton vers={chemins.creation(id, "invites")} icone="ajouter">{t("gi.ajouter")}</Bouton>
        </div>
      </div>

      <div className="fe-outils">
        <div className="fe-filtres" role="group" aria-label={t("gi.filtres")}>
          {FILTRES.map((f) => (
            <button key={f} type="button" aria-pressed={filtre === f} className={f === "sans_contact" ? "fe-filtre--alerte" : undefined}
              onClick={() => setFiltre(f)}>{t(`gi.f.${f}`)} · {n[f]}</button>
          ))}
        </div>
        <label className="fe-cherche">
          <span className="cv-invisible">{t("gi.chercher")}</span>
          <input type="search" className="cv-saisie" placeholder={t("gi.chercher")} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      {selection.length > 0 && (
        <div className="fe-barre" role="status">
          <p><b>{t("gi.selection", { n: selection.length })}</b> · {t("gi.selectionAide", { r: selection.filter((i) => !i.rsvp_reponse).length })}</p>
          <Bouton variante="prune" onClick={() => setRelance(selection)}>{t("gi.relancer")}</Bouton>
          <Bouton variante="contour" onClick={() => setGroupe(selection)}>{t("gi.changerGroupe")}</Bouton>
        </div>
      )}

      {visibles.length ? (
        <div className="fe-tableau">
          <table>
            <thead>
              <tr>
                <th scope="col"><label className="fe-case"><input type="checkbox" checked={toutCoche}
                  onChange={() => setChoisis(toutCoche ? new Set() : new Set(visibles.map((i) => i.id)))} /><span className="cv-invisible">{t("gi.toutSelectionner")}</span></label></th>
                <th scope="col">{t("gi.c.invite")}</th>
                <th scope="col">{t("gi.c.groupe")}</th>
                <th scope="col">{t("gi.c.carte")}</th>
                <th scope="col">{t("gi.c.places")}</th>
                <th scope="col">{t("gi.c.par")}</th>
                <th scope="col"><span className="cv-invisible">{t("gi.c.action")}</span></th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((i) => {
                const a = action(i);
                return (
                  <tr key={i.id} aria-selected={choisis.has(i.id)}>
                    <td><label className="fe-case"><input type="checkbox" checked={choisis.has(i.id)} onChange={() => basculer(i.id)} />
                      <span className="cv-invisible">{t("gi.choisir", { nom: nomComplet(i) })}</span></label></td>
                    <td className="fe-tableau__nom">
                      <button type="button" className="fe-nom" onClick={() => setEdition(i)}>{nomComplet(i)}</button>
                      <span className={`fe-rep fe-rep--${i.rsvp_reponse || "attente"}`}>{reponseTexte(i, t)}</span>
                      {i.marque && <span className="fe-marque">{t("gi.marque")}</span>}
                    </td>
                    <td><Groupe nom={i.cote} /></td>
                    <td className="cv-doux">{etatTexte(i, t, langue)}</td>
                    <td>{places(i)}</td>
                    <td className="cv-doux">{i.envoyee_par ? t(`gi.canal.${i.envoyee_par}`) : "—"}</td>
                    <td><button type="button" className="fe-action" onClick={a.faire}>{a.texte}</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="cv-doux">{tous.length ? t("gi.vide") : t("gi.videTout")}{!tous.length && <> <Link to={chemins.creation(id, "invites")}>{t("gi.ajouter")}</Link></>}</p>}

      <p className="cv-doux cv-petit">{t("gi.notePapier")}</p>

      {/* L'ordre de passage des groupes (dot, délégations — lot V2). */}
      <OrdrePassage id={id} ev={ev} groupes={lesGroupes} onChange={() => rechargerFete().catch(() => {})} />

      <FeuilleRelance id={id} cibles={relance} onFermer={fermer} onChange={apres} />
      <FeuilleGroupe id={id} cibles={groupe} tous={tous} onFermer={fermer} onChange={apres} />
      <FeuilleReponse id={id} invite={reponse} onFermer={fermer} onChange={apres} />
      <FeuilleInvite id={id} invite={edition} onFermer={fermer} onChange={apres} />
    </div>
  );
}
