# ADR-007 — La refonte d'après les 76 maquettes (`REFONTE.md`)

**Statut : accepté (Christian, 2026-11-10 : « pour la réussite du site prends
les bonnes décisions »).**
**Succède à l'ADR-006**, qui est clos sur les lots 6·a à 6·e. Ce qui a été
calculé et testé dans ces lots reste ; leurs vues sont réécrites.

## 1. Contexte

Christian livre un cahier des charges complet, `REFONTE.md`, avec 76 maquettes
HTML et leurs captures. Le paquet est hors dépôt : `Downloads/convivio-refonte.zip`.
Le cahier demande trois choses :
- abandonner toute la couche visible et la réécrire d'après les maquettes ;
- garder le modèle et ses données, et l'étendre par migrations réversibles ;
- ajouter un **fil** par fête (un mini réseau social privé), un **annuaire
  d'artisans** et un **back-office**.

Le plan écran par écran est dans `docs/refonte-plan.md`. Il donne, pour chaque
maquette, la route, la vue, le contrôleur, les données et les migrations.

## 2. Décisions

Les onze décisions et leurs raisons sont au §7 de `docs/refonte-plan.md`.
L'essentiel :

- **« MVC » se lit ainsi dans ce dépôt** : la vue est un composant React, le
  contrôleur est une route Flask `/api` avec un module métier pur, le modèle
  est SQLAlchemy avec Alembic. Il n'y a pas de moteur de gabarits serveur, et
  on n'en ajoute pas.
- **Un seul système visuel.** Les couleurs, les polices et les rayons de
  `REFONTE.md` §4 sont déclarés **une fois**, dans
  `frontend/src/ui/jetons.css`. Les composants de `frontend/src/ui/` les
  consomment, et un test interdit les couleurs en dur ailleurs. MUI ne sert
  plus que de socle d'accessibilité.
- **Le registre A ne bouge pas.** Le scan signé, les QR et Stripe restent tels
  quels. Les anciennes adresses d'invités (`/rsvp/…`, `/e/…`, `/cle/…`,
  `/scan/…`) redirigent vers les nouvelles. Le lien d'un invité est
  `/i/<id>-<code>`.
- **Rien n'est inventé.** Les `[EMPLACEMENTS]` (prix, durées, textes
  juridiques) vivent dans un seul fichier de valeurs et restent visibles tant
  que Christian ne les a pas remplis.
- **Migrations réversibles.** Elles commencent à 0043 et ont un vrai
  `downgrade()`. Elles ne font aucune suppression.
- **Pas de déploiement avant la fin de la phase 5.**

## 3. Le plan

Les dix phases de `REFONTE.md` §9, découpées en sous-lots :

| Phase | Contenu | État |
|---|---|---|
| 1 | Socle : jetons, polices, icônes, composants, mises en page, connexion par lien, états | en cours |
| 2 | Site public | — |
| 3 | Créer une fête | — |
| 4 | Côté invité | — |
| 5 | Suivi de l'organisateur | — |
| 6 | Jour J | — |
| 7 | Le fil | — |
| 8 | Souvenirs | — |
| 9 | Artisans | — |
| 10 | Back-office | — |

## 4. Journal

- **2026-11-10** — Plan écrit (`docs/refonte-plan.md`). Décisions prises par
  délégation. Branche `refonte` créée depuis `main` @ 5e58e2d.
  - **Non vérifié :** les maquettes ont été lues par extraction automatique
    (titres, champs, liens, emplacements) et sur quelques captures. Chacune
    sera relue en entier au début de sa phase.
- **2026-11-10 — Phase 1·a : jetons, icônes, composants.**
  - **Jetons** (`frontend/src/ui/jetons.css`) : toutes les couleurs de
    REFONTE.md §4. Ce sont des variables de rôle, posées par
    `data-ambiance="nuit|ivoire"`, et la flamme du monogramme a les couleurs
    de chaque univers.
  - **Icônes** (`ui/icones.js` + `Icone.jsx`) : 55 tracés repris des
    maquettes. Les variantes presque identiques sont fusionnées.
  - **Composants** (`ui/composants.jsx`, `convivio.css`, préfixe `cv-`) :
    Bouton, Pastille, Carte, Champ, Groupe, Case, Interrupteur,
    AlerteFormulaire, Onglets, Avatar, Photo, Progression, Bandeau,
    FeuilleBas, ActionFeuille, QR, ainsi que `Logo.jsx`.
  - Les composants du fil (carte de publication, sondage, bulle de salon,
    ligne de notification) sont repoussés au début de la phase 7, où leur
    forme de données sera connue.
  - **Valeurs à remplir** : `valeurs/valeurs.json`. Décisions 12 et 13
    (prix existants gardés ; lien de connexion de 15 minutes par défaut).
  - **Tests** :
    - `tests/ui-jetons.test.mjs` : les couleurs de §4, 27 contrastes AA
      mesurés, aucun hexadécimal ni transparence hors palette dans `src/ui`,
      les variables déclarées, les icônes ;
    - `tests/ui-composants.test.mjs` : banc jsdom dans le processus
      (`tests/ui/banc.mjs`), les rôles ARIA, le clavier des onglets, le
      piège à focus et le retour du focus de la feuille, les erreurs reliées.
  - **Mutations** : 24, toutes tombent (`scratchpad/mutations_r1a.py`).
  - `npm test` : 206 tests passent ; `npm run build` est propre.
  - **Non vérifié** : le rendu dans un vrai navigateur. Aucune page ne
    consomme encore ces composants ; la vérification visuelle se fera avec
    les mises en page (1·b), à 360, 768 et 1440 px.
- **2026-11-10 — Phase 1·b à 1·d : mises en page, connexion par lien, états.**
  - **Mises en page** (`ui/MisesEnPage.jsx`, `ui/mises-en-page.css`) :
    - publique : nuit ou ivoire, menu repliable sous 1080 px, pied de page
      avec choix de langue ;
    - organisateur : barre latérale dans l'ordre de REFONTE.md §5 ; sur
      téléphone, en-tête prune et cinq onglets en bas ;
    - invité : colonne de 480 px et cinq onglets ;
    - artisan, back-office, écran de salle.
    - Partout : lien d'évitement et `aria-current`.
  - **Adresses** : `ui/chemins.js`, un seul endroit. Le lien d'invité est
    `/i/<id>-<code>`, coupé au premier tiret (l'id est un uuid
    hexadécimal sans tiret).
  - **Textes** (`src/textes/`, décision 14) : français et anglais exigés ;
    les autres langues se replient sur l'anglais, puis le français. Aucune
    clé de la refonte n'écrase une clé ancienne (`tests/textes.test.mjs`).
  - **Connexion par lien** :
    - serveur : `backend/liens_connexion.py`, `/api/auth/lien` et
      `/api/auth/lien/verifier`, migration 0043 réversible (montée, descente
      et remontée vérifiées) ;
    - site : `public/Connexion.jsx` et `public/ConnexionLien.jsx`.
    - Règles : usage unique (consommation atomique), expiration, seule
      l'empreinte SHA-256 est stockée, un nouveau lien annule l'ancien,
      même réponse que le compte existe ou non, la suite est forcément
      interne, un compte suspendu est refusé, la consommation se fait par
      POST et non par GET (les messageries ouvrent les liens pour les
      inspecter).
    - Le mot de passe reste accepté derrière « Utiliser un mot de passe »
      (décision 3). `/inscription` mène à l'onglet « Créer un compte » en
      gardant l'essai de l'accueil.
  - **États** (`etats/Etats.jsx`) : 404, erreur 500 avec code pour le
    support (elle remplace l'ancien ErrorBoundary), lien expiré, paiement
    refusé, fête terminée, liste vide, chargement en blocs, hors ligne,
    envoi en cours.
  - **Valeurs** : `valeurs/valeurs.json` est lu par `backend/valeurs.py` et
    `src/valeurs.js` ; il est copié dans les deux images Docker et autorisé
    dans le serveur de développement Vite.
  - **Vu dans Chrome** à 1440, 768 et 360 px (aperçus de développement
    `/_apercu/*`, absents du paquet de production) : connexion, lien
    expiré, 404, les six mises en page, les états. Résultat : aucun
    débordement horizontal, aucune zone tactile sous 44 px, aucun contrôle
    sans nom, aucune erreur JavaScript.
    - Parcours vérifié de bout en bout : demande de lien, courriel (dans le
      journal du serveur), connexion et retour à la suite ; le même lien
      une seconde fois donne « Ce lien a expiré » ; connexion par mot de
      passe ; `/inscription`.
  - **Mutations** : 17. Seize tombent. La seizième, L1, a montré qu'un test
    « déjà utilisé » faisait double emploi avec la consommation atomique :
    il a été retiré, et c'est L2 qui garde.
  - **Tests** : 214 côté site, 1614 côté serveur ; build propre.
  - **Non vérifié** :
    - l'envoi réel du courriel par Brevo ou SMTP (seul le ConsoleMailer a
      servi en local) ;
    - Google et Apple, affichés « bientôt » ;
    - le rendu de Safari sur iOS.
