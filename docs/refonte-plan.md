# Refonte complète — plan (à valider avant tout code)

Branche : `refonte` (créée depuis `main` @ 5e58e2d). Référence : `REFONTE.md`
et les 76 maquettes du dossier `convivio-refonte/` (hors dépôt pour l'instant).
Ce plan suit les sections 2 et 7 à 9 de `REFONTE.md`. **Aucun code n'est écrit
avant ta validation.** Les questions qui bloquent sont regroupées au §7.

---

## 1. La pile réelle (et comment « MVC » s'y traduit)

`REFONTE.md` parle de vues, de gabarits et de contrôleurs. Ici, le dépôt est
découpé ainsi :

| Rôle MVC | Dans Convivio | Où |
|---|---|---|
| Modèle | SQLAlchemy 2 + Alembic (43 migrations, SQLite en test, PostgreSQL en prod) | `backend/models.py`, `backend/migrations/versions/` |
| Contrôleurs | Flask, ≈ 130 routes JSON `/api/...` + modules métier purs testés par pytest (`tableau_bord.py`, `suivi_invites.py`, `plan_table.py`, `messages_fete.py`…) | `backend/app.py`, `backend/*.py` |
| Vues | **Pas de moteur de gabarits serveur.** React 18 + MUI 6 + Vite 6, routes React Router, i18n maison en six langues | `frontend/src/` |
| Rendu de carte | Service Node confiné (fabric 7.4.0) | `rendu/` |
| Courriels | Gabarits HTML Python | `backend/` (envoi SMTP) |

Le respect des « conventions du projet » demandé par §2 donne donc :
- **vue** = composant React ;
- **mise en page** = composant React qui enveloppe les routes ;
- **contrôleur** = route Flask `/api/...` + module métier pur ;
- **route d'écran** = route React Router.

Aucune nouvelle dépendance n'est nécessaire pour le socle. MUI reste,
mais seulement comme base d'accessibilité (focus, dialogues, menus) : les
styles des maquettes deviennent des **jetons CSS** et nos propres composants.
Je n'utilise pas le thème MUI par défaut, et je ne copie pas les styles en
ligne des maquettes.

Dépendances que certaines phases exigeront, à décider le moment venu (§7) :
- un fournisseur de traduction (fil) ;
- un service de direct vidéo ;
- Google/Apple Sign-In ;
- les portefeuilles mobiles (Orange Money, Wave, MTN MoMo) ;
- Google Agenda (artisans) ;
- Stripe Elements pour la carte bancaire. Un formulaire de carte « maison »
  comme dans la maquette est impossible (PCI) : les champs seront les champs
  Stripe, habillés pour ressembler à la maquette.

## 2. Ce qui existe déjà et que la refonte réutilise (le modèle)

| Besoin de §7 | Existant | Verdict |
|---|---|---|
| Compte, langue | `Compte` (email, mot_de_passe_hash, nom, type, role client/admin, statut) | réutilisé ; ajouter prénom, langue, liens de connexion, appareils |
| Fête | `Evenement` : type (=univers), date, heures, lieux, langue, fuseau, devise, plan, quota, statut_paiement, couleurs, texte, cagnotte_*, galerie_active, purges | réutilisé ; ajouter **moments**, langues multiples, ville, réglages du fil, fermeture du fil |
| Carte | `carte_doc`, `carte_structure`, `carte_habillage`, `theme_id`, studio (ADR-005) | réutilisé tel quel |
| Invités | `Invite` : `cote` (= groupe/foyer), accompagnants(_max), téléphone, code (= jeton), statut, table_id, rsvp_* (réponse, nb, message, extra = menus et questions), suivi d'envoi et d'ouverture (lot 6·b) | réutilisé ; ajouter courriel, langue, réponse **par moment**, allergies + consentement |
| Tables | `Table` (espace, honneur, capacité) + `plan_table.py` | réutilisé tel quel |
| Messages | `MessageFete`, `EnvoiMessage` (lot 6·d) | réutilisé ; ajouter la planification et le canal (voir Q5) |
| Jour J | `ClePorte` (une clé par appareil d'accueil = la porte), `Arrivee` (heure, mode, nb présents), `/api/scan/<id>/codes` (liste préchargée → hors ligne déjà en place) | réutilisé ; ajouter le prénom de l'hôtesse et l'heure de synchronisation |
| Cagnotte | `Contribution` (montant, frais, devise, message, statut), `Versement`, `Don` | réutilisé ; ajouter moyen et discrétion |
| Paiements | `Paiement` (plan, moyen, statut), Stripe, webhook | réutilisé ; ajouter factures et remboursements |
| Photos et souvenirs | `Media` (statut publie/masque, dédoublonnage), `Interaction` (j'aime, commentaires), `Signalement` (sur photo, anonyme par empreinte), `LivraisonPro` (le photographe dépose), `PrintOrder` (album imprimé) | réutilisé comme **base du fil** (§3.4) |
| Back-office | `EntreeJournal` (journal), console `/console` | réutilisé ; ajouter les membres de l'équipe Convivio |
| Liste d'attente | `InscriptionAttente` | gardée, pas de maquette (voir §5) |

## 3. Ce qui manque — migrations proposées

Toutes les migrations seront **réversibles**, avec un vrai `downgrade()`.
C'est un changement : les migrations récentes (0039 à 0042) sont
idempotentes, et leur `downgrade` est vide. Les nouvelles n'ajoutent que
des tables et des colonnes ; elles ne suppriment ni ne renomment rien.
Numérotation à partir de 0043, une migration par phase.

### 3.1 Socle (phase 1) — 0043_connexion_par_lien
- `liens_connexion` : id, compte_id, empreinte_jeton (on stocke le hachage,
  jamais le jeton), cree_le, expire_le, utilise_le, ip.
  - La durée de validité est `[DURÉE]` dans `config/valeurs.json`.
- `appareils` : id, compte_id, libelle, derniere_vue_le, revoque_le.
  - Ils alimentent « Connexion » dans `Compte` et « déconnecter partout ».
  - La déconnexion globale existe déjà (`jeton_version`).
- `comptes` : + `prenom`, `langue`.

### 3.2 Créer une fête, invité, suivi (phases 3 à 5) — 0044_moments_et_reponses
- `moments` : id, evenement_id, nom, date, heure, lieu, adresse, ordre,
  dress_code, note.
  - Il reprend les deux moments actuels : la cérémonie et la réception sont
    recopiées en deux lignes par la migration.
  - Les anciennes colonnes restent et sont tenues à jour tant que la carte
    et le scan les lisent.
- `moments_groupes` : moment_id, groupe. C'est « qui est convié à quoi »
  (Création 3), le groupe étant `Invite.cote`.
- `reponses_moment` : invite_id, moment_id, vient (oui/non), nb.
- `evenements` : + `langues` (liste), `ville`, `fil_actif`, `fil_ferme_le`,
  `fil_publication` (validation / direct), `identification_defaut`,
  `conservation_album`.
- `invites` : + `courriel`, `langue`, `allergies`, `allergies_accord_le`,
  `foyer` (si le groupe ne suffit pas, voir Q7).
- `menus` : id, evenement_id, nom. Le choix de menu de chaque personne vit
  aujourd'hui dans `rsvp_extra` ; il serait normalisé dans `personnes_invite`
  (invite_id, prenom, menu_id, est_accompagnant).
- `equipe_fete` : id, evenement_id, compte_id ou courriel invité, role
  (co_organisateur / moderateur / accueil), invite_le, accepte_le.
- `messages_fete` : + `canal`, `programme_le`, `etat` (voir Q5).
- `contributions` : + `moyen`, `discret`.
- `factures`, `remboursements` : numéro, montant, taxes, pdf, motif.
  - Les factures sont émises depuis `Paiement`.

### 3.3 Le fil (phase 7) — 0045_le_fil
- `profils_fil` : invite_id, nom_affiche, lien_hotes, ville, photo,
  identification (oui / demander / jamais), notifications (json), langue,
  quitte_le.
- `publications` : id, evenement_id, auteur (invite_id ou compte_id), type
  (photos / message / sondage / covoiturage / annonce), moment_id, texte,
  langue, etat (attente / publiee / retiree), epinglee, cree_le, valide_par.
- `medias` : + `publication_id`. Les photos du fil SONT les `Media` actuels,
  ce qui garde intacts l'album, le dédoublonnage, le livre et l'export.
- `identifications` : media_id, invite_id, etat (demandee / acceptee /
  refusee), demande_par.
- `interactions` : déjà en place pour j'aime et commentaires. On ajoute
  `publication_id` et `invite_id`.
- `sondages`, `choix_sondage`, `votes` (un vote par invité et par sondage).
- `salons` : type (general / table / covoiturage / invites / annonces),
  table_id, cree_par. On y ajoute `membres_salon` et `messages_salon`.
  **Aucune table de message privé.**
- `covoiturages` : sens (offre / demande), ville, places, publication_id.
- `signalements` : on garde la table et on ajoute `cible_type`, `cible_id`,
  `niveau` (hotes / equipe), `decision`, `decide_par`, `decide_le`, et
  `historique_signalement`.
  - Le signalant reste une empreinte, comme aujourd'hui, donc il reste
    anonyme.
- `directs` : diffuseur, etat, titre, spectateurs, enregistrement_media_id.
  On y ajoute `diffuseurs_autorises`.
- `notifications` : destinataire, type, cible, lu_le.
- `mots_filtres`, `confiance_fil` (personnes publiées sans validation),
  `traductions` (cache : hachage du texte, langue, texte).
- `espaces`, `membres_espace`, `espaces_evenements`, avec un rappel un an
  après. Le rappel existe déjà en partie (`relance_anniversaire_le`).

### 3.4 Souvenirs, artisans, back-office (phases 8 à 10) — 0046_artisans, 0047_back_office
- `favoris` (media_id, compte_id). `exports` : file de préparation d'une
  archive ZIP de l'album.
- `artisans` : compte_id, slug, nom, metier, presentation, ville, rayon_km,
  langues, tarif_indicatif, demandes_acceptees, etat (brouillon / a_verifier /
  precisions / verifie / refuse), delai_reponse.
  - On y ajoute `realisations_artisan` (photos), `pieces_verification`,
    `controles_verification`, `disponibilites` (jour, nb_fetes) et
    `demandes_artisan` (+ `messages_demande`).
  - On y ajoute aussi `avis_artisan`, uniquement pour un hôte d'une fête
    réelle, lié à `evenement_id`.
  - `LivraisonPro` (le photographe dépose ses photos) se rattache à
    l'artisan.
- `membres_equipe_convivio` : compte_id, role. `EntreeJournal` est réutilisé
  pour journaliser **chaque** action du back-office.
- `accords_acces` : evenement_id, accordé par, portée, expire. L'équipe ne
  voit les photos et les salons qu'avec l'accord écrit de l'organisatrice.

## 4. Inventaire : une route par écran

Colonnes : **route** (React) · **vue** (dossier `frontend/src/…`) ·
**contrôleur** (API) · **données**. ✚ = route API nouvelle ; sans ✚ =
existe déjà (parfois à étendre).

Pour les liens que les invités ont **déjà reçus** (cartes imprimées, QR,
WhatsApp), les anciennes adresses restent valides et redirigent vers les
nouvelles. C'est le registre A ; voir §5.

### Site public — mise en page `public` (nuit ou ivoire)

| Maquette | Route | Vue | Contrôleur | Données |
|---|---|---|---|---|
| Main / Accueil-telephone | `/` (une vue, deux mises en page selon la largeur) | `public/Accueil.jsx` | `/api/tarifs`, `/api/types`, ✚`/api/vitrine/accueil` (chiffres, artisans mis en avant) | essai « Allumer ma carte » → `/creer/fete?prenoms=&date=&fete=` (déjà en place, lot 6·e) |
| Univers-mariage, -bapteme, -anniversaire, -gala | `/fetes/:univers` — **quatre vues distinctes** (§11) | `public/univers/Mariage.jsx`… | `/api/studio/modeles?type=`, ✚`/api/artisans?univers=` ; gala : ✚`POST /api/contact/demo` | modèles, artisans vérifiés |
| Autres-fetes | `/fetes/autres` | `public/AutresFetes.jsx` | `/api/types` | types |
| Modeles | `/modeles` | `public/Modeles.jsx` | `/api/studio/modeles` (+ filtres style et couleur ✚) | registre `modeles/` |
| Tarifs | `/tarifs` | `public/Tarifs.jsx` | `/api/tarifs` | `[PRIX]`, `[QUOTA]` (config) ; trois formules de même poids |
| Comment-ca-marche | `/comment-ca-marche` | `public/CommentCaMarche.jsx` | — | statique |
| Le-fil (vitrine) | `/le-fil` | `public/LeFil.jsx` | — | statique |
| Artisans-annuaire | `/artisans` | `public/artisans/Annuaire.jsx` | ✚`GET /api/artisans?metier&ou&quand` | artisans vérifiés + disponibilités |
| Artisan | `/artisans/:slug` | `public/artisans/Fiche.jsx` | ✚`GET /api/artisans/:slug`, ✚`POST …/demande` | fiche, réalisations, avis |
| Devenir-artisan | `/devenir-artisan` | `public/artisans/Devenir.jsx` | ✚`POST /api/artisans` | crée compte + fiche « à vérifier » |
| Aide | `/aide` | `public/Aide.jsx` | `/api/contact` | articles (fichiers i18n) |
| Connexion | `/connexion` (onglets se connecter / créer) | `public/Connexion.jsx` | ✚`POST /api/auth/lien`, ✚`GET /api/auth/lien/:jeton` | `liens_connexion` |
| Confidentialite | `/confidentialite`, `/conditions`, `/temoins` (onglets) | `public/Legal.jsx` | — | emplacements juridiques (config) |

### Organisateur — mise en page `organisateur` (ivoire + barre prune) et `organisateur mobile`

| Maquette | Route | Vue | Contrôleur | Données |
|---|---|---|---|---|
| Mes-fetes | `/mes-fetes` | `orga/MesFetes.jsx` | `GET /api/evenements` (+ celles où je suis dans l'équipe ✚) | Evenement, equipe_fete |
| Creation-1-fete | `/creer/fete` | `orga/creation/Fete.jsx` | `POST /api/evenements`, ✚`/moments` | Evenement, moments |
| Creation-2-carte / Mobile-carte | `/creer/:fete/carte` | `orga/creation/Carte.jsx` | `PATCH /api/evenements/:id`, `/photo`, `/carte` ; aperçu = vraie page invité | couleurs (5 palettes), langues |
| Creation-3-invites | `/creer/:fete/invites` | `orga/creation/Invites.jsx` | `/invites`, `/invites/importer`, ✚`/moments/groupes` | qui est convié à quoi |
| Creation-4-envoi | `/creer/:fete/envoi` | `orga/creation/Envoi.jsx` | `/messages`, ✚`/envoi/planifier` | rappels automatiques (Q5), formule |
| Paiement | `/creer/:fete/paiement` | `orga/creation/Paiement.jsx` | `/payer` (Stripe Elements) | Paiement |
| Paiement-confirme | `/creer/:fete/confirmation` | `orga/creation/Confirmation.jsx` | `/paiement/statut/:ref` | — |
| Tableau-de-bord / Mobile-tableau-de-bord | `/f/:fete` | `orga/TableauDeBord.jsx` | `/tableau-de-bord` (lot 6·a) | déjà calculé côté serveur |
| Invites-suivi / Mobile-invites | `/f/:fete/invites` | `orga/Invites.jsx` | `/invites`, `/invites/groupe`, `/reponse`, `/envoi` (lot 6·b) | — |
| Plan-de-table | `/f/:fete/plan-de-table` | `orga/PlanDeTable.jsx` | `/tables`, `/tables/lot`, `/placer-auto` (lot 6·c) | — |
| Messages | `/f/:fete/messages` | `orga/Messages.jsx` | `/messages…` (lot 6·d) | programmés / envoyés (Q5) |
| Fil-gestion / Mobile-moderation | `/f/:fete/fil` | `orga/fil/Moderation.jsx` | ✚`/api/evenements/:id/fil/…` | publications en attente, signalés, règles, mots, modérateurs, fermeture |
| Mes-artisans | `/f/:fete/artisans` | `orga/MesArtisans.jsx` | ✚`/api/evenements/:id/artisans` | demandes_artisan |
| Souvenirs | `/f/:fete/souvenirs` | `orga/Souvenirs.jsx` | `/galerie/:id`, `/livraisons`, `/signalements` | Media, LivraisonPro |
| Accueil du jour J (barre latérale) | `/f/:fete/accueil` | `orga/Accueil.jsx` | `/cles` | ClePorte (inviter l'équipe d'accueil) |
| Reglages-fete | `/f/:fete/reglages` | `orga/Reglages.jsx` | `PATCH /evenements/:id`, ✚`/equipe` | equipe_fete, devise, confidentialité, espace |
| Exports | `/f/:fete/telecharger` | `orga/Telecharger.jsx` | `/export-invites.csv`, `/livre/pdf`, ✚`/export/album` | — |
| Mur-salle | `/f/:fete/mur` (plein écran 1920×1080) | `orga/MurSalle.jsx` | ✚`/fil/mur` | photos **validées** seulement |
| Compte | `/compte` | `orga/Compte.jsx` | `/api/compte`, ✚`/factures`, ✚`/appareils` | — |
| Mobile-plus | menu « Plus » (mise en page mobile) | `layouts/OrgaMobile.jsx` | — | — |

### Invité — mise en page `invité` (nuit, onglets La carte · Le fil · Discussion · Invités · Moi, colonne 480 px)

`:jeton` = voir Q2.

| Maquette | Route | Vue | Contrôleur | Données |
|---|---|---|---|---|
| Invitation | `/i/:jeton` | `invite/Invitation.jsx` | `/api/rsvp/:id/:code`, `/api/public/evenement/:id` | Evenement, Invite, moments |
| Invite-reponse | `/i/:jeton/reponse` | `invite/Reponse.jsx` | `POST /api/rsvp/…` (par moment ✚) | reponses_moment, personnes, allergies + accord |
| Invite-absent | `/i/:jeton/absent` | `invite/Absent.jsx` | idem (réponse « non » + mot) | — |
| Invite-carte-entree | `/i/:jeton/entree` | `invite/CarteEntree.jsx` | `/api/rsvp/…/qr.png` | QR existant (registre A) |
| Invite-programme | `/i/:jeton/programme` | `invite/Programme.jsx` | ✚`/api/rsvp/…/programme` | moments, infos pratiques |
| Invite-cagnotte | `/i/:jeton/cagnotte` | `invite/Cagnotte.jsx` | `/api/cagnotte/:id/contribuer` | devise, moyen, discret |
| Souvenirs-invite | `/i/:jeton/souvenirs` | `invite/Souvenirs.jsx` | `/api/galerie/:id` | Media |

### Le fil — mise en page `invité`

| Maquette | Route | Vue | Contrôleur ✚ (`/api/fil/:jeton/…`) |
|---|---|---|---|
| Fil-entree | `/i/:jeton/fil/bienvenue` | `fil/Entree.jsx` | `profil` (choix d'identification, nom, lien, ville, langue) |
| Fil-invite | `/i/:jeton/fil` | `fil/Fil.jsx` | `publications?moment=` |
| Fil-publication | `/i/:jeton/fil/p/:id` | `fil/Publication.jsx` | `publications/:id`, `commentaires`, `signaler` |
| Fil-publier | `/i/:jeton/fil/publier` | `fil/Publier.jsx` | `POST publications` (→ en attente) |
| Fil-discussion | `/i/:jeton/salons`, `/salons/:id` | `fil/Salons.jsx` | `salons`, `salons/:id/messages` |
| Fil-invites | `/i/:jeton/invites`, `/invites/:id`, `/covoiturage` | `fil/QuiVient.jsx` | `invites`, `covoiturages` |
| Fil-moi | `/i/:jeton/moi`, `/notifications`, `/reglages` | `fil/Moi.jsx` | `notifications`, `identifications/:id`, `quitter`, `donnees` |
| Fil-direct | `/i/:jeton/direct`, `/direct/filmer` | `fil/Direct.jsx` | `directs` (Q9) |
| Fil-partage | `/i/:jeton/partager` | `fil/Partage.jsx` | — |
| Fil-espace | `/espaces/:id` | `fil/Espace.jsx` | `espaces/:id` |
| Fil-etats | états du fil (en attente, vide, fermé, direct terminé) | composants de `fil/` | — |

### Jour J — mise en page `invité` (nuit, téléphone)

| Maquette | Route | Vue | Contrôleur |
|---|---|---|---|
| Accueil-rejoindre | `/accueil/:code` (remplace `/cle/:id`) | `jourj/Rejoindre.jsx` | `/api/cle/:id/reclamer` (+ prénom ✚) |
| Accueil-scan | `/accueil/:fete/scan` (remplace `/scan/:id`) | `jourj/Scan.jsx` | `/api/scan/:id/codes`, `/verifier`, `/confirmer` ; liste préchargée + file hors ligne (`scan/charge.js`, déjà testé) |
| Accueil-resultats | trois états de `Scan` | `jourj/Resultat.jsx` | — |
| Accueil-recherche | `/accueil/:fete/recherche` | `jourj/Recherche.jsx` | `/api/scan/:id/codes` (recherche locale, hors ligne) |

### Artisan — mise en page `artisan` (barre `#14121c`)

| Maquette | Route | Contrôleur ✚ |
|---|---|---|
| Artisan-inscription | `/artisan/bienvenue` | `/api/artisan/moi` (étapes de vérification) |
| Artisan-demandes | `/artisan/demandes` | `/api/artisan/demandes` (+ messages) |
| Artisan-fiche | `/artisan/fiche` | `/api/artisan/fiche`, réalisations |
| Artisan-disponibilites | `/artisan/disponibilites` | `/api/artisan/disponibilites` (agenda : Q10) |
| Artisan-reglages | `/artisan/reglages` | `/api/artisan/reglages` |
| Artisan-mobile | mêmes routes, mise en page mobile | — |

### Back-office — mise en page `back-office` (barre `#0f1115`), réservé `role=admin`

| Maquette | Route | Contrôleur ✚ |
|---|---|---|
| Admin-artisans | `/admin/artisans` | `/api/admin/artisans`, `/decision` (journalisée) |
| Admin-signalements | `/admin/signalements` | `/api/admin/signalements` (photo floue par défaut) |
| Admin-support | `/admin/support` | `/api/admin/support?q=`, remboursement (Stripe), journal |

### Courriels et états

| Maquette | Où |
|---|---|
| Courriels (invitation, relance, veille) | gabarits courriel `backend/courriels/` (mise en page `courriel`), aperçu dans Messages |
| Courriels-plateforme (lien de connexion, résumé du fil, demande artisan, fiche vérifiée, reçu) | idem |
| Etats (404, liste vide, fête terminée) | `ui/etats/` ; la 404 remplace `NotFound.jsx` |
| Etats-erreurs (formulaire, paiement refusé, lien expiré, 500) | `ui/etats/` + format d'erreur commun de l'API |
| Etats-chargement (chargement, hors ligne, envoi en cours) | `ui/etats/` |

## 5. Ce qui sera retiré (une fois la remplaçante en place et testée)

Vues :
- `pages/Landing.jsx`, `pages/Dashboard.jsx`, `pages/Login.jsx`,
  `Register.jsx`, `ForgotPassword.jsx`, `ResetPassword.jsx` (Q3) ;
- `pages/EventPublic.jsx`, `Rsvp.jsx`, `Galerie.jsx`, `Confidentialite.jsx`,
  `Conditions.jsx`, `NotFound.jsx` ;
- `pages/Scanner.jsx`, `ScannerAcces.jsx`, `ClePorte.jsx` ;
- `pages/Compte.jsx`, `PaiementRetour.jsx` ;
- `vitrine/Accueil.jsx` + `accueil.css`, `vitrine/Demo.jsx` (Q11) ;
- `organisateur/*.jsx` (les vues des lots 6·a à 6·e) et
  `organisateur/creation/*.jsx` ;
- `console/*` (remplacé par le back-office, Q8) ;
- les `components/*` qui ne servent plus qu'à ces vues : `Layout`,
  `AuthLayout`, `PageHeader`, `StatCard`, `AnimatedBackground`, `Tilt`,
  `FlipCard`, `EmptyState`, `GaleriePanel`, `CotesPanel`, `DonsPanel`, etc.
  La liste exacte sera faite au moment du retrait, outil `grep` à l'appui.
- les styles : `theme.js`, `theme/`, `identite/` (remplacés par les jetons).

**Ce qui reste**, parce que ce n'est pas de la couche visible :
- `api/client.js`, `i18n/` (moteur ; textes réécrits), `auth/`, `analytics.js` ;
- `scan/charge.js` ;
- les modules purs `organisateur/invites.js`, `plan.js`, `messages.js`,
  `sections.js`, `temps.js`, `creation/etapes.js` (logique testée,
  re-servie aux nouvelles vues) ;
- **le studio** `studio/` et `pages/Studio.jsx` (Q4).

Routes qui restent valides par redirection, parce que des cartes et des QR
sont déjà dans les mains des invités :

| Ancienne | Nouvelle |
|---|---|
| `/rsvp/:id/:code` | `/i/:jeton/reponse` |
| `/e/:id/:code` | `/i/:jeton` |
| `/e/:id` | page publique de la fête, ou l'aperçu |
| `/galerie/:id` | `/i/…/souvenirs` |
| `/cle/:id` | `/accueil/:code` |
| `/scan/:id` | `/accueil/:fete/scan` |
| `/evenements/:id/*` | `/f/:fete/*` |
| `/evenements/nouveau` | `/creer/fete` |
| `/inscription` | `/connexion?onglet=creer` |

Routes API : aucune n'est retirée pendant la refonte. Celles qui ne servent
plus seront listées à la fin, et je te demanderai avant de les supprimer.

## 6. Socle (phase 1), détaillé

- `frontend/src/ui/jetons.css` contient toutes les couleurs de §4 de
  REFONTE.md en variables, et un seul jeu de valeurs : pas d'autre
  palette.
  - Polices : Cormorant Garamond et Outfit, depuis Google Fonts. La CSP
    autorise déjà `fonts.googleapis.com` ; à vérifier.
- `ui/Icone.jsx` : une seule source pour les tracés des maquettes (trait
  1,8, 24×24).
- Les composants de §5 de REFONTE.md :
  - Bouton (or, contour, prune, danger), Pastille, Interrupteur
    (`role=switch`), Champ, Selecteur, Case, Carte, Section, Onglets
    (`role=tablist`), Avatar ;
  - EmplacementPhoto (dégradé de repli), Progression, FeuilleBas, Bandeau,
    QR ;
  - pour le fil : CartePublication, Commentaire, Sondage, BulleSalon,
    LigneNotification.
- Les mises en page de §5 de REFONTE.md, dont la barre latérale
  organisateur, dans l'ordre exact et avec l'entrée active en or.
- La connexion par lien (Q3).
- Les pages d'état, et le format d'erreur de formulaire.
- `config/valeurs.json` (+ `docs/VALEURS_A_REMPLIR.md`) : **tous** les
  `[EMPLACEMENTS]` de §12, affichés tels quels tant qu'ils sont vides.
- Les données de démonstration « Awa et Kofi » : `backend/semer_demo.py`.
  Il reprend la méthode de `scratchpad/semer_fete.py` avec les noms, dates
  et chiffres des maquettes.
- Les tests :
  - jetons : aucune couleur en dur hors `jetons.css`, et l'or `#e9c77b`
    jamais en texte sur fond clair ;
  - composants : rôles ARIA, zones de 44 px ;
  - connexion par lien : usage unique, expiration, hachage stocké ;
  - comme toujours, chaque garde-fou est prouvé par une mutation (CLAUDE.md).
- À chaque phase : l'application lancée, chaque écran comparé à sa capture à
  360, 768 et 1440 px dans Chrome, et un résumé « fait / reste / non
  vérifié » consigné dans l'ADR-007 (à créer ; il prend la suite de
  l'ADR-006).

## 7. Décisions

Le 2026-11-10, Christian a délégué ces choix : « pour la réussite du site
prends les bonnes décisions ». Chaque proposition ci-dessous est retenue,
avec ses raisons ; elles sont reprises dans l'ADR-007.

| # | Décision | Pourquoi |
|---|---|---|
| 1 | Les vues des lots 6·a à 6·e sont réécrites. Leur logique et leurs tests sont gardés. L'ADR-006 est clos, l'ADR-007 est ouvert. | Une seule identité visuelle, sans jeter du calcul déjà prouvé. |
| 2 | `jeton = <id>-<code>`. On coupe au **premier** tiret : l'id est un uuid hexadécimal sans tiret, et le code (choisi à l'import, jusqu'à 40 caractères) peut lui-même contenir des tirets. Le code est encodé dans l'URL. | Zéro réimpression ; les QR et les cartes déjà distribués restent valides (registre A). |
| 3 | La connexion par lien devient la voie principale. Le mot de passe reste accepté derrière « J'ai un mot de passe » pendant la transition. Google et Apple sont des emplacements. | Aucun client actuel n'est enfermé dehors ; le retrait du mot de passe sera une décision à part. |
| 4 | Le studio est gardé, à un clic de Création 2. Il est réhabillé aux jetons en dernière phase. | C'est le cœur du registre B, et des mois de travail prouvé. |
| 5 | Le courriel automatique est construit (relance, veille, lendemain). WhatsApp et SMS restent un lien à toucher. | Le SMTP existe ; aucun fournisseur WhatsApp ou SMS n'est choisi. |
| 6 | La carte bancaire passe par Stripe Elements, habillé comme la maquette. Portefeuilles mobiles et Interac : « bientôt ». | Obligation PCI ; pas de fournisseur branché. |
| 7 | Pas de colonne `foyer` : l'invitation est le foyer, `cote` est le groupe. | Le modèle le fait déjà. |
| 8 | La console devient le back-office, avec les mêmes jetons. Ses écrans sans maquette sont gardés. | On ne perd aucune fonction d'exploitation. |
| 9 | Traduction, direct et Google Agenda sont construits « sans fournisseur » : l'interface les dit indisponibles. | Rien d'inventé ; on branche quand le fournisseur est choisi. |
| 10 | Sous-lots livrables. Pas de déploiement de `refonte` avant la fin de la phase 5. | Jamais un site moitié ancien, moitié nouveau en production. |
| 11 | `/demo` est retiré quand l'essai de l'accueil est en place. La liste d'attente garde sa route côté serveur seulement. | Pas de maquette ; l'essai remplit le même rôle. |

| 12 | Les prix d'Essentiel et de Prestige restent ceux de `backend/config.py`, la grille qui débite la carte ; ils ne sont pas recopiés dans `valeurs/valeurs.json`. La formule Signature, nouvelle dans les maquettes, s'affiche avec `[PRIX]` et ne peut pas être achetée tant que son prix et son quota ne sont pas remplis. | Une seule source de prix, et rien d'inventé. |
| 13 | Tant que `durees.lien_connexion_minutes` est vide, le serveur utilise **15 minutes**. Le texte affiché garde `[DURÉE]`. | Un lien de connexion sans expiration serait une faille ; 15 minutes est un réglage de sécurité, pas une promesse commerciale. |

### Les questions telles qu'elles avaient été posées

1. **Le sort de l'ADR-006.** Les lots 6·a à 6·e viennent d'être livrés
   d'après la toile Claude Design précédente. REFONTE.md demande de
   réécrire toute la couche visible. Je propose :
   - de réécrire ces vues aussi ;
   - de garder leur logique (calculs serveur, modules JS purs, tests),
     déjà conforme aux maquettes ;
   - de clore l'ADR-006 et d'ouvrir un ADR-007 « refonte ».

   D'accord ?
2. **Le lien de l'invité `/i/:jeton`.** Aujourd'hui, un invité est identifié
   par la paire (id de la fête, code). Je propose `jeton = <id>-<code>`, ce
   qui ne demande ni migration ni réimpression, et les cartes déjà
   imprimées continuent de marcher. L'autre voie est un nouveau jeton
   opaque, plus court, qu'il faudrait ajouter à chaque invité. Laquelle ?
3. **La connexion sans mot de passe.** La maquette ne montre qu'un lien par
   courriel, Google et Apple. Les comptes actuels ont un mot de passe.
   - a) Je propose : lien par courriel pour tous ; le mot de passe existant
     reste accepté discrètement (« J'ai un mot de passe ») pendant une
     transition, puis on le retire.
   - b) L'autre choix : on coupe le mot de passe tout de suite.

   Google et Apple demandent des comptes développeur. Je les garde comme
   emplacements tant qu'ils n'existent pas.
4. **Le studio plein écran (ADR-005)** n'a pas de maquette dans le lot.
   « Modifier la carte » mène à Création 2, plus simple. Je propose de
   garder le studio, accessible depuis Création 2 (« composition fine »)
   avec son habillage actuel, puis de le réhabiller aux jetons en dernière
   phase. Le retirer ferait perdre des mois de travail. D'accord ?
5. **Les envois automatiques.** La maquette montre des relances
   « programmées · automatique » par courriel, WhatsApp ou SMS. Jusqu'ici,
   nous avions décidé que rien ne part tout seul (lot 6·d) faute de
   fournisseur. Je propose :
   - le **courriel** automatique dès maintenant (le SMTP existe, il faut
     l'adresse de l'invité) ;
   - WhatsApp et SMS restent un lien à toucher, tant que tu n'as pas choisi
     de fournisseur (Twilio, WhatsApp Business).

   D'accord ?
6. **La carte bancaire.** Les champs de la maquette seront ceux de Stripe
   Elements (obligation PCI). Les portefeuilles mobiles et Interac restent
   « bientôt » tant qu'aucun fournisseur n'est branché. D'accord ?
7. **Foyer et groupe.** La maquette distingue la « Famille Diallo · 4 »
   (un foyer, qui est une invitation) et les groupes « Famille proche,
   Amis, Collègues » (qui est convié à quoi). Aujourd'hui, une invitation
   est déjà un foyer (accompagnants), et `cote` sert de groupe. Je propose
   de garder ce couple sans colonne `foyer`. D'accord ?
8. **La console (GlassDash).** Elle fait plus que les trois maquettes du
   back-office : statut des comptes, cagnottes, versements, résumé. Je
   propose de remplacer la console par le back-office aux couleurs des
   maquettes, et d'y garder ces écrans existants dans le même habillage,
   sans maquette. D'accord ?
9. **Fournisseurs du fil.** Pour la traduction automatique et le direct
   vidéo, je construis tout autour mais je branche « pas de fournisseur »
   (traduction absente, direct désactivé) jusqu'à ta décision. Même chose
   pour Google Agenda chez les artisans. D'accord ?
10. **L'ampleur.** Il y a 10 phases ; les phases 7 (le fil) et 9 (les
    artisans) sont chacune plus grosses que tout le lot 6. Je les
    découperai en sous-lots livrables, comme pour le lot 6. Je propose
    aussi de **ne pas déployer** la branche `refonte` avant la fin de la
    phase 5, pour éviter un site moitié ancien, moitié nouveau. Le
    déploiement suivrait la phase 5, puis chaque phase. D'accord ?
11. **`/demo` et la liste d'attente.** Ces écrans existent mais n'ont pas de
    maquette. Je propose de retirer `/demo`, l'essai de l'accueil le
    remplaçant, et de garder la liste d'attente en route API seulement.
    D'accord ?

## 8. Ce qui n'est pas vérifié à ce stade

- Le contenu des maquettes a été lu par extraction automatique (titres,
  champs, liens, emplacements) et par quelques captures. Chaque maquette
  sera relue en entier au moment de sa phase.
- Les chiffres des tables nouvelles (index, contraintes) seront précisés
  dans chaque migration et prouvés par des tests.
