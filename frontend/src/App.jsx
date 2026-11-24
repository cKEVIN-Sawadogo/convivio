import { lazy, Suspense, useEffect, useState } from "react";
import { chargerTextesAdmin } from "./i18n/dictionnaires";
import { Routes, Route, Navigate, useLocation, useParams } from "react-router-dom";
import { useT } from "./i18n";
import { appliquerSeo, seoDe } from "./routes/seo";
import { VersNouvelleInvite, VersNouvelEspace } from "./orga/Passerelles";
import { useAuth } from "./auth/AuthContext";
// Les écrans d'état sont déjà dans le paquet principal (ErrorBoundary) : la
// 404 n'a pas besoin de son propre morceau.
import { Introuvable, Chargement as ChargementEtat } from "./etats/Etats";
import {
  importeurs, importeursALaDemande, prechargerToutesLesRoutes, installerPrefetchAuSurvol,
} from "./routes/prefetch";

// Chargement à la demande (code-splitting). Les fonctions d'import vivent dans
// ./routes/prefetch.js (source unique), ce qui permet aussi de précharger les chunks.
const Connexion = lazy(importeurs.Connexion);
const ConnexionLien = lazy(importeurs.ConnexionLien);
const ForgotPassword = lazy(importeurs.ForgotPassword);
const ResetPassword = lazy(importeurs.ResetPassword);
const Creation = lazy(importeurs.Creation);
const EspaceInvite = lazy(importeurs.EspaceInvite);
const FeteRefonte = lazy(importeurs.FeteRefonte);
const Rejoindre = lazy(importeurs.Rejoindre);
const ScanOrganisateur = lazy(importeurs.ScanOrganisateur);
const MurSalle = lazy(importeurs.MurSalle);
const RejoindreFete = lazy(importeurs.RejoindreFete);
const EspaceArtisanPage = lazy(importeurs.EspaceArtisan);
const AdminArtisans = lazy(importeurs.AdminRefonte);
const AdminSignalements = lazy(importeurs.AdminSignalements);
const AdminSupport = lazy(importeurs.AdminSupport);
const AdminJournal = lazy(importeurs.AdminJournal);
const AdminBientot = lazy(() => importeurs.AdminRefonte().then((m) => ({ default: m.AdminBientot })));
const Devenir = lazy(() => importeurs.ArtisansPublic().then((m) => ({ default: m.Devenir })));
const Annuaire = lazy(() => importeurs.ArtisansPublic().then((m) => ({ default: m.Annuaire })));
const FicheArtisan = lazy(() => importeurs.ArtisansPublic().then((m) => ({ default: m.Fiche })));
const PaiementRetour = lazy(importeurs.PaiementRetour);
const EventPublic = lazy(importeurs.EventPublic);
const Compte = lazy(importeurs.Compte);
const Accueil = lazy(importeurs.Accueil);
const MesFetes = lazy(importeurs.MesFetes);
const UniversGala = lazy(importeurs.UniversGala);
const UniversBapteme = lazy(importeurs.UniversBapteme);
const UniversAnniversaire = lazy(importeurs.UniversAnniversaire);
const UniversMariage = lazy(importeurs.UniversMariage);
const AutresFetes = lazy(importeurs.AutresFetes);
const Legal = lazy(importeurs.Legal);
const Aide = lazy(importeurs.Aide);
const LeFil = lazy(importeurs.LeFil);
const CommentCaMarche = lazy(importeurs.CommentCaMarche);
const Tarifs = lazy(importeurs.Tarifs);
const Demo = lazy(importeurs.Demo);
const ScannerAcces = lazy(importeurs.ScannerAcces);
const Livraison = lazy(importeurs.Livraison);
const ATonTour = lazy(importeurs.ATonTour);
// Aperçu des mises en page : en développement seulement ; absent du paquet de production.
const Apercu = import.meta.env.DEV ? lazy(() => import("./etats/Apercu")) : null;
const Console = lazy(importeursALaDemande.Console);


// L'ancienne adresse d'inscription garde ses paramètres (l'essai de
// l'accueil : prénoms, date, fête) et ouvre l'onglet « Créer un compte ».
function VersCreation() {
  const { id, etape } = useParams();
  const { search } = useLocation();
  return <Navigate to={id ? `/creer/${id}/${etape || "fete"}${search}` : `/creer/fete${search}`} replace />;
}

