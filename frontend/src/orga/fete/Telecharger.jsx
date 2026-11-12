// TÉLÉCHARGER (maquette Exports). Ce qui existe vraiment : la liste des
// invités pour le traiteur, l'accueil ou en entier (CSV — la maquette
// proposait .xlsx, que le serveur ne fabrique pas), le plan de table à
// imprimer et le bilan PDF. L'album complet et l'album imprimé arrivent
// avec Souvenirs (phase 8) ; leur prix et leur imprimeur restent à choisir.
import { useState } from "react";
import { useT } from "../../i18n";
import { api, telechargerFichier } from "../../api/client";
import { Bouton, Carte, chemins } from "../../ui";
import { useFete } from "./EspaceFete";

const LISTES = {
  traiteur: (id) => [`/api/evenements/${id}/export-traiteur.csv`, `traiteur_${id}.csv`],
  accueil: (id) => [`/api/evenements/${id}/export-accueil.csv`, `accueil_${id}.csv`],
  tout: (id) => [`/api/evenements/${id}/export-invites.csv`, `invites_${id}.csv`],
};

// LES CARTES À IMPRIMER (retrait 2) : l'ancien onglet « Cartes » était le
// seul à préparer la carte de chaque invité (recto, verso, QR signé) pour
// l'imprimeur. Le serveur prépare par lots de 12 ; on boucle jusqu'à `fini`
// en montrant où on en est, puis on télécharge le tout en un fichier.
// Une erreur du moteur s'affiche telle quelle et on s'arrête : ne jamais
// livrer une carte autre que celle qui a été validée (ADR-004).
function CartesImprimer({ id }) {
  const { t } = useT();
  const [etat, setEtat] = useState(null); // null | { fait, total } | "pret"
  const [erreur, setErreur] = useState("");
  async function preparer() {
    setErreur("");
    let offset = 0;
    setEtat({ fait: 0, total: 0 });
    try {
      for (;;) {
        const r = await api.genererInvitations(id, offset, 12);
        offset = r.offset;
        setEtat({ fait: Math.min(r.offset, r.total), total: r.total });
        if (r.fini) break;
      }
      setEtat("pret");
    } catch (x) { setEtat(null); setErreur(x.message || t("dl.erreur")); }
  }
  const enCours = etat && etat !== "pret";
  return (
    <Carte titre={t("dl.cartes")}>
      <p className="cv-doux cv-petit">{t("dl.cartesAide")}</p>
      {enCours && <p role="status" className="cv-petit">{etat.total ? t("dl.cartesEnCours", { n: etat.fait, total: etat.total }) : t("dl.cartesDebut")}</p>}
      {etat === "pret" && <p role="status" className="cv-petit">{t("dl.cartesPretes")}</p>}
      <div className="fe-boutons">
        <Bouton variante="contour" onClick={preparer} disabled={!!enCours}>{t("dl.cartesPreparer")}</Bouton>
        <Bouton variante="prune" disabled={!!enCours}
          onClick={() => { setErreur(""); telechargerFichier(`/api/evenements/${id}/cartes.zip`, `cartes_${id}.zip`).catch(() => setErreur(t("dl.erreur"))); }}>{t("dl.cartesTelecharger")}</Bouton>
      </div>
      {erreur && <p role="alert" className="cv-petit">{erreur}</p>}
    </Carte>
  );
}

export default function Telecharger() {
  const { t } = useT();
  const { id } = useFete();
  const [pour, setPour] = useState("traiteur");
  const [erreur, setErreur] = useState(false);
  const telecharger = (chemin, nom) => { setErreur(false); telechargerFichier(chemin, nom).catch(() => setErreur(true)); };
  return (
    <div className="fe fe--large">
      <div className="fe-tete">
        <div>
          <h1 className="cv-titre cv-titre--1 fe-h1">{t("dl.titre")}</h1>
          <p className="cv-doux fe-resume">{t("dl.sous")}</p>
        </div>
      </div>
      {erreur && <p role="alert" className="fe-note">{t("dl.erreur")}</p>}
      <div className="fe-deux">
        <Carte titre={t("dl.liste")}>
          <fieldset className="fe-bloc">
            <legend className="fe-legende-champ">{t("dl.pourQui")}</legend>
            {["traiteur", "accueil", "tout"].map((x) => (
              <label key={x} className="cv-case"><input type="radio" name="pour" checked={pour === x} onChange={() => setPour(x)} />
                <span className="cv-case__texte"><span>{t(`dl.${x}`)}</span><span className="cv-doux cv-petit">{t(`dl.${x}Aide`)}</span></span></label>
            ))}
          </fieldset>
          <p className="cv-doux cv-petit">{t("dl.format")}</p>
          <div className="fe-boutons"><Bouton variante="prune" onClick={() => telecharger(...LISTES[pour](id))}>{t("dl.telecharger")}</Bouton></div>
          <p className="cv-doux cv-petit">{t("dl.perso")}</p>
        </Carte>
        <div className="fe-colonne">
          <Carte titre={t("dl.plan")}>
            <p className="cv-doux cv-petit">{t("dl.planAide")}</p>
            <div className="fe-boutons"><Bouton variante="contour" vers={chemins.fete(id, "plan-de-table")}>{t("dl.planOuvrir")}</Bouton></div>
          </Carte>
          <CartesImprimer id={id} />
          <Carte titre={t("dl.rapport")}>
            <p className="cv-doux cv-petit">{t("dl.rapportAide")}</p>
            <div className="fe-boutons"><Bouton variante="contour" onClick={() => telecharger(`/api/evenements/${id}/rapport.pdf`, `bilan_${id}.pdf`)}>{t("dl.rapportBouton")}</Bouton></div>
          </Carte>
        </div>
      </div>
    </div>
  );
}
