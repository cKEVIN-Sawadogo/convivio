# ADR-009 — L'invitation n'est plus un titre d'accès

**Statut : accepté (Christian, 2026-11-17).** Registre A (la porte).
**Remplace en partie : ADR-004 §3** (le bloc d'accès sur la carte).
**Prépare : ADR-010** (retrait du studio et du moteur de rendu).

## 1. Contexte

Jusqu'ici, la carte d'invitation portait le QR signé, et un QR signé faisait
entrer (ADR-004 §3, §12.7). Trois conséquences, aucune voulue :

- **Une invitation transférée sur WhatsApp transférait le droit d'entrer.**
  La carte part dans les groupes de famille : c'est son rôle. Mais le
  laissez-passer partait avec.
- **Un invité qui avait répondu « non » entrait comme les autres.** La porte
  ne regardait ni la réponse ni les moments ; `rsvp_qr` le disait en toutes
  lettres : « le lien signé EST déjà le titre d'accès ».
- **Une seule entrée par invité pour toute la journée** (`uq_arrivee_invite`) :
  l'invité de la cérémonie revenu au dîner était « déjà entré ».

Le changement de cap du 2026-11-17 (la carte devient la page de l'invité,
ADR-010) retire l'image par invité qui portait le QR. Il fallait d'abord
décider où vit le droit d'entrer.

## 2. Décisions

**D1. L'invitation n'est plus un titre d'accès.** Le QR signé n'existe que sur
la **carte d'entrée** (`frontend/src/invite/CarteEntree.jsx`), remise APRÈS le
« oui ». `GET /api/rsvp/<ev>/<code>/qr.png` répond 403 (`raison` :
`sans_reponse` | `a_decline`, jamais en cache) à qui n'a pas dit « oui ».

**D2. La règle de la porte est choisie par l'organisateur**, pour un invité qui
se présente sans « oui » (réponse oubliée, carte du studio déjà envoyée, QR
gardé puis avis changé, code tapé) :
- **avertir** : l'agent voit pourquoi (en ambre) et touche « Laisser entrer » ;
- **refuser** : seul un **passage forcé** fait entrer.

Posée à la création (`EtapeFete.jsx`), modifiable ensuite (page Accueil de la
fête), journalisée (`regle_porte_modifiee`). « A décliné » et « sans réponse »
sont deux raisons distinctes, avec deux textes pour l'agent.

**Les quatre décisions tranchées par Christian (2026-11-17)** :

| | Décision | Pourquoi |
|---|---|---|
| 1 | **Un QR unique** pour toute la journée, vérifié **moment par moment** | une image à garder, hors ligne ; les cartes déjà parties restent valables ; un QR par moment n'ajoute aucune sécurité (le serveur vérifie la liste) et multiplie les confusions |
| 2 | **« avertir » par défaut**, fêtes existantes comprises | c'est le comportement d'avant plus un avertissement ; « refuser » aurait pu bloquer samedi un invité tenant une carte du studio sans avoir répondu |
| 3 | **Qui peut forcer** : l'organisateur connecté, le scanner ouvert par son PIN, et les clés du trousseau cochées « peut laisser passer » | confier la porte à un cousin ne lui confie pas l'exception |
| 4 | **Sans téléphone : un passe individuel imprimable**, pas une planche | une planche se photographie, et tous les accès partent avec la photo ; la recherche par nom reste le repli |

## 3. Ce qui a été construit

- **`backend/porte.py`** — la règle, PURE (aucune base, aucune heure lue en
  douce) : `decider`, `moments_de_l_invite`, `moment_courant`,
  `places_depassees`, `regle_valide`. L'ordre : déjà entré à ce moment (jamais
  forçable) ; pas de « oui » (la règle ; « a décliné » prime) ; pas convié à
  ce moment (la règle).
- **`backend/porte_base.py`** — les faits (base, heure de la fête),
  `verdict`, `confirmer` (passage forcé, motif, journal `passage_force`),
  `codes` et `infos` pour le hors ligne. Les **quatre routes** de la porte
  l'appellent ; avant, chacune décidait seule.
- **Migration 0055** (réversible) : `evenements.porte_sans_oui` (« avertir »
  pour tous), `arrivees.moment_id` ('' et non NULL : PostgreSQL tient deux
  NULL pour distincts), `arrivees.force`, `arrivees.motif`,
  `cles_porte.peut_forcer` ; unicité `(invite_id, moment_id)`.