function VersInscription() {
  const { search } = useLocation();
  const p = new URLSearchParams(search);
  p.set("onglet", "creer");
  return <Navigate to={`/connexion?${p}`} replace />;
}

function Protected({ children }) {
  const { estConnecte } = useAuth();
  const { pathname, search } = useLocation();
  // On revient là où on allait, une fois connecté (la suite voyage dans le lien).
  return estConnecte ? children : <Navigate to={`/connexion?suite=${encodeURIComponent(pathname + search)}`} replace />;
}

// Refonte : « / » est l'accueil public pour tout le monde ; la navigation
// propose « Mes fêtes » (/mes-fetes, phase 3) à qui est connecté.

// Les textes de l'administration ne partent pas vers le public (2026-11-24) :
// ils se chargent ici, à l'ouverture d'un écran d'administration.
function TextesAdmin({ children }) {
  const [pret, setPret] = useState(false);
  useEffect(() => { chargerTextesAdmin().then(() => setPret(true)); }, []);
  return pret ? children : <Chargement />;
}

// L'attente d'un écran : celle des écrans de la refonte (plus de MUI ici).
function Chargement() {
  return <ChargementEtat quoi="" blocs={3} />;
}

// Le titre de l'onglet, la description et la consigne aux robots, à chaque
// page (ADR-010, référencement ; routes/seo.js). Rien n'est affiché.
function TitrePage() {
  const { pathname } = useLocation();
  const { t, langue } = useT();
  useEffect(() => {
    const { cle, indexer } = seoDe(pathname);
    appliquerSeo(document, { titre: t(`seo.${cle}.titre`), description: t(`seo.${cle}.description`), indexer });
  }, [pathname, langue]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function App() {
  // Navigation instantanée : warm-up de tous les chunks à l'inactivité,
  // + préchargement au survol des liens (filet de sécurité).
  useEffect(() => {
    prechargerToutesLesRoutes();
    return installerPrefetchAuSurvol();
  }, []);
  return (
    <Suspense fallback={<Chargement />}>
      <TitrePage />
      <Routes>
        {/* Connexion par lien (refonte 1·c). /inscription mène à l'onglet
            « Créer un compte » en gardant l'essai de l'accueil (prénoms, date). */}
        <Route path="/connexion" element={<Connexion />} />
        <Route path="/connexion/lien" element={<ConnexionLien />} />
        <Route path="/inscription" element={<VersInscription />} />
        <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
        <Route path="/reinitialiser" element={<ResetPassword />} />
        <Route path="/paiement/retour" element={<PaiementRetour />} />
        {/* L'ancienne page de réponse mène à l'espace de l'invité de la refonte. */}
        <Route path="/rsvp/:id/:code" element={<VersNouvelleInvite />} />
        <Route path="/demo" element={<Demo />} />
        <Route path="/demo/:section" element={<Demo />} />
        <Route path="/e/:id" element={<EventPublic />} />
        {/* Les liens déjà envoyés (/e/:id/:code) mènent à l'espace de l'invité de la refonte. */}
        <Route path="/e/:id/:code" element={<VersNouvelleInvite />} />
        <Route path="/conditions" element={<Navigate to="/confidentialite?onglet=conditions" replace />} />
        <Route path="/scan/:id" element={<ScannerAcces />} />
        {/* Le lien de livraison confié au photographe. */}
        <Route path="/livraison/:jeton" element={<Livraison />} />
        {/* « À ton tour » : le cadeau d'un couple à un proche. */}
        <Route path="/a-ton-tour/:jeton" element={<ATonTour />} />
        {/* Le trousseau : l'agent arrive ici en scannant le QR tendu. */}
        {/* Les codes déjà montrés mènent toujours à /cle/:id ; l'écran est celui de la refonte (phase 6). */}
        <Route path="/cle/:id" element={<Rejoindre />} />
        {/* La console de contrôle (ADR-006 §2.4) : hors du Layout. Réservée
            aux admins — le serveur en décide. */}
        <Route
          path="/console"
          element={
            <Protected>
              <Console />
            </Protected>
          }
        />
        {/* L'espace de la fête (ADR-006, lot 6·a) : hors du Layout, il a son
            propre menu latéral. Les routes fixes (/scanner, /nouveau)
            l'emportent sur `:section` : React Router classe le statique avant
            le dynamique. */}
        {/* La création en quatre étapes (lot 6·e) : hors du Layout aussi. */}
        {/* La création de la refonte (phase 3). Les anciennes adresses du lot
            6·e y mènent, en gardant l'essai de l'accueil (?prenoms=…). */}
        <Route path="/creer/fete" element={<Protected><Creation /></Protected>} />
        <Route path="/creer/:id/:etape" element={<Protected><Creation /></Protected>} />
        <Route path="/evenements/nouveau" element={<VersCreation />} />
        <Route path="/evenements/:id/creer" element={<VersCreation />} />
        <Route path="/evenements/:id/creer/:etape" element={<VersCreation />} />
        {/* Passerelles temporaires vers les écrans du lot 6 (orga/Passerelles.jsx). */}
        <Route path="/f/:id/scan" element={<Protected><ScanOrganisateur /></Protected>} />
        <Route path="/f/:id/mur" element={<Protected><MurSalle /></Protected>} />
        {/* Co-organisateur (lot V2) : derrière la connexion, la « suite » y ramène. */}
        <Route path="/rejoindre/:jeton" element={<Protected><RejoindreFete /></Protected>} />
        <Route path="/devenir-artisan" element={<Devenir />} />
        <Route path="/artisans" element={<Annuaire />} />
        <Route path="/artisans/:slug" element={<FicheArtisan />} />
        <Route path="/artisan" element={<Protected><EspaceArtisanPage /></Protected>} />
        <Route path="/artisan/:section" element={<Protected><EspaceArtisanPage /></Protected>} />
        <Route path="/admin/artisans" element={<Protected><TextesAdmin><AdminArtisans /></TextesAdmin></Protected>} />
        <Route path="/admin/signalements" element={<Protected><TextesAdmin><AdminSignalements /></TextesAdmin></Protected>} />
        <Route path="/admin/support" element={<Protected><TextesAdmin><AdminSupport /></TextesAdmin></Protected>} />
        <Route path="/admin/journal" element={<Protected><TextesAdmin><AdminJournal /></TextesAdmin></Protected>} />
        <Route path="/admin/console" element={<Navigate to="/console" replace />} />
        <Route path="/admin/:section" element={<Protected><TextesAdmin><AdminBientot /></TextesAdmin></Protected>} />
        <Route path="/f/:id" element={<Protected><FeteRefonte /></Protected>} />
        <Route path="/f/:id/:section" element={<Protected><FeteRefonte /></Protected>} />
        <Route path="/i/:jeton" element={<EspaceInvite />} />
        <Route path="/i/:jeton/:section" element={<EspaceInvite />} />
        {/* L'ancien espace de la fête (lot 6) mène au nouveau (/f/:id). Le
            studio (/evenements/:id/studio, retiré par l'ADR-010) aussi : un
            lien gardé dans un courriel ouvre la fête, pas une page vide. */}
        <Route path="/evenements/:id" element={<VersNouvelEspace />} />
        <Route path="/evenements/:id/:section" element={<VersNouvelEspace />} />
        {/* L'accueil public, pour tout le monde (refonte, phase 2). */}
        <Route path="/" element={<Accueil />} />
        <Route path="/mes-fetes" element={<Protected><MesFetes /></Protected>} />
        <Route path="/fetes/gala" element={<UniversGala />} />
        <Route path="/fetes/bapteme" element={<UniversBapteme />} />
        <Route path="/fetes/anniversaire" element={<UniversAnniversaire />} />
        <Route path="/fetes/mariage" element={<UniversMariage />} />
        {/* La galerie des modèles est partie avec le moteur (ADR-010) ; les
            liens déjà partagés mènent à l'accueil plutôt qu'à une page vide. */}
        <Route path="/modeles" element={<Navigate to="/" replace />} />
        <Route path="/fetes/autres" element={<AutresFetes />} />
        <Route path="/confidentialite" element={<Legal />} />
        <Route path="/aide" element={<Aide />} />
        <Route path="/le-fil" element={<LeFil />} />
        <Route path="/comment-ca-marche" element={<CommentCaMarche />} />
        <Route path="/tarifs" element={<Tarifs />} />
        {/* Le compte de la refonte a sa propre mise en page (EspaceCompte). */}
        <Route path="/compte" element={<Protected><Compte /></Protected>} />
        {Apercu && <Route path="/_apercu/:quoi" element={<Apercu />} />}
        <Route path="*" element={<Introuvable />} />
      </Routes>
    </Suspense>
  );
}
