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

