# ADR-012 — Les notifications du téléphone des invités

**Statut : accepté (Christian, 2026-11-24).** Construit et prouvé le
2026-11-24 ; **non commité, non déployé**. Suit l'ADR-011 (l'organisateur),
dont il reprend la mécanique (`push_web.py`, `public/sw.js`, la clé VAPID).

## 1. Contexte

L'ADR-011 marche : l'essai est arrivé sur le téléphone de Christian. Sa
demande suivante : « dans cette même optique, prévoir des notifications aussi
pour les invités, lors de l'ajout d'une annonce ou d'une mise à jour ou de
l'ajout d'une photo par un autre invité ».

Un invité n'est pas un organisateur : pas de compte (son lien signé fait
foi), et 150 téléphones au lieu d'un.

## 2. Décisions (Christian, 2026-11-24)

**D1. Trois sortes de nouvelles**, au choix de l'invité :
- les **annonces des hôtes** (« Le dîner est servi ») ;
- les **changements** d'heure, de lieu ou de date — la règle exacte du
  bandeau « mis à jour » (`mises_a_jour.changements`) : seulement si cela
  diffère de ce que CET invité a reçu, et jamais pour un invité qui a dit non ;
- les **publications des autres invités** (fil et souvenirs), au moment où
  elles **paraissent** : directement, ou quand les hôtes les valident (depuis
  leur espace ou depuis le bouton de leur notification). Jamais l'auteur pour
  sa propre publication ; rien tant qu'elle attend les hôtes.

« Sa publication validée » n'a pas été retenu.

**D2. Une notification par publication**, comme pour l'organisateur (contre
la recommandation de regrouper ; risque dit à Christian : un invité agacé
coupe tout, et rate alors aussi les annonces).

**D3. L'invité active lui-même** (« Être prévenu », jamais de demande
spontanée) ; les trois choix sont cochés, il décoche à son gré. La carte vit
dans « Moi », et en haut du fil tant que rien n'est activé.

**D4. Par le lien signé, sans compte.** Un téléphone peut servir à deux
invités (ou à un invité qui organise ailleurs) : l'abonnement est rangé par
(invité, appareil), et « ne plus être prévenu » ne coupe que CET invité.
« Quitter le fil » efface tous ses appareils.

**D5. Le lien de chaque notification est le lien SIGNÉ de cet invité**
(chiffré vers son seul appareil) : la toucher ouvre sa page, sur la bonne
section (fil, souvenirs, ou l'invitation pour un changement).

**D6. iPhone : un manifeste par invité.** Le manifeste du site rouvre
l'espace des organisateurs ; ajoutée à l'écran d'accueil depuis la page d'un
invité (condition des notifications sur iPhone), l'icône doit rouvrir SA
page. La page de l'invité remplace donc le manifeste par
`/api/fil/<lien>/manifeste.webmanifest`, et le remet en partant ; l'aperçu
de l'organisateur n'y touche pas.

**D7. Huit envois à la fois** (un pool de fils) : une annonce part vers 150
invités ; l'un après l'autre, le dernier l'aurait reçue une minute plus tard.

## 3. Ce qui a été construit

- Serveur : table `abonnements_push_invites` (migration 0067) ;
  `notifications.py` (abonner, lire, désabonner, oublier, `prevenir_invites`,
  `publication_parue`, `souvenirs_parus`, essai) ; `mises_a_jour.noter_modification`
  dit s'il y a eu changement ; déclencheurs dans `app.py` (annonce, publication
  directe, validation, souvenirs, bouton de l'organisateur, deux routes de
  changement, quitter le fil) ; routes `/api/fil/<lien>/push`, `/push/lire`,
  `/push/essai`, `/manifeste.webmanifest` ; textes `notif_i18n.PUSH` (6 langues).
- Navigateur : `fil/NotificationsInvite.jsx` (Moi ; haut du fil) ;
  `fil/api.js` ; manifeste par invité dans `invite/EspaceInvite.jsx` ;
  textes `ni.*` (6 langues) ; styles dans `fil/fil.css`.
- Outils : `essai-notifications.mjs` (QUI=invite), `audit-visuel.mjs`
  (pages invite-fil, invite-moi).

## 4. Preuves (2026-11-24)

- `tests/test_notifications_invites.py` (15) : chaque déclencheur ; jamais
  l'auteur ; rien en attente ; rien pour l'absent sur un changement ; choix
  respectés ; un invité ne touche pas l'abonnement d'un autre ; autre fête ;
  lien signé ; manifeste ; appareil mort oublié. **15 mutations**, toutes
  rattrapées.
- `frontend/tests/notifications-invite.test.mjs` (5) : activation par SON
  lien et avec sa langue, choix cochés et envoyés, abonnement d'un autre
  invité ignoré, désactivation qui ne coupe que lui, manifeste échangé puis
  remis (et intact en aperçu). **8 mutations**, toutes rattrapées.
- **Bout-en-bout réel** (Edge, service de push de Microsoft) : la page
  « Moi » d'un invité porte son manifeste ; « Être prévenu » abonne ;
  l'organisateur publie une annonce → « Annonce des hôtes · Awa & … — Le
  dîner est servi au jardin. » s'affiche et ouvre le fil de CET invité.
  L'essai de l'organisateur (ADR-011) passe toujours.
- `audit-cles` : aucun nom de clé à l'écran (dont invite-fil, invite-moi) ;
  `audit-acces` : 0 violation sur invite-fil et invite-moi, clair et sombre.

## 5. Ce qui n'est PAS vérifié

- Un vrai téléphone d'invité (Android, iPhone) ; l'ajout à l'écran d'accueil
  sur iPhone avec le manifeste de l'invité.
- Le volume réel : 150 invités × 50 publications = 7 500 envois dans la
  soirée (D2). Le pool de 8 l'absorbe en théorie ; non mesuré.
- Un changement fait en plusieurs enregistrements (l'heure, puis le lieu)
  donne plusieurs notifications : voulu (une par événement), à surveiller.
