// L'INVITATION REÇUE (maquette Invitation) : le prénom de l'invité, les
// hôtes, la phrase, quand et où (le premier de SES moments), répondre, et
// autour de la fête (programme, souvenirs, cagnotte ; le fil viendra en
// phase 7).
import { Link } from "react-router-dom";
import { useT } from "../i18n";
import { Bouton, Icone, Lanterne, Logo, chemins } from "../ui";
import { useInvite } from "./EspaceInvite";
import { ChoixLangue, dateCourteInvite, heureLisible, hotes, itineraire, jourMois } from "./commun";

export default function Invitation() {
  const { t, langue } = useT();
  const { donnees, vers, demo, source } = useInvite();
  const { evenement: ev, invite: inv, refonte: r = {} } = donnees;
  const premier = (r.moments || [])[0];
  const lieu = premier?.lieu || ev.lieu_ceremonie || "";
  const heure = premier?.heure || ev.heure;
  const a = ev.nom_marie, b = ev.nom_mariee;
  const repondu = inv.rsvp_reponse;

  return (
    <div className="iv">
      <div className="iv-haut">
        <Logo trait="or" nom={false} taille={26} titre="Convivio" />
        <ChoixLangue langues={ev.langues} />
      </div>
      <div className="iv-carte">
        <Lanterne couleur="or" x="calc(50% - 9px)" y="0" largeur={18} halo={40} />
        <p className="iv-petit">{inv.prenom ? t("iv.invite", { prenom: inv.prenom }) : t("iv.inviteSans")}</p>
        <h1 className="iv-noms">{a && b ? <>{a} <em>&amp;</em> {b}</> : ev.titre}</h1>
        {ev.texte_intro && <p className="iv-phrase">{ev.texte_intro}</p>}
      </div>
      <div className="iv-infos">
        <div>
          <span className="iv-petit">{t("iv.quand")}</span>
          <span>{dateCourteInvite(ev.date, langue)}</span>
          {heure && <span className="cv-doux cv-petit">{t("iv.a", { moment: premier?.nom || "", heure: heureLisible(heure, langue) }).trim()}</span>}
        </div>
        <div>
          <span className="iv-petit">{t("iv.ou")}</span>
          <span>{lieu || ev.ville}</span>
          {(lieu || ev.ville) && <a href={itineraire(lieu || ev.ville)} target="_blank" rel="noopener noreferrer" className="cv-petit">{[ev.ville, t("iv.itineraire")].filter(Boolean).join(" · ")}</a>}
        </div>
      </div>
      <div className="iv-repondre">
        {repondu ? (
          <>
            <p>{repondu === "present" ? t("iv.dejaOui") : t("iv.dejaNon")}</p>
            {repondu === "present" && <Bouton vers={vers("entree")} large>{t("iv.voirCarte")}</Bouton>}
            <Bouton vers={vers(repondu === "present" ? "reponse" : "absent")} variante="contour" large>{t("iv.modifier")}</Bouton>
          </>
        ) : (
          <>
            <p>{t("iv.question")} {ev.date_limite && t("iv.repondreAvant", { date: jourMois(ev.date_limite, langue) })}</p>
            <Bouton vers={vers("reponse")} large>{t("iv.oui")}</Bouton>
            <Bouton vers={vers("absent")} variante="contour" large>{t("iv.non")}</Bouton>
          </>
        )}
      </div>
      <nav aria-label={t("iv.autour")} className="iv-autour">
        {!demo && !source.apercu && <Link to={vers("fil")}><Icone nom="photo" taille={22} />{t("iv.fil")}</Link>}
        <Link to={vers("programme")}><Icone nom="agenda" taille={22} />{t("iv.programme")}</Link>
        {ev.galerie_active && ev.souvenirs !== false && !demo && !source.apercu && <Link to={vers("souvenirs")}><Icone nom="appareil" taille={22} />{t("iv.souvenirs")}</Link>}
        {ev.cagnotte_active && <Link to={vers("cagnotte")}><Icone nom="cadeau" taille={22} />{t("iv.cagnotte")}</Link>}
      </nav>
      <p className="iv-cree cv-doux cv-petit">{t("iv.cree")} <Link to={chemins.accueil()}>{t("iv.creeLien")}</Link></p>
    </div>
  );
}

export { hotes };
