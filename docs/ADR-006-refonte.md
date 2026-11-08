# ADR-006 — La refonte globale : Convivio, l'outil des grandes fêtes

**Statut : accepté (Christian, 2026-11-08).**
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
  personnels, évaluation avant un transfert hors Québec) ; LCAP au Canada et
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
| 8 | Bascule : retrait de la page d'attente, suivi de 72 h |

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
