# Systeme de gestion des invites — Mariage Alex & Samira

## Vue d'ensemble

Ce systeme gere le cycle complet des invitations pour le mariage du 25 juillet 2025 :

1. **Gestion des invites** via fichier Excel
2. **Invitations personnalisees** (PNG) avec QR codes signes HMAC-SHA256
3. **Scanner QR mobile** pour le controle d'acces le jour J
4. **Dashboard temps reel** pour suivre les arrivees

**Architecture client-serveur** : le serveur Flask tourne au Canada et expose une API REST securisee. Le scanner (au Burkina Faso) et le dashboard se connectent via HTTPS. La cle HMAC reste cote serveur — elle n'est jamais exposee aux clients.


## Structure du projet

```
gestion_invite_de_mariage/
├── requirements.txt               # Dependances Python
├── Procfile                       # Config Render.com
├── render.yaml                    # Blueprint Render.com
├── GUIDE_UTILISATION.md           # Ce fichier
│
├── data/                          # Donnees (cree automatiquement)
│   ├── liste_invites.xlsx         # Fichier Excel des invites
│   ├── invites_data.json          # Export JSON
│   └── mariage.db                 # Base SQLite (creee par le serveur)
│
├── output/invitations/            # Invitations generees
│   └── [code_unique]/
│       ├── recto_nom_prenom.png
│       ├── verso_nom_prenom.png
│       └── apercu_nom_prenom.png
│
├── src/generation/                # Backend Python — generation
│   ├── config.py                  # Configuration centrale
│   ├── modeles.py                 # Modeles de donnees
│   ├── excel_manager.py           # Lecture/ecriture Excel
│   ├── qr_generator.py            # QR codes signes HMAC
│   ├── exporter_json.py           # Export JSON
│   ├── generer_invitations.py     # Generateur batch d'invitations
│   ├── main.py                    # Orchestrateur CLI
│   └── test_integration.py        # 98 tests d'integration
│
├── src/server/                    # Serveur Flask (mode production)
│   ├── app.py                     # Serveur API REST
│   ├── init_data.py               # Script d'initialisation
│   └── templates/
│       ├── scanner.html           # Scanner QR (appels API)
│       └── dashboard.html         # Tableau de bord (appels API)
│
├── src/scanner/                   # App web mobile (mode offline legacy)
│   ├── scanner.html               # Scanner QR (localStorage)
│   ├── dashboard.html             # Tableau de bord (localStorage)
│   ├── exporter_scanner.py        # Genere scanner_data.json
│   └── scanner_data.json          # Donnees pour scanner/dashboard
│
└── conception/                    # Documentation technique
    ├── diagrammes UML
    └── specifications
```


## Prerequis

- Python 3.8+
- Bibliotheques : `pip install -r requirements.txt`
- Un navigateur moderne (Chrome/Safari) pour le scanner


## Mode Serveur (recommande pour la production)

C'est le mode principal. Le serveur tourne au Canada (ou n'importe ou), les utilisateurs se connectent depuis le Burkina Faso via un simple lien.

### Etape 1 : Preparer la liste des invites

Le fichier Excel `data/liste_invites.xlsx` contient tous les invites. Pour demarrer avec des donnees exemple :

```bash
cd src/generation
python main.py --test
```

Pour modifier la liste, ouvrez `data/liste_invites.xlsx` dans Excel. Colonnes :
- **Code unique** : identifiant automatique (ne pas modifier)
- **Nom / Prenom** : nom de l'invite
- **Type** : `principal` ou `accompagnant`
- **Code principal** : pour les accompagnants, le code de l'invite principal
- **Cote famille** : `marie` ou `mariee`
- **Statut confirmation** : `en_attente`, `confirme`, ou `decline`


### Etape 2 : Configurer l'evenement

Editez `src/generation/config.py` :

```python
EVENEMENT = {
    "nom_marie": "ALEX",
    "nom_mariee": "SAMIRA",
    "date_ceremonie": "2025-07-25",
    "heure_ceremonie": "10:00",
    "lieu_ceremonie": "Mairie centrale",
    "lieu_reception": "Salle des fetes",
}
```

**Important — Cle secrete :**

Generez une cle securisee et remplacez la valeur par defaut :
```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

Configurez-la comme variable d'environnement (recommande) ou dans config.py :
```bash
export MARIAGE_CLE_SECRETE="votre_cle_generee_ici"
export MARIAGE_PIN="votre_pin_ici"
```


### Etape 3 : Generer les invitations

```bash
cd src/generation
python generer_invitations.py
```

Resultat : un dossier par invite dans `output/invitations/` avec le recto (photo + QR), le verso (details ceremonie), et un apercu combine.


### Etape 4 : Envoyer les invitations

Chaque invite a son dossier dans `output/invitations/[code]/` :
- **Recto** : l'invitation avec la photo du couple et le QR code personnalise
- **Verso** : les details de la ceremonie et de la reception

Pour WhatsApp : envoyez les deux images au format PNG (optimisees 1080x1530px).
Pour l'impression : les images sont en haute resolution (300 DPI).


### Etape 5 : Exporter les donnees pour le scanner

```bash
cd src/scanner
python exporter_scanner.py --excel ../../data/liste_invites.xlsx
```

Cela genere `scanner_data.json` que le serveur utilisera pour initialiser la base SQLite.


### Etape 6 : Lancer le serveur

**Option A — Sur votre PC (pour la demo ou le test) :**

```bash
cd src/server
pip install -r ../../requirements.txt
python app.py --init-test    # Avec donnees de test
# ou
python app.py                # Avec les vraies donnees
```

Le serveur demarre sur `http://0.0.0.0:5000`. Partagez les liens :
- Scanner : `http://VOTRE_IP:5000/scanner`
- Dashboard : `http://VOTRE_IP:5000/dashboard`

