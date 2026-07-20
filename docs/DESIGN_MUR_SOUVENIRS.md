# Design — Mur de Souvenirs (branche `exploration/mur-souvenirs`)

> Déclinaison opérationnelle de l'ADR-003. Ce document fige les décisions de
> la branche d'exploration : ce qu'on construit maintenant, derrière quel
> flag, avec quels critères de sortie. Créé le 2026-07-20.

## 1. Décisions issues de la revue (deltas vs brief d'origine)

| Sujet du brief | Décision branche | Pourquoi |
|---|---|---|
| Socket.io / Supabase Realtime | **Non — SSE plus tard (Phase 3)** ; le polling 15 s existant suffit au volume pilote | Flux unidirectionnel ; zéro dépendance ; gunicorn sync incompatible connexions longues sans travaux |
| BullMQ / AWS EventBridge | **Non — RQ + Redis (ADR-001) quand nécessaire ; cron quotidien en attendant** | Une seule infra à opérer |
| SendGrid / Resend | **Non — Brevo** (déjà branché, 6 langues via `notif_i18n`) | Existant durci |
| Hash perceptuel via `imagehash` | **dHash maison en Pillow pur (~20 lignes)** | `imagehash` tire numpy+PyWavelets ; inutile pour un dHash 64 bits |
| Face clustering « optionnel V1 » | **Exclu** (réserve R1) | Biométrie : AIPD + avis juridique écrit préalables |
| « Permanent » Memory Wall | **Coffre opt-in** à concevoir en Phase 2 | Purge photos 13 mois en prod (N4) ; la conservation longue devient un produit consenti |
| Livre photo J+7 | **Pas dans cette branche** | Verrou business : marge print non chiffrée (E5) |
| NSFW / score qualité IA | **Phase 3** | Coût par image à chiffrer ; interrupteur + suppression organisateur (N5) couvrent le risque immédiat |

## 2. Périmètre de la branche (Phase 1 — « sans regret »)

Tout est derrière `MUR_SOUVENIRS_ACTIF` (défaut `0`) → mergeable dans `main`
à tout moment sans changer le comportement de prod.

1. **Table `media`** : une ligne par photo de galerie (clé stockage, dHash,
   groupe de rafale, meilleure de groupe, dimensions, statut, horodatage).
   Migration 0018 idempotente. Backfill CLI pour les photos existantes.
2. **Dédoublonnage à l'upload** : dHash 64 bits, distance de Hamming ≤ seuil
   (`PHASH_SEUIL_HAMMING`, défaut 10) vs les médias du même événement →
   même `groupe_rafale`, la plus nette (variance du Laplacien approchée par
   Pillow) devient `meilleure`. La liste publique ne montre que les têtes de
   groupe → la galerie respire, rien n'est supprimé.
3. **Relance anniversaire J+365** : cron quotidien `python -m relance_j365` ;
   fenêtre J+365 → J+372 (rattrapage borné : jamais de mail sur un événement
   vieux de 2 ans au premier lancement du cron) ; idempotente
   (`relance_anniversaire_le`) ; e-mail Brevo 6 langues, CTA galerie ;
   ne part pas si les photos sont purgées ou la galerie coupée.

## 3. Hors périmètre branche (rappel des déclencheurs)

| Incrément | Déclencheur d'ouverture |
|---|---|
| Grille Héritage triée par score | Données Phase 0 : usage galerie confirmé sur les pilotes |
| Likes / commentaires + SSE | ARCH-01 (worker RQ) en place + volume réel |
| Livre photo + checkout | Marge print chiffrée + pilote vert |
| Coffre opt-in (conservation longue) | Conception juridique (consentement) — avec le livre photo |
| Visages | Avis juridique écrit (R1) |

## 4. Critères de sortie de la branche

- CI verte, comportement de prod inchangé flag éteint (tests le prouvent).
- Flag allumé : uploads dédupliqués, backfill exécuté, relance J+365 testée.
- Merge dans `main` possible tôt ; **activation** en prod = décision produit
  distincte, après le verdict pilote (fin août).

## 5. Calendrier de référence

Phase 0 (mesure Umami) : en cours, verdict pilote fin août · Phase 1 (cette
branche) : 1-2 semaines · Phase 2 (livre + coffre) : oct.-nov. si pilote vert ·
Phase 3 (live augmenté) : fin d'année, après ARCH-01 · Phase 4 (visages) :
sans date, juridique d'abord.
