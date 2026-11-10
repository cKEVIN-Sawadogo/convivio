# ADR-006 — La refonte globale : Convivio, l'outil des grandes fêtes

**Statut : accepté (Christian, 2026-11-08) ; clos le 2026-11-10 après le lot 6·e, la suite est l'ADR-007.**
**Englobe : ADR-005 (le studio), qui devient le lot 6 de cette refonte.**

## 1. Contexte

Christian confie la refonte globale du site, avec pour but d'en faire un outil
**incontournable** et **rentable**. On peut tout repenser, et il veut garder un
**contrôle total** : savoir qui se connecte, approuver ou refuser.

Le site est **en production** et des mariages ont lieu pendant la refonte.

## 2. Décisions

### 2.1 Ce qui est refait et ce qui est gardé

On refait **ce qui se voit et les parcours** : l'identité, la vitrine, le tableau
de bord, la carte côté invité, les offres et la console de contrôle.

On **garde le cœur** : le scan et les QR signés, Stripe Connect (ADR-002), le
moteur de rendu partagé (ADR-004/005), la génération asynchrone (ADR-001) et la
conformité RGPD. Ces pièces sont vérifiées par les tests ; les réécrire
n'apporterait rien au client et ramènerait des défauts.

**TemplateMo** sert de source de mise en page et d'ambiance, traduite en thème
MUI et en composants React. On ne colle pas son HTML/jQuery : ce serait deux
systèmes visuels dans un même site. La licence de chaque gabarit retenu doit
être relue (mentions exigées), et le résultat consigné ici.

### 2.2 Le marché : Canada, États-Unis, Europe

- **Langues** : français et anglais d'abord, puis l'espagnol. Le portugais,
  l'arabe et le chinois restent, en second plan.
- **Paiement** : Stripe seul (cartes, Apple Pay, Google Pay, SEPA, Bancontact,
  iDEAL). Devises CAD, USD et EUR, déjà présentes dans `backend/config.py`.
  Interac en ligne n'est pas couvert simplement par Stripe : on s'en passe au
  départ.
- **Taxes** : Stripe Tax (TPS/TVQ/TVH, TVA de l'UE par guichet unique, taxe de
  vente américaine). Condition pour vendre légalement dans les trois zones.
- **Lois** : RGPD ; Loi 25 au Québec (responsable des renseignements
  personnels, évaluation avant un transfert hors Québec — l'hébergement est à
  Toronto, donc hors Québec au sens de la loi, d'après la politique de
  confidentialité ; évaluation à faire, **non vérifiée**) ; LCAP au Canada et
  CAN-SPAM aux États-Unis pour les relances et la liste d'attente (consentement
  prouvé, désabonnement) ; European Accessibility Act et AODA (l'accessibilité
  devient obligatoire).

### 2.3 La stratégie

**Le créneau : les grands mariages multiculturels de la diaspora** (200 à
1 000 invités, plusieurs jours, plusieurs langues), où le contrôle des entrées
et le carton d'honneur comptent. Le faire-part numérique simple est gratuit chez
les concurrents ; on ne se bat pas sur ce terrain.

**Cinq sources de revenus** : forfait par événement en trois niveaux,
impression locale avec marge (Gelato), commission sur les dons et cagnottes,
options (agents de scan, livre photo, design sur mesure), et l'**offre Pro**
récurrente pour les planners, salles et traiteurs.

**Le moment où le client paie** : la création de la carte est gratuite, le
paiement arrive **au moment de l'envoi**, avec un filigrane sur l'aperçu
jusque-là.

