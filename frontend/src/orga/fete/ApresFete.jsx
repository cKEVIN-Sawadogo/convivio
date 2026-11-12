// CE QUE L'ANCIEN ESPACE OFFRAIT ET QUI N'AVAIT PAS ENCORE D'ÉCRAN NEUF
// (retrait, second lot — ADR-007). Défaut trouvé le 2026-11-12 : depuis que
// /evenements/:id/<section> mène au nouvel espace (retrait 1), quatre
// fonctions du serveur n'avaient plus aucun écran — masquer un mot, le
// coffre (conservation longue), le livre souvenir, le lien du photographe —
// et « À ton tour ». Elles vivent maintenant sous le mur de Souvenirs,
// avec les mêmes garde-fous que les anciens panneaux :
// - un mot se MASQUE, il ne s'efface pas (les hôtes choisissent ce qu'on
//   montre, pas ce qui a été dit) ;
// - le coffre est un consentement explicite, réversible ;
// - le livre : attestation du droit à l'image et adresse COMPLÈTE avant tout
//   paiement ; pas de bouton « Commander » sans imprimeur branché (le
//   serveur le dit : `commandable`) ; le prix vient du serveur ;
// - le photographe : seulement si la livraison professionnelle est ouverte
//   (LIVRAISON_PRO_ACTIF) ; sinon on ne montre rien ;
// - « À ton tour » : deux cadeaux au plus, et jamais l'adresse de qui a
//   accepté.
import { useCallback, useEffect, useState } from "react";
import { useT } from "../../i18n";
import {
  api, creerDon, creerLivraison, fermerLivraison, imageAuthentifiee, listerBenedictions, listerDiffusion,
  listerDons, listerLivraisons, livreCheckout, livreStatut, masquerBenediction,
} from "../../api/client";
import { Bouton, Carte, Case, Champ, Interrupteur, Pastille } from "../../ui";

function Copier({ valeur }) {
  const { t } = useT();
  const [fait, setFait] = useState(false);
  async function copier() {
    try { await navigator.clipboard.writeText(valeur); setFait(true); setTimeout(() => setFait(false), 2000); } catch { /* le lien reste lisible à côté */ }
  }
  return <Bouton taille="petit" variante="contour" onClick={copier}>{fait ? t("af.copie") : t("af.copier")}</Bouton>;
}

function Lien({ valeur }) {
  return (
    <div className="af-lien">
      <code>{valeur}</code>
      <Copier valeur={valeur} />
    </div>
  );
}

function Mots({ id }) {
  const { t } = useT();
  const [d, setD] = useState(null);
  const [erreur, setErreur] = useState(false);
  const charger = useCallback(() => listerBenedictions(id).then(setD).catch(() => setErreur(true)), [id]);
  useEffect(() => { charger(); }, [charger]);
  async function basculer(b) {
    try { await masquerBenediction(id, b.invite_id, !b.masquee); charger(); } catch { setErreur(true); }
  }
  if (!d) return erreur ? <p role="alert" className="cv-petit">{t("fm.erreur")}</p> : null;
  return (
    <Carte titre={t("af.mots")}>
      <p className="cv-doux">{d.absents === 0 ? t("absent.panelNoDeclines") : d.recues === 0 ? t("af.motsAucun", { a: d.absents }) : t(d.recues === 1 ? "af.motsCompte.un" : "af.motsCompte", { n: d.recues, a: d.absents })}</p>
      {d.benedictions.length ? (
        <ul className="cv-liste af-mots">
          {d.benedictions.map((b) => (
            <li key={b.invite_id} className={b.masquee ? "af-masque" : ""}>
              <span><q>{b.texte}</q><span className="cv-doux cv-petit">{b.auteur}{b.masquee ? ` · ${t("af.masque")}` : ""}</span></span>
              <Bouton taille="petit" variante="contour" onClick={() => basculer(b)}>{b.masquee ? t("absent.unhide") : t("absent.hide")}</Bouton>
            </li>
          ))}
        </ul>
      ) : null}
      {d.benedictions.length > 0 && <p className="cv-doux cv-petit">{t("absent.panelPurgeNote")}</p>}
      {erreur && <p role="alert" className="cv-petit">{t("fm.erreur")}</p>}
    </Carte>
  );
}

function Coffre({ id, ev, recharger }) {
  const { t } = useT();
  const [erreur, setErreur] = useState(false);
  return (
    <Carte titre={t("af.coffre")}>
      <Interrupteur libelle={t("af.coffreLibelle")} precision={t("gp.coffreDesc")} actif={!!ev.conservation_etendue}
        onChange={(v) => { setErreur(false); api.modifierEvenement(id, { conservation_etendue: v }).then(recharger).catch(() => setErreur(true)); }} />
      {erreur && <p role="alert" className="cv-petit">{t("fm.erreur")}</p>}
    </Carte>
  );
}

