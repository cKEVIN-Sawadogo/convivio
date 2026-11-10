// /_apercu/:quoi — EN DÉVELOPPEMENT SEULEMENT (App.jsx ne déclare la route
// que si import.meta.env.DEV). Montre chaque mise en page et les composants
// avec un contenu d'exemple, pour les regarder à 360, 768 et 1440 px avant
// que les vraies pages n'existent. Le paquet de production n'en contient rien.
import { useState } from "react";
import { useParams } from "react-router-dom";
import {
  BackOffice, Bandeau, Bouton, Carte, Case, Champ, EcranSalle, EspaceArtisan, EspaceInvite, EspaceOrganisateur,
  FeuilleBas, ActionFeuille, Groupe, Interrupteur, Onglets, PagePublique, Pastille, Photo, Progression, Avatar,
} from "../ui";
import { Chargement, EnvoiEnCours, FeteTerminee, ListeVide, PaiementRefuse, BandeauHorsLigne } from "./Etats";

const FETE = { id: "demo", titre: "Awa & Kofi", sousTitre: "Sam. 12 juin 2027 · Montréal", jetonApercu: "demo-A7F3K2" };

function Echantillon() {
  const [onglet, setOnglet] = useState("tout");
  const [actif, setActif] = useState(true);
  const [feuille, setFeuille] = useState(false);
  return (
    <>
      <h1 className="cv-titre cv-titre--1">Bonjour Awa, <em>plus que 61 jours.</em></h1>
      <Carte titre="Les réponses" action={<span className="cv-doux cv-petit">Date limite le 1er mai · dans 19 jours</span>}>
        <Progression libelle="186 acceptées, 48 sans réponse, 14 déclinées" segments={[
          { cle: "o", valeur: 186, couleur: "--reponse-oui", libelle: "Acceptées" },
          { cle: "a", valeur: 48, couleur: "--reponse-attente", libelle: "Sans réponse" },
          { cle: "n", valeur: 14, couleur: "--reponse-non", libelle: "Déclinées" }]} />
      </Carte>
      <Onglets libelle="Moments" actif={onglet} onChange={setOnglet} onglets={[{ cle: "tout", libelle: "Tout" }, { cle: "avant", libelle: "Avant" }, { cle: "soiree", libelle: "Soirée", compte: 4 }]} />
      <div className="cv-grille">
        <Carte titre="Champs">
          <Champ label="Nom de la fête" defaultValue="Mariage d'Awa & Kofi" />
          <Champ label="Date de la fête" defaultValue="12 juin 2025" erreur="Cette date est déjà passée. Vouliez-vous dire 2027 ?" />
          <Champ label="Devise" choix={["Dollar canadien (CAD)", "Euro (EUR)"]} />
          <Groupe legende="Les moments">
            <Case libelle="Cérémonie civile" defaultChecked />
            <Case libelle="Dîner" precision="à partir de 19 h" />
          </Groupe>
          <Interrupteur libelle="Paiement mobile" precision="Proposé aux invités selon leur pays" actif={actif} onChange={setActif} />
        </Carte>
        <Carte titre="Éléments">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Bouton>Or</Bouton><Bouton variante="contour">Contour</Bouton><Bouton variante="prune">Prune</Bouton><Bouton variante="danger">Danger</Bouton>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Pastille>Neutre</Pastille><Pastille ton="or">Or</Pastille><Pastille ton="succes">Vient</Pastille><Pastille ton="attention">Sans réponse</Pastille><Pastille ton="erreur">Décliné</Pastille>
          </div>
          <div style={{ display: "flex", gap: 8 }}>{["Mariam Koné", "Chloé Gagnon", "Tonton Diallo", "Kwame Mensah", "Fatou Diallo"].map((n) => <Avatar key={n} nom={n} />)}</div>
          <Photo libelle="Photo de la fête (exemple)" hauteur={140} />
          <Bandeau ton="attente">Votre publication attend la validation des mariés.</Bandeau>
          <Bouton variante="contour" onClick={() => setFeuille(true)}>Ouvrir la feuille du bas</Bouton>
        </Carte>
      </div>
      <FeuilleBas ouverte={feuille} onFermer={() => setFeuille(false)} titre="Pourquoi signaler ?" ambiance="nuit">
        <ActionFeuille icone="drapeau">Contenu blessant</ActionFeuille>
        <ActionFeuille icone="oeil">Je n'apparais pas à mon avantage</ActionFeuille>
        <ActionFeuille icone="fermer" danger onClick={() => setFeuille(false)}>Annuler</ActionFeuille>
      </FeuilleBas>
    </>
  );
}

export default function Apercu() {
  const { quoi } = useParams();
  switch (quoi) {
    case "public-nuit":
      return <PagePublique ambiance="nuit" actif="fil"><div className="cv-conteneur" style={{ padding: "48px 0", display: "flex", flexDirection: "column", gap: 24 }}><Echantillon /></div></PagePublique>;
    case "public-ivoire":
      return <PagePublique ambiance="ivoire" actif="modeles"><div className="cv-conteneur" style={{ padding: "48px 0", display: "flex", flexDirection: "column", gap: 24 }}><Echantillon /></div></PagePublique>;
    case "organisateur":
      return <EspaceOrganisateur fete={FETE} actif="tableau" compteurs={{ invites: 248, fil: 2 }}><Echantillon /></EspaceOrganisateur>;
    case "invite":
      return <EspaceInvite jeton="demo-A7F3K2" actif="fil" notifications={3}><Echantillon /><BandeauHorsLigne texte="(bandeau hors ligne : visible seulement sans réseau)" /></EspaceInvite>;
    case "artisan":
      return <EspaceArtisan artisan={{ nom: "Studio Lumière d'Ébène", etat: "verifie", slug: "studio-lumiere" }} actif="demandes" compteurs={{ demandes: 3 }}><Echantillon /></EspaceArtisan>;
    case "admin":
      return <BackOffice actif="artisans" membre="[MEMBRE DE L'ÉQUIPE]" compteurs={{ artisans: 5, signalements: 3 }}><Echantillon /></BackOffice>;
    case "salle":
      return <EcranSalle><div style={{ padding: 60 }}><h1 className="cv-titre cv-titre--geant">Awa <em>&amp;</em> Kofi</h1></div></EcranSalle>;
    case "etats":
      return (
        <div className="cv-page" data-ambiance="ivoire" style={{ padding: 24, display: "grid", gap: 24 }}>
          <Chargement quoi="votre tableau de bord" />
          <ListeVide onImporter={() => {}} onAjouter={() => {}} versModele="#" />
          <PaiementRefuse raison="fonds insuffisants ou carte bloquée pour les achats en ligne" onAutreCarte={() => {}} onAutreMoyen={() => {}} />
          <EnvoiEnCours partis={142} total={248} versTableau="/" aCorriger="3 numéros semblent incomplets."
            canaux={[{ cle: "c", libelle: "Par courriel", partis: 96, total: 160 }, { cle: "w", libelle: "Par WhatsApp", partis: 40, total: 70 }, { cle: "s", libelle: "Par SMS", partis: 6, total: 18 }]} />
          <div data-ambiance="nuit" style={{ background: "var(--nuit-0)", padding: 24, borderRadius: 22, display: "flex", justifyContent: "center" }}>
            <FeteTerminee noms="Awa et Kofi" date="Samedi 12 juin 2027" versSouvenirs="/" />
          </div>
        </div>
      );
    default:
      return <p style={{ padding: 40 }}>public-nuit · public-ivoire · organisateur · invite · artisan · admin · salle · etats</p>;
  }
}
