# Convivio

Plateforme SaaS de gestion d'événements, en production sur [conviviotech.com](https://conviviotech.com) : invitations à code QR signé, confirmations de présence, plan de table, cagnotte, galerie photo et pointage à l'entrée le jour J.

Je conçois le produit et l'architecture et je pilote le développement. Le code est écrit avec Claude Code sous ma direction. Je fais les revues, les tests et le déploiement.

Étude de cas complète (le contexte, mon rôle, les choix qui ont compté) : [ckevin-sawadogo.github.io/projets/convivio](https://ckevin-sawadogo.github.io/projets/convivio/)

## Ce dépôt

C'est la **copie publique** du dépôt de production, qui reste privé. Elle garde tout l'historique du code depuis le premier commit (mai 2026). Ont été retirés de cet historique :

- les documents d'affaires (plan d'affaires, études de marché, modèles financiers, prospection) ;
- les documents d'exploitation et de sécurité (runbooks, audits, demandes d'accords de traitement des données) ;
- le premier prototype, qui contenait les données réelles d'un événement.

Certains commentaires du code renvoient encore à ces documents internes.

## Architecture

```
Navigateur (React + Vite)  ──HTTP──►  API Flask  ──►  PostgreSQL
                                          ├─► Stockage des photos et des invitations
                                          ├─► Stripe (carte) · CinetPay (mobile money)
Caddy (HTTPS, proxy inverse)              └─► Brevo (courriels) · Sentry · Umami
```

- **Serveur** : Python, Flask (*app factory*), SQLAlchemy 2, migrations Alembic, gunicorn.
- **Interface** : React 18, React Router 7, Vite.
- **Production** : Docker Compose et Caddy sur un VPS, sauvegardes chiffrées hors site.
- **Sécurité** : une clé HMAC distincte par événement pour signer les QR ; isolation entre clients appliquée à chaque route qui touche un événement ; dépendances auditées (`pip-audit`, `npm audit`) à chaque intégration.

Les décisions d'architecture sont consignées dans [`docs/`](docs/) (douze registres de décision, ADR-001 à ADR-013), et la structure du code est décrite dans [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Tests

- **Serveur** : environ 700 tests `pytest` (paiements, isolation entre clients, signature des QR, migrations rejouées sur des données de production simulées, courriels, notifications).
- **Interface** : tests `node --test` (parité des traductions, parcours de création, scanner, accessibilité).
- **Intégration continue** : GitHub Actions lance les deux suites et les audits de dépendances à chaque modification.

## Démarrer en local

Voir [`DEMARRAGE.md`](DEMARRAGE.md).

## Droits

© 2026 Christian Kevin Sawadogo. Tous droits réservés. Le code est publié pour être lu et évalué ; il n'est pas offert sous licence libre.