const ADRESSE_VIDE = { nom: "", telephone: "", ligne1: "", ligne2: "", ville: "", region: "", code_postal: "", pays: "" };

function Livre({ id }) {
  const { t } = useT();
  const [l, setL] = useState(null);
  const [droit, setDroit] = useState(false);
  // Vide au départ : le livre part souvent chez quelqu'un d'autre (c'est un
  // cadeau) ; on ne pré-remplit rien depuis le compte.
  const [adr, setAdr] = useState(ADRESSE_VIDE);
  const [erreur, setErreur] = useState("");
  useEffect(() => { livreStatut(id).then(setL).catch(() => {}); }, [id]);
  if (!l?.disponible) return null;
  const c = l.commande;
  const champ = (cle, libelle, autres = {}) => (
    <Champ label={t(libelle)} value={adr[cle]} onChange={(e) => setAdr({ ...adr, [cle]: cle === "pays" ? e.target.value.toUpperCase() : e.target.value })} {...autres} />
  );
  const complet = droit && adr.nom.trim() && adr.ligne1.trim() && adr.ville.trim() && adr.pays.length === 2;
  async function voir() {
    const onglet = window.open("", "_blank");
    if (onglet) onglet.opener = null;
    try { const u = await imageAuthentifiee(`/api/evenements/${id}/livre/pdf`); if (onglet) onglet.location.href = u; } catch { if (onglet) onglet.close(); setErreur(t("fm.erreur")); }
  }
  async function commander() {
    setErreur("");
    try { const r = await livreCheckout(id, droit, adr); window.location.href = r.url_paiement; } catch (x) { setErreur(x.message || t("fm.erreur")); }
  }
  return (
    <Carte titre={t("gp.livreTitle")}>
      {c.statut !== "brouillon" ? <p>{t("gp.livreOrdered")}</p> : (
        <>
          <p className="cv-doux">{t("gp.livreReady", { n: c.nb_photos, prix: `${c.montant} ${l.devise}` })}</p>
          {l.commandable !== false ? (
            <>
              <Case libelle={t("gp.livreConsent")} checked={droit} onChange={(e) => setDroit(e.target.checked)} />
              <fieldset className="af-adresse">
                <legend>{t("gp.livreAdresseTitle")}</legend>
                {champ("nom", "gp.livreAdrNom", { required: true, autoComplete: "name" })}
                {champ("telephone", "gp.livreAdrTel", { type: "tel", autoComplete: "tel" })}
                {champ("ligne1", "gp.livreAdrLigne1", { required: true, autoComplete: "address-line1" })}
                {champ("ligne2", "gp.livreAdrLigne2", { autoComplete: "address-line2" })}
                {champ("ville", "gp.livreAdrVille", { required: true, autoComplete: "address-level2" })}
                {champ("region", "gp.livreAdrRegion", { autoComplete: "address-level1" })}
                {champ("code_postal", "gp.livreAdrCP", { autoComplete: "postal-code" })}
                {champ("pays", "gp.livreAdrPays", { required: true, maxLength: 2, aide: t("gp.livreAdrPaysAide"), autoComplete: "country" })}
              </fieldset>
            </>
          ) : <p className="cv-doux cv-petit">{t("gp.livreSoon")}</p>}
          <div className="fe-boutons">
            <Bouton variante="contour" onClick={voir}>{t("gp.livreView")}</Bouton>
            {l.commandable !== false && <Bouton onClick={commander} disabled={!complet}>{t("gp.livreOrder")}</Bouton>}
          </div>
        </>
      )}
      {erreur && <p role="alert" className="cv-petit">{erreur}</p>}
    </Carte>
  );
}