Les prix et objectifs chiffrés (conversion, panier moyen, coût d'acquisition)
seront fixés au lot 5, sur des données. **Non vérifié** : aucune hypothèse de
revenu n'est encore mesurée.

### 2.4 Le contrôle : une approbation selon le risque

On ne fait **pas** valider chaque inscription à la main : un couple qui attend
part chez un concurrent. On valide :

- **Automatique** : inscription, création de la carte, essai gratuit ;
- **Approbation de Christian** : premier retrait d'argent, envoi en masse par
  un compte récent, compte signalé ;
- **Toujours disponible** : journal des connexions et des actions sensibles,
  suspension ou bannissement en un clic, Stripe Radar contre la fraude.

Le journal a une durée de conservation limitée, mentionnée dans la politique de
confidentialité (`docs/CONFORMITE_RGPD.md`).

## 3. La page d'attente

**Décision de Christian** : une page d'attente sur tout le site, **sauf** les
liens qui servent les mariages en cours. Le public voit « bientôt disponible »,
les mariages se déroulent normalement.

**Où** : dans Caddy (`Caddyfile`, bloc `@maintenance`), parce que c'est la seule
pièce qui ne bouge pas pendant la refonte. La page est `maintenance/index.html`,
autonome (aucune ressource externe sauf les polices, aucun script), en français
et en anglais.

**Interrupteur** : le fichier `maintenance/ACTIVE` sur le serveur (non versionné).
Présent = page d'attente ; absent = site normal, sans rechargement.

**Restent ouverts** : `/api/*` (sauf `POST /api/auth/inscription`, qui répond
503), `/assets/*`, `/modeles/*`, l'invitation (`/e/*`), la réponse (`/rsvp/*`),
`/galerie/*`, `/a-ton-tour/*`, `/livraison/*`, le scan délégué (`/scan/*`), la clé
de porte (`/cle/*`), `/paiement/retour`, les pages légales et `/.well-known/*`.

**Les coulisses** : `https://<domaine>/coulisses/<MAINTENANCE_CLE>` pose un cookie
qui rouvre tout le site à ce navigateur (30 jours) ; `/coulisses/sortir`
l'efface. C'est pour Christian et pour les organisateurs dont le mariage
approche (tableau de bord, scanner connecté). Le cookie ne donne **aucun droit** :
chaque page reste protégée par la connexion du compte. Une clé de moins de 32
caractères, ou absente, n'ouvre rien.

**Code 503 + `Retry-After`** : les moteurs de recherche comprennent « fermé
temporairement » et ne désindexent pas le site.

Exploitation : `docs/RUNBOOK_OPS.md` §7.

## 3 bis. La console de contrôle (lot 2)

**Gabarit** : TemplateMo 607 « Glass Admin » (GlassDash), choisi par Christian
le 2026-11-08. Fiche : « 100 % gratuit », modification et usage commercial
permis ; la page de licence générale de TemplateMo répondait 404 ce jour-là
(on s'appuie sur la fiche du gabarit). Structure, verre dépoli et halos repris
et réécrits en React (`frontend/src/console/`) ; l'inclinaison 3D, les barres
multicolores et les chiffres en dégradé sont retirés (registre A : on lit, on
décide).

**Accès** : rôle `admin` sur le compte, accordé SEULEMENT par
`python -m console promouvoir` sur le serveur ; aucune route ne change un rôle.
Les routes `/api/console/*` répondent 404 à tout autre compte.

**Statuts** : actif, suspendu, banni. Motif obligatoire ; un admin ne peut ni
se suspendre ni suspendre un admin ; la suspension refuse la connexion,
coupe les sessions (jetons révoqués ET statut vérifié à chaque requête), mais
ne touche pas aux fêtes d'un compte SUSPENDU : ses invités gardent leurs liens.
**Compte BANNI** (décision de Christian, 2026-11-08) : ses fêtes sont annulées —
toute route d'une fête (invitation, réponse, galerie, scan, clé, cagnotte,
aperçu de partage) répond 410 « Désolé, cet événement n'est plus disponible »
(fr / en). Un seul contrôle central (`app.py`, avant chaque requête portant
`evenement_id`). Rien n'est effacé : réactiver le compte rend la fête intacte.

**Journal** : connexions, échecs (même sur une adresse inconnue), refus,
inscriptions, mots de passe, déconnexions globales, décisions de la console.
IP, navigateur et système résumés ; jamais le contenu. 90 jours, puis purge ;
effacé avec le compte. Annoncé dans la politique de confidentialité.

**Approbation selon le risque (§2.4), lot 2·b — revue sur le terrain.** Le plan
prévoyait d'approuver « le premier retrait d'argent » et « les envois en masse ».
Le code a montré que ni l'un ni l'autre n'existe : Convivio n'envoie rien en
nombre (les invitations partent du téléphone de l'organisateur), et Stripe
Connect n'est pas construit (ADR-002) — l'argent des cagnottes arrive sur le
compte de la plateforme et Christian le reverse À LA MAIN (Interac, virement).
Décision de Christian (2026-11-08) :
- la **première cagnotte d'un compte** n'est servie aux invités qu'après
  approbation dans la console (courriel à `ADMIN_EMAIL`) ; le compte devient
  alors de confiance, ses cagnottes suivantes s'ouvrent seules ; un refus est
  motivé et ferme ses cagnottes ;
- une vue **Cagnottes** : encaissé, net, versé, reste dû par fête ; signaux
  (compte de moins de 7 jours, compte non actif, un donateur à plus de la
  moitié) ; **noter un versement** (montant ≤ reste dû, moyen, référence
  obligatoire), **bloquer / débloquer** avec motif ; une erreur se corrige par
  une ligne négative motivée, jamais en effaçant ;
- pas d'approbation à la création d'un événement (frein à la vente pour un
  risque nul : une fête sans cagnotte ne fait pas circuler d'argent).
**Reprise** : à la migration, tout compte qui a déjà une cagnotte active ou un
don reçu est mis en confiance — sinon les cagnottes en cours se seraient
fermées devant leurs invités.

## 6. La palette « Minuit & Champagne »

Première pièce de la nouvelle identité (Christian, 2026-11-08 : « on va
repenser tout, même les couleurs »). Née dans la console, étendue au site au
lot 3.

| Rôle | Sombre | Clair |
|---|---|---|
| Fond (minuit prune) | `#0d0a12` → `#281a35` | `#f7f3ee` → `#ffffff` |
| Accent principal (champagne) | `#e9c77b` | texte : `#8a6416` (or profond, contraste) |
| Accent secondaire (rose poudré) | `#e58a9d` | idem |
| Profondeur (prune) | `#7a4a9c` | idem |
| États (fonctionnels) | `#3fc48b` / `#f0b44c` / `#ef5d6b` / `#6fb0f2` | `#1f8f5f` / `#a8670a` / `#c8323f` / `#2f6fb3` |

Police de la console : Outfit (celle du gabarit), chargée par la console seule.
La typographie du site est une décision du lot 3. **Non vérifié** : les
contrastes n'ont pas été mesurés à l'outil (seulement vus à l'œil, sombre et
clair).

## 7. Au-delà du mariage : les univers et Les Artisans de la fête

Décisions de Christian (2026-11-08) :

- **Tous les types d'événements**, présentés comme des **univers**. Mis en avant
  au lancement : Mariage, Anniversaire, Baptême, Gala & entreprise ;
  conférence et concert restent sous « Et plus ». La marque est neutre
  (« Minuit & Champagne ») ; chaque univers apporte son accent
  (`types_evenement.py`). Le logo ne doit donc PAS être « mariage » (piste des
  anneaux abandonnée).
- **Faire goûter avant de demander** : essai instantané sans compte (sa carte
  en 10 s), démo de l'expérience invité par QR, puis « Garder ma carte ».
- **Les Artisans de la fête** (nom choisi par Christian) : photographes,
  traiteurs, DJ, salles, décorateurs. Profils vérifiés dans la console, avis
  liés à une vraie fête Convivio, devis depuis la fête ; le planner devient
  collaborateur d'une fête, le photographe y livre ses photos. Pas d'argent
  entre hôte et artisan au départ (visibilité + offre Pro). ADR-007 dédié avant
  d'écrire une ligne.
- **Gabarits** : TemplateMo 634 « Lantern River » pour l'ACCUEIL (la nuit, la
  rivière, une zone par univers ; licence commerciale vérifiée sur sa fiche,
  sans obligation de mention) ; TemplateMo 611 « Maison Dorée » pour le reste
  du site (le jour, l'ivoire) ; 625 Folio et 633 Celadon en inspiration
  (licences à lire avant tout emprunt). Conditions posées à Lantern River :
  le texte et « Créer ma carte » s'affichent AVANT la scène 3D (≈ 220 Ko
  compressés) ; jamais chargée par un invité ; son coupé par défaut ; décor
  neutralisé (enseignes de Hội An retirées) ; « version simple » toujours
  accessible.

## 8. Le registre des promesses

Décision de Christian (2026-11-09) : la refonte code TOUTES les fonctions que
montrent les maquettes. La vitrine peut donc décrire le produit complet. Pour
qu'elle ne mente jamais à un client : `frontend/src/vitrine/promesses.js`
relie chaque fonction promise à son état (« livree » avec une preuve dans le
code, ou « a_construire » avec son lot). **La bascule (lot 9) n'a lieu que
lorsque ce registre ne contient plus aucune promesse à construire.**
`tests/vitrine.test.mjs` vérifie les preuves et affiche ce qui reste.

## 4. Le plan, un lot à la fois

| Lot | Contenu |
|---|---|
| 0 | Cadrage : cet ADR |
| 1 | Mise à l'abri : page d'attente (§3) ; puis liste d'attente (1·b) |
| 2 | Console de contrôle (§2.4) |
| 3 | Identité et système visuel (TemplateMo → thème MUI) |
| 4 | Vitrine qui vend, multilingue |
| 5 | Modèle économique : offres, Stripe Tax, factures |
| 6 | Parcours organisateur, dont la fin du studio (ADR-005) |
| 7 | Parcours invité, téléphone d'abord |
| 8 | Les Artisans de la fête (ADR-007) |
| 9 | Bascule : retrait de la page d'attente, suivi de 72 h |

Révisé le 2026-11-08 (§7) : le lot 3 devient l'identité MULTI-UNIVERS, le lot 4
la vitrine « à goûter » (accueil Lantern River, essai instantané, pages par
univers, page « Devenir artisan » avec liste d'attente des pros), le lot 6
ajoute le rôle collaborateur, le lot 7 la boucle virale.

## 5. Journal

**2026-11-08 — lot 0 et lot 1·a.**

- ADR rédigé ; marché, stratégie et approbation selon le risque décidés.
- Page d'attente : `maintenance/index.html`, bloc `@maintenance` du `Caddyfile`,
  volume et `MAINTENANCE_CLE` dans `docker-compose.prod.yml`, contrôles dans
  `scripts/fumee.sh` (section « Page d'attente »).
- **Vérifié** sur un Caddy jetable (`caddy:2-alpine`) devant le front de
  développement : routes publiques en 503 avec la page, toutes les routes
  invitées en 200 avec l'application, inscription par l'API en 503, entrée et
  sortie des coulisses (302 + cookie), faux cookie refusé, clé absente + cookie
  vide refusés, interrupteur éteint puis rallumé sans rechargement.
- **Mutation** : `/rsvp/*` retiré du Caddyfile → `fumee.sh` passe la ligne
  `/rsvp/…` au rouge ; restauré → vert.
- **Défaut trouvé et corrigé** : `redir / 302` ne redirigeait pas (Caddy lit le
  `/` comme un filtre de chemin). Raconté dans le Caddyfile.
- **Non vérifié** : en production (HTTPS réel, vrais domaines) ; le rendu de la
  page sur un vrai téléphone ; le garde-fou de longueur de clé n'est pas couvert
  par `fumee.sh` (vérifié à la main seulement) ; le nombre d'événements à venir
  en production n'a pas été compté.
- **Reste du lot 1** : liste d'attente (1·b), avec consentement LCAP/RGPD.

**2026-11-08 (soir) — premier allumage en production.**

- `fumee.sh` sur la production : tous les passages invités verts, mais
  `/connexion` et `/inscription` « ouverts au public », et le faux cookie
  « ouvre le site ». Page d'attente éteinte aussitôt par Christian.
- **Ce n'était pas la page d'attente, c'était le contrôle.** Vérifié : pas de
  cache devant le serveur (réponse directe de Caddy, `Via: 1.1 Caddy`). Cause :
  `curl … | grep -q` sous `set -o pipefail` ; `grep` s'arrête au marqueur, curl
  meurt de SIGPIPE (141), le tuyau est déclaré en échec. Le faux négatif ne tombe
  que si la réponse arrive en plusieurs morceaux, donc sur le vrai réseau et pas
  en local. Reproduit avec une réponse factice en deux morceaux : l'ancienne
  forme rate le marqueur, la nouvelle (`contient`, corps lu en entier) le trouve.
  Même défaut latent corrigé dans la recherche du traqueur.
- Après correction : section « Page d'attente » 19/19 verte sur le Caddy de test.
- **Non vérifié** : le nouvel allumage en production.

**2026-11-08 — lot 1·b : la liste d'attente.**

- Formulaire sans script sur la page d'attente → `POST /api/liste-attente`
  (`backend/liste_attente.py`, routes dans `app.py`, table `liste_attente`,
  migration `0036`). Double confirmation : le lien du courriel ouvre une page,
  c'est le bouton (POST) qui confirme — les antivirus de messagerie ouvrent les
  liens. Même règle pour le retrait, qui efface l'adresse.
- Preuve conservée : date et version du consentement, date de confirmation. Pas
  d'IP, pas de nom. Jeton stocké haché. Même réponse que l'adresse soit
  nouvelle ou déjà inscrite. Un courriel au plus toutes les 10 minutes par
  adresse (protection d'une victime, que la limite par IP ne couvre pas).
- Purge (`purge_rgpd.py`) : non confirmée → effacée après 30 jours ; confirmée →
  au plus tard 24 mois. Ces durées sont écrites dans la politique de
  confidentialité (fr / en, mise à jour le 2026-11-08), et un test lie la page
  aux constantes.
- **Vérifié** : 24 tests dédiés ; suite backend 1 507 verte ; `npm test` 132/132 ;
  build du front ; migration appliquée deux fois sur une base SQLite neuve
  (idempotente) ; page vue dans Chrome à 1 280, 390 et 320 px.
- **Mutations** (9, toutes détectées) : consentement non exigé ; GET qui
  confirme ; GET qui retire ; délai de renvoi supprimé ; renvoi aux adresses
  confirmées (énumération) ; jeton en clair ; pages non échappées ; purge des
  confirmées récentes ; plafond des 24 mois oublié.
- **Défauts trouvés en chemin** : (1) la mutation « énumération » passait — le
  délai de renvoi masquait la règle ; test renforcé (envoi vieilli, preuve non
  réécrite). (2) Un faux « échec » après restauration : le cache Python gardait
  la version mutée, la mutation ayant exactement la même longueur que
  l'original et la restauration tombant dans la même seconde. Le script de
  mutation vide désormais `__pycache__` à chaque essai.
- **Non vérifié** : la migration sur PostgreSQL ; un vrai envoi par Brevo (le
  courriel n'a été vu que par un espion de test) ; l'arrivée en boîte de
  réception et non en indésirables.
- **Avant le courriel de lancement** (pas fait, pas dans ce lot) : il est
  commercial, la LCAP et CAN-SPAM exigent l'adresse postale de l'expéditeur
  dans le message. À fournir par Christian.

**2026-11-08 — lot 2 : la console de contrôle.**

- Backend : `journal.py` (liste fermée d'actions, n'interrompt jamais une
  requête), `console.py` (routes admin + ligne de commande), `security.py`
  (`admin_required`, statut vérifié à chaque requête et dans
  `est_proprietaire`), migration `0037` (rôle, statut, table `journal`), purge
  du journal à 90 jours.
- **Défaut trouvé et corrigé** (existait avant ce lot) : `ProxyFix(x_for=1)`
  derrière DEUX relais (Caddy puis nginx) prenait l'IP de Caddy pour celle de
  chaque visiteur — une seule limite de débit pour tout le monde, et un
  journal qui aurait montré la même IP interne partout. Désormais
  `PROXY_RELAIS` (1 en dev, 2 en production via le compose). **Non vérifié en
  production** : à constater dans le journal au premier usage (RUNBOOK §8).
- **Défaut trouvé à l'écran et corrigé** : dates sans fuseau (SQLite) lues
  comme heure locale par le navigateur → tout le journal « à l'instant ».
- Front : `frontend/src/console/` (page, styles, mise en forme pure testée),
  route `/console` chargée à la demande (jamais préchargée — test
  `chunk-console`), lien « Console » dans le menu des admins, déconnexion
  automatique d'un compte suspendu (403 `compte_non_actif`).
- **Vérifié** : 28 tests console + suite backend 1 535 ; `npm test` 139 ;
  build ; console vue dans Chrome (1 440 px sombre et clair, 390 px avec menu,
  pas de débordement horizontal), suspension faite depuis l'interface et lue
  dans le journal.
- **Mutations** : 15, toutes détectées (statut ignoré par requête, console
  ouverte aux clients, connexion d'un suspendu, statut révélé avant le mot de
  passe, motif non exigé, admin suspendable, jetons non révoqués, PROXY_RELAIS
  ignoré, journal gardé après suppression, purge oubliée, échec non noté,
  propriétaire suspendu, motif interne montré, dates sans fuseau, console
  importée statiquement).
- **Vérifié en production (2026-11-08)** : la connexion de Christian apparaît
  au journal avec une adresse publique (plage d'un fournisseur canadien), et
  non une adresse interne `172.x` / `10.x` : `PROXY_RELAIS=2` est juste. Le
  déploiement a donc aussi appliqué la migration 0037 sur PostgreSQL.
- **Non vérifié** :
  la redirection d'un compte suspendu vue dans un navigateur (le code est là,
  aucun test front ne la couvre) ; contrastes mesurés.

**2026-11-08 — décision : les fêtes d'un compte banni sont annulées.**

- Contrôle central avant chaque requête qui porte `evenement_id` → 410 et le
  message bilingue. Suspension : sans effet sur la fête. Réactivation : tout
  revient. La galerie affiche le message au lieu de rester vide en silence.
- **Vérifié** : 4 tests (routes invitées et scan en 410, suspension sans effet,
  réactivation, une fête inexistante reste un 404) ; 3 mutations détectées ;
  suite backend 1 539, `npm test` 139, build.
- **Non vérifié** : le message vu dans un navigateur sur chaque page invitée
  (les pages affichent l'erreur de l'API ; seule la galerie a dû être reprise).
  Les routes sans `evenement_id` (livraison professionnelle par jeton, webhooks
  de paiement) ne sont pas coupées — voulu pour les webhooks, à décider pour la
  livraison.

**2026-11-08 — lot 2·b : les cagnottes sous contrôle.**

- Backend : `comptes.cagnotte_confiance`, `evenements.versements_bloques`,
  table `versements` (migration `0038`, avec reprise de l'existant) ; un seul
  point de décision `_cagnotte_ouverte` pour les trois routes publiques et
  l'aperçu ; routes console `cagnottes`, `…/cagnotte`, `…/versements`,
  `…/blocage` ; la console reste utilisable sur la fête d'un compte banni.
- Front : vue « Cagnottes » (pastille du nombre à approuver), fenêtres
  approuver / refuser / verser / bloquer ; message à l'organisateur dans les
  six langues.
- **Vérifié** : 18 tests dédiés, 6 tests de cagnotte existants mis à jour (ils
  partent désormais d'un compte approuvé) ; suite backend 1 557, `npm test`
  141, build ; migration 0038 sur une base peuplée : cagnotte active → confiance,
  don reçu → confiance, rien → pas de confiance, relance sans erreur ; parcours
  vu dans Chrome (approuver, noter un versement 308,57 $ → reste 0, fête
  bloquée, signaux ; message de l'organisateur).
- **Mutations** : 16, toutes détectées.
- **Non vérifié** : la migration 0038 sur PostgreSQL ; le courriel à l'admin
  réellement reçu (vu seulement par un espion de test) — `ADMIN_EMAIL` doit
  être posé dans le `.env` du serveur.

**2026-11-08 — lot 3 : la direction visuelle validée sur maquettes.**

- Maquettes dans Claude Design, toile « Convivio — le site »
  (https://claude.ai/artifact/6pwj4aoFeoJesgWg6pCX7P) : accueil (ordinateur et
  téléphone), invitation de l'invité, pages univers, fiche d'artisan, parcours
  de création en 4 étapes, réponse et carte d'entrée de l'invité, accueil du
  jour J. Validée par Christian (« on a fini »).
- Décisions prises sur la toile :
  - **logo : le monogramme** (C ouvert + lumière de l'invité) ;
  - **l'accueil est entièrement de nuit**, sans transition de couleur ; le jour
    (ivoire) est réservé aux pages séparées (univers, artisans, création), liées
    par la même navigation, le monogramme et un passage animé entre pages ;
  - **aucune formule mise en avant** (ni badge « le plus choisi », ni bordure
    distincte), sur la vitrine comme au paiement.
- **Non fait** : rien n'est encore codé. Suite : appliquer l'identité au code
  (thème, page d'attente, courriels, console), puis le lot 4 (vitrine).

**2026-11-08 — lot 3 : l'identité appliquée au site.**

- **Source unique** : `frontend/src/identite/jetons.json` (couleurs nuit et jour,
  états, accents des univers, polices, couples de contraste exigés) et
  `identite/index.js` (contraste WCAG, piles de polices, tracés du monogramme).
- Appliquée à : le thème MUI (clair = jour, sombre = nuit ; Cormorant Garamond +
  Outfit, Noto pour l'arabe et le chinois ; boutons en pilule), le favicon et la
  couleur de thème, l'en-tête de l'application, l'écran de connexion, la page
  404, les pages légales, le fond animé, la console (monogramme), la page
  d'attente, les courriels (`mailer.gabarit_html`) et les pages de la liste
  d'attente. Composant `Monogramme.jsx`.
- **Défauts trouvés et corrigés** : (1) le vert « succès » `#1f8f5f` ne faisait
  que 4,1 : 1 sur blanc — trouvé par le test de contraste, remplacé par
  `#1a7d52` (5,1 : 1), console comprise ; (2) le fond animé gardait un voile
  ardoise clair EN MODE NUIT, rendant le texte secondaire illisible ; (3) la page
  d'attente coupait son logo dès que le contenu dépassait l'écran (centrage
  flex qui déborde par le haut) ; (4) la connexion utilisait la palette d'une
  CARTE (marine) au lieu de la marque.
- **Vérifié** : `tests/identite.test.mjs` (contrastes de tous les couples
  déclarés, console, page d'attente, favicon) et `tests/test_identite.py`
  (courriels, liste d'attente) ; 8 mutations détectées ; `npm test` 147, build,
  backend 1 559 ; vu dans Chrome : page d'attente, connexion, tableau de bord
  en jour et en nuit, console.
- **Pas fait, volontairement** : la page d'accueil (`Landing.jsx`) et la page
  publique de l'invité (`EventPublic.jsx`) gardent des couleurs écrites en dur :
  elles sont refaites au lot 4 d'après la toile. Les habillages de CARTES
  (`marque.jsx`, `modeles/habillages.json`) ne sont pas la marque et ne changent pas.
- **Non vérifié** : le rendu d'un courriel dans Gmail et Outlook réels.

**2026-11-09 — lot 4·a : l'accueil.**

- Relecture des 12 écrans de vitrine de la toile ; écarts entre maquettes et
  code relevés et soumis à Christian (envoi courriel/SMS/papier, relances
  automatiques, programme par invité, mode surprise, parrains, direct, rôles
  d'équipe, invités de marque, hébergement, facture d'entreprise, artisans…).
  Sa décision : tout sera codé → registre des promesses (§8).
- `frontend/src/vitrine/` : `Accueil.jsx` (remplace l'ancienne page d'accueil
  pour les visiteurs ; `pages/Landing.jsx` reste le temps de vérifier qu'aucune
  fonction ne s'est perdue), `accueil.css`, `textes.js` (fr, en, es ; les autres
  langues affichent l'anglais), `promesses.js`. L'essai met à jour une carte en
  direct (prénoms, date, univers) ; « Garder ma carte » emporte ces valeurs vers
  l'inscription. Tarifs lus depuis l'API ; formulaire de contact conservé,
  repeint en nuit (`SectionContact` accepte une palette).
- **Défaut trouvé à l'écran et corrigé** : le texte des boutons dorés était
  repeint en ivoire par une règle de liens plus spécifique — illisible.
- **Vérifié** : `npm test` 154 (dont vitrine et identité de l'accueil), build ;
  vu dans Chrome à 1 440 px et 390 px, essai changé en « Anniversaire » avec
  d'autres prénoms ; pas de débordement horizontal ; aucune erreur JavaScript.
- **Pas encore** : le lien « Recevoir une invitation de démonstration » (/demo),
  « Devenir artisan » (/artisans/devenir) et le vrai moteur dans l'essai
  (4·b à 4·d) ; l'inscription ne pré-remplit pas encore les prénoms reçus ; la
  scène 3D Lantern River.

**2026-11-09 — lot 4·c : l'invitation de démonstration (/demo).**

- **Le choix** : pas de copie de la page invité, ni de fausse fête en base.
  `/demo` affiche LA page invité (`pages/EventPublic.jsx`), à qui l'on passe
  une source de données en mémoire (`vitrine/sourceDemo.js`) au lieu de l'API.
  Une copie dériverait ; un événement « démo » en base serait une cible (des
  inconnus y répondraient, y verseraient de l'argent, en liraient les réponses).
- Serveur (`backend/demo.py`, trois routes de LECTURE `/api/demo`,
  `/api/demo/carte.png`, `/api/demo/decompte`) : un seul contenu pour la page
  et la carte, en fr, en, es (anglais pour les autres langues). La fête tombe
  toujours un samedi environ cinq mois plus tard, pour que le compte à rebours
  ne meure jamais. La carte d'entrée sort du vrai moteur
  (`invitations.generer_images`). Son QR est signé avec une clé qu'aucune fête
  ne peut avoir : le scanner d'une vraie fête le refuse. Elle est rendue une
  fois par langue et par jour (cache). Le décompte de la cagnotte est le vrai
  `frais.decompte` : la démo ne fait pas croire qu'un don est sans frais.
- Le visiteur reçoit l'invitation d'Awa & Kofi adressée à Camille. Il répond,
  choisit son menu et voit sa table (seulement s'il vient, comme en vrai). Il
  télécharge sa carte et tape un montant (il voit les frais réels). Au clic sur
  « Contribuer », un message dit qu'aucun paiement n'a lieu. Un bandeau de nuit
  annonce la démonstration et propose « Créer la mienne ».
- **Défauts trouvés en la construisant, et corrigés pour TOUS les invités** :
  1. `GET /api/public/evenement` n'envoyait pas `heure_reception` : la page
     savait l'afficher, ne la recevait jamais ;
  2. les phrases d'accueil françaises des cartes s'imprimaient sans accents
     (« Vous etes convie a ») ; elles portent leurs accents (« Vous êtes
     conviés à ») ;
  3. la page invité affichait la date brute (« 2027-04-10 ») ; elle s'écrit
     en toutes lettres dans la langue de l'invité (`utils/dateFete.js`,
     formatée en UTC : à Toronto elle aurait reculé d'un jour) ;
  4. le bandeau de la page invité se peignait PAR-DESSUS la première carte et
     en coupait le haut (chevauchement de bordure) ; les cartes ont leur plan.
- **Défaut de l'outillage** : `vitrine/Demo.jsx` et `vitrine/demo.js` se
  confondaient sous Windows ; la page plantait alors que tous les tests
  passaient. Source renommée `sourceDemo.js`. Un test interdit désormais deux
  modules qui ne diffèrent que par la casse.
- **Vérifié** : `pytest` 1569 (dont `test_demo.py`, 10), `npm test` 160, build
  (chunk de la démo : 1,45 Ko compressé) ; 14 mutations, toutes tombent
  (méthode manquante, import d'une route d'écriture, table révélée à un absent,
  lien de paiement, date en fuseau local, « Invalid Date », clé de démo
  hexadécimale, `heure_reception` retirée, cache retiré, date passée, décompte
  sans frais, accents retirés, champ en trop, modules confondus). Dans Chrome
  (390 px et 1 440 px), parcours complet : « Oui, je viens », menu Végétarien,
  envoi, Table Jasmin, carte chargée, montant 50 → décompte 52 CAD, message de
  démonstration. Aucune erreur JavaScript, aucune écriture vers l'API (seuls
  les pré-vols CORS du développement local).
- **Pas vérifié** : la carte de démonstration rendue dans l'image Docker de
  production (vue en local avec les polices DejaVu de matplotlib, Windows
  n'ayant pas DejaVu) — `scripts/fumee.sh` le vérifie désormais après
  chaque déploiement ; la démo en arabe ou en chinois (elle sert l'anglais,
  par choix).
- **Limite assumée** : la carte de la démo sort du moteur historique (Pillow),
  le seul qui n'exige pas le service de rendu. Quand le vrai moteur arrivera
  dans l'essai (4·b), la démo prendra un modèle du studio.

**2026-11-09 — lot 6·a : l'espace de la fête (menu latéral et tableau de bord).**

- **Ordre des lots** : décision de Christian le 2026-11-09 — l'organisateur
  (lot 6) puis l'invité (lot 7) avant la fin de la vitrine (4·b, 4·d…).
  Christian vérifie à la fin ; je teste moi-même chaque lot et je le commite
  en local, sans pousser ni déployer.
- `/evenements/:id[/:section]` ouvre `organisateur/EspaceFete.jsx` d'après
  les maquettes « Organisateur » de la toile. Un menu latéral de nuit
  (monogramme, la fête, neuf sections) et le contenu sur l'ivoire. Sur
  téléphone, le menu passe en haut et les sections défilent sur une ligne.
  Le contenu reste en jour même en mode nuit (thème clair imposé aux
  panneaux), parce qu'une page ne mélange pas les deux mondes.
- **Rien ne se perd** : les treize onglets de `pages/EventDetail.jsx` sont
  déplacés, pas réécrits, dans `organisateur/panneauxFete.jsx`.
  `organisateur/sections.js` dit quelle section affiche quels panneaux ;
  `tests/organisateur.test.mjs` vérifie que chaque ancien panneau a une
  section et que la section l'affiche vraiment. Chaque section sera refaite
  d'après sa maquette dans les lots suivants (6·b invités, 6·c plan de table,
  6·d messages, 6·e création en 4 étapes).
- **Tableau de bord** (`organisateur/TableauDeBord.jsx`) : réponses
  (acceptées, sans réponse, déclinées, places, mots laissés), « À faire »,
  « En direct » et « Pour le traiteur ». Tout est calculé par une seule
  fonction serveur pure (`backend/tableau_bord.py`, route
  `GET /api/evenements/<id>/tableau-de-bord`).
  - Le traiteur compte UNE réponse par invitation, et le libellé le dit.
  - Une réponse dont l'option a été renommée est comptée à part, pas perdue.
  - Une bénédiction masquée par les mariés ne ressort pas.
- **Écarts voulus avec la maquette** : pas de « relance prévue le… », de
  « date limite » ni d'« envoyer au traiteur ». Ces fonctions n'existent pas
  encore (promesses du lot 6) ; on télécharge la liste à la place. Afficher
  une relance qui ne partira pas ferait attendre l'organisateur pour rien.
- **Défauts trouvés et corrigés** :
  1. au paiement, Prestige portait encore un badge « Recommandé » et un
     bouton plein, contraires à la décision « aucune formule mise en avant » ;
     retirés ;
  2. l'heure des réponses : SQLite rend des dates sans fuseau, que le
     navigateur lit comme une heure locale (« dans 5 heures » à Montréal).
     Le serveur les dit désormais en UTC ;
  3. le singulier : « 1 ont laissé un mot ». Une clé peut maintenant avoir
     une forme `<clé>.un`, choisie par `Intl.PluralRules`
     (`i18n/pluriel.js`).
- **Vérifié** :
  - `pytest` 1578, dont `test_tableau_bord.py` (9) ; `npm test` 167 ; build ;
  - 11 mutations, toutes tombent : personnes à placer comptées en lignes,
    bénédiction masquée affichée, réponses orphelines perdues, fuseau retiré,
    traiteur comptant les absents, route sans contrôle du compte, panneau
    sans section, section qui n'affiche pas son panneau, tâche sans section,
    singulier ignoré, adresse changée ;
  - dans Chrome à 1 440 px et 390 px, sur une fête semée (10 invités,
    5 réponses) : les neuf sections s'ouvrent, l'entrée active est marquée,
    aucun débordement horizontal, aucune erreur JavaScript.
- **Pas vérifié** : les sections en arabe (sens de lecture droite à gauche
  du menu) ; les panneaux déplacés n'ont été que survolés, sans refaire leurs
  parcours.

**2026-11-09 — lot 6·b : invités et réponses.**

- `organisateur/ListeInvites.jsx`, d'après la maquette « Après l'envoi ·
  Invités et réponses », remplace l'ancien onglet (`OngletInvites`, retiré).
  On y trouve :
  - des filtres avec leur compte : tous, acceptées, sans réponse, déclinées,
    sans contact ;
  - une recherche qui ignore les accents ;
  - une sélection groupée, avec « Relancer » et « Changer de groupe » ;
  - par invité : son groupe en couleur stable, l'état de sa carte, ses
    places, le canal d'envoi et sa réponse ;
  - un menu par invité : noter sa réponse, remise sur papier, modifier,
    supprimer.

  Tout ce que faisait l'ancien onglet est conservé : ajouter, importer,
  reprendre d'une autre fête, exporter, supprimer, quota. Un test le vérifie.
- **Serveur** (`backend/suivi_invites.py`, fonctions pures ; migration
  `0039_suivi_invites`, idempotente) :
  - **ouvertures** du lien personnel, comptées par `GET /api/rsvp/<id>/<code>`.
    Seule la page chargée appelle cette route, pas l'aperçu des réseaux
    sociaux. Deux ouvertures à moins de 30 min n'en font qu'une ;
  - **canal d'envoi** : whatsapp, sms, courriel, lien ou papier ;
  - **réponse notée par l'organisateur**, avec les mêmes règles que celle de
    l'invité (plafond d'accompagnants). Un invité déjà arrivé reste « arrivé ».
    Une réponse peut s'effacer, et elle s'affiche « notée par vous » ;
  - **modifier un invité** : baisser l'allocation ramène la réponse sous le
    plafond ;
  - **changer de groupe** en lot : jamais sur l'invité d'une autre fête.
- **« Relancer » n'envoie rien tout seul** : chaque bouton ouvre la messagerie
  de l'organisateur (WhatsApp, ou SMS au format `?&body=` lu par iOS et
  Android) avec le message prêt.
- **Défauts trouvés et corrigés** :
  1. le message de relance était écrit en français en dur, même pour une
     fête en anglais : il est maintenant dans la langue de la fête (fr, en,
     es, pt, ar, zh ; anglais sinon) ;
  2. le suivi des envois vivait dans le localStorage d'UN navigateur.
     Envoyer depuis l'ordinateur puis le téléphone donnait deux listes
     fausses. Il est maintenant sur le serveur, et le bouton « réinitialiser
     le suivi » n'a plus lieu d'être ;
  3. vu à l'écran : un invité qui avait répondu en ligne avant le suivi
     s'affichait « pas encore ouverte ». Il s'affiche « A répondu en ligne ».
- **RGPD** : le canal d'envoi et les ouvertures sont ajoutés à la politique
  de confidentialité (fr, en) et au registre (`CONFORMITE_RGPD.md`). Ils ne
  sont montrés qu'à l'organisateur et sont purgés avec la liste d'invités.
- **Vérifié** :
  - `pytest` 1586, dont `test_suivi_invites.py` (8) ; `npm test` 172 ;
    build ;
  - migration 0039 appliquée sur une base en 0038, puis rejouée sans effet ;
  - 12 mutations, toutes tombent : rechargement compté, plafond ignoré,
    arrivé écrasé, allocation non répercutée, groupe d'une autre fête
    modifié, relance en français, ouverture non comptée, recherche avec
    accents, « sans contact » qui diverge du tableau de bord, « répondu »
    perdu, envois en localStorage, import perdu ;
  - dans Chrome à 1 440 px et 390 px : filtres et comptes, sélection de
    tous les « sans réponse », barre groupée, fenêtre de relance (lien
    WhatsApp dans la langue de la fête), SMS noté comme canal, réponse notée
    (« notée par vous », comptes mis à jour), recherche « ouedraogo » ;
    aucune erreur JavaScript, aucun débordement de page.
- **Pas vérifié** : un vrai envoi WhatsApp ou SMS depuis un téléphone ; les
  ouvertures comptées en production derrière Caddy ; la page en arabe.

**2026-11-09 — lot 6·c : le plan de table.**

- `organisateur/PlanDeTable.jsx` suit la maquette « Après l'envoi · Plan de
  table » et remplace `components/PlanTable.jsx` (supprimé).
  - **À gauche** : les invités confirmés à placer, rangés par groupe ; les
    invités sans réponse à part, repliés ; ceux qui ont décliné n'y sont pas.
  - **Au centre** : la salle, avec un onglet par espace (« Grande salle »,
    « Terrasse »), la table d'honneur en tête et les tables rondes avec leur
    remplissage. La légende distingue « complète », « places libres » et
    « trop de monde ».
  - **À droite, sur la nuit** : la table choisie. On y change son nom, ses
    places et la case table d'honneur ; on voit ses convives avec leur menu
    et leurs allergies (mises en avant), chacun avec un bouton pour le
    retirer, ainsi que les places libres et la suppression de la table.
- **Deux façons de placer** : glisser un nom sur une table, ou toucher un
  nom puis une table. La seconde marche au téléphone, au clavier et au
  lecteur d'écran.
- « Ajouter des tables » crée des tables en lot (« 6 tables de 4,
  Terrasse »).
- « Imprimer le plan » imprime une version dédiée (le menu et les commandes
  disparaissent à l'impression).
- **Serveur** :
  - fonctions pures dans `backend/plan_table.py` ;
  - migration `0040_tables_espaces`, idempotente : `tables.espace`,
    `tables.honneur` ;
  - routes `POST /tables/lot` et `POST /tables/placer-auto`. `GET /tables`
    envoie maintenant le groupe, la réponse, les places et les réponses aux
    questions de chaque convive.
- **Placement automatique par groupe** : il n'assoit que les confirmés. Il
  ne déplace personne, ne coupe jamais un foyer, ne remplit jamais la table
  d'honneur et ne dépasse jamais une table. Un invité rejoint d'abord son
  groupe. Sinon, le groupe ouvre la plus petite table qui le tient en entier
  (à défaut, la plus libre), dans l'ordre des tables.
- **Défauts trouvés et corrigés** :
  1. **Places mal comptées.** L'ancien plan comptait « 1 + accompagnants
     confirmés » pour tout le monde. Un invité qui avait décliné gardait sa
     chaise, et un invité sans réponse autorisé à venir à quatre n'en
     occupait qu'une. Maintenant :
     - il vient : lui et les accompagnants confirmés ;
     - pas de réponse : lui et tous les accompagnants autorisés ;
     - décliné : 0, et la table le signale « ne vient plus : à retirer ».

     Une seule règle, celle du serveur (`plan_table.places`), que le
     navigateur lit au lieu de la recalculer ;
  2. vu à l'écran : le placement automatique envoyait chaque groupe à la
     table la plus libre, donc aux tables de 6 de la terrasse, et laissait
     vide la grande salle ;
  3. vu à l'écran : la première table d'un lot s'appelait « Table 2 », parce
     que la table d'honneur entrait dans la numérotation ;
  4. le registre des promesses citait comme preuve `PlanTable.jsx`, que ce
     lot supprime ; la preuve est mise à jour.
- **Vérifié** :
  - `pytest` 1594, dont `test_plan_table.py` (8) ; `npm test` 176 ; build ;
  - migration 0040 appliquée, puis rejouée sans effet ;
  - 13 mutations, toutes tombent. Deux survivaient au premier passage (table
    d'honneur remplie, groupe dispersé) : les tests ont été renforcés ;
  - dans Chrome à 1 440 px et 390 px :
    - placement automatique : 6 personnes sur les tables 1 et 2 de la
      grande salle ;
    - retirer un convive, puis le replacer en touchant son nom puis la
      table 3 ;
    - panneau de la table avec les menus ;
    - onglet Terrasse ;
    - rendu d'impression ;
    - aucune erreur JavaScript, aucun débordement de page.
- **Pas vérifié** :
  - le glisser-déposer à la vraie souris : le pilote automatique ne simule
    que les clics, et le chemin « toucher, toucher » a été vérifié à sa
    place ;
  - l'impression sur papier réel ;
  - le plan en arabe.

**2026-11-09 — lot 6·d : messages et relances.**

- `organisateur/MessagesFete.jsx`, d'après la maquette « Après l'envoi ·
  Messages et relances ».
  - **À gauche, le fil des messages**, en deux temps : à envoyer, puis
    envoyés. On y trouve les quatre messages d'une fête (les invitations, la
    relance avant la date limite, la carte d'entrée et l'itinéraire la
    veille, le merci et les photos) et ceux qu'on ajoute (« + Écrire à des
    invités »).
  - **À droite, le message choisi** :
    - à qui : sans réponse, ceux qui viennent, ceux qui sont venus… et un
      ou plusieurs groupes ;
    - le texte, avec des champs à insérer au curseur : prénom, lien de la
      carte, date limite, date de la fête, lieu ;
    - un avertissement quand un champ est vide (sinon l'invité lirait une
      phrase trouée) ;
    - la date de rappel ;
    - **ce que reçoit l'invité sur WhatsApp**, rendu par le serveur pour le
      premier destinataire.
  - **La date limite des réponses** se règle en tête de page. Elle s'affiche
    au tableau de bord (« Date limite le … · dans N jours »).
- **Écart voulu avec la maquette**, à décider par Christian : la maquette
  PROGRAMME un envoi (« Vendredi 16 avril à 10 h »). Convivio n'envoie rien
  tout seul, pour trois raisons :
  - l'envoi automatique par WhatsApp ou SMS demande un fournisseur payant ;
  - il demande aussi un consentement prouvé des invités (LCAP, CAN-SPAM) ;
  - la base ne connaît pas l'adresse courriel des invités.

  La date d'un message est donc un **rappel** : ce jour-là, « À faire »
  affiche « C'est le jour : N à envoyer ». L'envoi se fait un bouton par
  invité (WhatsApp, SMS, ou « remis autrement » pour qui n'a pas de
  téléphone) et chaque envoi est noté (« 1 envoyé sur 5 »). La promesse
  `relances_automatiques` reste « à construire ». La page le dit en clair.
- **Serveur** :
  - fonctions pures dans `backend/messages_fete.py` (modèles dans les six
    langues, rendu, destinataires, rappels du jour) ;
  - migration `0041_messages_fete`, idempotente : `evenements.date_limite_reponse`,
    tables `messages_fete` et `envois_message` ;
  - routes `/api/evenements/<id>/messages[...]` ;
  - `fuseaux.aujourdhui` donne la date du jour dans le fuseau de la fête.
  - Envoyer « Les invitations » remplit aussi la colonne « Envoyée par » de
    la liste des invités.
  - La purge RGPD efface les envois avec les invités.
- **Défauts trouvés et corrigés** :
  1. **La cagnotte s'affichait deux fois** depuis le lot 6·a : l'ancien
     onglet RSVP l'embarquait, et il était affiché dans « Messages ». Il est
     devenu `QuestionsRsvp`, qui ne contient plus que les questions ;
  2. vu à l'écran : **la date limite n'était pas enregistrée** si on la
     choisissait dans le calendrier du navigateur, car elle ne s'enregistrait
     qu'à la perte du focus. Elle s'enregistre maintenant dès qu'elle change ;
  3. vu à l'écran : **la liste disait « C'est le jour » pendant que le
     tableau de bord se taisait**. Le navigateur comptait les jours en UTC,
     le serveur avec sa propre horloge. Les deux suivent maintenant la date
     du serveur, dans le fuseau de la fête ;
  4. vu à l'écran : l'avertissement « champ vide » restait affiché après
     avoir fixé la date limite. L'aperçu est maintenant redemandé quand elle
     change ;
  5. **le singulier français** : 0 se dit au singulier en français, donc
     « dans 0 jours » se lisait « demain ». Le jour même a son propre texte.
- **Vérifié** :
  - `pytest` 1601, dont `test_messages_fete.py` (7) ; `npm test` 180 ;
    build ;
  - migration 0041 appliquée, puis rejouée sans effet ;
  - 17 mutations, toutes tombent. Deux survivaient au premier passage :
    - « modèles en double » : la contrainte d'unicité de la base protège
      aussi. Retirer la contrainte ET le filtre fait tomber le test ; les
      deux protections se doublent ;
    - « horloge du navigateur » : le test, trop faible, a été renforcé ;
  - dans Chrome à 1 440 px et 390 px :
    - fil des messages ;
    - aperçu dans le téléphone ;
    - date limite fixée, puis rendue « samedi 1er mai 2027 » dans le
      message ;
    - champ inséré au curseur ;
    - rappel du jour : « C'est le jour » dans la liste ET au tableau de
      bord ;
    - fenêtre d'envoi (lien WhatsApp avec le message personnalisé) ;
    - SMS noté (« 1 envoyé ») ;
    - aucune erreur JavaScript, aucun débordement de page.
- **Pas vérifié** :
  - un vrai envoi depuis un téléphone ;
  - les messages dans une fête en arabe (sens de lecture dans l'aperçu) ;
  - le texte de la page invité qui annoncerait la date limite, prévu au
    lot 7.

**2026-11-09 — lot 6·e : la création en quatre étapes.**

- `organisateur/creation/` (`Creation.jsx`, `EtapeFete.jsx`, `EtapeCarte.jsx`,
  `EtapeEnvoi.jsx`, `etapes.js`) suit les maquettes « Création · 1 à 4 ».
  - Routes : `/evenements/nouveau`, puis `/evenements/:id/creer/:etape`
    (fete, carte, invites, envoi), hors du Layout.
  - Elle remplace `pages/EventCreate.jsx` (supprimé).
  - L'en-tête dit « Enregistré ». Le fil des étapes rouvre une étape faite
    mais ne laisse pas sauter une étape à venir. En bas : Retour, « Étape N
    sur 4 », Continuer.
  - **Étape 1, la fête** :
    - le genre de fête (quatre tuiles et « Et plus ») ;
    - les prénoms à l'honneur, ou l'intitulé ;
    - la date, et combien d'invités à peu près ;
    - la cérémonie et la réception (heure, lieu) ;
    - un style pour commencer (un modèle du studio, appliqué à la création).
  - **Étape 2, la carte** : textes, phrase d'invitation, date limite,
    couleurs, photo, moments et lieux, langue, et le lien vers le studio.
    Tout s'enregistre au fil de l'eau. À côté, **la vraie page invité de la
    fête** (/e/:id) dans un cadre de téléphone, rechargée après chaque
    enregistrement.
  - **Étape 3, les invités** : la liste du lot 6·b, telle quelle.
  - **Étape 4, l'envoi** :
    - comment les invitations partent, compté depuis la liste ;
    - « M'envoyer un essai » : WhatsApp ouvert avec le message du premier
      invité ;
    - les rappels de la suite (relance 15 jours avant la date limite,
      veille, lendemain), proposés par le serveur
      (`messages_fete.rappels_suggeres`) ;
    - la formule, avec les vrais prix et sans en mettre une en avant ;
    - « Envoyer les invitations », qui ouvre la fenêtre d'envoi du lot 6·d.
  - Le tableau de bord propose « Reprendre : <étape> » tant qu'aucune
    invitation n'est partie.
- **L'essai de l'accueil arrive enfin** : « Garder ma carte » → inscription
  → création pré-remplie (prénoms, date, univers). Le texte libre
  (« Samedi 14 juin 2027 », « Awa & Kofi ») est lu en français, anglais,
  espagnol et portugais. Une date impossible ou illisible reste vide plutôt
  que fausse. Le reste à faire noté au lot 4·a (« l'inscription ne
  pré-remplit pas encore les prénoms ») est ainsi réglé.
- **Serveur** : migration `0042_invites_prevus`, idempotente. Le nombre
  annoncé sert seulement à dire si la formule gratuite suffit ; il ne
  compte jamais pour un quota.
- **Écarts voulus avec les maquettes** :
  - **les moments** : la maquette en liste cinq (civile, religieuse, dot,
    vin d'honneur, dîner), avec « qui est convié à quoi » ; une fête n'en
    connaît encore que deux. Ce sera le lot 6·f (promesses
    `plusieurs_ceremonies`, `programme_par_invite`) ;
  - **« Autre fête »** n'est pas un type : on propose les types existants ;
  - **l'envoi** : pas de courriel ni de poste, pas d'envoi programmé ;
    l'étape le dit (voir le lot 6·d) ;
  - **les formules** : pas de trois formules Essentiel, Signature et
    Prestige ; les offres sont le lot 5 ;
  - **le code de porte** n'est plus demandé à la création : le serveur en
    tire un au sort, et il se change dans les réglages.
- **Défauts trouvés et corrigés** :
  1. **les prénoms genrés** : l'ancien formulaire demandait « prénom du
     marié » et « prénom de la mariée », alors que la maquette dit « les
     prénoms à l'honneur ». Un couple de deux femmes ou de deux hommes doit
     pouvoir créer sa fête sans traduire le formulaire dans sa tête. Un test
     l'empêche de revenir ;
  2. **l'aperçu aurait été vide en production.** La CSP du Caddyfile
     limitait `frame-src` à OpenStreetMap, alors qu'il n'y a pas de CSP en
     développement : il aurait « marché » chez moi et pas chez les clients.
     `frame-src 'self'` est ajouté ; `frame-ancestors 'self'` reste, donc
     aucun site tiers ne peut encadrer Convivio. `fumee.sh` vérifie les deux ;
  3. vu à l'écran : le libellé « Heure de la cérémonie » était tronqué.
- **Défaut de l'outillage** : un `\n` tapé dans un heredoc est devenu un
  vrai retour à la ligne dans le fichier de test. Le fichier ne se lisait
  plus, et une mutation « tombait » pour cette mauvaise raison. Vu,
  corrigé, puis la mutation a été rejouée sur un fichier sain.
- **Vérifié** :
  - `pytest` 1602 ; `npm test` 185 ; build ;
  - migration 0042 appliquée, puis rejouée sans effet ;
  - 10 mutations, toutes tombent. « CSP sans frame-src 'self' » survivait :
    le test lisait aussi le commentaire du Caddyfile ; il lit maintenant la
    directive elle-même ;
  - dans Chrome, le parcours complet :
    - arrivée par `?prenoms=Ama & Yaw&date=Samedi 12 juin 2027` ;
    - champs pré-remplis, création ;
    - étape 2 enregistrée au fil de l'eau (« Enregistré »), page invité
      réelle dans le cadre ;
    - ajout d'un invité ;
    - étape 4 : 1 par message, rappel coché (22 mai = date limite moins
      15 jours), essai WhatsApp personnalisé, vrais prix ;
    - « Reprendre : L'envoi » au tableau de bord ;
    - téléphone sans débordement, aucune erreur JavaScript.
- **Pas vérifié** :
  - l'aperçu encadré derrière le vrai Caddy (la CSP n'existe qu'en
    production ; `fumee.sh` le vérifiera après déploiement) ;
  - le paiement Stripe lancé depuis l'étape 4 (c'est le panneau existant,
    inchangé) ;
  - la création en arabe.

**2026-11-09 — après le déploiement des lots 6·a à 6·e : la CSP restait l'ancienne.**

- **Symptôme.** `fumee.sh` affiche « ✗ frame-src n'autorise pas 'self' :
  l'aperçu de la création sera vide », alors que le Caddyfile du disque est
  à jour et que `deployer.sh` annonce « Caddy rechargé ».
- **Cause probable.** Le Caddyfile est monté fichier par fichier
  (`./Caddyfile:/etc/caddy/Caddyfile:ro`), et Docker accroche alors l'inode
  du fichier. `git pull` écrit un nouveau fichier et le renomme par-dessus
  l'ancien. Le conteneur garde l'ancien inode, et `caddy reload` relit
  l'ancienne configuration. La validation passait, parce qu'elle tourne dans
  un conteneur neuf (`run --rm`), qui voit le nouveau fichier. Le contrôle
  de fumée ajouté au lot 6·e a donc payé dès son premier passage.
- **Correction.** `deployer.sh` compare l'empreinte (sha256) du Caddyfile
  du disque avec celle que voit le conteneur. Si elles diffèrent, il recrée
  Caddy (une à deux secondes de coupure ; les certificats restent dans
  `caddy_data`) et vérifie de nouveau.
- **Non vérifié** : la cause sur le serveur lui-même (comparer les deux
  empreintes avant de recréer). La correction est sans effet si les
  empreintes sont égales.

### 2026-11-10 — clôture

Christian livre `REFONTE.md` et 76 maquettes : toute la couche visible est réécrite. La suite (lots 6·f, 6·g, 7, 4·b…) est absorbée par les phases de l'ADR-007. Ce qui reste de cet ADR : la logique serveur et les modules purs des lots 6·a à 6·e, ainsi que leurs tests.
