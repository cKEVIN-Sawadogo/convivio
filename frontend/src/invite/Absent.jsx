// « JE NE POURRAI PAS VENIR » (maquette Invite-absent).
// Le non n'est pas un mur : un mot que les hôtes liront le jour J (la
// « parole des absents », benedictions.py), et « être là autrement » —
// recevoir le lien du direct, les photos, participer à la cagnotte.
// Si l'invité a des accompagnants, il peut dire que SEUL l'accompagnant ne
// vient pas : c'est alors un « oui » sans accompagnant.
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useT } from "../i18n";
import { AlerteFormulaire, Bouton, Case, Champ, Interrupteur, Lanterne } from "../ui";
import { useInvite } from "./EspaceInvite";
import { Retour, hotes, jourMois } from "./commun";

export default function Absent() {
  const { t, langue } = useT();
  const navigate = useNavigate();
  const { evenementId, code, source, donnees, recharger, vers } = useInvite();
  const { evenement: ev, invite: inv, refonte: r = {} } = donnees;
  const alloc = inv.accompagnants_max || 0;
  const acc = (r.accompagnants || [])[0] || "";

  const [qui, setQui] = useState("personne");
  const [mot, setMot] = useState(inv.benediction || "");
  const [direct, setDirect] = useState(Boolean(r.absent_direct));
  const [photos, setPhotos] = useState(Boolean(r.absent_photos));
  const [erreurs, setErreurs] = useState({});
  const [envoi, setEnvoi] = useState(false);
  const lesHotes = hotes(ev, t);

  async function envoyer(e) {
    e.preventDefault();
    setEnvoi(true);
    setErreurs({});
    try {
      if (qui === "seulement") {
        // L'invité vient seul : un « oui » sans accompagnant, ses moments gardés.
        await source.repondre(evenementId, code, { reponse: "present", nb: 0, accompagnants: [], message: mot.trim() });
        await recharger();
        navigate(vers("entree"));
        return;
      }
      await source.repondre(evenementId, code, { reponse: "absent", absent_direct: direct, absent_photos: photos, message: "" });
      if (mot.trim() && source.benir) await source.benir(evenementId, code, mot.trim());
      await recharger();
      navigate(vers("entree"));
    } catch {
      setErreurs({ envoyer: { libelle: t("iv.erreur") } });
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <form className="iv iv-formulaire" onSubmit={envoyer} noValidate>
      <Retour vers={vers("")} />
      <div className="iv-tete-centre">
        <Lanterne couleur="or" x="calc(50% - 13px)" y="0" largeur={26} halo={30} />
        <h1 className="iv-titre iv-titre--centre">{t("ia.titre")} <em>{t("ia.titreEm")}</em></h1>
        <p className="cv-doux">{inv.prenom ? t("ia.merci", { prenom: inv.prenom }) : t("ia.merciSans")}</p>
      </div>
      <AlerteFormulaire erreurs={erreurs} titre={(n) => t("iv.erreurs", { n })} />

      {alloc > 0 && (
        <fieldset className="iv-bloc">
          <legend className="iv-sur">{t("ia.qui")}</legend>
          <Case type="radio" name="qui" className="iv-choix" checked={qui === "personne"} onChange={() => setQui("personne")}
            libelle={acc ? t("ia.niMoiNi", { nom: acc }) : t("ia.niMoiNiAcc")} />
          <Case type="radio" name="qui" className="iv-choix" checked={qui === "seulement"} onChange={() => setQui("seulement")}
            libelle={acc ? t("ia.seulement", { nom: acc }) : t("ia.seulementAcc")} />
        </fieldset>
      )}

      <Champ label={t("ia.mot", { hotes: lesHotes })} multiligne value={mot} maxLength={500} onChange={(e) => setMot(e.target.value)} />

      {qui === "personne" && (
        <fieldset className="iv-bloc">
          <legend className="iv-sur">{t("ia.autrement")}</legend>
          <Interrupteur libelle={t("ia.direct")} actif={direct} onChange={setDirect} />
          {ev.galerie_active && <Interrupteur libelle={t("ia.photos")} actif={photos} onChange={setPhotos} />}
          {ev.cagnotte_active && (
            <Bouton vers={vers("cagnotte")} variante="contour" large iconeFin="suivant" className="iv-lien-ligne">{t("ia.cagnotte")}</Bouton>
          )}
        </fieldset>
      )}

      <Bouton type="submit" id="envoyer" large disabled={envoi}>{envoi ? t("iv.envoi") : t("ia.envoyer")}</Bouton>
      <p className="iv-note cv-doux cv-petit">
        {ev.date_limite ? t("ia.changer", { date: jourMois(ev.date_limite, langue) }) : t("ia.changerSans")}
      </p>
    </form>
  );
}