**Option B — Deploiement sur Render.com (gratuit, HTTPS automatique) :**

1. Creez un compte sur [render.com](https://render.com)
2. Creez un nouveau **Web Service** depuis votre repo Git
3. Render detecte automatiquement le `Procfile` et le `requirements.txt`
4. Configurez les variables d'environnement dans le dashboard Render :
   - `MARIAGE_CLE_SECRETE` = votre cle HMAC
   - `MARIAGE_PIN` = votre PIN organisateur
5. Deployez. Render fournit une URL HTTPS automatiquement.
6. Partagez les liens :
   - Scanner : `https://votre-app.onrender.com/scanner`
   - Dashboard : `https://votre-app.onrender.com/dashboard`

**Note importante :** HTTPS est obligatoire pour que la camera fonctionne sur mobile. Render.com le fournit automatiquement. Si vous utilisez votre PC, la camera ne fonctionnera qu'en `localhost` ou avec un certificat SSL.


### Etape 7 : Le jour J

**Equipe d'accueil (envoyer le lien /scanner) :**
1. Ouvrir le lien sur le telephone
2. Scanner le QR code de chaque invite
3. Vert = autorise, Orange = deja scanne, Rouge = invalide
4. Appuyer sur "Confirmer l'entree" pour enregistrer l'arrivee
5. L'indicateur de connexion en haut confirme que le serveur est joignable

**Marie / Organisateur (envoyer le lien /dashboard) :**
1. Suivre les arrivees en temps reel (actualisation toutes les 10 secondes)
2. Voir les graphiques : arrivees par heure, repartition par cote
3. Exporter le rapport CSV a tout moment
4. L'indicateur "EN DIRECT" confirme la connexion au serveur


## Architecture serveur

```
  CANADA (serveur)                     BURKINA FASO (jour J)
  ┌─────────────────┐                 ┌──────────────────┐
  │  Flask + SQLite  │◄────HTTPS────►  │  Scanner mobile  │
  │                  │                 │  (Chrome/Safari)  │
  │  - API REST      │                 └──────────────────┘
  │  - HMAC verif    │                 ┌──────────────────┐
  │  - Base SQLite   │◄────HTTPS────►  │  Dashboard       │
  │  - CSV export    │                 │  (navigateur)     │
  └─────────────────┘                 └──────────────────┘
```

**Avantages par rapport au mode offline :**
- La cle HMAC reste sur le serveur (jamais exposee au client)
- Les arrivees sont synchronisees entre tous les appareils
- Le marie peut suivre les arrivees depuis n'importe ou
- Les donnees sont persistantes (base SQLite)
- Export CSV possible a tout moment


## API REST

Le serveur expose les endpoints suivants :

| Endpoint | Methode | Description |
|---|---|---|
| `/scanner` | GET | Page du scanner QR |
| `/dashboard` | GET | Tableau de bord |
| `/api/invites` | GET | Liste des invites (sans cle HMAC) |
| `/api/verify-qr` | POST | Verification HMAC cote serveur |
| `/api/confirmer-arrivee` | POST | Enregistrer une arrivee |
| `/api/verify-pin` | POST | Verifier le PIN organisateur |
| `/api/statistiques` | GET | Stats completes pour le dashboard |
| `/api/reinitialiser` | POST | Effacer les arrivees (PIN requis) |
| `/api/export-csv` | GET | Telecharger le rapport CSV |


## Securite

Le systeme utilise **HMAC-SHA256** pour signer chaque QR code :
- Chaque QR contient les donnees de l'invite + une signature cryptographique
- La signature est verifiee **cote serveur** (la cle ne quitte jamais le serveur)
- Impossible de falsifier un QR sans connaitre la cle secrete
- Impossible de modifier les donnees (nom, accompagnants) sans invalider la signature
- Protection XSS : toutes les donnees sont echappees avant injection HTML

**Bonnes pratiques :**
- Changez la cle secrete par defaut avant la production
- Changez le PIN organisateur
- Ne partagez jamais la cle secrete
- Utilisez les variables d'environnement (pas en dur dans le code)
- Gardez une copie de sauvegarde du fichier Excel


## Depannage

**Le scanner ne demarre pas la camera :**
- Verifiez que le site est servi en HTTPS (Render.com le fait automatiquement)
- Sur PC local, seul `localhost` autorise la camera (pas l'IP)
- Autorisez l'acces a la camera dans les parametres du navigateur

**Le scanner affiche "Serveur inaccessible" :**
- Verifiez que le serveur est en marche
- Verifiez la connexion internet du telephone
- Si Render.com, le serveur peut etre en veille (attendez 30s, il se reveille)

**Les QR codes sont des placeholders :**
- Installez le package qrcode : `pip install qrcode[pil]`
- Relancez la generation des invitations

**Le dashboard ne montre pas les arrivees :**
- Verifiez que l'indicateur "EN DIRECT" est vert
- Le dashboard actualise toutes les 10 secondes automatiquement


## Mode offline (legacy)

Pour un usage 100% hors-ligne (sans serveur), utilisez les fichiers dans `src/scanner/` :

```bash
cd src/scanner
python exporter_scanner.py --excel ../../data/liste_invites.xlsx
python -m http.server 8080
```

**Limitation :** en mode offline, la cle HMAC est envoyee au navigateur et les arrivees sont stockees en localStorage (pas de sync entre appareils).
