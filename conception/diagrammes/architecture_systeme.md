# Architecture Systeme — Option C Hybride

## Vue d'ensemble

Le systeme se decoupe en deux phases distinctes avec un fichier JSON comme pont entre les deux.

## Phase 1 : Avant le mariage (preparation)

### Briques
| Composant | Technologie | Role |
|-----------|-------------|------|
| Excel invites | openpyxl | Source de donnees : liste complete des invites |
| Moteur Python | Python 3.x | Orchestre la generation en lot |
| Module QR | qrcode + hmac | Genere les QR codes signes HMAC-SHA256 |
| Generateur Invitations | Pillow + FPDF2 | Compose l'invitation visuelle (PNG + PDF) |
| Fichiers sortie | PNG + PDF + JSON | Invitations par invite + fichier de donnees global |

### Flux
1. L'organisateur remplit le fichier Excel
2. Le moteur Python lit chaque invite
3. Pour chaque invite : generation QR signe → composition invitation → export PNG + PDF
4. Export du fichier `invites_data.json` contenant toutes les donnees necessaires au scanner

## Phase 2 : Jour du mariage (utilisation mobile)

### Briques
| Composant | Technologie | Role |
|-----------|-------------|------|
| App Scanner | html5-qrcode + JS vanilla | Interface de scan camera sur smartphone |
| Base Locale | localStorage | Cache des invites + scans en attente |
| Verificateur | HMAC-SHA256 (JS) | Verifie l'authenticite du QR sans serveur |
| Sync optionnelle | fetch API / 30s | Synchronise les scans quand internet est disponible |
| Recherche nom | Fuzzy matching JS | Plan B : recherche par nom sans QR |
| Tableau de bord | HTML/CSS/JS | Stats temps reel (arrives, en attente, total) |

### Flux
1. Le fichier `invites_data.json` est charge dans localStorage au demarrage
2. L'agent scanne un QR → verification HMAC locale → resultat instantane
3. Les scans sont stockes localement
4. Si internet disponible : synchronisation en arriere-plan toutes les 30s

## Fichier pont : invites_data.json

Ce fichier JSON est la cle de l'architecture hybride. Il est genere par Python et consomme par l'app web.

```json
{
  "evenement": {
    "nom_marie": "...",
    "nom_mariee": "...",
    "date": "...",
    "lieu": "..."
  },
  "cle_verification": "...",
  "invites": [
    {
      "code_unique": "a1b2c3d4",
      "nom": "Kabore",
      "prenom": "Moussa",
      "nb_accompagnants": 3,
      "cote_famille": "marie"
    }
  ]
}
```

## Proprietes de l'architecture

- **Resilience** : fonctionne a 100% sans internet
- **Securite** : HMAC-SHA256 empeche la falsification de QR codes
- **Simplicite** : zero serveur a maintenir, zero base de donnees a administrer
- **Portabilite** : fonctionne sur n'importe quel smartphone avec un navigateur
- **Synchronisation** : quand le reseau est disponible, les donnees se synchronisent entre appareils
