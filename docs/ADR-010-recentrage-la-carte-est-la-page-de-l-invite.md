# ADR-010 — Le recentrage : la carte est la page de l'invité

**Statut : accepté (Christian, 2026-11-17 ; retrait confirmé le 2026-11-19).**
**Remplace en partie : ADR-004 (studio de cartes), ADR-005 (studio plein
écran), ADR-008 (une carte, deux supports).** Suit l'ADR-009 (la porte).

## 1. Contexte

Le studio (ADR-004, ADR-005) et son moteur de rendu (service `rendu/`, Node
+ fabric, document de carte en millimètres, modèles calculés) produisaient
surtout **une image par invité qui portait son QR**. L'ADR-009 a retiré le
droit d'entrer de l'invitation (D1) : cette image n'a plus d'objet. Deux
autres constats, de Christian (2026-11-17) : la création n'était pas
comprise, et les modèles calculés ne suivent pas le goût actuel.

## 2. Décisions (2026-11-17, à consigner, pas à rediscuter)

**D3. On retire le studio ET le moteur de rendu** : studio plein écran et
éditeur en panneau, service `rendu/`, modèles calculés, `carte_document`,
`carte_tampon` pour l'invitation, vecteurs, `couvre.js`. Rien n'est perdu :
étiquette git **`studio-v1`**, posée par Christian avant le retrait.

**D4. La carte, c'est la page de l'invité** (web). Elle se règle à l'étape 2
de la création (`orga/creation/EtapeCarte.jsx`) avec :
- une **ambiance** (fiche : couleurs, paire de polices, illustration ou
  ornement d'en-tête), 5 à 8 ambiances ; OU la **photo du couple** en tête ;
  OU **« Ma propre carte »** (image importée : Canva, Etsy, graphiste) ;
- une **formule d'accueil modifiable** (« {prénom}, voici votre invitation »
  par défaut) : formules proposées SANS GENRE et traduites ; formule libre
  avec `{prénom}`, saisie PAR LANGUE de la carte ; ou aucune formule ;
- les prénoms à l'honneur, la phrase d'invitation, la date limite, les
  moments et lieux, les langues (existant).

**D5. La page invité** (cible : `docs/maquettes/page-invite-prototype.html`) :
une enveloppe scellée aux initiales (« Pour {prénom} », « Toucher pour
ouvrir ») qui s'ouvre sur la carte ; puis la tête (illustration / photo /
carte importée), la formule, les prénoms, la phrase, la date, la ville,
« Je serai là » / « Je ne pourrai pas venir », et trois liens discrets
(Programme, Lieux, Cagnotte). **Aucun bloc « infos pratiques »** sous la
carte. Un **bandeau** n'apparaît que si une information a changé APRÈS
l'envoi. Avec une carte importée, on ne répète ni les prénoms ni la phrase.

**D6. L'aperçu de l'étape 2 est le vrai composant** de la page invité (mode
aperçu, « Voir comme : <invité> »), pas une imitation. Les maquettes CSS
`.c2-tel` et `.c2-papier` disparaissent, avec l'onglet « Papier ».

**D7. La page fait foi pour les informations pratiques** ; une carte importée
est l'objet d'émotion, sous la responsabilité de l'organisateur, qui
CONFIRME à l'import que sa carte dit la même chose que Convivio.

### Tranché par Christian le 2026-11-19 (lot 2)

