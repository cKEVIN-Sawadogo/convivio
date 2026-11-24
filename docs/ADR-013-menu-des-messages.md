# ADR-013 — Le menu des messages (appui long)

**Statut : accepté (Christian, 2026-11-24).** Construit et prouvé le
2026-11-24 ; **non commité, non déployé**.

## 1. Contexte

Christian a montré le modèle de WhatsApp : un appui long sur un message ouvre
un menu flottant, avec une barre de réactions (👍 ❤️ 😂 😮 😢 🙏 +), puis une
liste d'actions (Répondre, Copier, Transférer, Sélectionner, Télécharger,
Partager, Ouvrir avec, Signaler, Supprimer), dans un thème sombre soigné.

Avant ce lot, une publication du fil n'avait qu'un « J'aime », des
commentaires, « Signaler » et « Supprimer » (dans une feuille) ; un message
de salon n'avait aucune réaction, et seuls les hôtes pouvaient retirer.

## 2. Décisions (Christian, 2026-11-24)

**D1. Partout : le fil ET les salons.** Un seul geste.

**D2. Six réactions, sans « + ».** Une par personne et par message (la même
une seconde fois l'enlève, une autre la remplace). Six choix suffisent à une
fête, et on évite des réactions déplacées. Le « J'aime » d'avant devient ❤️
(migration 0068 : `reactions_fil.reaction = 'coeur'`) ; le cœur sous la
publication reste un raccourci.

**D3. Quatre actions : Répondre, Copier, Signaler, Supprimer.** Écartées :
Transférer, Sélectionner, Ouvrir avec (sans équivalent dans Convivio) ;
Télécharger et Partager (la photo SORTIRAIT d'une fête privée — « les
souvenirs ne sont jamais publics », ADR-007).
- Répondre : dans le fil, les commentaires ; dans un salon, une réponse qui
  CITE le message (seulement un message visible du même salon).
- Supprimer : seulement le sien (les hôtes, dans leur espace, retirent tout),
  après une confirmation dans le menu (« Supprimer pour tout le monde ? »).
- Signaler : pas le sien ; une fois par invité ; les hôtes voient un
  NOMBRE, jamais qui, et sont prévenus sur leur téléphone (ADR-011).

**D4. Les couleurs de l'ambiance de la fête** (pas un thème sombre imposé) :
sombre sur une ambiance sombre, clair sur une claire. Coins arrondis, ombre
douce, entrée en douceur (aucune sous `prefers-reduced-motion`).

**D5. Accessible sans appui long.** Le geste n'existe ni au clavier ni pour
un lecteur d'écran : chaque message garde un bouton « ⋯ » qui ouvre le MÊME
menu ; ouvert, le menu est seul atteignable, Échap le ferme, le focus revient.
Le clic droit l'ouvre à la souris.

## 3. Ce qui a été construit

- Serveur : migration 0068 (`reactions_fil.reaction`, `messages_salon.repond_a`,
  tables `reactions_salon`, `signalements_salon`) ; `fil.reagir`,
  `fil.REACTIONS` ; `salons.reagir`, `supprimer_le_mien`, `signaler`, réponses
  citées ; routes `/api/fil/<lien>/publications/<id>/reaction`,
  `/api/fil/<lien>/salons/<salon>/messages/<id>` (DELETE), `/reaction`,
  `/signaler` ; « quitter le fil » emporte aussi réactions et signalements de
  salon ; notification « Un message a été signalé » aux organisateurs.
- Site : `fil/MenuMessage.jsx` (menu, appui long, réactions comptées, copier),
  le fil (`fil/Fil.jsx`) et les salons (`fil/Salons.jsx`, côté invité et côté
  hôtes) ; icônes `repondre` et `copier` ; textes `mm.*` (6 langues).
  La feuille « options » du fil est partie (remplacée par le menu) ; quatre
  textes devenus inutiles retirés.

## 4. Preuves (2026-11-24)

- `tests/test_menu_messages.py` (11) : une réaction par personne, la même
  l'enlève, une autre remplace, ancien cœur = ❤️, rien sur une publication en
  attente ni d'une autre fête ; citer seulement un message visible du même
  salon, citation qui disparaît si l'original est retiré ; supprimer
  seulement le sien ; signaler une fois, jamais le sien, nombre pour les
  hôtes, notification sans nom ; quitter le fil. **14 mutations**, toutes
  rattrapées.
- `frontend/tests/menu-messages.test.mjs` (7, jsdom) : appui long (un
  tapotement ou un défilement n'ouvrent rien), clic droit, six réactions sans
  « + », la même enlève, confirmation de suppression, Échap, focus ; salon :
  citation, répondre, signaler avec motif, supprimer le sien seulement, hôtes
  sans réactions ; bouton « ⋯ ». **11 mutations**, toutes rattrapées.
- **Dans un vrai navigateur** (`outils/essai-menu.mjs`, 390 px, ambiances
  « jardin » et « minuit_champagne », fil et salon, menu OUVERT) : axe-core
  0 violation, menu entièrement dans l'écran. Deux défauts trouvés ainsi et
  corrigés : la barre de réactions était **transparente** sur une ambiance
  sombre (la `--surface` y est translucide : on voyait le message dessous) ;
  le rouge de « Supprimer » **manquait de contraste** sur une ambiance claire.

## 5. Ce qui n'est PAS vérifié

- L'appui long sur un vrai téléphone (iPhone : la loupe et la sélection du
  système sont coupées par CSS sur les messages ; non éprouvé sur Safari).
- Les réactions dans l'espace des organisateurs : ils VOIENT les nombres mais
  ne réagissent pas (non demandé).
