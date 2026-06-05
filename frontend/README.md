# Front organisateur — React + MUI

Interface web de l'espace organisateur, branchée sur l'API backend.

## Stack

Vite · React 18 · React Router 6 · Material UI 5.

## Écrans inclus

- **Connexion / Inscription** (`pages/Login.jsx`, `pages/Register.jsx`)
- **Tableau de bord** : liste des événements (`pages/Dashboard.jsx`)
- **Création d'événement** (`pages/EventCreate.jsx`)
- **Détail d'événement** avec onglets (`pages/EventDetail.jsx`) :
  - Informations (édition)
  - Invités (liste, ajout, quota du plan)
  - Paiement (choix du plan → redirection agrégateur)
  - Statistiques (présence)

## Installation

```bash
cd frontend
npm install
cp .env.example .env.local      # ajuster VITE_API_URL si besoin
npm run dev                     # http://localhost:5173
```

> Le backend doit tourner en parallèle (`cd ../backend && python app.py`),
> par défaut sur http://localhost:5000.

## Architecture

- `api/client.js` — couche d'accès HTTP : injecte le jeton, centralise les erreurs.
- `auth/AuthContext.jsx` — état d'authentification (jeton + compte) persistant.
- `components/Layout.jsx` — barre de navigation + zone de contenu protégée.
- `App.jsx` — routes ; `Protected` redirige vers /connexion si non authentifié.
- `theme.js` — palette terracotta/or reprise de l'identité visuelle.

## Reste à faire (sprints suivants)

- Import Excel/CSV des invités (glisser-déposer).
- Génération et partage des invitations (WhatsApp) une fois l'événement payé.
- Écran scanner mobile (caméra + pointage, mode hors-ligne).
- Page de retour de paiement (`/paiement/retour`).