| | Décision | Pourquoi |
|---|---|---|
| a | **Les fêtes qui ont une carte du studio** : rien à prévenir, les colonnes partent | comptées en production (§3) : 4 fêtes, toutes des fêtes d'essai de Christian, 1 invité chacune ; aucune commande imprimée |
| b | **La galerie publique `/modeles` est retirée**, avec ses liens (accueil, pages d'univers, étape 1) | elle montrait des modèles que plus rien n'applique ; les ambiances du lot 3 la remplaceront. `/modeles` redirige vers l'accueil |

## 3. Le comptage en production (2026-11-19, par Christian, sur le VPS)

- `evenements` avec `carte_doc` : **4**, dont **1** à venir (2026-11-22) ;
  chacune 1 invité ; aucun fichier généré pour celle à venir.
- `commandes_carton` : **0** ; `print_orders` : **0**.
- Stockage local (`STORAGE_BACKEND` ≠ s3). Fichiers `recto.png` générés :
  **119**, répartis sur **13** fêtes, dont 101 pour une seule ; 9 de ces fêtes
  n'avaient pas de carte du studio (moteur historique). Christian : « ces
  événements c'est moi qui les ai créés… pas grave de les supprimer ».

## 4. Ce qui a été retiré, ce qui reste

**Retiré** :
- *Serveur* : `studio.py`, `carte_rendu.py`, `carte_document.py`,
  `carte_tampon.py`, `modeles.py`, `repartition_modeles.py`,
  `invitations.py` (le moteur historique), `ornements.py`,
  `vecteurs_couvre.py`, `vecteurs_personnaliser.py` et leurs tests ; les
  routes `/api/studio/*`, `/api/evenements/<id>/carte*`,
  `/api/modeles/vitrine`, `/generer`, `/cartes.zip`,
  `/invites/<code>/apercu|recto|verso`,
  `/api/public/evenement/<id>/invite/<code>/apercu`, `/api/demo/carte.png` ;
  les réglages `URL_RENDU`, `DELAI_RENDU_S`, `STUDIO_PPP_GENERATION`,
  `STUDIO_LOT_MAX`, `RATE_LIMIT_APERCU` ; le contrôle de la veille
  « invitations manquantes » ; `arabic-reshaper` et `python-bidi` ; les
  polices système de l'image (DejaVu, Noto, Noto CJK).
- *Base* : migration **0056** — `carte_doc`, `carte_maj_le`,
  `carte_structure`, `carte_habillage` (réversible, colonnes rendues vides).
- *Registres* : `modeles/`, `ornements/`, `polices/registre.json` et douze
  polices ; `references_rendu/` (146 images de référence du moteur).
- *Service* : `rendu/` ; le service `rendu` et le réseau `rendu_net` des deux
  compose ; le job `rendu` et l'audit npm du rendu en CI ; `rendu` dans
  `deployer.sh` (qui passe à `up -d --remove-orphans`).
- *Outils* : `scripts/fumee_carte.py`, `controle_rendu.py`,
  `mesurer_polices.py`, `mesurer_ornements.py`, `telecharger_polices.*`,
  `verifier_rendu_fabric.md`, `essai-rendu/`.
- *Frontend* : `src/studio/`, `pages/Studio.jsx` et sa route, la galerie
  (`public/Modeles.jsx`, `catalogue.jsx`, `modeles.css`, `textes/modeles.js`),
  la section « modèles » des quatre pages d'univers, le lien « Modèles » de
  la navigation, le choix d'un modèle à l'étape 1, le bouton « studio » de
  l'étape 2, « Les cartes à imprimer » de Télécharger ; l'alias Vite
  `@moteur-carte` ; la dépendance `fabric` (38 paquets) ; 166 textes par
  langue (six langues) ; les tests du studio et le banc `tests/editeur/`.

**Gardé** (D3, consigne du lot) : le QR signé (`qr_signing.py`), la carte
d'entrée (`invite/CarteEntree.jsx`, `rsvp_qr`), le passe imprimable
(`passe_entree.py`), la porte (ADR-009), la planche d'essai du QR
(`planche_qr.py`, qui dessine désormais avec **`qr_trace.py`**, extrait de
`carte_tampon` et prouvé identique au pixel près le jour du retrait),
`/api/og` (il ne lisait que `photo.jpg`), `polices/` Inter + Noto Sans SC +
Noto Naskh Arabic, `card_i18n.py` (titre par défaut de `/api/og`, phrases
d'accueil), `carte_dates.py`, `images_sures.py` (lot 4).

**Promesses de la vitrine** (`vitrine/promesses.js`) : « carte au nom » et
« cartes multilingues » ne sont plus annoncées livrées (lot 3) ; le carton
d'honneur non plus (voir §6).

## 5. Les liens déjà envoyés

- Les liens des invités (`/i/…`, `/e/…`, le QR de la carte d'entrée) ne
  passaient par aucune route retirée : inchangés.
- `/evenements/<id>/studio` (lien d'un courriel d'organisateur) mène à
  l'espace de la fête (`VersNouvelEspace`), plus à une page vide.
- `/modeles` mène à l'accueil. `/creer/fete?modele=…` ouvre la création en
  ignorant le modèle.
- Une image `apercu|recto|verso` demandée par une ancienne adresse répond
  404 : aucun écran ne la chargeait plus (`publicInviteApercuUrl` n'avait
  aucun appelant).

## 6. Limites et suites (écrites, pas ignorées)

- **Retour arrière** : revenir au code d'avant demande d'abord
  `alembic downgrade 0055_porte_sans_oui` (le code d'avant lit `carte_doc`),
  puis l'ancien commit, `build backend frontend rendu`. Les documents de
  carte ne reviennent pas (sauvegarde de `deployer.sh`).
- **Les fichiers déjà générés** (119 rectos, avec versos et aperçus) restent
  dans `/data/storage`, inertes : plus aucune route ne les sert. Christian a
  accepté leur suppression ; la commande est dans les commandes de fin de
  lot, à lancer après le déploiement.
- **Le carton d'honneur** (`carton_honneur.py`, éteint, 0 commande) n'a plus
  d'image à imprimer. Il n'est plus annoncé ; le retirer ou le refaire autour
  du passe est **à décider** (hors de ce lot).
- **La démo** (`/demo`) n'avait plus d'écran pour sa carte ; sa page invité
  suivra le lot 3.
- **L'étape 2** garde ses aperçus imités (`.c2-tel`, `.c2-papier`) jusqu'au
  lot 3 (D6).

## 7. Le plan

- **Lot 3 — L'espace carte et la page invité (D4, D5, D6)** : ambiances en
  fiches versionnées (JSON + images, variables CSS ; contraste WCAG AA mesuré
  par test ; noms très longs, arabe RTL, chinois) ; formule d'accueil ;
  étape 2 refaite autour du VRAI composant, « Voir comme » ; page invité
  selon la maquette ; bandeau « mis à jour » ; `/api/og` : carte importée,
  sinon photo, sinon illustration de l'ambiance, adresse versionnée.
  **À confirmer avant : l'enveloppe à l'ouverture (oui, ou carte directe).**
- **Lot 4 — « Ma propre carte » (D7)** : import (JPG, PNG, WEBP, HEIC, PDF),
  réencodage `images_sures.py`, EXIF retiré, QR déjà présent détecté en
  local, confirmation et copie des informations, alertes de changement,
  moments différents, avertissement de visibilité, droits, purge, noindex.
  **À confirmer avant : après un changement, alerter seulement
  l'organisateur, ou proposer un message aux invités (consentement).**
- **Hors de ces lots** (à ne pas faire maintenant) : SEO (robots.txt et
  sitemap servis même en maintenance, noindex des pages privées, titres par
  page, Search Console) ; pilote de 5 à 10 fêtes avec mesures (passage de
  l'étape 2, envois, taux de réponse, scans) ; lecture automatique du texte
  d'une carte importée (plus tard, assistant seulement).

## 8. Le registre des cas

Chaque cas ● d'un lot est un test de ce lot.

| Cas | Lot |
|---|---|
| Import : qualité, formats, EXIF, orientation, recto/verso, QR déjà présent, infos personnelles visibles, carte nominative, moments différents par groupe, accessibilité (texte réel sous l'image), droits, contenu choquant, carte remplacée (cache WhatsApp) | 4 |
| Ambiances : noms longs, RTL, chinois, contraste, cadrage photo | 3 |
| Changements : date/heure/lieu, moment ajouté/retiré | 3 (bandeau), 4 (carte importée) |
| Report/annulation (QR invalidés si annulation), invité retiré (lien « invitation retirée », QR révoqué) | 4 |
| Règle de porte changée | 1 ✓ (ADR-009) |
| Invité : oui→non, sans réponse, places en trop, capture du QR partagée, sans téléphone, sans réseau | 1 ✓ (ADR-009) |
| Invité : non→oui après la date limite, lien personnel transféré, foyer | 1 (limite dite, ADR-009 §4) ; à reprendre au lot 3 |
| Porte : passage forcé, plusieurs moments/jours, mauvaise fête | 1 ✓ (ADR-009) |
| Aucun lien déjà envoyé ne casse ; rien du studio ne se sert encore | 2 ✓ (ce lot) |

## 9. Journal

### 2026-11-19 — Lot 2 livré (non commité, non déployé)

**Vérifié** :
- suite Python complète : **655 réussis, 1 échec** au premier passage — le
  défaut du lot 1 ci-dessous ; après correction, **658 réussis, 0 échec** ;
- `npm test` : **174 / 174**, trois passages de suite ; `npm run build` ;
  `npm audit` (complet et `--omit=dev`) : **0 vulnérabilité** ;
- migration 0056 aller-retour sur SQLite (base d'avant avec une carte, base
  neuve, descente) ;
- **14 mutations, 14 tombées** (`mutations_lot2.py`) : `carte` revenue dans
  l'événement, une route de génération revenue, le contrôle « invitations
  manquantes » revenu, la carte de la démo revenue, 0056 sans effet ou sans
  descente, planche ≠ passe, modules non entiers, nom dans le QR du passe,
  import local qui masque, promesse « carte au nom » livrée, `?modele=`
  repris, passe retiré de la liste.

**Défauts trouvés en chemin, corrigés :**
- **En production depuis le lot 1 (registre C, mais un 500)** : un
  `import journal` local dans `modifier_evenement` rendait `journal` local à
  toute la fonction. Un compte non approuvé qui allumait sa cagnotte sans
  toucher à la règle de la porte recevait une erreur 500, et l'admin n'était
  jamais prévenu (la cagnotte, elle, était enregistrée). `test_cagnottes_console`
  le voyait ; il était rouge depuis le lot 1, invisible parce que la suite
  complète de ce lot avait été interrompue (mémoire). Corrigé, et la classe
  de défaut est gardée par `tests/test_imports_locaux.py` (cinq ré-imports
  inoffensifs retirés au passage). **Correctif publiable seul** : voir les
  commandes de fin de lot.
- `test_qr_court::test_le_qr_a_l_ecran…` demandait le QR sans « oui » : rouge
  depuis le lot 1, même cause. Il répond « oui » d'abord.
- **Le banc jsdom** (`tests/ui/banc.mjs`) : trois fichiers de test
  écrivaient en parallèle le même `.bundle.cjs` — SyntaxError au hasard. Un
  paquet par processus, effacé après chargement.
- **Le contrôle de la veille « invitations manquantes »** cherchait
  `{code}_recto.png` quand la génération écrivait `{code}/recto.png` : toute
  fête avec des invités était signalée. Parti avec la génération.
- Les scripts de retouche écrits en Python sous Windows produisaient du CRLF
  (`.gitattributes` le normalise au commit ; remis en LF dans la copie).

**Non vérifié :**
- la migration 0056 sur **PostgreSQL** — commandes de fin de lot ;
- l'image Docker du backend **sans polices système** (le build vérifie les
  quatre polices du passe ; le passe n'a été produit que sur le poste) ;
- le conteneur `rendu` orphelin effectivement arrêté par
  `--remove-orphans` en production ;
- les pages d'univers et l'étape 1 **dans un vrai navigateur** après le
  retrait des sections (build et tests seulement) ;
- les **4 vulnérabilités « haute »** signalées par `npm ci` le 2026-11-17
  (ADR-009 §4) : non reproduites — l'ancien verrou, audité ce jour, donne 0
  aussi ; leur origine n'est pas établie (peut-être `rendu/`, parti).

### 2026-11-19 — Déployé en production (par Christian, depuis le VPS)

- `deployer.sh` puis `fumee.sh` : **54 réussis, 0 échoué**, dont « carte de
  démonstration du moteur retirée (404) » et « QR de démonstration servi ».
- **Migration 0056 sur PostgreSQL** : `\d evenements` ne porte plus aucune
  colonne `carte_`.
- **Conteneur `rendu`** : arrêté (`--remove-orphans`), absent de `docker ps`.
  Le réseau `convivio_rendu_net` restait : `docker network rm` donné, non
  confirmé à l'écriture de ces lignes.
- Le correctif de la cagnotte (import local de `journal`) est en production
  avec ce déploiement.
- **Reste à faire / non vérifié** : la suppression des images de carte
  générées (première commande fausse : parenthèses non échappées, rien n'a
  été supprimé ; commandes corrigées données) ; la requête des cagnottes
  activées depuis le 2026-11-18 sans que l'admin soit prévenu ; les pages
  d'univers et l'étape 1 dans un vrai navigateur.
- **Suite, le même jour** : réseau `rendu_net` retiré, images de carte
  supprimées, requête des cagnottes passée et traitée — confirmé par
  Christian (« les trois points sont faits »), chiffres non transmis.

### 2026-11-19 — Lot 3 : décision sur l'ouverture

Christian : l'enveloppe est retenue **pour le mariage** ; chaque type de
fête aura **sa propre animation d'ouverture**, à définir. Proposition
soumise sous forme de prototype avant tout code, **validée telle quelle par
Christian le même jour** (« excellente proposition, on se lance ») :

| Fête | Ouverture |
|---|---|
| mariage, fiançailles | l'enveloppe scellée aux initiales |
| anniversaire | la bougie qu'on souffle |
| baptême, naissance, prénatal | le voile qui se soulève |
| gala, concert, conférence | le rideau de scène |
| dot | le pagne qui se déplie (motif géométrique générique) |
| diplôme | le parchemin dénoué |
| hommage | aucune : une lumière, puis la carte, sans geste |
| retraite, réunion, association, autre | la carte directement (fondu) |

Règles communes : un seul geste (toucher, Entrée) ; « Passer » toujours
visible ; moins de deux secondes ; aucun son ; jouée à la première visite
seulement ; fondu simple si `prefers-reduced-motion` ; l'organisateur peut
choisir « la carte directement ».

### 2026-11-19 — Lot 3 livré (non commité, non déployé)

**Ce qui a été construit :**
- **`ambiances/ambiances.json`** (racine, lu par le serveur ET le site) :
  7 ambiances (couleurs, paire de polices Google Fonts, ornement), l'ambiance
  par défaut de chaque type et genre, les ouvertures validées, 3 formules
  d'accueil sans genre en 6 langues. **`backend/ambiances.py`** : la
  formule est RENDUE par le serveur pour chaque invité, dans sa langue (une
  seule écriture de la règle).
- **Migration 0057** : `evenements.ambiance`, `tete`, `formule`, `ouverture`,
  `infos_envoyees`, `infos_changees_le`. PATCH validé (réglage inconnu →
  400, rien d'écrit).
- **La page invité** (`invite/Invitation.jsx`, `Ouverture.jsx`, `page.css`,
  `ambiance.js`) : l'ouverture de la fête à la première visite (vrai
  bouton, « Passer », mouvement réduit), puis la carte selon la maquette ;
  plus de bloc d'infos pratiques ; trois liens (Programme, Lieux, Cagnotte ;
  Souvenirs après la fête). L'ambiance habille **tout** l'espace invité
  (claire → ivoire, sombre → nuit, puis ses couleurs et polices).
- **Le bandeau « mis à jour »** (`mises_a_jour.py`) : instantané au premier
  envoi ; un changement de date, d'heure ou de lieu APRÈS l'envoi s'affiche
  à l'invité qui l'a reçu avant ; pas à celui prévenu après.
- **L'étape 2** : ambiance, tête, formule (proposée / libre par langue /
  aucune), ouverture ; l'aperçu est la **vraie page** (`EspaceInviteAvec`)
  nourrie par `GET /apercu-invite` — la réponse exacte de `/api/rsvp` pour
  l'invité choisi (« Voir comme »), ou un invité d'exemple jamais
  enregistré. `.c2-tel`, `.c2-papier` et l'onglet « Papier » sont partis.
- **`/api/og`** : l'image de partage porte `?v=<empreinte de la photo>`
  (WhatsApp garde une adresse en cache).
- La démo (`/demo`) reçoit la vraie carte calculée par le serveur.

**Vérifié :** suite Python **694 / 694** ; `npm test` **187 / 187** ;
`npm run build` ; **17 mutations, 17 tombées** (`mutations_lot3.py`) ;
migration 0057 aller-retour sur SQLite ; contraste AA mesuré pour chaque
ambiance (texte/fond, accent/fond, bouton, texte/papier).

**Défauts trouvés en chemin :**
- Le test de purge (`test_api.py`) parcourt toute la base de test : une
  fête datée par un autre fichier tombait dans sa fenêtre. Les fêtes des
  tests de la page sont datées de 2031.
- Remplacer les moments recopie l'heure du premier moment sur la fête : le
  bandeau la comptait deux fois. Une fête à moments compare ses moments ; au
  niveau de la fête, la date seule.
- Le heredoc Bash a encore changé `\n` en saut de ligne (script de
  mutations) — piège connu, réécrit avec l'outil d'écriture.

**Limites dites :**
- L'**illustration d'ambiance** est un ornement typographique ; `/api/og`
  sans photo n'a donc pas d'image (carte « summary »). De vraies
  illustrations (fichiers versionnés) restent à dessiner.
- Les **noms d'ambiance** n'existent qu'en français et en anglais (repli
  anglais pour es, pt, ar, zh) ; les formules et les textes de la page sont
  en six langues.
- Le bandeau compare au **premier** envoi de la fête, pas à ce que chaque
  invité a reçu entre deux changements.
- Le pagne de la dot est un motif géométrique générique (choisi, dit).

**Non vérifié :**
- la migration 0057 sur **PostgreSQL** (commandes de fin de lot) ;
- les ouvertures sur un **vrai téléphone** (Android d'entrée de gamme, iOS) :
  fluidité, `transform` 3D de l'enveloppe et du pagne, mouvement réduit ;
- l'aperçu de l'étape 2 **dans un vrai navigateur** (le cadre qui contient
  l'ouverture `position: fixed`) ;
- l'arabe (RTL) et le chinois sur la page (polices de repli) à l'œil ;
- les traductions es, pt, ar, zh de `textes/page.js` : à relire par un
  locuteur.

### 2026-11-19 — Lot 3 déployé en production (par Christian, depuis le VPS)

- `deployer.sh` puis `fumee.sh` : **54 réussis, 0 échoué**.
- **Migration 0057 sur PostgreSQL** : les **17** fêtes portent les valeurs
  par défaut (`ambiance` vide = celle de leur type, `tete` « ornement »,
  `ouverture` « auto »).
- **Reste non vérifié** : les ouvertures sur un vrai téléphone (fluidité,
  seconde visite directe), l'étape 2 dans un vrai navigateur, l'arabe et le
  chinois à l'œil, la relecture des textes es/pt/ar/zh.

### 2026-11-19 — Lot 4 : décision sur les changements

Christian : après un changement de date, d'heure ou de lieu, **seulement
alerter l'organisateur** (pas de message proposé aux invités : le bandeau de
leur page les prévient déjà, et un envoi poserait la question du
consentement).

### 2026-11-19 — Lot 4 livré (non commité, non déployé)

**Ce qui a été construit** (`backend/carte_importee.py`, migration 0058,
`orga/creation/MaCarte.jsx`) :
- **Import** JPG, PNG, WEBP, HEIC (`pillow-heif`), PDF (`pypdfium2`, choix
  de la page, 20 pages au plus), recto et verso facultatif ; toujours
  **réencodé** en JPEG neuf (l'EXIF, dont la position GPS, ne passe pas ;
  l'orientation du téléphone est appliquée) ; 20 Mo au plus ; nom de
  fichier = empreinte du contenu (une carte remplacée change d'adresse).
- **Avertissements sans blocage** : image petite (< 1000 px de petit côté),
  **QR déjà présent** (détecté en local par `zxing-cpp`, 1,1 Mo de roue sans
  bibliothèque système — OpenCV ~60 Mo, pyzbar exige libzbar) : « il n'ouvre
  pas l'entrée » ; **moments différents selon les groupes** : conseil d'une
  carte sans programme.
- **Visibilité** dite à l'import (toute personne qui a le lien) ; image
  servie avec `noindex`, seulement si confirmée ; modération existante
  appliquée à l'import ; purge RGPD avec la liste des invités (déjà : tout
  `{evenement}/` sauf la galerie) ; clause ajoutée aux conditions (fr, en).
- **Confirmation (D7)** : « votre carte indique-t-elle bien… ? » ; date et
  copie des date/heure/lieux gardées ; sans confirmation, la tête
  « importee » est refusée (409) ; remplacer ou retirer la carte annule la
  confirmation et rend l'ornement aux invités.
- **Alerte à l'organisateur** (décision du 2026-11-19) : à l'étape 2 et sur
  le tableau de bord de la fête, « votre carte importée indique sans doute
  encore… » avec l'ancienne et la nouvelle valeur. Les invités, eux, ont le
  bandeau du lot 3.
- **Page invité (D5)** : la carte en tête (recto, « Voir le verso »), ni les
  prénoms ni la phrase répétés à l'œil ; le texte reste dans la page pour
  les lecteurs d'écran ; texte alternatif « Carte d'invitation : … ».
- **Aperçu WhatsApp** : la carte recadrée en 1200 × 630 à la hauteur choisie
  (curseur « la bande montrée ») ; l'adresse change avec la carte et le
  cadrage.

**Vérifié :** suite Python **712 / 712** ; `npm test` **188 / 188** ;
`npm run build` ; **14 mutations, 14 tombées** (`mutations_lot4.py`) ;
migration 0058 aller-retour (la descente rend l'ornement aux têtes
« importee ») ; roues manylinux Python 3.11 des trois bibliothèques
présentes (vérifié par `pip download`), et leur import est vérifié au build
de l'image.

**Limites dites :**
- « Une carte par groupe d'invités » (D7) n'est **pas faite** : l'import
  conseille une carte sans programme quand les moments diffèrent.
- Pas de bouton « signaler » sur la carte pour un invité : retrait par
  l'organisateur, ou sur demande par le formulaire de contact (dit ainsi
  dans les conditions).
- La détection de QR ne lit que les QR nets ; un QR très petit ou déformé
  peut passer sans avertissement (c'est un avertissement, pas un garde-fou :
  la porte, elle, ne reconnaît que ses propres QR signés).
- La clause des conditions n'existe qu'en français et en anglais, comme le
  reste de la page des conditions.
- Lecture automatique du texte d'une carte importée : hors de ces lots.

**Non vérifié :**
- la migration 0058 sur **PostgreSQL**, et le **build de l'image** avec les
  trois nouvelles roues (commandes de fin de lot) ;
- un vrai HEIC d'iPhone et un vrai PDF Canva (les tests fabriquent les
  leurs) ;
- l'import depuis un téléphone (sélecteur de fichiers, HEIC) ;
- l'aperçu WhatsApp réel avec une carte importée.

### 2026-11-19 — Lot 4 déployé (par Christian, depuis le VPS)

- `fumee.sh` : toutes les vérifications affichées sont vertes (la ligne de
  total n'a pas été transmise), dont la démo, l'aperçu de création, les
  en-têtes de sécurité et la carte du moteur retirée (404).
- **Migration 0058 sur PostgreSQL** : vérifiée — 17 fêtes, 17 sans carte
  importée (colonne présente, vide).
- **Les trois bibliothèques** (`pillow-heif`, `pypdfium2`, `zxing-cpp`)
  s'importent dans le conteneur de production : vérifié.
- **Reste non vérifié** : un vrai HEIC d'iPhone, un vrai PDF Canva, l'import
  depuis un téléphone, l'aperçu WhatsApp d'une carte importée.

### 2026-11-19 — Chantier « référencement » livré (non commité, non déployé)

Christian a ouvert les trois chantiers « hors de ces lots » ; ils se font
un par un, dans cet ordre : référencement, pilote mesuré, lecture du texte
d'une carte importée.

**Construit :**
- `frontend/public/robots.txt` (pages privées en `Disallow`, ligne
  `Sitemap`) et `sitemap.xml` (15 pages publiques) ; le rideau de Caddy les
  laisse passer (servis même en maintenance).
- **`X-Robots-Tag: noindex, nofollow`** posé par Caddy sur toutes les pages
  privées (`@prive` : `/i/`, `/e/`, `/rsvp/`, `/f/`, `/api/`, `/compte`,
  `/scan/`…). robots.txt demande ; l'en-tête est respecté même quand un
  moteur arrive par un lien partagé.
- **Un titre et une description par page publique**, en six langues
  (`textes/seo.js`), posés par `TitrePage` (App.jsx) ; les pages privées
  s'appellent « Convivio » et reçoivent aussi `<meta name="robots"
  content="noindex">`.
- `fumee.sh` vérifie en production robots.txt, sitemap.xml et l'en-tête
  noindex d'une invitation ; le RUNBOOK_OPS décrit la Search Console.
- Nettoyage du lot 2 : `frontend/public/modeles/` (16 vignettes de la
  galerie retirée) et son passage dans le rideau.

**Vérifié :** `npm test` 195 / 195 ; `npm run build` (les deux fichiers sont
dans `dist/`) ; Caddyfile validé par `caddy validate` (image caddy:2-alpine) ;
**7 mutations, 7 tombées** (page privée dans le plan, tout indexable,
invitations sans noindex, robots.txt sous le rideau, description gardée,
titre chinois manquant, API autorisée aux robots).

**Non vérifié / à faire par Christian :** la Search Console (vérification
DNS, soumission du plan, inspection d'une adresse privée) — RUNBOOK_OPS ;
l'en-tête réel en production (fumee.sh le dira) ; les traductions es, pt,
ar, zh des titres à relire.

### 2026-11-19 — Référencement déployé ; décision pour la lecture des cartes

- `deployer.sh` puis `fumee.sh` : **58 réussis, 0 échoué**, dont la nouvelle
  section : robots.txt et sitemap.xml servis sous le rideau, robots.txt
  annonce le plan, une invitation porte `noindex`.
- **Décision de Christian** pour le chantier « lecture du texte d'une carte
  importée » : **Tesseract, sur notre serveur** (la carte ne quitte jamais
  Convivio ; image plus lourde, lecture moyenne des écritures manuscrites).
  Un assistant seulement : il propose, l'organisateur décide.

### 2026-11-21 — Chantier « pilote mesuré » livré (non commité, non déployé)

**Construit :** `backend/pilote.py` et la vue « Pilote » de la console
(`frontend/src/console/Pilote.jsx`). Pour chaque fête du pilote : passage de
l'étape 2 et choix de carte (ambiance, tête, formule, ouverture) ; invitations
envoyées, ouvertes ; réponses (oui, non), **taux de réponse rapporté aux
invitations parties**, délai médian envoi → réponse ; entrées scannées,
passages forcés, entrées hors ligne ; un total sur l'ensemble. Une fête entre
ou sort du pilote depuis la console (recherche par adresse du compte ou
identifiant), chaque geste au journal (`pilote_entree`, `pilote_sortie`).
Migration 0059 (`evenements.pilote`, faux pour toutes les fêtes existantes).

**Des comptes, aucun nom** : le pilote mesure le produit, pas les invités
(test dédié). Réservé à l'administrateur (404 pour les autres). L'accord de
l'organisateur se recueille hors du produit (RUNBOOK_OPS).

**Vérifié :** suite Python **717 / 717** ; `npm test` 195 / 195 ;
`npm run build` ; migration 0059 aller-retour ; **5 mutations, 5 tombées**.

**Non vérifié :** la migration 0059 sur PostgreSQL ; la vue « Pilote » dans
un vrai navigateur (pas de test d'écran pour la console).

### 2026-11-22 — Chantier « lecture d'une carte importée » livré (non commité, non déployé)

**Construit :** `backend/lecture_carte.py` et la route
`POST /api/evenements/<id>/carte-importee/lire`. Tesseract lit la carte
(recto et verso) **sur le serveur**, dans les langues de la fête plus
l'anglais ; le texte lu est analysé (dates en français, anglais, espagnol,
portugais et en chiffres ; heures « 15h30 », « 19 heures », « 3:30 pm » ;
lignes de lieu par mots-clés) puis **comparé** à ce que sait Convivio (date,
heures des moments, lieux). Dans « Ma propre carte » : « Lire ma carte et
comparer » affiche, par ligne, « la carte dit la même chose », « la carte dit
…, Convivio dit … » ou « rien trouvé (à vérifier à l'œil) ». Seule action
offerte : « Reprendre la date de la carte », d'un geste de l'organisateur.

**Ce qu'il garantit :** la carte ne quitte pas Convivio ; **le texte lu
n'est pas enregistré** ; rien n'est rempli sans geste (test et mutation) ;
Tesseract absent → 503, la confirmation reste possible à la main.
Image Docker : `tesseract-ocr` et les six langues (fra, eng, spa, por, ara,
chi_sim), vérifiées au build (`tesseract --list-langs`).

**Défauts trouvés en écrivant :** « juin 2031 » lu aussi comme « 20 juin » ;
« 3:30 pm » lu 3 h 30 ; « 3 hôtels » aurait été 3 h. Corrigés, chacun gardé
par un test.

**Vérifié :** suite Python **724 réussis, 1 sauté** (la lecture réelle, sans
Tesseract sur le poste) ; **lecture réelle dans un conteneur Debian**
(`python:3.11-slim` + Tesseract, comme l'image) : cartes d'essai française,
anglaise et espagnole — date, heures et lieu retrouvés ; `npm test` 198 / 198 ;
build ; **6 mutations, 6 tombées**.

**Limites dites :** écritures manuscrites et polices très ornées mal lues ;
dates en toutes lettres non comprises ; l'arabe et le chinois sont LUS par
Tesseract mais leurs dates ne sont pas encore analysées (formats propres à
ces langues) ; les lieux sont repérés par mots-clés (« Mairie », « Église »,
« Salle »…), un lieu sans mot-clé passe.

**Non vérifié :** une vraie carte Canva ou manuscrite ; le temps de lecture
sur le VPS (quelques secondes par face attendues) ; le build réel de l'image
avec Tesseract (commandes de fin de chantier).

### 2026-12-01 — Avant de lever le rideau : les promesses démenties

**Décision de Christian :** retirer la page d'attente (RUNBOOK_OPS §7).

**Trouvé avant :** sept textes (fr + en) promettaient encore ce que le
recentrage a retiré. Cinq disaient que « le QR code au dos » de la carte
servait de billet d'entrée ou de moyen de répondre (`ccm.inv.3t`,
`aide.r.papier`, `gi.notePapier`, `ub.q.1r`), ce que contredit la D1 de
l'ADR-009. `c2.photoAide` plaçait la photo « au dos de la carte » (elle est
en tête de la page invité). `lf.chapeau` promettait un fil « gardé pour
toujours », alors que `purge_rgpd.py` efface les photos 13 mois après la fête.

**Corrigé :** le papier dit maintenant la vraie voie. L'organisateur note la
réponse, puis, après le « oui », imprime la carte d'entrée depuis la liste
des invités (`po.passe`). Le fil est « à télécharger pour le garder ».
**Garde-fou :** `tests/textes.test.mjs`, « aucun texte ne promet un QR au dos
de l'invitation ni une conservation sans fin ». Il parcourt les six paquets
publics.

**Vérifié :** `textes.test.mjs` 11 / 11 ; **3 mutations, 3 tombées**
(`ccm.inv.3t`, `ub.q.1r`, `lf.chapeau` remis à l'ancien texte, puis
restaurés).

**Non vérifié :** la suite `npm test` complète. Dans le bac Linux, les 7
fichiers du banc jsdom ne démarrent pas, car `node_modules` est installé pour
Windows (esbuild win32). Les 170 autres tests passent. À relancer sur le
poste. Les autres points de `docs/REVUE_TEXTES_SITE.md` §1 n'ont pas été
revus un par un, sauf le texte provisoire des artisans, qui est déjà corrigé.

### 2026-12-02 — Le rideau est levé (par Christian, depuis le VPS)

Fait avant de lever le rideau : les textes corrigés sont en production
(commit `38ef1f9`). La copie hors-site des sauvegardes a été rétablie : elle
était absente depuis 100 jours, voir RUNBOOK_OPS §3. Le serveur a été
redémarré (noyau) et `verifier_serveur.sh` donne 17 bons sur 17.

`rm maintenance/ACTIVE`, puis `fumee.sh` : **41 réussis, 0 échoué**.
L'accueil répond 200, et le référencement (robots, plan du site, `noindex`
sur les invitations), la sécurité, les notifications et la démonstration
sont tous au vert.

**Non vérifié :** le parcours complet sur deux vrais téléphones (création,
« oui », carte d'entrée, scan, mode avion), encore jamais fait (voir
ADR-009) et à faire AVANT la première fête réelle. Restent aussi la Search
Console, `CARTON_ACTIF` et `LIVRAISON_PRO_ACTIF` à confirmer dans `.env`, et
le courriel aux inscrits de la liste d'attente.

### 2026-12-02 — La phrase des mariés n'était centrée sur aucune invitation (non commité)

**Trouvé** en regardant le site ouvert. Sur la démonstration, la phrase « Nous
unissons nos vies… » était collée sous les prénoms (0 px d'espace) et décalée
vers la gauche : de 92 px sur ordinateur, de 33 px sur un téléphone de
390 px. Elle n'était pas centrée sur la page de l'invité. Le bandeau de la
démonstration, lui, s'affichait en partie en Times New Roman.

**Cause.** La remise à zéro `.cv-page h1, h2, h3, p { margin: 0 }` pèse
(0,1,1) et battait toute règle d'une seule classe (0,1,0), dont
`.pg-phrase { margin: 0 auto 20px }`. Un inventaire du code relève 58 classes
dans ce cas. La plupart demandaient elles-mêmes `margin: 0`, mais une
vingtaine portaient une vraie marge, écrite et jamais appliquée : `pg-*`
(la page invité), `iv-note`, `fe-resume`, `fe-sur`, `fe-annonce`,
`fe-legende`, `cvc-*` (la console), `mm-compte`, `dm2-titre`, `leg-h3`… Même
piège pour `.cv-portail h2`. Le bandeau, rendu HORS de `.cv-page`, n'héritait
d'aucune police.

**Corrigé :** `:where(.cv-page) :where(h1, h2, h3, p)` et
`:where(.cv-portail) :where(h2)` (`ui/convivio.css`) : la remise à zéro reste
la valeur par défaut, mais la moindre classe l'emporte. `.iv-demo` porte
désormais sa police. **Garde-fou :** `tests/cascade.test.mjs` refuse toute
remise à zéro de marges sur des balises qui pèse plus qu'une classe dans
`ui/`, et exige que la phrase se centre et que le bandeau ait sa police.
**5 mutations, 5 tombées** : l'ancienne règle, le portail lourd, une règle à
moitié enveloppée, la phrase non centrée, le bandeau sans police.

**Vérifié dans un vrai Chromium** (celui de Christian, sur la production, avec
la règle remplacée dans la page et mesurée avant et après) :
- démonstration : phrase centrée (écart de 0 px), 12 px sous les prénoms,
  14 px entre la formule et les prénoms, bandeau en Outfit, sur ordinateur et
  à 390 px ;
- réponse et cagnotte de la démonstration : seule la note sous le bouton
  remonte de 4 px, comme elle l'avait été écrite ; programme : rien ne bouge ;
- les 15 pages publiques, en 1280 px et en 390 px : **aucune marge ne
  change**, aucun débordement horizontal.
- `npm test`, hors banc jsdom : 162 sur 162.

**Non vérifié :** l'espace organisateur, la console et l'administration (il
faut être connecté). La vingtaine de marges listées plus haut s'y appliquent
désormais, toutes petites (2 à 18 px, et -12 px pour l'annonce du plan de
table) : à regarder une fois connecté. Le banc jsdom (7 fichiers) tourne sur
le poste de Christian, pas ici. Enfin, **le même piège existe pour les
liens** (`.cv-page a { color }`) ; on n'y a pas touché, aucun défaut n'ayant
été vu.

### 2026-12-02 — La vitrine : aucun plancher d'invités, aucune fausse vérification (non commité)

**Décisions de Christian**, prises après une revue du site ouvert :

1. « Pensé pour les fêtes de 200 à 1 000 invités » (`acc.jourj.taille`)
   devient **« De la fête intime à 1 000 invités. »** (en : « From intimate
   gatherings to 1,000 guests. »). L'ancienne phrase écartait la plupart des
   mariages (80 à 150 invités) et contredisait la formule Essentiel, « pour
   une fête intime ».
2. Les trois fiches d'artisans **inventées** de l'accueil ne portent plus le
   badge vert « Artisan vérifié » ni le bouclier. À la place, une étiquette
   neutre : **« Exemple »** (`acc.art.badgeExemple`, `.acc-artisan__exemple`).
   Elles apparaissaient sous un titre qui promet des artisans « vérifiés par
   l'équipe Convivio ». Le badge « vérifié » reste à l'annuaire réel, qui ne
   montre que les fiches vérifiées par le serveur. Les pages des fêtes, elles,
   disaient déjà « Fiches d'exemple. » et n'avaient pas de badge.

**Garde-fous :** `tests/textes.test.mjs` refuse désormais un plancher de 200
invités dans les six paquets publics. `tests/exemples.test.mjs` refuse le
bouclier et tout texte « vérifié » ou « verified » sur une fiche d'exemple de
l'accueil. **5 mutations, 5 tombées** : le bouclier revenu, « vérifié » en
français, « verified » en anglais, et l'ancienne phrase en français puis en
anglais.

**Vérifié :** `npm test` hors banc jsdom, 163 sur 163. L'étiquette a été
regardée dans Chrome, simulée sur la page de production : discrète, lisible.

**Non vérifié :** le banc jsdom (sur le poste de Christian). Le rendu réel
après déploiement.

### 2026-12-02 — Essai de bout en bout en production (compte de Christian)

Fête d'essai « Test Claude & Awa » (brouillon, non payée, rien d'envoyé),
avec deux invités fictifs SANS contact : Camille (accompagnant autorisé) et
Jules (sans réponse). Les liens d'invité ont été lus par l'API de
l'organisateur. Le lot 1 est bien en production : la phrase est centrée et
il y a 12 px sous les prénoms.

**Ce qui tient :** la création en 4 étapes, avec la politique de la porte
dès l'étape 1 ; l'aperçu, qui est la vraie page ; l'ambiance appliquée en
direct ; l'enveloppe à la première visite seulement ; le consentement
exigé pour une allergie, avec un résumé d'erreur relié au champ ;
`qr.png` à 403 (`sans_reponse`) avant le « oui » et à 200 après ; le
retour à 403 après « Ni moi, ni Lina », puis à 200 après un nouveau « oui » ;
le tableau de bord à jour (1 acceptée, 2 places ; 1 sans réponse) ; le passe
imprimable à 200 (PDF) pour Camille et à 409 pour Jules ; le paiement exigé
avant tout envoi (49 $CA, non payé).

**Défauts trouvés, du plus grave au plus léger :**
1. **Registre A.** Caméra refusée ou absente au scanner : l'écran d'erreur
   (`jj-resultat--refus`, état `erreur`) recouvre la page et n'offre que
   « Réessayer ». « Chercher un nom » n'est proposé que pour les états
   `invalide` et `deja` (`jourj/Scan.jsx`, l. 105). L'accueil reste bloqué
   alors que la recherche par nom est précisément le recours. Le détail du
   navigateur, « Permission denied », s'affiche en anglais, sans dire
   comment autoriser la caméra.
2. **Changer d'avis après un « oui ».** Aucun bouton ne mène à la page
   d'absence (`/i/…/absent`) : « Modifier ma réponse » rouvre le formulaire
   du « oui ». La page existe et fonctionne, mais on n'y arrive qu'en
   tapant l'adresse.
3. `qr.png` part avec `Cache-Control: private, max-age=300`. Après un
   « non », le navigateur ressert l'ancienne image pendant 5 minutes. Ce
   n'est pas une brèche (la porte juge la réponse, pas l'image), mais c'est
   contraire à l'ADR-009 (« le QR gardé est effacé »). `no-store`
   suffirait.
4. Le bouton « Rejouer l'ouverture » de l'étape « La carte » s'affiche
   avec le style par défaut du navigateur (gris, carré).
5. « 1 invités dans 1 groupes » : le pluriel est faux pour 1.

**Non vérifié :** le scan avec une vraie caméra ; le paiement réel et
l'envoi ; le hors-ligne de la porte ; l'arrivée pointée (aucune arrivée n'a
été enregistrée). La fête d'essai reste dans le compte : à supprimer par
Christian.

### 2026-12-02 — Les cinq défauts de l'essai, corrigés (non commité)

1. **Scanner, caméra en panne** (`jourj/Scan.jsx`, `scan/useScanneur.js`,
   `scan/camera.js`). L'écran de panne propose d'abord **« Chercher un
   nom »** (le focus y va), puis **« Réessayer la caméra »**, qui relance
   vraiment la caméra grâce à un compteur `essaiCamera` dans les
   dépendances de l'effet. Avant, « Réessayer » fermait l'écran sans rien
   relancer. L'erreur du navigateur est classée (`refusee`, `absente`,
   `occupee`, `autre`) puis dite en mots de l'accueil
   (`jj.camera.*`) : plus jamais « Permission denied ».
2. **Changer d'avis** (`invite/Invitation.jsx`, `invite/Reponse.jsx`).
   Après un « oui », la carte offre « Je ne pourrai plus venir », qui
   mène à `/absent`. Après un « non », elle offre « Finalement, je serai
   là », qui mène à `/reponse`. Le formulaire du « oui », rouvert par
   quelqu'un qui a déjà dit oui, offre aussi « Je ne pourrai plus venir ».
3. **`qr.png` en `no-store`** (`app.py`). Le hors-ligne n'en dépendait pas :
   la carte d'entrée garde sa propre copie (localStorage) et l'efface
   elle-même.
4. **`button.cr-lien`** (`creation.css`) : fond, cadre et habit du
   navigateur retirés. La règle corrige cinq boutons : « Rejouer
   l'ouverture », et dans « Ma propre carte » Retirer, Lire ma carte et
   Reprendre la date.
5. **Le nombre s'accorde** (`logique.js`, `cleNombre`, avec
   `Intl.PluralRules`) : « 1 invité dans 1 groupe », et en français
   « 0 invité ».

**Vérifié :** **15 mutations, 15 tombées** (scanner 5, changer d'avis 4,
`no-store` 1, bouton 2, pluriel 3). `npm test` **254 sur 254, banc jsdom compris** : il tourne
désormais aussi dans le bac Linux (esbuild Linux hors du dépôt, voir
CLAUDE.md). Backend **838 réussis**.

**Non vérifié :** `npm run build` dans le bac (Rollup n'y a que son binaire
Windows ; le build Docker de `deployer.sh` le fera) ; les écrans en vrai sur
téléphone après le déploiement. **Trouvé en passant, non corrigé :**
`tests/test_fil.py` (l. 181) emploie une f-string imbriquée avec les mêmes
guillemets, qui n'existe qu'à partir de Python 3.12. Sous Python 3.11 (la CI
et l'image Docker), ce fichier ne se charge pas du tout.

### 2026-12-02 — Essai de la délégation du scan, en production

Sur la fête d'essai, avec deux clés créées puis reprises. **Ce qui tient :**
la clé s'ouvre par son lien (« On vous confie l'accueil des invités »),
avec la liste téléchargée pour le hors-ligne ; l'écran de panne caméra
corrigé est bien en production ; Jules (sans réponse, règle « avertir »)
donne l'écran ambre « À vérifier », avec son nom, la raison, « Laisser
entrer » et « Ne pas faire entrer » ; Camille donne « Combien de
personnes ? » (2), puis « Bienvenue, 2 personnes », et le serveur compte
1 arrivée ; présentée une seconde fois, elle donne « Déjà entré ou entrée,
à 07:24 » ; côté organisateur, la clé est « liée à un téléphone, vue il y
a 3 minutes » ; une clé reprise ne laisse plus rien passer.

**Défauts trouvés :**
1. **Compteur en retard** (`scan/useScanneur.js`, `finaliser`). Une entrée
   confirmée EN LIGNE n'est pas notée sur l'appareil (seul le hors-ligne
   écrit `kDone`), et `recompter(porte)` relit une liste d'avant l'entrée.
   Le compteur reste à « 0 sur 2 » et la recherche n'affiche pas « déjà
   entré » jusqu'au rafraîchissement suivant (2 minutes). Le serveur, lui,
   refuse bien le doublon.
2. **Clé reprise, mauvais message.** L'agent voit « Invitation non valide —
   Accès scanner invalide », avec le conseil de chercher le nom : il croit
   que l'invité est en cause. Il faudrait dire « Votre clé a été reprise
   par l'organisateur » et arrêter le scan.
3. La recherche par nom garde le texte de la recherche précédente
   (« JulesCamille », aucun résultat).

**Constats sans défaut :** le code PIN est l'ancien chemin (`/scan/:id`) ;
il n'est plus montré à l'organisateur, et seules les clés sont proposées.
Après paiement, le scan exige la formule Signature (`droits.py`) : une fête
payée en Essentiel ne scanne pas, même par l'organisateur (avant paiement,
tout est ouvert pour l'essai). Les liens d'invité sans signature sont
acceptés jusqu'au 2027-03-31 (`LIENS_NON_SIGNES_JUSQU_AU`), pour les codes
forts seulement. Aucune invitation réelle n'ayant été envoyée, cette
fenêtre peut être fermée dès maintenant.

### 2026-12-02 — Les trois défauts de la délégation, corrigés (non commité)

1. **Le compteur suit l'entrée** (`scan/useScanneur.js`). Une entrée
   confirmée en ligne est notée sur l'appareil (`noterEntree`), comme une
   entrée hors ligne. Le compteur passe à 1 tout de suite, et la recherche
   marque « déjà entré ». Un « déjà entré » répondu par le serveur est noté
   lui aussi.
2. **L'accès de l'agent, dit comme tel.** Le serveur joint une `raison` à
   ses 403 du scanner (`app.py`, `_refus_scanner` : `cle_reprise`, `jeton`,
   `formule`) ; `scan/acces.js` les reconnaît. L'écran dit « Votre accès à
   l'accueil est fermé », puis la cause et « L'invité n'est pas en cause »,
   avec un seul geste, « Compris ». Le rafraîchissement de la liste l'apprend
   aussi, et une panne de caméra ne recouvre jamais cet écran.
3. **La recherche par nom repart vide** à chaque ouverture (`jourj/Scan.jsx`).

**Vérifié :** **8 mutations, 8 tombées** (6 dans l'écran, 2 dans le
serveur). `npm test` **258 sur 258**, banc jsdom compris ; backend **838
réussis** (sans `test_fil.py`, voir plus haut).

**Non vérifié :** la raison `formule` n'a pas de test propre : il faudrait
une fête payée en Essentiel. Le passage par un vrai téléphone après le
déploiement reste à faire. Une mutation du lot a d'abord été lancée puis
interrompue, ce qui a laissé une mutation dans le code ; elle a été repérée,
retirée, et le lot entier relancé jusqu'au bout.

### 2026-12-02 — Les trois restes (non commité)

1. **`tests/test_fil.py` se charge de nouveau sous Python 3.11.** Une
   f-string imbriquée avec les mêmes guillemets (Python 3.12+) a été écrite en
   deux temps : ses **22 tests** ne tournaient plus en CI. **Garde-fou :**
   `tests/test_syntaxe_311.py` vérifie chaque fichier Python du backend
   (racine, tests, migrations). Avant Python 3.12, il les compile ; à partir de
   3.12, il relit les jetons des f-strings. Il ne parcourt plus `storage/`, qui
   lui coûtait près de deux minutes. Mutation : la ligne fautive remise, le
   test tombe.
2. **Les liens d'invité sans signature ne s'ouvrent plus** (`config.py` :
   `LIENS_NON_SIGNES_JUSQU_AU` vide par défaut, au lieu du 2027-03-31). Aucun
   vrai invité n'a reçu de lien non signé. `docker-compose.prod.yml` ne passe
   pas cette variable : le défaut s'applique au déploiement, sans rien changer
   dans `.env`. Test : `test_par_defaut_aucun_lien_non_signe_n_ouvre`.
   Mutation : l'ancienne date remise, le test tombe.
3. **La raison `formule` a son test** : une clé ouverte pendant l'essai, puis
   la fête payée en Essentiel, donne 403 avec la raison `formule`. Mutation :
   `jeton` à la place de `formule`, le test tombe.

**Vérifié :** backend **1 081 réussis**, les 61 fichiers de tests compris
(dont les 219 vérifications de syntaxe). **3 mutations, 3 tombées.**

**Non vérifié :** la branche Python 3.12+ du garde-fou de syntaxe (le bac est
en 3.10 ; c'est le poste de Christian qui la fera tourner).

**Trouvé par Christian sur son poste (Python 3.13), le même jour :** sur les
1 078 tests, la branche 3.12+ du garde-fou en fait échouer un seul, celui de
son propre exemple. L'exemple « correct » réemployait lui-même le guillemet
extérieur : c'était un second piège, invisible en 3.10. Corrigé avec trois
vrais exemples valides en 3.11. Les tests du garde-fou sur les vrais fichiers
passaient déjà en 3.13. Les trois échecs de `test_carte_importee.py`
viennent du poste, pas du code : `pillow_heif` et `zxing-cpp` y manquent,
alors qu'ils sont dans `requirements.txt` et dans l'image. L'ancienne
redirection `/rsvp/<fête>/<code>` (`Passerelles.jsx`) mène désormais à
« lien à renouveler » ; aucun lien de ce genre n'a été envoyé.

### 2026-12-02 — Deux défauts vus en filmant la vidéo de présentation (non corrigés)

Les captures de la vidéo (OpenMontage, projet `convivio-la-lanterne`) ont
été faites dans un vrai Chrome, sur `/demo` et l'accueil en production, puis
sur le code du dépôt en local (base jetable). Deux défauts sont apparus :

1. **Un cadre blanc de 8 px autour de toutes les pages** (registre B).
   Symptôme : à 390 px comme à 1440, une bordure blanche entoure la page
   invité, l'accueil, la connexion. Cause : aucune règle ne remet à zéro la
   marge par défaut de `<body>` (le navigateur met 8 px) ; `grep` ne trouve
   aucun `body` dans les feuilles de style du site. Les captures de la vidéo
   l'effacent ; le site doit être corrigé **avant** la diffusion.
2. **Le scanner relit le QR juste après « Bienvenue »** (registre A).
   Symptôme : QR lu, « Combien de personnes ? », l'agent touche « 2 » :
   « Bienvenue » s'affiche puis devient aussitôt « Déjà entré ou entrée »
   (en orange) si l'invité tient encore son téléphone devant la caméra.
   Cause probable (`scan/useScanneur.js`, `traiter`) : l'anti-rebond de
   1,2 s part de la PREMIÈRE lecture, pas de la fin de l'entrée ; et entre
   le « 2 » et « Bienvenue », l'écran de la caméra revient un instant. À la
   porte, l'agent croirait à un doublon. Vu avec une caméra simulée qui
   filme le vrai QR ; pas encore reproduit sur un téléphone.

**Non vérifié :** ni l'un ni l'autre n'est corrigé ; le second n'a pas de
test qui le montre.

### 2026-12-03 — Le cadre blanc, corrigé (non commité)

Cause trouvée : la marge de `<body>` était remise à zéro par le `CssBaseline`
de MUI monté dans `main.jsx` ; il est parti avec les textes publics du
2026-11-24 (`711c697`) et rien ne l'a remplacé. Le cadre blanc était donc là
depuis neuf jours. Correctif : `html, body { margin: 0; }` en tête de
`ui/convivio.css`, avec le pourquoi.

Garde-fou : `tests/cascade.test.mjs` exige qu'une feuille importée par
`main.jsx` pose `body { margin: 0 }`. **2 mutations, 2 tombées** (règle
réduite à `html`, puis marge remise à 8 px).

**Vérifié :** frontend **259 réussis** sur le poste de Christian (Node 22,
banc jsdom compris) ; dans le bac, l'import de jsdom prenait 108 s ce jour-là,
d'où la suite lancée sur le poste. Dans un vrai Chrome (Vite, code du dépôt) :
accueil et connexion à 390 et 1440 px, marge de `body` à 0, le contenu
touche le bord.

**Non vérifié :** en production (après déploiement : `fumee.sh`, puis un
coup d'œil à `/demo` sur un téléphone). Le second défaut (le scanner qui
relit le QR) reste ouvert.

### 2026-12-03 — Le scanner ne relit plus le QR après « Bienvenue » (non commité)

Deux causes, deux corrections (registre A) :

1. **La question se fermait avant la réponse du serveur.** `choisirPresents`
   effaçait « Combien de personnes ? » puis attendait `finaliser` : le temps
   de l'aller-retour, l'écran de la caméra revenait, et la caméra acceptait
   de nouveau des lectures. La question reste désormais jusqu'à la réponse ;
   `envoiRef` empêche qu'un « 2 » tapé deux fois inscrive deux entrées.
2. **Un QR resté dans le champ était relu.** La caméra lit 24 images par
   seconde ; le seul garde était un anti-rebond de 1,2 s compté depuis la
   première lecture. Nouveau module `scan/relecture.js` (`lecteurCamera`) :
   le même texte de QR est ignoré tant qu'il reste dans le champ et 2,5 s
   après sa dernière apparition ; un autre QR passe aussitôt. La recherche
   par nom n'est pas filtrée (geste volontaire de l'agent).

Garde-fous : `tests/scan-relecture.test.mjs` (6 tests, dont le branchement
de la caméra sur le filtre) et `tests/porte-ui.test.mjs` (la question reste
pendant l'appel ; une seconde touche n'inscrit rien). **6 mutations, 6
tombées.**

**Vérifié :** frontend **266 réussis** sur le poste de Christian. Dans un
vrai Chrome, sur le code du dépôt en local, avec une caméra simulée qui
filme le vrai QR **sans jamais le baisser** (la condition du défaut) : QR
lu → « Combien de personnes ? » → « 2 » → « Bienvenue », qui tient 5 s,
sans retour de la caméra entre les deux.

**Non vérifié :** sur un vrai téléphone, à la porte (à faire au prochain
essai à deux téléphones).