function Photographe({ id }) {
  const { t } = useT();
  const [d, setD] = useState(null);
  const [nom, setNom] = useState("");
  const [diffusion, setDiffusion] = useState(null);
  const [erreur, setErreur] = useState("");
  const charger = useCallback(() => listerLivraisons(id).then(setD).catch(() => {}), [id]);
  useEffect(() => { charger(); }, [charger]);
  if (!d?.ouvert) return null;
  const geste = (p) => { setErreur(""); return p.then(charger).catch((x) => setErreur(x.message || t("fm.erreur"))); };
  return (
    <Carte titre={t("af.photographe")}>
      <p className="cv-doux">{d.venus > 0 ? t("livr.panelIntro", { n: d.venus }) : t("livr.panelIntroNoGuests")}</p>
      <form className="af-ligne" onSubmit={(e) => { e.preventDefault(); if (nom.trim()) geste(creerLivraison(id, nom.trim()).then(() => setNom(""))); }}>
        <Champ label={t("livr.nameLabel")} placeholder={t("livr.namePlaceholder")} value={nom} onChange={(e) => setNom(e.target.value)} maxLength={120} />
        <Bouton type="submit" disabled={!nom.trim()}>{t("livr.entrust")}</Bouton>
      </form>
      {d.livraisons.length ? (
        <ul className="cv-liste af-liste">
          {d.livraisons.map((l) => (
            <li key={l.id} className={l.fermee ? "af-masque" : ""}>
              <span className="af-haut"><b>{l.nom}</b>
                <Pastille ton={l.a_livre ? "succes" : undefined}>{l.a_livre ? t("livr.deliveredCount", { n: l.photos, max: l.plafond }) : t("livr.awaiting")}</Pastille>
                {!l.fermee && <Bouton taille="petit" variante="contour" onClick={() => geste(fermerLivraison(id, l.id))}>{t("livr.close")}</Bouton>}
              </span>
              {l.lien && <Lien valeur={l.lien} />}
            </li>
          ))}
        </ul>
      ) : <p className="cv-doux">{t("livr.panelEmpty")}</p>}
      {d.venus > 0 && <Bouton variante="contour" onClick={() => listerDiffusion(id).then(setDiffusion).catch(() => setErreur(t("fm.erreur")))}>{t("livr.announce", { n: d.venus })}</Bouton>}
      {diffusion && (
        <div className="af-diffusion">
          <p className="cv-doux cv-petit">{t("livr.announceHelp")}</p>
          <ul className="cv-liste af-liste">
            {diffusion.map((x) => <li key={x.lien}><span className="af-haut"><b>{x.nom}</b><span className="cv-doux cv-petit">{x.telephone || "—"}</span></span><Lien valeur={x.lien} /></li>)}
          </ul>
        </div>
      )}
      <p className="cv-doux cv-petit">{t("af.credit")}</p>
      {erreur && <p role="alert" className="cv-petit">{erreur}</p>}
    </Carte>
  );
}

function ATonTour({ id }) {
  const { t } = useT();
  const [d, setD] = useState(null);
  const [pour, setPour] = useState("");
  const [erreur, setErreur] = useState("");
  const charger = useCallback(() => listerDons(id).then(setD).catch(() => {}), [id]);
  useEffect(() => { charger(); }, [charger]);
  if (!d) return null;
  async function offrir(e) {
    e.preventDefault();
    setErreur("");
    try { await creerDon(id, pour.trim()); setPour(""); charger(); } catch (x) { setErreur(x.message || t("fm.erreur")); }
  }
  return (
    <Carte titre={t("af.atontour")}>
      <p className="cv-doux">{t("don.panelIntro", { max: d.max })}</p>
      {d.restants > 0 && (
        <form className="af-ligne" onSubmit={offrir}>
          <Champ label={t("don.forLabel")} placeholder={t("don.forPlaceholder")} value={pour} onChange={(e) => setPour(e.target.value)} maxLength={120} />
          <Bouton type="submit">{t("don.offer", { n: d.restants })}</Bouton>
        </form>
      )}
      {d.dons.length ? (
        <ul className="cv-liste af-liste">
          {d.dons.map((x) => (
            <li key={x.id}>
              <span className="af-haut"><b>{x.pour || t("don.forSomeone")}</b>
                <Pastille ton={x.a_organise ? "succes" : undefined}>{x.a_organise ? t("don.organised") : x.accepte ? t("don.accepted") : t("don.pending")}</Pastille>
              </span>
              {x.lien && <Lien valeur={x.lien} />}
            </li>
          ))}
        </ul>
      ) : <p className="cv-doux">{t("don.panelEmpty")}</p>}
      <p className="cv-doux cv-petit">{t("don.panelNote")}</p>
      {erreur && <p role="alert" className="cv-petit">{erreur}</p>}
    </Carte>
  );
}

export default function ApresFete({ id, ev, recharger }) {
  return (
    <div className="fe-deux af">
      <div className="fe-colonne">
        <Mots id={id} />
        <Photographe id={id} />
      </div>
      <div className="fe-colonne">
        <Coffre id={id} ev={ev} recharger={recharger} />
        <Livre id={id} />
        <ATonTour id={id} />
      </div>
    </div>
  );
}
