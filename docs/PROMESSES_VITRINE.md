# Les promesses de la vitrine, confrontées au code (recensement du 2026-11-23)

Demande de Christian : « le site annonce des fonctionnalités qui ne sont pas
implémentées ; il faut les recenser et les rendre fonctionnelles, après on
établira le SEO ». Méthode : toutes les phrases françaises des pages
publiques (`textes/accueil, comment, tarifs, autres, univers, artisans,
lefil, aide, seo`) lues une à une, puis cherchées dans le code (backend et
frontend, hors textes et tests).

Le registre `frontend/src/vitrine/promesses.js` (ADR-006 §8) existait, mais
il est **figé au 2026-11-09** : il marque « à construire » des fonctions
livrées depuis (courriel, relances, programme par invité, carte au nom,
langues), et il ignore une quinzaine de phrases de la vitrine. Il sera remis
à jour avec ce recensement.

Bon à savoir : le **rideau** est baissé, les pages de la vitrine répondent
503. Aucune de ces promesses n'est vue du public aujourd'hui : la règle de
l'ADR-006 (la vitrine ne s'ouvre que quand chaque promesse est livrée) tient
encore.

## 1. Livrées (trace vérifiée dans le code)

Réponses, menus et allergies · plan de table · QR signé, scan hors ligne,
plusieurs portes, table affichée au scan (`porte_base.py`) · import Excel
avec doublons (`imports.py`) · envoi par courriel (`envoi_courriel.py`) ·
relances, veille et lendemain automatiques (`rappels_auto.py`) · programme
par invité, plusieurs cérémonies (`moments.py`) · carte au nom de l'invité
et six langues (lot 3) · mur de souvenirs, photographe qui livre, rappel un
an après · album en un fichier (`souvenirs.zip`) · cagnotte multidevise et
paiement mobile · salons du fil, publications validées avant de paraître ·
mur affiché dans la salle (`orga/MurSalle.jsx`) · liste pour le traiteur ·
exports CSV · « Vos données » (export) · demande de démo gala
(`/api/contact`) · annuaire et demandes aux artisans · QR au dos de la carte
papier (passe imprimable) · invitation de démonstration · carte blanche.

## 2. Annoncées, NON construites

| # | Promesse (où) | Taille | Remarque |
|---|---|---|---|
| 1 | **Rappel une heure avant chaque étape** (baptême) | S | `rappels_auto` ne connaît que relance / veille / lendemain |
| 2 | **Invités de marque signalés au scan** (gala) | S | aucun champ « marque » ; le scan sait déjà afficher la table |
| 3 | **Facture au nom de l'entreprise, taxes détaillées** (gala, aide) | S–M | aucun champ raison sociale ; registre A (paiement) |
| 4 | **Mode surprise** : la personne fêtée ne voit rien, on choisit qui voit la liste (anniversaire) | M | absent |
| 5 | **Hébergement et covoiturage** (mariage, réunion de famille, le fil) | M | absent |
| 6 | **Parrain et marraine invitent leurs proches** (baptême) | M | absent ; touche les quotas et les liens signés |
| 7 | **Rôles d'équipe** : organisateurs, hôtesses, partenaires, chacun son périmètre (gala) | M–L | seule existe l'équipe de scan (PIN) |
| 8 | **Sondages** dans le fil | M | absent |
| 9 | **Direct vidéo pour les absents** (tarifs, le fil, baptême, hommage) | M si lien | construire une diffusion = L et coûteux ; proposer : coller un lien YouTube / Facebook Live, montré au bon moment |
| 10 | **Mot ou VIDÉO des absents** ; « espace pour les photos et vidéos » (anniversaire, tarifs) | M | les mots existent (`benedictions.py`) ; aucune vidéo acceptée nulle part |
| 11 | **Avis d'artisans issus de vraies fêtes** (accueil, aide) | M | absent ; n'a de sens qu'avec de vraies fêtes terminées |
| 12 | **Dot : délégations, ordre de passage** (autres fêtes) | M | absent |
| 13 | **Messages traduits** (le fil) | L | exige un service de traduction extérieur : question de confidentialité |
| 14 | **Cartes imprimées et postées**, « impression livrée » (tarifs, Prestige) | L | partenaire d'impression ; le carton d'honneur a été retiré (ADR-010) |

## 3. À reformuler (le produit fait autre chose, ou mieux)

- « Choisissez un **modèle** de votre univers » (accueil, comment ça marche) :
  les modèles n'existent plus (ADR-010), ce sont les **ambiances**.
- « Par courriel **ou SMS**. Les relances partent **seules** » (gala) :
  seules les relances par courriel partent seules ; le SMS part du
  téléphone de l'organisateur (`messages_fete.py`, choix délibéré).
