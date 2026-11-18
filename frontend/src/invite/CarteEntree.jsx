// LA CARTE D'ENTRÉE (maquette Invite-carte-entree), après un « oui ».
//
// ADR-009 : l'invitation n'est plus un titre d'accès ; CETTE carte l'est. Le
// serveur ne sert le QR qu'à un « oui » (403 sinon). Le QR gardé dans le
// téléphone est EFFACÉ dès que la réponse n'est plus « oui » : un invité qui
// change d'avis ne garde pas un laissez-passer à montrer (la porte le
// refuserait ou l'avertirait de toute façon, porte.py — ceinture et bretelles).
//
// Registre A : le QR vient du serveur, qui le signe (`/qr.png`, même charge
// que la carte imprimée) ; le navigateur ne le fabrique jamais. Pour tenir
// « il fonctionne même sans réseau », l'image est gardée dans le stockage du
// téléphone à la première ouverture et resservie si le réseau manque.
// La table n'apparaît qu'à partir du jour J (« La Place », pass_vivant.py).
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useT } from "../i18n";
import { Bouton, Icone, QR } from "../ui";
import { useInvite } from "./EspaceInvite";
import { Retour, dateBillet, heureLisible, hotes, itineraire } from "./commun";
import { lienCalendrier } from "./outils";

const CLE_QR = (jeton) => `convivio.qr.${jeton}`;

export function oublierQr(jeton) {
  try { localStorage.removeItem(CLE_QR(jeton)); } catch { /* stockage bloqué : rien n'était gardé */ }
}

function useQrGarde(src, jeton) {
  const [image, setImage] = useState(() => { try { return localStorage.getItem(CLE_QR(jeton)) || ""; } catch { return ""; } });
  useEffect(() => {
    if (!src) return undefined;
    let vivant = true;
    fetch(src).then((r) => {
      if (r.ok) return r.blob();
      // Le serveur a RÉPONDU non (plus de « oui ») : le QR gardé part avec.
      if (r.status === 403 && vivant) { oublierQr(jeton); setImage(""); }
      return Promise.reject();
    })
      .then((b) => new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); }))
      .then((url) => { if (!vivant) return; setImage(url); try { localStorage.setItem(CLE_QR(jeton), url); } catch { /* stockage plein : l'image en ligne suffit */ } })
      .catch(() => { /* hors ligne : on garde l'image déjà enregistrée */ });
    return () => { vivant = false; };
  }, [src, jeton]);
  return image || src;
}

export default function CarteEntree() {
  const { t, langue } = useT();
  const { evenementId, code, jeton, source, donnees, vers, demo } = useInvite();
  const { evenement: ev, invite: inv, refonte: r = {} } = donnees;
  const present = inv.rsvp_reponse === "present";
  const qr = useQrGarde(present ? source.qrUrl(evenementId, code) : "", jeton);
  useEffect(() => { if (!present) oublierQr(jeton); }, [present, jeton]);

  if (!present) {
    return (
      <div className="iv">
        <Retour vers={vers("")} />
        <p className="iv-centre">{inv.rsvp_reponse === "absent" ? t("ce.absent") : t("po.ce.attente")}</p>
        <Bouton vers={vers(inv.rsvp_reponse === "absent" ? "absent" : "reponse")} variante="contour" large>{t("iv.modifier")}</Bouton>
      </div>
    );
  }

  const choisis = (r.moments || []).filter((m) => (r.moments_choisis || []).includes(m.id));
  const premier = choisis[0] || (r.moments || [])[0];
  const heure = premier?.heure || ev.heure;
  const personnes = 1 + (inv.rsvp_nb || 0);
  const a = ev.nom_marie, b = ev.nom_mariee;
  const lesHotes = hotes(ev, t);
  const nom = [inv.prenom, inv.nom].filter(Boolean).join(" ");
  const cal = lienCalendrier({ ...ev, id: evenementId }, premier, lesHotes);
  const lieu = premier?.lieu || ev.lieu_ceremonie || ev.ville;

  return (
    <div className="iv">
      <Retour vers={vers("")} droite={<Link to={vers("reponse")} className="cv-petit">{t("iv.modifier")}</Link>} />
      <div className="iv-tete-centre">
        <span className="iv-coche" aria-hidden="true"><Icone nom="valider" taille={22} /></span>
        <h1 className="iv-titre iv-titre--centre">{t("ce.titre")}{inv.prenom && <> <em>{inv.prenom}{t("iv.excl")}</em></>}</h1>
        <p className="cv-doux">{t("ce.recu", { hotes: lesHotes })}</p>
      </div>

      <section className="iv-billet" data-ambiance="ivoire" aria-label={t("ce.billet")}>
        <div className="iv-billet__haut">
          <div>
            <span className="iv-sur iv-sur--billet">{t("ce.billet")}</span>
            <p className="iv-billet__noms">{a && b ? <>{a} &amp; {b}</> : ev.titre}</p>
          </div>
          <p className="iv-billet__quand">
            {dateBillet(ev.date, langue)}
            {heure && <><br />{t("ce.des", { heure: heureLisible(heure, langue) })}</>}
          </p>
        </div>
        <div className="iv-billet__qr"><QR src={qr} libelle={t("ce.qr", { nom })} taille={200} /></div>
        <dl className="iv-billet__chiffres">
          {inv.table && <div><dt>{t("ce.table")}</dt><dd>{inv.table}</dd></div>}
          <div><dt>{t(personnes === 1 ? "ce.personnes.un" : "ce.personnes")}</dt><dd>{personnes}</dd></div>
          {choisis.length > 0 && <div><dt>{t(choisis.length === 1 ? "ce.moments.un" : "ce.moments")}</dt><dd>{choisis.length}</dd></div>}
        </dl>
      </section>
      {!inv.table && inv.table_scellee && <p className="iv-note cv-doux cv-petit">{t("ce.tableBientot")}</p>}
      <p className="iv-note cv-doux">{t("ce.presenter")}</p>

      {!demo && !source.apercu && (
        <Link to={vers("fil")} className="iv-vers-fil">
          <Icone nom="photo" taille={22} />
          <span><b>{t("ce.fil")}</b><span className="cv-doux cv-petit">{t("ce.filAide")}</span></span>
          <Icone nom="suivant" taille={20} />
        </Link>
      )}
      <div className="iv-gestes">
        {cal && <a href={cal} download="convivio.ics"><Icone nom="agenda" taille={20} />{t("ce.calendrier")}</a>}
        {lieu && <a href={itineraire(lieu)} target="_blank" rel="noopener noreferrer"><Icone nom="lieu" taille={20} />{t("ce.itineraire")}</a>}
        <Link to={vers("programme")}><Icone nom="horloge" taille={20} />{t("iv.programme")}</Link>
      </div>
    </div>
  );
}