- **Routes** : `GET /api/scan/<ev>/porte` et `/api/evenements/<ev>/porte`
  (règle, moments, moment probable, droit de forcer, entrées de toutes les
  portes) ; `GET /api/evenements/<ev>/porte/codes` (la liste hors ligne de
  l'organisateur, la même que l'équipe) ; `PATCH …/cles/<id>`
  (`peut_forcer`) ; `GET …/invites/<id>/passe.pdf` (`passe_entree.py`).
- **Hors ligne** : `frontend/src/scan/porte.js`, réécriture de `porte.py`
  tenue identique par `backend/vecteurs_porte.py`
  (`python -m vecteurs_porte --ecrire`). La liste et la règle sont
  rafraîchies toutes les deux minutes. Une arrivée décidée hors ligne n'est
  **jamais refusée** à la synchronisation : la personne est dedans, refuser
  n'effacerait que la trace ; elle est inscrite avec le motif
  `hors_ligne:<raison>`.
- **Le scanner** (`useScanneur.js`, `issue.js`, `jourj/Scan.jsx`) : choix de
  l'entrée (moment) en haut de l'écran, retenu sur l'appareil ; issues
  ambre « À vérifier » / rouge « Entrée non prévue » avec le NOM et la
  raison ; « Faire entrer quand même » seulement si ce porteur le peut.
- **La carte d'entrée** efface le QR gardé dans le téléphone dès que la
  réponse n'est plus « oui » (ou que le serveur répond 403).
- **Les compteurs** (statistiques, carnet, archive de purge) comptent des
  invités distincts ; l'archive prend, par invité, le plus grand nombre de
  personnes entrées à un même moment.
- **Le registre du lendemain** (`python -m registre_admission`) liste les
  passages forcés et les entrées avec avertissement.
- **Textes** : module `textes/porte.js`, **six langues** fournies (l'agent
  n'est pas forcément francophone), sans genre ; test de parité dédié.

## 4. Limites connues (écrites, pas ignorées)

- **Un lien personnel transféré permet encore de répondre « oui » à la place
  de l'invité**, et d'obtenir sa carte d'entrée. Le garde-fou est humain :
  le nom de l'invité s'affiche à l'agent à chaque scan, refus compris.
- **Hors ligne**, le scanner décide avec la liste de son dernier
  rafraîchissement (deux minutes au plus quand le réseau est là). Une clé
  révoquée continue de scanner jusqu'à sa reconnexion (inchangé, voir
  `ClePorte`).
- **Arrivées antérieures à la migration** : elles portent le moment ''. Dans
  une fête à moments, l'invité déjà pointé avant le déploiement pourrait être
  pointé une seconde fois au moment courant. Ne concerne qu'une fête en
  cours pendant le déploiement.
