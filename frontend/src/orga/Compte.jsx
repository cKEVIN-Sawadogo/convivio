// COMPTE ET FACTURES (maquette Compte) — /compte.
//
// Ce qui existe : le profil (prénom, nom, langue), la connexion par lien,
// l'export de toutes ses données (loi 25 / RGPD) et la suppression du
// compte, confirmée par un lien envoyé au courriel (un compte créé par lien
// n'a pas de mot de passe connu). Les factures ne sont pas tenues par
// Convivio : le prestataire de paiement envoie les reçus ; la maquette en
// montrait une liste que rien ne remplit, elle n'est pas simulée.
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useT, LANGUES } from "../i18n";
import { apiCompte, exporterMesDonnees } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Bouton, Carte, Champ, EspaceCompte, FeuilleBas, chemins } from "../ui";
import "./fete/fete.css";

export default function Compte() {
  const { t, setLangue } = useT();
  const navigate = useNavigate();
  const [q, setQ] = useSearchParams();
  const { compte, deconnexion, majCompte } = useAuth();
  const [f, setF] = useState({ prenom: compte?.prenom || "", nom: compte?.nom || "", langue: compte?.langue || "fr" });
  const [etat, setEtat] = useState("");
  const [suppression, setSuppression] = useState("");
  const jeton = q.get("supprimer");
  // Stable : la feuille du bas replace le focus quand son `onFermer` change.
  const fermer = useCallback(() => setQ({}), [setQ]);

  useEffect(() => { if (compte) setF({ prenom: compte.prenom || "", nom: compte.nom || "", langue: compte.langue || "fr" }); }, [compte]);

  async function enregistrer() {
    setEtat("");
    try {
      const c = await apiCompte.modifier(f);
      majCompte?.(c);
      if (f.langue) setLangue(f.langue);
      setEtat(t("cp.enregistre"));
    } catch { setEtat(t("cp.erreur")); }
  }
  async function demander() {
    try { await apiCompte.demanderSuppression(); setSuppression(t("cp.lienEnvoye", { email: compte?.email || "" })); } catch { setSuppression(t("cp.erreur")); }
  }
  async function supprimer() {
    try {
      await apiCompte.supprimer({ jeton });
      deconnexion();
      navigate(`${chemins.accueil()}?compte=supprime`, { replace: true });
    } catch { setQ({}); setSuppression(t("cp.lienInvalide")); }
  }
  const champ = (c) => ({ value: f[c], onChange: (e) => setF((x) => ({ ...x, [c]: e.target.value })) });

  return (
    <EspaceCompte>
      <div className="fe fe--large">
        <div className="fe-tete"><div>
          <h1 className="cv-titre cv-titre--1 fe-h1">{t("cp.titre")}</h1>
          <p className="cv-doux fe-resume">{t("cp.sous")}</p>
        </div></div>
        <div className="fe-colonnes">
          <div className="fe-colonne">
            <Carte titre={t("cp.vous")}>
              <div className="fe-form fe-form--deux">
                <Champ label={t("cp.prenom")} maxLength={120} autoComplete="given-name" {...champ("prenom")} />
                <Champ label={t("cp.nom")} maxLength={120} autoComplete="family-name" {...champ("nom")} />
              </div>
              <Champ label={t("cp.courriel")} value={compte?.email || ""} readOnly />
              <Champ label={t("cp.langue")} {...champ("langue")} choix={LANGUES.map((l) => ({ valeur: l.code, libelle: l.nom }))} />
              <div className="fe-boutons"><Bouton variante="prune" onClick={enregistrer}>{t("cp.enregistrer")}</Bouton></div>
              <p role="status" className="cv-petit fe-etat">{etat}</p>
            </Carte>
            <Carte titre={t("cp.connexion")}>
              <p className="cv-doux cv-petit">{t("cp.connexionAide")}</p>
              <div className="fe-boutons"><Bouton variante="contour" onClick={() => { deconnexion(); navigate(chemins.accueil()); }}>{t("cp.deconnecter")}</Bouton></div>
            </Carte>
            <Carte titre={t("cp.donnees")}>
              <div className="fe-boutons">
                <Bouton variante="contour" icone="telecharger" onClick={() => exporterMesDonnees().catch(() => setEtat(t("cp.erreur")))}>{t("cp.exporter")}</Bouton>
                <Bouton variante="danger" onClick={demander}>{t("cp.supprimer")}</Bouton>
              </div>
              <p className="cv-doux cv-petit">{t("cp.supprimerAide")}</p>
              {suppression && <p role="status" className="fe-note cv-petit">{suppression}</p>}
            </Carte>
          </div>
          <div className="fe-colonne">
            <Carte titre={t("cp.formule")}>
              <p className="cv-doux cv-petit">{t("cp.formuleAide")}</p>
              <div className="fe-boutons"><Bouton variante="contour" vers={chemins.tarifs()}>{t("cp.comparer")}</Bouton></div>
            </Carte>
            <Carte titre={t("cp.factures")}>
              <p className="cv-doux cv-petit">{t("cp.facturesAide")}</p>
            </Carte>
          </div>
        </div>
      </div>
      <FeuilleBas ouverte={Boolean(jeton)} onFermer={fermer} ambiance="ivoire" titre={t("cp.confirmerTitre")}>
        <p>{t("cp.confirmerTexte")}</p>
        <Bouton variante="danger" large onClick={supprimer}>{t("cp.confirmer")}</Bouton>
        <Bouton variante="contour" large onClick={fermer}>{t("cp.annuler")}</Bouton>
      </FeuilleBas>
    </EspaceCompte>
  );
}