- « Envoyer la liste au traiteur » (aide) : vérifier le libellé exact du
  bouton.

## 4. Trous visibles dans les textes (à corriger quoi qu'il arrive)

- `[CONDITIONS ET TARIF ARTISAN À DÉFINIR]` (devenir artisan, aide)
- `[DÉLAI]` (fiche artisan en vérification)
- « Cette partie arrive bientôt » (espace artisan, console)

Ce sont des décisions de Christian (le tarif artisan, le délai de
vérification), pas du code.

**Décidé le 2026-11-23** (le but : la rentabilité sans faire fuir) :
l'artisan est un prescripteur avant d'être un client — la recette vient du
paiement par fête de l'organisateur. Donc : **gratuit pendant un an à
compter de l'inscription**, **aucune commission** sur les contrats, la
suite annoncée au moins un mois à l'avance avec la liberté de partir.
Écartés : la mise en avant payante dans l'annuaire (contraire à « aucune
offre mise en avant » et à la confiance dans les avis), la commission
(invérifiable, pousse à contourner), le paiement par demande reçue.
Délai de vérification : **3 jours** (`valeurs.json`,
`durees.verification_artisan_jours`) — proposé, non contesté ; à confirmer.
Les deux emplacements `[CONDITIONS ET TARIF ARTISAN À DÉFINIR]` et
`[DÉLAI]` ont disparu des textes (français et anglais).

## 5. Non vérifié dans ce recensement

« Être identifié ou non, apparaître dans la liste ou non, quitter le fil »,
« vous décidez qui peut télécharger les photos », « plusieurs jours de fête
sur une carte » (Prestige), « l'album lui est offert quand il sera grand »,
le bouton « Renvoyer » et le changement de canal : chacun sera vérifié en
ouvrant la page, avant la bascule.


## 6. Journal

### Lot V1 (2026-11-23) — fait, non commité, non déployé

- **Rappel une heure avant chaque étape** : `rappels_auto.executer_etapes`
  (`--etapes`, cron toutes les 10 min, RUNBOOK_OPS). Aux invités qui viennent
  et sont conviés au moment (groupe) ; fenêtre de 75 à 30 min avant ; une
  seule fois ; rien sans heure ni fuseau. Choix « Prévenir une heure avant
  chaque moment » à l'envoi (coché pour les nouvelles fêtes ; les fêtes
  existantes doivent le cocher). Par courriel seulement — la vitrine le dit.
- **Invité de marque** : migration 0060 (`invites.marque`), case dans la
  fiche de l'invité, pastille dans la liste, annoncé par le scanner en ligne
  ET hors ligne (« Invité de marque : conduisez-le à sa place »), même sur
  un refus (pour appeler vite l'hôte).
- **Reformulé** : « modèle » → « ambiance » (accueil, comment ça marche,
  tarifs, autres fêtes, aide) ; gala : « les relances PAR COURRIEL partent
  seules ». Français et anglais.
- **Registre refait** (`vitrine/promesses.js`) sur les vrais textes
  (`textes/*.js`) : 30 promesses livrées avec leur preuve, 13 à construire
  avec leur lot. `tests/vitrine.test.mjs` tombe si une preuve disparaît, si
  une promesse n'est plus annoncée, si « modèle », le SMS automatique ou un
  emplacement `[…]` reviennent ; il liste la contrôle de la bascule.
- Vérifié en cassant : 13 mutations, 13 tombées (une, « sans fuseau »,
  TENAIT au premier passage : le test passait par hasard d'heure ; renforcé).
- Suites : backend 764 passés, 1 ignoré ; frontend 200 ; build.
- **Facture au nom de l'entreprise** (décisions de Christian, 2026-11-23 :
  vendeur en nom propre « Christian Kevin Sawadogo », NON inscrit à la TPS et
  à la TVQ, donc aucune taxe perçue — le prix affiché est le prix payé).
  `facture.py` (PDF A4, recalculé à la demande, numéro stable
  `CV-<année>-<8 car.>`), migration 0061 (nom et adresse de facturation du
  compte), `/api/compte/factures` et `/<id>.pdf` (seuls les paiements
  RÉUSSIS de SES fêtes ; un autre compte reçoit 404). Page Compte : les
  deux champs et la liste des factures. Vitrine du gala : « avec les taxes
  détaillées » → « à télécharger après chaque paiement ». 6 mutations,
  6 tombées. Facture d'exemple regardée : lisible.
  **Ouvert** : l'adresse du vendeur se réduit au code postal (« G7H 2X3 »,
  donné tel quel) — elle s'affiche aussi sur la page Confidentialité.
- **Non vérifié** : l'écran du scanner avec la pastille, vu dans un vrai
  navigateur (seule la logique est testée) ; un rappel d'étape reçu en réel.