- **Passe imprimable** : sans mise en forme du texte arabe (uharfbuzz absent
  de l'image), un nom en écriture arabe n'y est pas imprimé (le code et le QR
  le sont) ; les libellés du passe en arabe sont en anglais. Le passe ne
  dépend que de `polices/` (Inter, Noto Sans SC) : **l'ADR-010 doit garder
  ces fichiers** en retirant le moteur.
- **`planche_qr.py`** reste l'instrument du test de pénombre ; il n'est
  jamais remis à un invité. Inchangé.
- **Hors de ce lot** : annulation et report de la fête (QR invalidés), invité
  retiré (lien « invitation retirée ») — lot 4 avec les autres changements ;
  statistiques par moment ; 4 vulnérabilités « haute » signalées par
  `npm ci` le 2026-11-17 (0 en octobre, ADR-005) — à examiner à part.

## 5. Conséquences

- **ADR-004 §3** (le bloc d'accès sur la carte) ne décrit plus le droit
  d'entrer : la carte imprimée du studio porte encore un QR valable, mais la
  porte applique désormais la règle de l'organisateur à qui n'a pas dit
  « oui ». Le retrait du studio suit (ADR-010).
- Un organisateur qui ne touche à rien garde exactement sa porte d'avant,
  plus des avertissements.

## 6. Journal

### 2026-11-17 — Lot 1 livré (non commité, non déployé)

**Vérifié en cassant** (`mutations.py`, liste ci-dessous) : chaque garde-fou
tombe quand on casse le code qu'il protège. Voir le compte rendu de fin de
lot pour les chiffres.

**Défauts trouvés en chemin, corrigés :**
- *Migration sur base neuve* : la migration initiale crée les tables d'après
  les modèles ACTUELS (nouvelle contrainte), et la 0012 y ajoutait l'ancien
  index. Sauter l'étape quand la nouvelle contrainte existait laissait
  l'ancien index : la base aurait refusé l'invité de la cérémonie au dîner.
  L'ancienne unicité est désormais toujours retirée.
- *Le scanner basculait hors ligne sur toute exception*, y compris une
  RÉPONSE du serveur : avec la règle « refuser », un 409 serait devenu une
  entrée gardée sur le téléphone. Les erreurs portent maintenant leur
  `statut` (`reqPublic`), et seule une panne de réseau bascule.
- *Quitter le scanner après une caméra refusée* levait une erreur non
  rattrapée (`Html5Qrcode.stop()` lève de façon synchrone quand la caméra n'a
  jamais démarré). Présent avant ce lot ; trouvé par le banc jsdom.
- *Boucle de rendu* introduite puis corrigée dans le même lot : l'effet de la
  caméra dépendait de `t`, dont l'identité change à chaque rendu.
- *Sans `navigator.mediaDevices`* (navigateur intégré d'une messagerie),
  l'écran attendait une caméra qui ne viendrait pas : il le dit maintenant
  tout de suite, la recherche par nom reste là.

**Non vérifié :**
- la migration 0055 sur **PostgreSQL** (testée aller-retour sur SQLite, avec
  les deux formes de l'ancienne unicité) — à faire sur la base de production
  (commandes de fin de lot) ;
- le scanner dans un **vrai téléphone** (le banc jsdom n'a pas de caméra) :
  choix de l'entrée, ambre/rouge, passage forcé, hors ligne réel ;
- le **passe imprimé** sur papier et scanné en pénombre (le PDF a été
  regardé à l'écran ; le QR fait 62 mm) ;
- les **traductions** es, pt, ar, zh de `textes/porte.js` : à relire par un
  locuteur.

### 2026-11-18 — Déployé et vérifié en production (par Christian, depuis le VPS)

- `deployer.sh` puis `fumee.sh` : **53 réussis, 0 échoué**.
- **Migration 0055 sur PostgreSQL** : `arrivees` porte `moment_id`, `force`
  et `motif` (non nuls, avec leur défaut) ; un seul index unique,
  `uq_arrivee_invite_moment (invite_id, moment_id)` ; l'ancien
  `uq_arrivee_invite` a disparu. La forme « index unique » de l'ancienne
  unicité était bien celle de la production, et la migration l'a retirée.
- **Règle de la porte** : les **16** fêtes existantes sont en « avertir ».
- **Reste non vérifié** : le scanner sur un vrai téléphone (choix de
  l'entrée, ambre/rouge, passage forcé, hors ligne réel), le passe imprimé
  et scanné en pénombre, la relecture des traductions es/pt/ar/zh.

### 2026-11-19 — Deux défauts du lot 1, trouvés pendant le lot 2

La suite complète du lot 1 avait été interrompue (mémoire du poste) : deux
tests rouges sont passés inaperçus, et l'un cachait un défaut **en
production**.
- **`modifier_evenement` (app.py)** : l'`import journal` local ajouté pour
  `regle_porte_modifiee` rendait `journal` local à toute la fonction. Un
  compte non approuvé qui allumait sa cagnotte sans changer la règle de la
  porte recevait une **erreur 500** et l'admin n'était **pas prévenu** (la
  cagnotte, elle, était enregistrée — donc reste « en validation » sans
  qu'on le sache). Vu par `test_cagnottes_console`. Corrigé ; la classe de
  défaut est gardée par `tests/test_imports_locaux.py` (ADR-010, journal).
  **À vérifier en production après le correctif** : les demandes de
  cagnotte faites depuis le 2026-11-18 (`select id, cagnotte_active from
  evenements e join comptes c on c.id = e.compte_id where e.cagnotte_active
  and not c.cagnotte_confiance`) — leur admin n'a pas été prévenu.
- **`test_qr_court`** demandait le QR sans « oui » (403 depuis D1) : le test
  était faux, pas le code. Corrigé.

Leçon consignée dans CLAUDE.md : une suite interrompue n'est pas une suite
verte ; on relance par morceaux jusqu'à avoir le chiffre.
