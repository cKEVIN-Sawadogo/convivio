# ADR-011 — Les notifications du téléphone de l'organisateur

**Statut : accepté (Christian, 2026-11-24).** Construit et prouvé le
2026-11-24 ; **non commité, non déployé**.

## 1. Contexte

Quand la fête valide le fil (`fil_validation`, par défaut), une photo ou une
publication d'invité **attend** l'organisateur avant d'être vue. Or, pendant
la fête, l'organisateur n'est pas sur son portail : la photo attend des
heures. Rien ne le prévenait ; seuls la réponse d'un invité, le paiement et
la contribution partaient… par courriel, que personne ne lit pendant une
fête.

Demande de Christian : « une notification qu'il reçoit tout le temps lorsqu'il
doit approuver l'ajout d'une photo. Aussi il reçoit des notifications en temps
réel de tout ce qui se passe : confirmation, refus, etc. »

## 2. Décisions

**D1. Le canal : la notification du navigateur (Web Push).** Gratuite,
instantanée, avec des boutons. Écartés : WhatsApp (payant, compte Business
validé par Meta, modèles approuvés) ; le courriel seul (pas lu pendant une
fête). Le courriel existant reste.

**D2. Une notification PAR événement, sans regroupement** (choix de
Christian, contre la recommandation de regrouper). Chaque notification a une
étiquette unique : le téléphone les empile au lieu de remplacer.

**D3. Ce qui prévient** (le créateur ET les co-organisateurs qui ont accepté,
sur tous leurs appareils) :

| Événement | Boutons |
|---|---|
| photo(s) déposée(s) par un invité, en attente | Accepter / Retirer |
| publication du fil en attente | Publier / Retirer |
| réponse « oui » (avec le nombre d'accompagnants) | — |
| réponse « non » | — |
| contribution à la cagnotte confirmée (montant NET, ce qui revient aux mariés) | — |
| publication du fil signalée par un invité (une fois par invité, sans le nommer) | — |

**D4. Les boutons décident sans ouvrir l'application.** Le service worker
n'a pas la session : la notification porte un **jeton signé** (compte, fête,
photos ; 72 h). Il ne voyage que chiffré vers les appareils de ce compte. Au
clic, le serveur revérifie que le compte a **toujours** accès à la fête, et
ne touche qu'à ce qui **attend encore** (une décision prise entre-temps n'est
pas défaite). Bouton en échec → la page où décider s'ouvre.

**D5. Le chiffrement et la signature écrits sur `cryptography` seule**
(`backend/push_web.py`) plutôt que `pywebpush` (12 paquets, dont aiohttp et une
source à compiler). Prouvé contre le **vecteur de test de la RFC 8291**, octet
pour octet.

**D6. L'adresse d'abonnement vient du navigateur, donc de n'importe qui** :
le serveur n'appelle qu'une liste fermée de services de push (FCM, Mozilla,
Apple, WNS), en https, port 443 (sinon : porte vers le réseau interne du
serveur, SSRF). Vérifié à l'abonnement ET avant chaque envoi.

**D7. L'iPhone** ne reçoit de notifications que si Convivio est **ajouté à
l'écran d'accueil** (iOS 16.4+) : manifeste + icônes PNG ajoutés ; la carte
montre les trois gestes au lieu de dire « impossible ». iPhone n'affiche pas
les boutons : toucher la notification ouvre la page où décider.

**D8. Rien ne bloque l'invité** : l'envoi part dans un fil à part ; une
panne du service de push est journalisée, jamais remontée. Un appareil
désabonné (404/410) est oublié.

## 3. Ce qui a été construit

- Serveur : `push_web.py` (chiffrement, VAPID, garde d'adresse),
  `notifications.py` (qui, quoi, jeton des boutons, envoi), table
  `abonnements_push` (migration 0066), textes `notif_i18n.PUSH` (6 langues),
  routes `/api/push/{cle,abonnements,essai,action}`, déclencheurs dans
  `app.py`, `fil.signaler` qui dit si le signalement est nouveau.
- Navigateur : `public/sw.js` (notifications seulement, aucun cache),
  `public/manifest.webmanifest`, icônes (`outils/icones.py`),
  `orga/fete/Notifications.jsx` (Réglages ; et sur le tableau de bord tant que
  rien n'est activé), `orga/fete/push.js`, textes `textes/notifications.js`.
- Exploitation : `VAPID_CLE_PRIVEE` (compose, `.env.production.example`),
  nginx sert `/sw.js` sans cache, `fumee.sh` contrôle clé, service worker,
  cache et manifeste. RUNBOOK_OPS § « Notifications du téléphone ».

## 4. Preuves (2026-11-24)

- `tests/test_push_web.py` (22) : vecteur RFC 8291, relecture côté
  navigateur écrite indépendamment, signature VAPID vérifiée, 19 adresses
  refusées. **8 mutations**, toutes rattrapées.
- `tests/test_notifications.py` (13) : chaque déclencheur, les
  destinataires (co-organisateurs oui, étrangers non), boutons (faux,
  expiré, accès retiré, autre fête, déjà décidé), appareil mort oublié,
  panne sans effet sur la réponse de l'invité. **16 mutations**, toutes
  rattrapées.
- `frontend/tests/notifications.test.mjs` (12) : états (iPhone, iPad,
  bloqué…), service worker (étiquette, boutons, échec → page), carte dans
  jsdom (autorisation demandée AU CLIC seulement). **8 mutations**, toutes
  rattrapées.
- **Bout-en-bout réel** (`outils/essai-notifications.mjs`, Edge, profil
  persistant) : abonnement chez `wns2-bl2p.notify.windows.com`, essai
  chiffré et signé par le serveur, **accepté par Microsoft, affiché par le
  service worker**.
- `audit-cles` : aucun nom de clé à l'écran ; `audit-acces` : 0 violation
  sur le tableau de bord et les Réglages (clair et sombre).

## 5. Défauts trouvés en chemin

- **La carte disparaissait au clic** sur le tableau de bord (elle ne
  s'affiche que tant que rien n'est activé) : l'organisateur ne voyait pas la
  confirmation. Elle reste désormais après l'activation. Trouvé par le test.
- **L'erreur brute du navigateur** (« Registration failed - permission
  denied ») s'affichait telle quelle. Remplacée par un message clair.
  Trouvé dans Chromium.
- Le déclencheur « photo masquée » visait `signalements.py`, l'ancien mur
  de photos que plus rien n'appelle : déplacé sur le signalement du fil.
- Le courriel de contribution annonce le montant payé **frais compris**
  (5 182 pour 5 000 reçus) ; la notification annonce le **net**. Le courriel
  n'a pas été changé (hors de ce lot) — à trancher.

## 6. Ce qui n'est PAS vérifié

- **Un vrai téléphone** : ni Android (Chrome → FCM) ni iPhone (Safari →
  Apple). Prouvé : le chiffrement (RFC), le service de Microsoft (Edge,
  Windows). Chromium sans clés Google ne s'abonne pas : ce n'est pas un défaut
  de Convivio, mais FCM n'a pas été essayé pour de vrai.
- **Les boutons depuis une vraie notification** (le clic sur la notification
  système n'est pas automatisable) : prouvés par le test du service worker
  et la route serveur.
- Pendant la **page d'attente** (rideau) : l'application installée sur
  iPhone a ses propres cookies, sans le cookie des coulisses ; elle verrait
  le rideau. Sans effet une fois le site ouvert.
- Le volume : 50 photos dans la soirée = 50 notifications (D2, voulu).
