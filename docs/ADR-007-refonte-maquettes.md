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