- Note : `vitrine/textes.js` n'est plus affiché par aucune page (ses tests
  restent) — à retirer dans un lot de ménage, pas ici.

### Lot V2 (2026-11-23) — en cours, non commité, non déployé

Décision de Christian : construire la dot, le mode surprise, l'hébergement
et le covoiturage, le co-organisateur ; RETIRER les quatre autres.

- **Retirés de la vitrine** (français et anglais) : les sondages (le fil, et
  « Sondage sur la musique », trouvé par le garde lui-même), les vidéos des
  absents (« un mot », plus « un mot ou une vidéo » ; « Espace pour les
  photos »), les parrains qui invitent (« à l'honneur sur la carte »), les
  avis d'artisans (« vérifiés par l'équipe Convivio avant de paraître » ; la
  question de l'aide retirée). Le registre les a perdus ;
  `vitrine.test.mjs` tombe si l'une revient.
- **Dot : l'ordre de passage** — `ordre_passage.py`, migration 0062
  (`evenements.ordre_passage`, JSON de noms de groupes). Sous la liste des
  invités, l'organisateur range les groupes (↑ ↓) et choisit de montrer
  l'ordre ; l'invité lit dans son Programme « Vous passez avec « … » : 2 sur
  3. Juste après « … ». ». Un groupe vidé ne compte plus dans le rang ; un
  seul groupe = rien à montrer. Utile aussi à tout mariage coutumier.
- **Invité de marque à l'écran** : le banc jsdom vérifie désormais l'écran
  du scanner (en ligne, sur un refus, hors ligne, et rien pour un invité
  ordinaire) — le « non vérifié » du lot V1 est levé.
- Vérifié en cassant : 10 mutations, 10 tombées. Suites : backend 772
  passés, 1 ignoré ; frontend 202 (+4 au banc du scanner) ; build.
- **Non vérifié** : l'écran de l'ordre de passage vu dans un vrai
  navigateur ; un vrai organisateur qui range ses délégations.
- **Mode surprise** — `surprise.py`, migration 0063 (`surprise`,
  `qui_vient_visible`). Réglages > Confidentialité : « C'est une surprise »
  et « Les invités voient qui vient ». Une fête surprise : la consigne
  « Chut… ne transférez pas ce lien » sur la page de l'invité ET dans chaque
  courriel (invitation, rappels, étapes) ; l'aperçu du lien partagé ne dit ni
  titre, ni date, ni lieu, et ne montre aucune image ; « Qui vient » cachée
  d'office (chacun ne voit que lui), rouvrable. La personne fêtée n'étant
  pas une invitée, Convivio ne lui envoie rien — dit dans les réglages.
  9 mutations, 9 tombées (deux TENAIENT d'abord : la fête de test n'avait
  pas de photo, et un test de liste passait à vide par une mauvaise méthode
  HTTP — tous deux renforcés). Backend 776 passés, 1 ignoré ; frontend 207.
- **Non vérifié** : l'aperçu réel dans WhatsApp d'une fête surprise ; les
  messages WhatsApp/SMS que l'organisateur envoie de son téléphone ne portent
  PAS la consigne (c'est son texte) — à lui de la dire.
- **Venir de loin** — `hebergement.py`, migration 0064 (`hebergements`
  JSON, `covoiturage`). Réglages > « Venir de loin » : jusqu'à 8
  hébergements recommandés (nom, adresse, lien de réservation — http(s)
  seulement, jamais « javascript: » —, code de réduction, un mot), et
  l'ouverture d'un salon « Covoiturage » dans le fil (public, comme les
  autres salons ; pas de message privé). L'invité voit « Où dormir » et le
  lien vers le salon dans son Programme. Convivio ne réserve rien.
  8 mutations, 8 tombées. Backend 779 passés, 1 ignoré ; frontend 208.
- **Non vérifié** : la carte « Venir de loin » des réglages vue dans un vrai
  navigateur (sa logique n'a pas de test d'écran — seulement l'API).
- **Co-organisateur** (décision de Christian : ni supprimer ni payer) —
  `coorganisation.py`, migration 0065 (table `coorganisateurs`),
  `security.tenant_required` (créateur OU co-organisateur ACCEPTÉ) et
  `security.proprietaire_required` (supprimer, payer, livre photo, inviter
  ou retirer). La cagnotte reste au créateur (403 sur tout champ
  `cagnotte*`). Les droits de la FORMULE restent ceux du créateur : une
  agence abonnée co-organisatrice ne débloque rien. Invitation par courriel,
  lien signé 14 jours, à accepter connecté AVEC le courriel invité (un lien
  transféré n'ouvre rien) ; retiré, il perd l'accès tout de suite ; il peut
  se retirer lui-même. Réglages : carte « Co-organisateurs » ; la cagnotte et
  la suppression ne s'affichent pas pour lui. Page `/rejoindre/:jeton`
  (noindex dans le Caddyfile). Journal : invité, accepté, retiré.
  **Vitrine du gala reformulée** : les rôles fins (« hôtesses,
  partenaires ») ne sont PAS construits ; elle dit désormais ce qui existe
  (co-organisateurs, équipe d'accueil qui ne voit que le nom et la table).
- **Test d'intrusion étendu** : sur CHAQUE route de lecture d'une fête, le
  co-organisateur obtient la même réponse que le créateur ; les gestes
  réservés lui sont refusés. 11 mutations, 11 tombées (une, « invitation non
  acceptée », TENAIT : le garde est redondant — défense en profondeur —, un
  test le rend désormais nécessaire). Backend 788 passés, 1 ignoré ;
  frontend 208.
- **À savoir** : tant que le RIDEAU est baissé, un co-organisateur, comme
  tout organisateur, n'atteint l'espace de la fête que par le lien des
  coulisses. Le Caddyfile a changé (`/rejoindre/*` en noindex) : Caddy doit
  être rechargé au déploiement.
- **Non vérifié** : la carte « Co-organisateurs » et la page « Rejoindre »
  dans un vrai navigateur ; le courriel d'invitation reçu en réel.

**Lot V2 terminé.** Restent à la bascule (lot V3) : le direct à distance,
les messages traduits, l'impression postée, et l'accompagnement personnel
(un service, à confirmer par Christian).

### Paiement (2026-11-23) — fait, non commité, non déployé

- **Défaut grave du montant débité selon la devise** : voir
  `docs/AUDIT_SECURITE.md` (XAF à 49 F CFA ; USD/EUR à 20 000 en production).
  Corrigé : `config.devise_de_paiement()`.
- **Écran du paiement** : plus de boutons grisés « bientôt ». En franc CFA,
  « Payer · {total} » et « Orange Money, Wave, MTN Mobile Money (selon votre
  pays) ou carte : vous choisissez sur la page de paiement » (c'est la page
  CinetPay) ; une fête en USD/EUR lit qu'elle paie en dollars canadiens ;
  Interac n'est plus annoncé (aucun fournisseur).
- **« Facture envoyée par courriel »** : le courriel est un reçu ; il donne
  désormais le chemin de la facture (Compte et factures), dans les six
  langues. Les écrans disent « reçu par courriel, facture dans Compte et
  factures ».
- **Vitrine** : « chaque devise » → « plusieurs devises » ; « liste de
  mariage », « liste de cadeaux » → la cagnotte (rien d'autre n'existe). FR et
  EN ; le garde de `vitrine.test.mjs` refuse leur retour (français).
- 7 mutations, 7 tombées. Backend 796 passés, 1 ignoré ; frontend 209 ; build.
- **Non vérifié** : l'écran du paiement dans un vrai navigateur pour une fête
  en XAF et en EUR ; un vrai paiement CinetPay (montant et devise relus,
  audit M5) ; un vrai paiement Stripe d'une fête en EUR débitée en CAD.
- **Lot V3 mis de côté** (décision de Christian) : ses promesses restent sur
  la vitrine ; le rideau ne se lève pas tant qu'elles y sont.

### Lot V3 retiré de la vitrine (2026-11-23, décision de Christian)

Le direct vidéo, les messages traduits, l'impression postée et
l'accompagnement personnel ne sont plus annoncés — « sans rien casser » : la
mise en page ne bouge pas, les phrases disent ce qui existe.
- Le fil : « photos, salons et mots pour ceux qui sont loin » ; « les mots
  de ceux qui sont loin » au lieu du direct ; la famille au pays suit par les
  photos du fil et la cagnotte ; l'illustration garde ses villes mais dit
  « LE FIL » au lieu de « DIRECT ».
- Baptême : l'illustration montre les photos, plus « en direct » ;
  « l'album de la journée, que la famille télécharge et garde » (au lieu de
  « offert quand il sera grand » — l'album n'est gardé que 13 mois).
- Hommage : plus de « lien pour suivre à distance ».
- Tarifs : la ligne « Accompagnement personnel » et le 4e point de Prestige
  partent ; Prestige = « plusieurs jours de fête, toutes les langues, sans
  limite d'invités ». Aide : « Formules, facture d'entreprise ».
- Registre : les quatre promesses retirées ; `vitrine.test.mjs` refuse leur
  retour (vérifié en cassant : 2 essais, 2 tombés).
- **La liste de contrôle de la bascule est VIDE** : plus aucune phrase de
  la vitrine n'annonce une fonction absente (pour celles que le registre
  sait reconnaître).
- Frontend 209 ; build. **Non revérifié** à l'audit visuel (textes et une
  ligne de tableau en moins ; la mise en page est inchangée).