- **2026-11-10 — Phase 2 (en cours).**
  - **Fait et vu dans Chrome** (1440, 768 et 360 px ; aucun débordement,
    aucune erreur JavaScript) : accueil, Tarifs, Comment ça marche, Le fil
    (vitrine), Aide.
    - Seul signalement, attendu : le champ piège à robots du formulaire de
      contact de l'Aide, volontairement caché.
  - **Écarts assumés** :
    - Les liens vers les écrans de l'organisateur sont remplacés par ce
      qu'un visiteur peut voir.
    - Les thèmes de l'Aide filtrent les questions au lieu d'ouvrir des
      écrans.
    - Sur téléphone, les artisans de l'accueil restent sur fond de nuit
      (pas de changement de couleur brusque).
  - **Liens à rebrancher** :
    - « Voir un fil en exemple » mène à /demo, en attendant le fil de
      démonstration (phase 7) ;
    - les liens vers /creer/fete (phase 3), /artisans (phase 9) et
      /fetes/* (suite de la phase 2) restent à remplacer.
  - **Reste en phase 2** :
    - les quatre pages d'univers (structures distinctes) ;
    - Autres fêtes, Modèles, Confidentialité (avec onglets conditions et
      témoins).
  - **Puis** : les phases 3 à 10 de REFONTE.md §9.
- **2026-11-11 — Phase 2 terminée.** Pages publiques faites et vues dans Chrome à trois largeurs (aucun débordement, aucune erreur JavaScript) :
  - les quatre univers, chacun avec SA structure : Mariage (faire-part, papeterie, frise, salle), Anniversaire (cartes posées, corail), Baptême (arche, bleu tendre, sans nuit), Gala (outil, grille, liste, démo) ;
  - Autres fêtes, Modèles, Confidentialité (avec Conditions et Témoins).
  - **Modèles et galeries d'univers** : le VRAI catalogue (64 modèles) par `/api/modeles/vitrine`, une route publique en lecture seule, testée. Les styles « wax, kente, floral, avec photo » des maquettes n'existent pas au catalogue : ils ne sont pas inventés. Les filtres portent sur l'univers, la mise en page et la couleur. Créer ces modèles est un travail de création à commander.
  - **Confidentialité** : la structure de la maquette, avec les valeurs déjà décidées reprises de la politique en vigueur (date, responsable, courriel, hébergement au Canada, 6 et 13 mois), consignées dans `valeurs.json` (`legal._repris`). La politique en vigueur reste lisible mot pour mot, et fait foi tant qu'un juriste n'a pas validé le nouveau texte.
  - **À trancher par Christian** : Contentsquare est chargé par `index.html` alors que la politique en vigueur dit « aucun traceur tiers ». L'onglet Témoins l'écrit, avec [À CONFIRMER] (finalité, consentement, durée).
  - La démo Gala et le contact de l'Aide passent par `/api/contact` (piège à robots compris).
  - Les nouveaux genres de fête (fiançailles, dot, diplôme, prénatale, retraite, réunion, association, hommage, carte blanche) sont passés à la création par `?fete=`. Ils entrent au registre du serveur à la phase 3.
  - Restent hors phase 2 : l'annuaire des artisans, la fiche et Devenir artisan (phase 9).

- **2026-11-11 — Phase 3 terminée (Créer une fête).** Parcours `/creer/fete` puis `/creer/:id/:etape` (fête, carte, invités, envoi, paiement, confirmation), vu dans Chrome à trois largeurs, de bout en bout : préremplissage depuis l'essai de l'accueil, validation, courriels réellement partis (expéditeur console), fête passée « en cours ».
  - **Décision 14** : tous les textes de la refonte vivent dans `src/textes/*.js`, FR et EN obligatoires (test de parité) ; les autres langues retombent sur l'anglais puis le français.
  - **Décision 15** : la liste se construit librement (plafond technique `LISTE_MAX` = 5000) ; le quota de la formule ne limite que l'ENVOI (`_liste_couverte`, routes d'envoi). `test_quota_plan_gratuit` réécrit en conséquence.
  - **Décision 6 révisée** : paiement par carte via la redirection Stripe Checkout existante (pas d'Elements) ; portefeuilles et Interac affichés « bientôt ».
  - **Décision 5 appliquée** : seul le courriel part automatiquement, par lots (quota respecté) ; WhatsApp et SMS se font d'un geste par invité. « Programmer l'envoi » est désactivé (« bientôt ») : la production n'a ni tâche planifiée ni ouvrier.
  - Les anciennes adresses de création redirigent vers `/creer/...` ; `/f/:id` et `/i/:jeton` passent par des passerelles provisoires (`orga/Passerelles.jsx`) jusqu'aux phases 4 et 5.
  - Mutations : 23/23 tombent (F1 a survécu d'abord : test renforcé — un brouillon avec un invité reste un brouillon).
  - Régressions vues au banc complet et corrigées : `suivi_invites.modifier` lisait `inv.courriel` sur des objets qui n'en ont pas ; le banc des composants n'exposait ni `import.meta.env` ni le stockage du navigateur.
  - **Non vérifié** : un vrai paiement Stripe et son retour, un vrai fournisseur de courriel, le choix dans les contacts du téléphone, l'import d'un fichier réel.
- **2026-11-11 — Phase 4 terminée (Côté invité).** `/i/:jeton[/section]` : l'invitation, « Je serai là », « Je ne pourrai pas venir », la carte d'entrée, le programme, la cagnotte (`frontend/src/invite/`). Vu dans Chrome à trois largeurs, en français et en anglais (langue de l'invité, sinon celle de la fête ; bouton FR · EN), sans erreur JavaScript.
  - **Serveur** : migration 0045 (réversible, vérifiée haut/bas/haut) ; `reponse_invite.py` — moments choisis parmi ceux de SON groupe (refus d'un moment étranger ; au moins un s'il vient ; aucune ligne = tous), prénoms des accompagnants plafonnés, un menu par personne parmi les choix, allergies gardées SEULEMENT avec accord daté (effacées s'il ne vient pas, parties avec la purge), souhaits de l'absent (direct, photos). Une règle enfreinte annule toute la réponse. Les moments choisis partent avec la purge des invités (suppression explicite : pas de cascade sous SQLite).
  - **Cagnotte** : la vue publique ne donne plus le montant de chacun (la maquette le promet) ; seuls les hôtes le voient. Le décompte affiché vient du serveur. La devise est celle de la fête et le moyen de paiement en découle : le choix de devise et la case « ne montrer que mon prénom aux hôtes » de la maquette ne sont pas offerts, faute de pouvoir les tenir. « Carte bancaire » plutôt que « Apple Pay ou Google Pay » (décision 6 révisée).
  - **Carte d'entrée** : le QR vient du serveur (même charge que le papier) et est gardé sur le téléphone à la première ouverture, ce qui rend vrai « il fonctionne même sans réseau ». Calendrier (.ics fabriqué sur place) et itinéraire (OpenStreetMap). La table reste scellée jusqu'au jour J.
  - **Liens** : les liens déjà envoyés `/e/:id/:code` mènent à `/i/<jeton>` ; la passerelle `/i` est retirée. `/demo[/section]` montre les VRAIES pages de l'invité avec une source en mémoire (`invite/sourceDemo.js`) ; le QR de la démo mène à /demo et ne porte aucune charge signée.
  - Mutations : 21/21 tombent (11 serveur, 10 navigateur).
  - **Écarts assumés** (données que les hôtes ne saisissent pas encore, non inventées) : « Bon à savoir » (tenue, stationnement…), « Vous venez de loin » (hébergement, covoiturage), « Écrire aux hôtes », le portefeuille du téléphone. L'entrée vers le fil arrive avec la phase 7.
  - **À trancher par Christian** : l'ancienne page invité offrait aussi la parure du groupe (« aux couleurs des tiens ») et la confirmation du pagne ; elles ne figurent dans aucune maquette et ne sont pas reprises. Les routes serveur restent en place.
  - **Non vérifié** : un vrai paiement de cagnotte (Stripe ou CinetPay) et son retour ; la carte d'entrée réellement hors ligne sur un téléphone ; le .ics ouvert dans un vrai agenda. `/e/:id` (page publique sans invité), l'ancienne démo (`vitrine/Demo.jsx`) et `pages/EventPublic.jsx` restent jusqu'au retrait des anciennes vues.
- **2026-11-11 — Phase 5·a (l'espace de la fête, le tableau de bord).** `/f/:id` : la barre latérale de la maquette et le tableau de bord (`orga/fete/`), vus dans Chrome à trois largeurs sans erreur.
  - Le traiteur compte des ASSIETTES : la question « menu » se répond par personne depuis la phase 4 ; une réponse d'avant compte pour une. Les foyers qui signalent une allergie (gardée avec accord) sont comptés. « Envoyer la liste au traiteur » devient « Télécharger la liste du traiteur » (`export-traiteur.csv`, une ligne par personne qui vient, l'allergie sur la ligne du foyer seulement) : nous n'avons pas l'adresse du traiteur.
  - « Voir la carte comme un invité » ouvre la vraie page du premier invité en aperçu (`?apercu=1`) : rien n'y est écrit, la visite ne compte pas comme une ouverture, la langue de l'organisateur ne change pas, et un bandeau le dit.
  - Les sections pas encore refaites passent par les écrans du lot 6 ; le fil et les artisans affichent « bientôt » (phases 7 et 9).
  - Mutations : 7/7 tombent. **Non vérifié** : le bandeau d'aperçu et le non-enregistrement côté navigateur n'ont pas de test automatique (vus dans Chrome seulement).
- **2026-11-11 — Phase 5·b (Invités et réponses).** `/f/:id/invites` refait sur la logique pure du lot 6·b (filtres, recherche sans accents, état de la carte, places) : filtres à compteurs, sélection, relance, changement de groupe, noter une réponse, modifier ou retirer un invité ; sur téléphone, le tableau devient des cartes. Vu dans Chrome à trois largeurs sans erreur.
  - **Relancer** : le courriel part tout seul (`POST /relances/courriel`, seulement les invités sans réponse qui ont un courriel, au plus un lot par appel ; les autres sont comptés à part) ; WhatsApp et SMS s'ouvrent message écrit (décision 5).
  - Les liens d'invité des relances et des messages sont au format de la refonte (`/i/<jeton>`).
  - Mutations : 5/5 tombent. **Non vérifié** : le geste « glisser une ligne » de la maquette mobile n'est pas fait (les mêmes actions sont dans la ligne) ; les feuilles du bas n'ont pas de test automatique.
- **2026-11-11 — Phase 5·c (Plan de table).** `/f/:id/plan-de-table` : « À placer » par groupe, la salle en ronds par espace (table d'honneur à part), la table choisie personne par personne — prénom de chaque accompagnant, son menu, l'allergie du foyer une seule fois (`orga/fete/plan.js`, testé). Placer : choisir un nom puis une table (clavier et doigt), ou glisser. Placement automatique et « N tables de M » repris du lot 6·c. « Imprimer le plan » imprime une feuille par tables et convives. Vu dans Chrome à trois largeurs sans erreur. Mutations : 5/5 tombent.
- **2026-11-11 — Phase 5·d (Messages).** `/f/:id/messages` : à envoyer / envoyés, le message choisi (à qui : réponse et groupes ; le texte et ses champs insérés au curseur, rendus par le serveur ; quand) et l'aperçu dans un téléphone, le vrai texte du premier destinataire. Vu dans Chrome à trois largeurs sans erreur.
  - **Envoyer maintenant** : le courriel part d'un coup (`POST /messages/:mid/courriels`, par lots, une seule fois par invité, chaque envoi noté) ; WhatsApp et SMS d'un geste par invité. « Programmé » = une date de rappel sur le tableau de bord : rien ne part seul, la production n'a pas de tâche planifiée (consigné au RUNBOOK à la fin de la refonte).
  - **Défaut corrigé** : `mailer.gabarit_html` insère ses paragraphes tels quels ; un prénom ou un message contenant du HTML partait tel quel dans les courriels de la phase 3. Les textes qui ne viennent pas de nous passent désormais par `mailer.paragraphes_surs` (échappés, adresses web cliquables) ou sont échappés (`envoi_courriel`). **Non vérifié** : les dix autres appels de `gabarit_html` (notifications à l'organisateur, etc.) n'ont pas été relus sous cet angle.
  - Mutations : 6/6 tombent.
- **2026-11-11 — Phase 5·e (Réglages, Télécharger).** `/f/:id/reglages` : la fête (nom, date, lieu, ville, date limite), les langues (la première est principale), les questions aux invités (la question « menu » se pose par personne), la cagnotte (ouverture, titre, mot, objectif, devise et le moyen de paiement qui en découle, frais), les cadeaux reçus (vue des hôtes : montants, frais, net), les photos, la formule, et la suppression confirmée en recopiant le nom de la fête. `/f/:id/telecharger` : listes du traiteur, de l'accueil (`export-accueil.csv`, sans contact) ou complète, en CSV ; le plan à imprimer ; le bilan PDF. Vus dans Chrome à trois largeurs sans erreur. Mutations : 2/2 tombent.
  - **Pas faits, faute de fonction derrière** (rien n'est simulé) : l'équipe de la fête (co-organisateurs, modérateurs — phase 7 avec le fil), les réglages du fil et des notifications, « un espace qui dure », l'archivage, l'album complet et l'album imprimé (phase 8 ; prix et imprimeur à choisir), le format Excel (le serveur fait du CSV).
- **2026-11-11 — Phase 5·f, phase 5 close (Accueil du jour J, Plus, Compte).** `/f/:id/accueil` : les clés de l'équipe d'accueil (créer, montrer le code servi par le serveur derrière la session, reprendre) et « Scanner moi-même ». `/f/:id/plus` : le menu du téléphone. `/compte` (sa propre mise en page) : profil (`PATCH /api/compte`), connexion par lien, export des données, et la suppression du compte **confirmée par un lien envoyé au courriel** (`POST /api/compte/suppression` ; jeton signé valable 30 minutes, seulement dans la session du même compte). Défaut corrigé : un compte créé par lien n'a pas de mot de passe connu et ne pouvait pas se supprimer. Mutations : 4/4 tombent. Vus dans Chrome à trois largeurs sans erreur.
  - **Bilan de la phase 5** : `/f/:id` n'a plus de passerelle sauf Souvenirs (écrans du lot 6 jusqu'à la phase 8) ; le fil et les artisans disent « bientôt » (phases 7 et 9).
  - **Écarts assumés** : pas de liste de factures (le prestataire de paiement envoie les reçus ; rien ne la remplirait) ; l'abonnement Agence de l'ancienne page Compte n'est plus proposé (aucune maquette ; les abonnements en cours restent chez Stripe) — **à trancher par Christian** ; l'ancien accès porte par code (PIN) et les statistiques du jour J reviennent avec la phase 6.
  - **Non vérifié** : sur un vrai téléphone ; aucune donnée réelle n'a été supprimée.
- **2026-11-11 — Phase 6 terminée (Jour J, l'accueil).** Registre A : seule la VUE change.
  - Le moteur du scanner (liste préchargée pour le hors-ligne, file d'attente, anti-rebond, nombre de présents, caméra) est extrait TEL QUEL de `pages/Scanner.jsx` vers `scan/useScanneur.js` ; l'ancien écran et le nouveau le partagent. Seuls ajouts : l'identité de l'élément vidéo en paramètre, et la table qui accompagne le résultat (l'ancien écran l'affichait déjà quand elle était là).
  - `/cle/:id` (adresse des codes déjà montrés, inchangée) : « On vous confie l'accueil », la liste chargée sur le téléphone, les conseils, puis le scan (`jourj/Rejoindre.jsx`). `/f/:id/scan` : l'organisateur scanne lui-même. Trois résultats plein écran (bienvenue, déjà entré, invitation non valide) avec leur geste suivant ; une erreur de caméra garde son propre titre. Recherche par nom, hors ligne, dans la liste préchargée ; faire entrer par le nom se note comme une saisie (le serveur déduit le mode d'admission, SCAN-01).
  - La liste de la porte (`/api/scan/:id/codes`) donne désormais le nom, la table et les places — rien d'autre (ni contact, ni allergie). Testé ; mutations 2/2 tombent.
  - Vu dans Chrome : recherche « Seydou » → « Bienvenue, Seydou Koné, table 2, 1 personne ».
  - **Non vérifié** : la caméra réelle (le Chrome automatisé n'en a pas) ; un vrai téléphone en salle, hors réseau ; le vibreur et le bip. « Laisser entrer » un invité déjà entré et « Appeler l'organisateur » (maquette) ne sont pas faits : le serveur refuse une seconde arrivée, et nous n'exposons pas le téléphone de l'organisateur à l'accueil. `/scan/:id` (accès par PIN) garde l'ancien écran jusqu'au retrait des anciennes vues. Le mur de la salle est pour la phase 7.
- **2026-11-11 — Phase 7·a, côté serveur (le fil).** Migration 0046 (réversible, vérifiée haut/bas/haut) : `profils_fil`, `publications`, `reactions_fil`, `signalements_fil`, `medias.publication_id`, `evenements.fil_validation`. Module `fil.py` et routes `/api/fil/<jeton>/…` (invité, par son lien personnel) et `/api/evenements/:id/fil/…` (hôtes).
  - **Jamais public** : pas de route sans lien d'invité ou session des hôtes ; les photos du fil sont rangées à part (`statut = "fil"`, `<fête>/fil/`) — la galerie publique ne peut ni les lister ni les servir (testé).
  - Une publication d'invité attend les hôtes (sauf `fil_validation` coupé ou invité « de confiance ») ; l'auteur voit la sienne en attente, personne d'autre. Le signalant reste anonyme pour les hôtes ; signaler deux fois répond calmement et ne compte qu'une fois ; une décision clôt les signalements.
  - Écart au plan : j'aime et commentaires vont dans `reactions_fil`, et les signalements dans `signalements_fil`, plutôt que d'élargir `interactions` et `signalements` (ceux de la galerie, contraints à une photo) : la galerie existante ne bouge pas.
  - Purge à 6 mois : publications, réactions, signalements et profils partent avec les invités ; les fichiers du fil partent au même moment (la purge des invités efface tout sauf la galerie).
  - Mutations : 10/10 tombent (L7 a d'abord survécu : la contrainte d'unicité masquait le doublon par une erreur 500 ; test renforcé).
- **2026-11-11 — Phase 7·a, écrans (le fil).** Invité : `/i/:jeton/fil` (l'annonce épinglée, les publications, la sienne « en attente des hôtes », j'aime, commentaires et signalement dans une feuille) et `/i/:jeton/publier` (photos et un mot). La barre d'onglets de l'invité paraît, limitée aux écrans faits (La carte, Le fil) ; ni la démo ni l'aperçu de l'organisateur n'ont de fil. L'invitation et la carte d'entrée mènent au fil. Hôtes : `/f/:id/fil` (à valider, signalés sans le nom du signalant, publier / refuser / faire confiance, l'annonce épinglée, les règles : valider avant publication, photos). Boucle vue dans Chrome : Mariam publie → en attente → les hôtes publient → Kwame voit, aime, commente.
  - **Défaut corrigé** : SQLite rend des dates sans fuseau, que le navigateur lisait comme locales (« dans 5 heures ») ; le fil les envoie désormais en UTC explicite (testé). **Non vérifié** : les autres dates servies sans fuseau ailleurs (ex. « vue il y a » des clés d'accueil) n'ont pas été passées en revue.
  - **Reste en phase 7** : salons de discussion, qui vient et covoiturage, Moi (notifications, identifications sur les photos), sondages, le mur de la salle ; le direct et la traduction attendent un fournisseur (question 9).
- **2026-11-11 — Phase 7·b (les salons).** Migration 0047 (`messages_salon`, réversible ; défaut corrigé au passage : sa descente supposait un index qu'une base neuve, créée par les modèles, n'a pas). Les salons ne sont pas des lignes : « Annonces » (les hôtes écrivent, tous lisent), « Tous les invités », et la table de l'invité, qui découle du plan de table — changer quelqu'un de table change ses salons. Personne ne lit ni n'écrit dans le salon d'une autre table (testé). Aucun message privé. Invité : `/i/:jeton/salons` (onglet Discussion) ; hôtes : onglet « Salons » de `/f/:id/fil`, avec retrait d'un message. La conversation se rafraîchit toutes les 15 secondes (pas de temps réel). Mutations : 5/5 tombent (S5 n'a d'abord « pas survécu » que parce que le fichier de test visé n'existait pas : test réel ajouté). Vu dans Chrome sans erreur.
  - **Pas encore** : les salons créés par les invités, le covoiturage, la recherche, les réactions, les compteurs de non-lus.
- **2026-11-11 — Phase 7·c (bienvenue, Qui vient, Moi).** Migration 0048 (réversible, vérifiée) : `profils_fil.dans_liste`, `lien_hotes`, `ville`, `accueilli`. À la première visite du fil, l'invité dit comment il y paraît ; **apparaître dans « Qui vient » est non par défaut** (la maquette : « seuls les invités qui l'ont accepté »). « Qui vient » ne donne ni contact ni table ; « Moi » réunit profil, réglages, carte, réponse et « Quitter le fil », qui efface ses publications, leurs photos (fichiers compris), ses commentaires, ses « j'aime » et ses messages de salon — pas ce que les autres ont publié. Les cinq onglets de l'invité sont en place.
  - **Conflit de règles relevé et tranché** : le salon de table et « À votre table » auraient dit la table AVANT le jour J, alors que la carte la scelle jusque-là (« La Place », pass_vivant.py). Ils n'apparaissent désormais qu'à partir du jour J (testé ; mutations 2/2). Les hôtes voient toujours toutes les tables.
  - Mutations : 6/6 + 2/2 tombent (Q4 a d'abord survécu : la photo était inaccessible mais sa ligne restait ; test renforcé). Vu dans Chrome sans erreur.
  - **Pas encore** : notifications, identification sur les photos (le choix est enregistré, la fonction d'identifier n'existe pas encore), covoiturage, sondages.
- **2026-11-11 — Phase 7·d, phase 7 close (le mur de la salle).** `/f/:id/mur`, plein écran, derrière la session des hôtes : les dernières photos PUBLIÉES (jamais en attente ni retirées, testé) et le dernier mot ; il se rafraîchit seul toutes les 20 secondes. Écart assumé : la maquette montrait un QR « Partagez vos photos » commun à la salle ; il ouvrirait un envoi public, que le fil interdit — le mur dit où partager (son invitation, onglet Le fil). Vu dans Chrome sans erreur.
  - **Bilan de la phase 7** : le fil (publier, valider, aimer, commenter, signaler anonymement, annonce épinglée), les salons (annonces, tous, sa table au jour J), Qui vient (sur accord), Moi (réglages, quitter et effacer), la modération des hôtes et le mur. Rien n'est public ; aucun message privé ; les photos du fil ne passent jamais par la galerie publique.
  - **Reste, non fait** : notifications ; identification sur les photos (le choix de chacun est enregistré) ; sondages ; covoiturage ; salons créés par les invités ; mots filtrés ; modérateurs et équipe de la fête ; fermeture datée du fil ; « un espace qui dure » ; partage hors du fil. **Attendent un fournisseur (question 9)** : le direct vidéo et la traduction automatique.
- **2026-11-11 — Phase 8 terminée (Souvenirs).** Migration 0049 (`medias.invite_id`, réversible). `souvenirs.py` réunit les photos de la galerie, les photos PUBLIÉES du fil et les mots laissés (bénédictions non masquées). **Jamais publics** : l'invité y entre par son lien (`/i/:jeton/souvenirs`), les hôtes par leur session (`/f/:id/souvenirs`) ; une photo ne se sert qu'à eux. Une photo déposée par un invité attend l'accord des hôtes quand la fête valide le fil ; galerie coupée = rien pour les invités. Les hôtes acceptent ou retirent, et « Tout télécharger » donne les photos publiées en un fichier. `/f/:id` n'a plus aucune passerelle vers le lot 6. Mutations : 6/6 tombent (V4 a d'abord survécu ; test ajouté : une photo du fil en attente ne passe pas par les souvenirs). Vu dans Chrome sans erreur.
  - **À trancher par Christian** : l'ancienne galerie PUBLIQUE (`/galerie/:id`, `/api/galerie/:id…` : liste, photos, envoi et « j'aime » sans lien personnel) existe toujours. REFONTE.md veut des photos jamais publiques ; la fermer casse les liens déjà partagés avec les invités des fêtes passées. Je propose de la fermer au retrait des anciennes vues (les nouvelles pages ne s'en servent plus) — c'est un geste visible pour de vrais invités, il demande ton accord.
  - **Pas encore** : le rappel « un an après », l'album imprimé (prix et imprimeur à choisir), le filtre « le photographe » (les dépôts des professionnels ne sont pas distingués dans les médias), les vidéos.
- **2026-11-11 — Décisions de Christian (16 à 20).**
  - **16 — Vérification des artisans.** L'artisan remplit un formulaire de consentement et de responsabilité avec ses renseignements, et fournit une preuve : sa page officielle ou une pièce gouvernementale valide (permis de conduire, pièce d'identité, passeport). Christian valide ; la validation débloque la suite (fiche publique, demandes). Les pièces sont conservées de façon sécurisée (chiffrées au repos, jamais servies publiquement, vues par l'administration seulement) et l'artisan peut en demander la suppression en tout temps. Un logiciel officiel de vérification pourra être branché plus tard : sa validation débloquera la suite de la même façon.
  - **17 — L'ancienne galerie publique** (`/galerie/:id`, `/api/galerie/…`) est fermée et retirée entièrement (lot de retrait des anciennes vues).
  - **18 — Contentsquare débranché** : retiré de `index.html`, des anciens gabarits et de la CSP (Caddyfile) ; documents de sécurité et de conformité mis à jour. FAIT.
  - **19 — L'abonnement Agence** sera reconstruit plus tard, sur le modèle des autres écrans (maquette à faire par Claude Design). Rien d'ici là.
  - **20 — La parure de groupe et la confirmation du pagne** ne sont pas gardées : leurs écrans et leurs routes partent au retrait des anciennes vues. Les colonnes en base restent (aucune donnée effacée sans demande explicite).
  - **21 — La grille (2026-11-12).** Trois formules payantes, aucune mise en avant : Essentiel 49 $ CA / 20 000 FCFA (150 invités), Signature 89 $ CA / 35 000 FCFA (350 invités), Prestige 149 $ CA / 55 000 FCFA (illimité). La formule gratuite est retirée : créer reste gratuit, la première invitation part après le paiement. Raisons : Signature couvre le grand mariage (200 à 400 invités) qui sautait d'Essentiel à Prestige ; au Canada, le papier coûte souvent 3 à 5 $ par invité, 39 $ laissait de la valeur sur la table ; en FCFA, Essentiel ne bouge pas (marché plus sensible au prix). Les fêtes créées avant gardent leurs 25 invités. Monter de formule ne fait payer que la différence.
- **2026-11-12 — Phase 9·a, côté serveur (artisans et vérification, décision 16).** Migration 0050 (`artisans`, `pieces_artisan`, réversible, vérifiée). `artisans.py` : fiche (brouillon), formulaire de consentement et de responsabilité avec renseignements et preuve (page officielle en https, ou pièce gouvernementale en JPG, PNG ou PDF, 8 Mo au plus) → à vérifier → l'administration vérifie, demande des précisions ou refuse (motif obligatoire, journalisé). Seule une fiche vérifiée paraît dans l'annuaire (`/api/artisans`), et la fiche publique ne dit rien de la vérification.
  - Preuves **chiffrées au repos** (Fernet, clé `PIECES_CHIFFREMENT_CLE`, voir RUNBOOK_OPS) ; lues par l'administration seulement, sans cache, chaque lecture journalisée ; l'artisan les supprime en tout temps (fichiers compris) ; supprimer le compte les emporte. La même porte (`decider`) servira à un logiciel officiel de vérification.
  - Mutations : 12/12 tombent.
- **2026-11-12 — Phase 9·a, écrans (artisans).** `/devenir-artisan` (la création passe par le lien de connexion, puis la fiche se crée avec ce qui avait été saisi), `/artisans` et `/artisans/:slug` (vérifiés seulement ; ni fiches d'exemple, ni avis, ni carte, ni disponibilités inventés), `/artisan/fiche` (les étapes, la fiche, le formulaire de consentement et de responsabilité avec sa preuve, l'état et le motif, « Supprimer mes pièces »). L'artisan reçoit désormais un courriel à chaque décision (la page le promettait ; testé). Chemin vu dans Chrome : création → envoi pour vérification → « en vérification ». Défaut corrigé : en développement, React montait l'écran deux fois et le second passage écrasait la fiche tout juste créée.
  - `[DÉLAI]` de vérification et `[CONDITIONS ET TARIF ARTISAN À DÉFINIR]` restent à remplir par Christian. **Pas encore** : demandes des hôtes et leurs messages, disponibilités, réalisations (photos), avis, « Mes artisans » côté organisateur (9·b) ; l'écran de vérification de l'administration (phase 10).
- **2026-11-12 — Phase 10·a (back-office : artisans à vérifier).** `/admin/artisans`, réservé au rôle admin (l'écran répond « introuvable » aux autres, comme le serveur) : les fiches par état, la fiche, le formulaire et la preuve (renseignements déchiffrés ; la pièce s'ouvre dans un nouvel onglet, jamais en cache ; la page officielle s'ouvre directement), puis la décision — approuver, demander des précisions ou refuser, motif obligatoire pour les deux derniers. Vu dans Chrome : approbation → la fiche paraît dans l'annuaire. Défaut corrigé : les dates des artisans étaient lues en heure locale (testé). `/admin/console` mène à la console existante ; signalements, support et journal disent « bientôt ».
  - **Non fait** : les « contrôles » automatiques de la maquette (registre d'entreprise, recherche d'images) attendent un logiciel de vérification (décision 16).
- **2026-11-12 — Phase 9·b (demandes aux artisans).** Migration 0051 (`demandes_artisan`, `messages_demande`, réversible, vérifiée). Un hôte connecté écrit à un artisan VÉRIFIÉ depuis sa fiche, pour une de SES fêtes (une seule demande ouverte par artisan et par fête). La demande arrive « déjà préparée » : date, lieu, ville, places attendues — jamais la liste des invités ni un contact. L'artisan répond « disponible » ou « pas disponible » ; la conversation reste dans la demande, ni l'un ni l'autre ne voit le courriel de l'autre ; chacun est prévenu par courriel. Aucune réservation ni paiement. Écrans : « Contacter » sur la fiche publique, « Demandes » dans l'espace de l'artisan, « Mes artisans » dans l'espace de la fête (`/f/:id/artisans`, plus de « bientôt »). Mutations : 7/7 tombent. Vu dans Chrome : demande envoyée → visible dans « Mes artisans » avec date, lieu et 34 places.
  - **Pas encore** : réalisations (photos), disponibilités, avis (après une fête réelle), réglages de l'artisan, dépôt des photos du photographe dans les souvenirs.
- **2026-11-12 — Retrait, premier lot (décisions 17 et 20, anciennes adresses).**
  - **Galerie publique retirée (décision 17)** : les onze routes `/api/galerie/…` (envoi, liste, photo, pouls, « j'aime », commentaires, signalements, suppression) et la page `/galerie/:id` sont supprimées. Ce qu'elles faisaient et qui reste vit dans les souvenirs, avec les mêmes garde-fous, reportés et testés : filtre de flou, refus par le service de modération (photo jamais servie, même à son auteur), rafales repliées, et retirer la meilleure d'une rafale promeut la suivante. Les tests des fonctions disparues (« j'aime », commentaires, pouls, signalements de galerie, ordre « héritage ») sont supprimés ; ceux des fonctions gardées (purge, coffre, livre photo, relance à un an) déposent désormais leurs photos par les souvenirs.
  - **Parure et pagne retirés (décision 20)** : routes `/cotes`, `/pagne`, `/rsvp/…/pagne`, module `cotes.py`, clés `parure`, `parure_groupe` et `pagne_confirme` de la page de l'invité, composants et tests. Les colonnes restent en base (aucune donnée effacée).
  - **Anciennes adresses** : `/evenements/:id[/section]` mène au nouvel espace (`/f/:id/…`) ; seule `/evenements/:id/carte` (impression des cartes) garde l'ancien écran, faute d'écran neuf. `/rsvp/:id/:code` mène à `/i/<jeton>`. Vu dans Chrome.
  - Serveur 1655 tests, navigateur 236, verts.
- **2026-11-12 — Phase 10·b (signalements confiés à l'équipe).** Migration 0052 (`publications.aide_demandee_le`, `aide_decidee_le`, `profils_fil.suspendu` ; réversible, vérifiée descente et remontée). Les hôtes règlent d'abord eux-mêmes ; sur une publication **signalée** (et seulement elle), « Demander l'aide de Convivio » la confie à l'équipe (`escalade.py`). `/admin/signalements` : à traiter / traités, la fête, le nombre et les motifs (**jamais qui a signalé**, testé), le texte, l'historique ; puis retirer pour tout le monde, laisser visible, ou retirer et **suspendre l'auteur du fil** (il lit encore ; publier et commenter répondent 403). Chaque geste est journalisé.
  - **Écart assumé, plus strict que la maquette** : elle montrait la photo « floutée par défaut ». Un flou CSS se retire en un geste et l'image nette serait déjà dans le navigateur ; ici la photo n'est **pas téléchargée** avant « Afficher la photo », et cet affichage est noté au journal (`signalement_photo_vue`), sans cache. Une photo d'une autre publication ne passe pas par ce chemin (testé).
  - Mutations : 11/11 tombent (E2 et E10 ont d'abord survécu : le refus de commenter était masqué par un 404 sur une publication déjà retirée, et rien ne testait la photo d'une autre publication ; tests renforcés). Vu dans Chrome : confiée par les hôtes → masquée puis affichée → retirée et auteur suspendu → passée dans « Traités » ; 1440, 768, 360 sans débordement.
  - **Pas encore** : prévenir les hôtes (courriel) de la décision de l'équipe ; lever une suspension depuis l'écran (aujourd'hui en base seulement) ; les signalements de cagnotte et de fiche d'artisan de la maquette (ces signalements n'existent pas encore côté invité).
- **2026-11-12 — Phase 10·c (support).** `/admin/support` (`support.py`) : retrouver un compte par courriel, nom, nom ou identifiant de fête, ou **code d'invitation** (seul, ou le lien `<fête>-<code>` qu'un invité recopie) ; la fiche montre le compte, ses fêtes (invités, présences confirmées), sa fiche d'artisan s'il en a une, ses paiements avec la référence chez le fournisseur, et le journal du compte. Deux gestes, journalisés sur le compte concerné avec l'admin comme acteur : **renvoyer un lien de connexion** (le même courriel que `/api/auth/lien`, désormais `liens_connexion.envoyer` ; jamais à un compte suspendu ou banni ; si le courriel ne part pas, l'écran le dit au lieu de prétendre l'avoir envoyé) et **déconnecter tous les appareils** (`jeton_version` + 1, après confirmation).
  - **Défaut trouvé et corrigé** : les gestes de l'équipe en 10·a et 10·b (pièce lue, décision sur un artisan, photo signalée vue, décision sur un signalement) notaient l'ADMIN comme compte concerné, contrairement à la console (compte concerné + `acteur`). Le journal d'un compte, au support, ne les montrait donc pas. Testé des deux côtés (artisan et hôtes). Les lignes déjà écrites ainsi n'existent que dans la base de démonstration locale : rien de 10·a ni de 10·b n'a été déployé.
  - Mutations : 12/12 + 2/2 (recherche par code) + 2/2 (journal de l'artisan) tombent. Vu dans Chrome : recherche, fiche, lien renvoyé, déconnexion confirmée, journal du compte ; 1440, 768, 360 sans débordement. Corrigé à l'œil : « Awa Awa Koné » (le nom portait déjà le prénom) ; l'appareil de l'ADMIN affiché sur les lignes de l'équipe.
  - **Non fait, rien n'existe derrière** : **rembourser** (aucun remboursement dans le code ; argent réel, registre A — il se fait chez le fournisseur avec la référence affichée, jusqu'à ta décision) ; « voir comme l'organisatrice » (une usurpation de session demande sa propre conception de sécurité) ; « prolonger le stockage » (aucune offre de stockage n'existe). Recherche par numéro de facture : il n'y a pas de factures.
- **2026-11-12 — Phase 10·d (journal des actions) ; phase 10 close.** `/admin/journal` lit le journal de la console, en trois vues : tout, **l'équipe** (lignes avec un acteur, et l'adresse de l'acteur), **sensibles** — qui comptent désormais aussi la lecture d'une pièce d'artisan, l'affichage d'une photo signalée et la suspension d'un invité du fil. Recherche par courriel ou adresse IP, pages de 50 (« Plus anciens »). Pas de maquette dédiée : l'écran suit la famille Admin-*. Corrigé avant d'écrire : le sous-titre promettait « rien ne s'y efface », faux (purge après `JOURNAL_JOURS` jours, et les lignes d'un compte supprimé partent avec lui). Mutations : 3/3 tombent. Vu dans Chrome sans erreur.
  - **Bilan de la phase 10** : artisans à vérifier, signalements, support, journal. « Comptes et paiements » mène à la console existante (`/console`), qui garde comptes, cagnottes et versements.
  - Serveur 1668 tests, navigateur 236, verts.
- **2026-11-12 — Retrait, second lot (les derniers anciens écrans).** L'ancien espace de la fête, les anciennes pages et leurs composants sont supprimés (67 fichiers, tous suivis par git) ; plus aucune page ne porte l'ancien habit, sauf le studio (ADR-005).
  - **Défaut grave trouvé avant de supprimer** : depuis le retrait 1, `/evenements/:id/<section>` menait au nouvel espace, et plusieurs fonctions du serveur n'avaient plus AUCUN écran : masquer un mot laissé, le coffre (conservation longue), le livre souvenir, le lien du photographe, « À ton tour », et **l'arbitrage des photos écartées** (un faux positif du filtre — une tenue traditionnelle, une photo de plage — devenait définitif). Rien de cela n'avait été déployé. Toutes ont désormais leur place sous le mur de Souvenirs des hôtes (`orga/fete/ApresFete.jsx`, et « Photos écartées » dans `Souvenirs.jsx`), avec les mêmes garde-fous qu'avant (masquer sans effacer ; attestation du droit à l'image et adresse complète avant tout paiement du livre, pas de bouton sans imprimeur branché ; photographe seulement si `LIVRAISON_PRO_ACTIF` ; deux cadeaux au plus, jamais l'adresse de qui accepte ; un nombre de signalements, jamais qui).
  - **Second défaut** : « Accepter ce cadeau » (À ton tour) passait par `/inscription?don=…`, que la page Connexion de la refonte ignorait, et la création de compte par lien ne rattachait pas le cadeau. Corrigé des deux côtés ; testé (mutation : tombe).
  - **Le garde-fou qui les aurait vus** : `tests/organisateur.test.mjs` ne vérifie plus que l'ancien espace range ses panneaux ; il vérifie que **chaque fonction de l'ancienne page a sa maison dans le nouvel espace**, par l'appel serveur qu'elle fait (15 panneaux, 4 mutations : toutes tombent).
  - **Les cartes à imprimer** (l'ancien onglet « Cartes », seul à préparer la carte de chaque invité) : « Les cartes à imprimer » dans Télécharger — préparer (par lots de 12, la progression affichée), puis télécharger en un fichier (`/api/evenements/:id/cartes.zip`, nouvelle route : recto et verso par invité ; une carte non préparée manque au fichier et l'en-tête `X-Cartes-Manquantes` le dit ; fichier temporaire au-delà de 32 Mo). Mutations 4/4.
  - **Anciennes adresses** : `/evenements/:id/carte` → Télécharger ; `/evenements/:id/scanner` → `/f/:id/scan`. `/e/:id` ne montre plus la fête à quiconque a l'adresse : le nom, la date, et « votre code d'invitation » qui ouvre `/i/<fête>-<code>`. `/scan/:id` (accès par code PIN) garde son rôle — des équipes l'ont reçu — dans l'habit du jour J, avec le scan de la refonte. Les hôtes ne voient plus le PIN : les clés du trousseau le remplacent (phase 6).
  - **Refaites dans l'habit de la refonte** : mot de passe oublié, nouveau mot de passe (cadre de la connexion), retour de paiement (n'annonce jamais un succès non confirmé), livraison du photographe, « À ton tour ». Le lien que les hôtes envoient après la livraison mène maintenant à `/i/<jeton>/souvenirs`.
  - Retirés aussi : la route `galerie-qr` (un QR vers la galerie supprimée) et les fonctions client de l'ancienne galerie. Deux tests serveur lisaient l'ancienne `pages/Confidentialite.jsx` : ils lisent `public/legal/PolitiqueEnVigueur.jsx`, où la politique en vigueur avait été portée mot pour mot.
  - Vu dans Chrome sans erreur, 1440, 768, 360 sans débordement : porte `/e/:id` (code → espace de l'invité), PIN, mots de passe, paiement annulé, À ton tour, livraison invalide, redirection de `/carte`, préparation des cartes, Souvenirs des hôtes.
  - **Non vérifié** : le téléchargement réel de `cartes.zip` dans le navigateur (testé côté serveur) ; une livraison de photographe réelle (`LIVRAISON_PRO_ACTIF` éteint) ; le paiement réel d'un livre (aucun imprimeur branché). **Restent non appelées, vers des routes vivantes** : une vingtaine de fonctions de `api/client.js` (anciennes pages publiques, compte) — à nettoyer sans urgence.
- **2026-11-12 — Les rappels automatiques promis existent enfin.** Défaut trouvé : l'étape « L'envoi » de la création proposait trois rappels automatiques par courriel (cochés par défaut) et le récapitulatif du paiement annonçait « Relances et carte d'entrée programmées » — rien ne les envoyait. `rappels_auto.py` (cron quotidien, RUNBOOK_OPS) : relance 15 jours avant la date limite (à défaut 3 semaines avant la fête) à ceux dont l'invitation est partie et qui n'ont pas répondu ; la veille, la carte d'entrée (`/i/<jeton>/entree`) à ceux qui viennent ; le lendemain (jusqu'à J+3), le merci et les photos (`/i/<jeton>/souvenirs`) à ceux qui sont entrés (sans pointage : à ceux qui avaient dit oui). Courriel seulement ; une fois par invité et par rappel (`rappels_envoyes`, migration 0053 réversible, vérifiée ; effacée avec la purge RGPD) ; un échec est retenté dans la fenêtre ; jamais à contretemps. Mutations : 11/11 tombent (la fenêtre du lendemain a d'abord survécu : test renforcé sur une fête neuve). **Non vérifié** : un envoi réel en production ; les fuseaux des fêtes ne sont pas pris en compte (date du serveur).
- **2026-11-12 — La grille (décision 21).**
  - **Serveur.** `config.QUOTAS` reçoit Signature (350) ; « gratuit » vaut 0 et n'est plus servi par `/api/tarifs` (`config.FORMULES`).
    - Défaut corrigé : la route de paiement débitait le plein prix à chaque changement de formule. Désormais `_devis` (partagé par `GET /devis` et `POST /payer`) ne fait payer que la différence, dans la devise du premier paiement, et refuse (409) une formule déjà couverte, y compris pour une fête payée 39 $ avant la hausse.
  - **Écrans.** Le paiement affiche le devis du serveur (« Déjà réglé », « À payer maintenant »). Les lignes `[MONTANT]` et `[TOTAL]` sont retirées : aucune taxe n'est ajoutée au débit aujourd'hui. Signature vient de la grille et non plus de `valeurs.json`.
  - **Conditions de vente §3** mises à jour (mise à jour du 12 novembre 2026) ; un test vérifie qu'elles suivent `config.py`.
  - **Sonde.** `fumee.sh` exigeait un plan « gratuit » : elle aurait signalé une panne au premier déploiement ; corrigée.
  - **Vu dans Chrome** à trois largeurs, sans débordement ni erreur : création, envoi (49 / 89 / 149 $ CA), paiement, montée Essentiel → Signature (89 − 49 = 40 $), Tarifs.
  - **Mutations** : 7/7 tombent. L'une a d'abord survécu (le refus par le quota) ; elle tombe depuis le test de la fête payée avant la hausse.
  - **Non vérifié** :
    - un vrai paiement de différence chez Stripe ou CinetPay ;
    - le `.env` de production (une variable `PRIX_*` l'emporterait sur la grille, voir RUNBOOK_OPS §5) ;
    - le régime de taxes (TPS/TVQ), à confirmer avec le comptable avant d'ajouter une ligne Taxes.
  - **Reste à aligner** : la page Tarifs promet des différences entre formules (scan, plan de table, mur, langues) que le serveur n'applique pas encore. Aujourd'hui Essentiel a tout.
- **2026-11-12 — Les pages publiques ne montrent plus leurs trous (avant le premier déploiement).**
  - **Tarifs** : le tableau ne garde que ce qui existe et se vend. Retirés jusqu'à ce que la fonction et son prix existent : direct vidéo, espace photos, mur de salle, album imprimé, cartes postées. Prestige ne promet plus « Impression des cartes livrée » (`CARTON_ACTIF` éteint), mais « Toutes les langues sur la carte ». Le fil ne promet plus de sondages (pas construits).
  - **Aide** : sans numéro WhatsApp, pas de bouton ; sans délai de vérification décidé, la réponse sur les artisans n'en promet aucun.
  - **Gala** : la phrase « sur devis à partir de [NOMBRE] » se tait tant que le seuil n'est pas décidé.
  - **Accueil** : les fiches d'artisans d'exemple n'annoncent plus « dès [PRIX] ».
  - **Confidentialité** : la page montre la politique EN VIGUEUR. Le brouillon de la maquette (pastille « brouillon », « [RÈGLE À VALIDER PAR LE JURISTE] ») ne s'ouvre qu'avec `?brouillon=1`, pour la relecture du juriste.
  - **Garde-fou** : `tests/vitrine-sans-trous.test.mjs` interdit, dans `src/public` (hors `Legal.jsx`), tout emplacement entre crochets écrit en dur et tout `ouEmplacement()`. Mutations : 2/2 tombent.
  - **Vu dans Chrome** : aucun emplacement sur 12 pages publiques (accueil, tarifs, comment ça marche, aide, artisans, confidentialité, conditions, les quatre univers, le fil), aucune erreur.
  - **Restent, assumés** : les fiches d'artisans d'exemple de l'accueil, annoncées comme telles (« Fiches d'exemple »), avec leur badge « Artisan vérifié » de la maquette ; et « Un accompagnement personnel » de Prestige, promesse que Christian tient lui-même (rien dans le produit ne la déclenche).
- **2026-11-12 — Ce que chaque formule permet, appliqué par le serveur (décision 21, suite).**
  - **Défaut trouvé.** La page Tarifs distinguait les formules (scan, plan de table, mur de souvenirs, langues, plusieurs jours), mais le serveur n'en appliquait aucune : une fête Essentiel avait tout. Personne n'avait donc de raison de monter de formule.
  - **`backend/droits.py`, source unique** :
    - scan, plan de table et souvenirs dès Signature ;
    - plusieurs jours en Prestige ;
    - langues de la carte : 1, 2 ou toutes.
  - **Les règles** :
    - **Avant le paiement, tout s'essaie** : rien ne peut partir tant que la fête n'a pas payé, l'essai ne coûte donc rien.
    - **Après, la formule payée ou offerte décide.** Un compte abonné a tout.
    - **Les fêtes d'avant gardent tout.** La migration 0054 (`evenements.droits_complets`, réversible, vérifiée en montée, descente et remontée) met ce drapeau à vrai pour toutes les fêtes existantes : leurs conditions disaient « toutes fonctionnalités incluses ».
    - **Aucune donnée n'est retirée.** Ce qui est hors formule passe en lecture seule : le plan se lit et s'imprime, il ne se modifie plus.
  - **La porte.** Une fête dont la formule ne comprend pas le scan n'en a pas :
    - le PIN, le trousseau (créer ou réclamer une clé), le scan de l'hôte et la vérification de QR répondent 402 ;
    - un jeton de porte obtenu pendant l'essai cesse de valoir (`_ev_via_scanner`).
  - **Le paiement** refuse une formule trop petite pour la carte (409 `formule_trop_petite`), par exemple trois langues avec Essentiel. La création conseille la bonne formule (`formuleConseillee(nb, quotas, requis)`).
  - **Les rappels** ne promettent que ce que la formule comprend :
    - sans scan, la veille ne parle pas de « montrer la carte à l'accueil » ;
    - sans souvenirs, le lendemain ne demande pas de déposer des photos.
  - **Écrans.** `orga/fete/Verrou.jsx` affiche « Compris dès Signature » avec « Passer à Signature », qui mène au paiement de la différence. Il apparaît sur l'accueil du jour J, `/f/:id/scan`, le plan de table (lecture seule) et les souvenirs. Les réglages des langues bornent la sélection. L'invité ne voit pas l'entrée « Souvenirs » d'une fête qui ne l'a pas.
  - **Garde-fou** : `test_droits.py` (15 tests). L'un d'eux relit le tableau de `Tarifs.jsx` et le compare à `droits.REQUIS`. Mutations : 11/11 tombent.
  - **Vu dans Chrome** sur une fête Essentiel neuve : les quatre verrous, la limite de langues, le passage à Signature (40 $ CA), l'invitation sans Souvenirs ; une fête d'avant la grille n'a aucun verrou. Sans erreur ni débordement.
  - **Non vérifié** : la migration 0054 sur PostgreSQL (vérifiée sur SQLite).
- **2026-11-12 — La page d'attente laissait l'ancien chemin des invités, pas le nouveau.** Défaut trouvé avant le premier déploiement : le rideau (`Caddyfile`, `@maintenance`) laissait passer `/e/*` et `/rsvp/*`, mais pas `/i/*`, l'espace de l'invité de la refonte, vers lequel mènent les anciens liens `/rsvp/*` et les rappels. Avec le rideau allumé, un mariage en cours n'aurait plus pu répondre ni montrer sa carte d'entrée. `/i/*` est ajouté ; `fumee.sh` vérifie `/i/…` et `/i/…/entree`. Caddyfile validé par `caddy validate` (image caddy:2-alpine). **Non vérifié** : le passage réel derrière le rideau, en production (c'est la section « Page d'attente » de `fumee.sh`).
- **2026-11-12 — Revue externe de la connexion : corrigé, et ce qu'elle a fait trouver.**
  - **Un champ qui n'est pas une chaîne fait un 400, plus un 500.** Un `email` envoyé en tableau ou en objet, ou un corps JSON qui est une liste, faisait tomber la route. Corrigé sur les 6 routes `/api/auth/*` (`_corps_json`, `_texte`, `ChampInvalide`).
  - **Toute erreur HTTP de `/api/*` répond en JSON** (429 avec `Retry-After`, 404, 405…). Avant, c'était la page HTML de Werkzeug, qui affichait la pile technique et cassait l'écran.
  - **Une limite par adresse s'ajoute à celle par IP** (`_cle_courriel`) :
    - 5 liens de connexion ou « mot de passe oublié » par heure et par adresse (`RATE_LIMIT_PAR_COURRIEL`) ;
    - 10 échecs de mot de passe par 15 minutes et par compte (`RATE_LIMIT_ECHECS_COMPTE`, seuls les 401 comptent).

    Au-delà, même le bon mot de passe est refusé un moment, mais le lien par courriel reste ouvert au vrai titulaire. La limite vaut aussi pour les adresses sans compte : elle ne révèle rien.
  - **Trouvé en vérifiant le point « XSS du prénom » : injection de HTML dans les courriels.** `mailer.gabarit_html` n'échappe rien. Or le lien de connexion insérait le prénom brut, et ce prénom est choisi par QUI DEMANDE le lien : n'importe qui pouvait faire envoyer, à l'adresse d'un tiers, un vrai courriel Convivio contenant un faux lien. Même défaut dans la notification de cagnotte (nom et message d'un donateur anonyme), la notification de réponse et de bénédiction (noms), et les courriels livre, purge et J+365 (titre). Tout est échappé.
  - **Loi 25** : à l'inscription, la politique de confidentialité est désormais un lien, et plus seulement nommée.
  - **Pas changé, après vérification** :
    - L'adresse vidée par « Utiliser une autre adresse » est voulue : c'est ce que dit le bouton.
    - L'adresse partagée entre les onglets « Se connecter » et « Créer » est voulue ; les erreurs s'effacent déjà au changement d'onglet.
    - Les en-têtes sont posés par Caddy : CSP (`script-src 'self'`, `frame-ancestors 'self'`), HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy`.
    - La session n'est pas un cookie mais un jeton porteur : les attributs de cookie ne s'appliquent pas, et c'est la CSP qui protège le jeton.
    - L'interface n'a aucun `dangerouslySetInnerHTML` : React échappe le prénom affiché.
  - **Garde-fou** : `test_auth_robuste.py` (23 tests ; le limiteur y est vraiment allumé, avec des requêtes venant de plusieurs IP). Mutations : 8/8 tombent.
  - **Au passage** : `test_mes_fetes…` tombait chaque soir après 19 h, parce que le test comptait en heure locale et le serveur en UTC. Il utilise maintenant la même horloge que le serveur.
  - **Non vérifié** : les limites sur le Redis de production (vérifiées avec le stockage mémoire) et derrière Caddy. La vraie IP doit arriver via `PROXY_RELAIS`, sinon tout le monde partage la limite par IP.
- **2026-11-12 — Mise en production de la refonte (déployée par Christian), rideau levé.**
  - **Vérifié de l'extérieur après le dernier déploiement** :
    - santé de l'API ;
    - la grille 49 / 89 / 149 $ CA et 20 000 / 35 000 / 55 000 FCFA ;
    - les en-têtes (CSP sans Contentsquare, HSTS, nosniff, X-Frame) ;
    - l'API répond en JSON (404, 405) ;
    - un courriel envoyé en tableau fait un 400, plus un 500 ;
    - 12 pages publiques vues dans Chrome sur conviviotech.com : aucun emplacement entre crochets, aucune erreur JavaScript ;
    - avant la levée du rideau, `/i/*` passait le rideau (les mariages en cours ont été servis).
  - **Vérifié par Christian sur le serveur** : migration 0054, `fumee.sh`, les rappels à blanc et leur cron, le tour par les coulisses.
  - **Reste** : l'annonce de l'ouverture aux inscrits de la liste d'attente (outil à écrire, texte à valider) ; le premier vrai envoi des rappels (cron de 10 h) à surveiller dans `/var/log/convivio-rappels.log`.
- **2026-11-13 — Rideau remis : des points restent à finir avant l'ouverture.** Christian rallume la page d'attente (`touch maintenance/ACTIVE`). À finir :
  1. la création de compte (courriel du lien jamais reçu) ;
  2. la connexion Google (Apple retiré pour l'ouverture) ;
  3. l'annonce aux inscrits de la liste d'attente ;
  4. le premier envoi réel des rappels ;
  5. la migration 0054 sur PostgreSQL et les limites de connexion sur le Redis de prod (non vérifiées).
- **2026-11-13 — Création de compte : courriel jamais reçu, cause invisible.**
  - **Symptôme** : à la création d'un compte, l'écran dit « lien envoyé », mais rien n'arrive.
  - **Ce qui nous rendait aveugles** : `liens_connexion.envoyer` avalait l'exception du fournisseur. Le journal ne disait que « Echec envoi du lien de connexion ». L'écran annonce « envoyé » quoi qu'il arrive, et c'est voulu : pas d'énumération des comptes.
  - **Corrigé** : la cause (type et message du fournisseur, par exemple le refus de Brevo) est journalisée en ERROR. Le jeton y est masqué, car il est utilisable tel quel.
  - **Garde-fou** : `test_un_envoi_refuse_est_journalise_avec_sa_cause_sans_le_jeton`. Mutations : 2/2 tombent (journal rétrogradé en debug ; jeton non masqué).
  - **Configuration de prod vue (valeurs masquées)** : `BREVO_API_KEY` présent, donc Brevo prime sur le SMTP ; `MAIL_FROM=contact@conviviotech.com`.
  - **Non encore établi** : la cause réelle. Test d'envoi direct depuis le conteneur demandé à Christian.
  - **Vérifié en production le 2026-11-13 (par Christian, depuis le VPS)** :
    - un envoi direct par `mailer` (Brevo) est accepté et reçu ;
    - une création par `POST https://conviviotech.com/api/auth/lien` avec `creer` (en passant par Caddy) répond 200 ; le courriel du lien est reçu ; aucune erreur au journal.
    - **Le chemin serveur fonctionne de bout en bout.** La cause de l'essai raté n'est pas établie : courriel filtré, mauvaise adresse ou essai rideau baissé, rien ne le montre. Si cela se reproduit, le journal donne maintenant la cause de tout refus du fournisseur.
  - **Défaut trouvé au passage** : rideau baissé, Caddy ferme `/api/auth/inscription` (l'ancienne inscription), mais pas `/api/auth/lien` avec `creer`. La création par lien restait ouverte sur un site fermé. Corrigé le même jour (entrée suivante).
- **2026-11-13 — Rideau baissé : la création de compte par lien est fermée.**
  - **Comment** : Caddy ne lit pas le corps JSON, donc pas `creer`.
    - Rideau baissé et sans cookie des coulisses, Caddy pose `X-Convivio-Rideau: 1` sur `/api/*` (`@rideau_api`). Il efface toujours d'abord l'en-tête d'un client.
    - Les deux directives sont dans un `route`, qui garde l'ordre écrit. Hors `route`, Caddy les trierait et l'effacement sans filtre passerait après la pose.
    - Le backend (`demander_lien`) répond 503 `inscriptions_fermees` à toute demande avec `creer`, que le compte existe ou non, pour ne rien énumérer.
    - La simple connexion d'un compte existant reste ouverte.
  - **Écran** : la page de connexion dit « Les inscriptions rouvrent très bientôt » au lieu d'accuser le réseau.
  - **Garde-fou** : `test_rideau_baisse_aucune_creation_mais_la_connexion_reste`. Mutations : 2/2 tombent (refus supprimé ; refus étendu à toute connexion).
  - **Fumée** : `fumee.sh` vérifie le 503 rideau baissé, avec un en-tête forgé `X-Convivio-Rideau: 0` qui ne doit rien rouvrir.
  - **Non vérifié** : le Caddyfile n'a pas été validé ici (Docker éteint sur le poste). `deployer.sh` le valide avant tout rechargement. Le comportement réel de Caddy (effacement puis pose) n'est prouvé que par `fumee.sh` en production.
- **2026-11-13 — Se connecter avec Google ; Apple retiré pour l'ouverture.**
  - **Décision de Christian** : Google d'abord. Le bouton Apple, affiché désactivé (« bientôt ») depuis la décision 9, est retiré : pas de compte Apple Developer pour l'ouverture.
  - **Le parcours** (`backend/connexion_google.py`, routes dans `app.py`) :
    - le flux OAuth « code » côté serveur, avec PKCE (S256), `state` et `nonce` ;
    - le cookie de parcours est signé (itsdangerous, 10 minutes, `HttpOnly`, `SameSite=Lax`, limité à `/api/auth/google`) ;
    - le code est échangé directement auprès de Google, avec le secret du client. La signature du jeton d'identité n'est pas vérifiée, et c'est voulu : il vient du point d'échange, en TLS (OIDC Core §3.1.3.7). L'émetteur, le destinataire, l'expiration, le nonce et `email_verified` sont vérifiés.
  - **La session** : le serveur fabrique un lien de connexion ordinaire et redirige vers `/connexion/lien?jeton=…`. Usage unique, 15 minutes, consommé par POST, comme le courriel : aucune nouvelle façon d'ouvrir une session.
  - **Aucun script Google dans la page** : CSP inchangée.
  - **Le compte** est retrouvé par l'adresse vérifiée par Google ; sinon il est créé, sauf rideau baissé (même règle que le lien). Un compte suspendu est refusé, la suite est filtrée (pas de redirection ouverte), un cadeau « À ton tour » se rattache.
  - **Le bouton** n'apparaît que si `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` sont remplis (`/api/auth/fournisseurs`). Un retour en échec s'affiche (`?erreur=google`, `google_courriel`, `inscriptions_fermees`, `compte_non_actif`). Une annulation chez Google ne dit rien.
  - **Garde-fous** :
    - `test_connexion_google.py` (14 tests ; faux point d'échange de Google, tout le reste réel). Mutations : 12/12 tombent (state, nonce, aud, iss, exp, email_verified, PKCE, signature du cookie, rideau, compte suspendu, redirection ouverte, bouton sans configuration).
    - `frontend/tests/connexion-google.test.mjs` (3 tests jsdom). Mutations : 4/4.
  - **`fumee.sh`** dit si Google est configuré et si `/api/auth/google/debut` redirige bien vers Google.
  - **Politique de confidentialité** (en vigueur, mise à jour au 13 novembre) : Google ajouté aux destinataires — ce qu'il apprend, ce qu'il nous transmet. **À relire par le juriste.**
  - **Défaut du banc trouvé en écrivant le test** : empaqueté par esbuild, `await act(async …)` de React se rabat sur un `MessageChannel` jamais fermé, et le fichier de test ne finissait jamais. Contourné dans ce fichier (canal sur `setImmediate`). Autre piège : le cache des lectures du client d'API passe d'un test à l'autre (`viderCacheApi`).
  - **Non vérifié** : le parcours réel avec Google (client OAuth à créer par Christian). En développement avec Vite (`npm run dev`), le retour aboutit sur le port du backend et non sur Vite : essayer avec docker compose.
- **2026-11-17 — Connexion Google vérifiée en production (par Christian).**
  - **Premier essai raté, cause établie** : seul `app.py` (commit « ajout ») était en ligne. Il manquait `connexion_google.py`, donc les routes tombaient en 500. Il manquait aussi `docker-compose.prod.yml`, donc `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` restaient dans le `.env` sans atteindre le conteneur.
  - **Après le push et `deployer.sh`** : la connexion avec Google fonctionne.
  - **Leçon** : un commit partiel peut mettre en ligne des routes qui importent un module absent ; on pousse un lot entier.
  - **Non vérifié** : la création d'un compte neuf par Google rideau baissé (attendu : `inscriptions_fermees`), et le rattachement d'un cadeau « À ton tour ». Couverts par les tests, pas essayés en production.
  - **Reste** de la liste du 2026-11-13 : l'annonce aux inscrits de la liste d'attente ; le premier envoi réel des rappels ; la migration 0054 et les limites de connexion sur le Redis de prod.
