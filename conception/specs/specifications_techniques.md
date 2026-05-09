# Specifications Techniques — Systeme de Gestion des Invites de Mariage

**Version** : 1.1
**Date** : 4 mai 2026
**Auteur** : Christian Sawadogo
**Statut** : En cours de validation

---

## 1. Presentation du projet

### 1.1 Objectif

Developper un systeme complet de gestion des invites pour un mariage de 150 a 300 personnes. Le systeme couvre trois fonctions : gestion de la liste des invites, generation d'invitations personnalisees avec QR codes, et verification d'identite par scan le jour du mariage.

### 1.2 Architecture retenue

**Option C — Hybride online/offline**

Le systeme fonctionne a 100% hors ligne grace aux donnees embarquees dans les QR codes et a un cache local sur chaque appareil. Quand une connexion internet est disponible, les donnees de scan se synchronisent automatiquement entre les appareils pour offrir un suivi en temps reel.

### 1.3 Utilisateurs du systeme

| Role | Description | Interface | Permissions |
|------|-------------|-----------|-------------|
| Organisateur | Prepare la liste, genere les invitations, supervise le jour J | Script Python + Excel + Tableau de bord | Scanner, rechercher, ajouter invite, dashboard complet |
| Invite | Recoit l'invitation, presente son QR code a l'entree | Invitation (image/PDF) | — |
| Agent d'accueil | Scanne les QR codes, valide les entrees | App scanner mobile (navigateur) | Scanner, rechercher par nom uniquement |

**Note** : L'ajout manuel d'invites est reserve a l'organisateur. Les agents d'accueil ne peuvent pas ajouter d'invites. En cas d'invite introuvable, l'agent contacte l'organisateur. L'acces au mode organisateur est protege par un code PIN.

---

## 2. Exigences fonctionnelles

### 2.1 Gestion de la liste des invites (EF-01 a EF-06)

| ID | Exigence | Priorite |
|----|----------|----------|
| EF-01 | Ajouter, modifier, supprimer un invite dans le fichier Excel | Critique |
| EF-02 | Attribuer un code unique non devinable a chaque invite | Critique |
| EF-03 | Gerer les accompagnants nommes par invite (chaque accompagnant a son propre nom) | Critique |
| EF-03b | Chaque accompagnant est une ligne separee dans l'Excel, reliee a l'invite principal | Critique |
| EF-04 | Distinguer le cote famille (marie / mariee) | Normal |
| EF-05 | Suivre le statut de confirmation de chaque invite | Normal |
| EF-06 | Exporter la liste complete en JSON pour l'app scanner | Critique |

### 2.2 Generation des invitations (EF-10 a EF-16)

| ID | Exigence | Priorite |
|----|----------|----------|
| EF-10 | Generer un QR code unique par unite d'invitation | Critique |
| EF-11 | Signer le QR code avec HMAC-SHA256 pour empecher la falsification | Critique |
| EF-12 | Encoder dans le QR : code_unique, nom, prenom, nb_accompagnants | Critique |
| EF-13 | Produire une invitation en image PNG (pour WhatsApp/SMS) | Critique |
| EF-14 | Produire une invitation en PDF (pour email et impression) | Critique |
| EF-15 | Appliquer le theme visuel rose et bordeaux | Critique |
| EF-16 | Permettre la regeneration d'une invitation (perte du QR) | Normal |

### 2.3 Scan et verification le jour J (EF-20 a EF-28)

| ID | Exigence | Priorite |
|----|----------|----------|
| EF-20 | Scanner un QR code via la camera du smartphone | Critique |
| EF-21 | Verifier la signature HMAC localement (sans internet) | Critique |
| EF-22 | Afficher le resultat : AUTORISE (vert), REFUSE (rouge), DEJA SCANNE (orange) | Critique |
| EF-23 | Afficher le nom de l'invite et la liste nominative de ses accompagnants | Critique |
| EF-24 | Detecter et signaler un QR code deja scanne avec l'heure du premier scan | Critique |
| EF-25 | Permettre la recherche d'un invite par nom (plan B sans QR) | Critique |
| EF-26 | Tolerer les fautes d'orthographe dans la recherche (fuzzy matching) | Normal |
| EF-27 | Permettre l'ajout manuel d'un invite (organisateur uniquement, protege par PIN) | Normal |
| EF-27b | Les agents d'accueil voient un bouton "Contacter l'organisateur" au lieu de "Ajouter" | Normal |
| EF-28 | Synchroniser les scans entre appareils quand internet est disponible | Normal |

### 2.4 Tableau de bord (EF-30 a EF-34)

| ID | Exigence | Priorite |
|----|----------|----------|
| EF-30 | Afficher le nombre total d'invites attendus | Critique |
| EF-31 | Afficher le nombre d'invites arrives en temps reel | Critique |
| EF-32 | Afficher le nombre d'invites restants | Critique |
| EF-33 | Afficher la repartition par cote famille (marie/mariee) | Normal |
| EF-34 | Lister les derniers scans avec horodatage | Normal |

---

## 3. Exigences non fonctionnelles

### 3.1 Performance

| ID | Exigence | Cible |
|----|----------|-------|
| ENF-01 | Temps de scan et verification | < 2 secondes |
| ENF-02 | Temps de generation d'une invitation | < 5 secondes |
| ENF-03 | Generation en lot (300 invites) | < 10 minutes |
| ENF-04 | Demarrage de l'app scanner | < 3 secondes |

### 3.2 Fiabilite

| ID | Exigence | Description |
|----|----------|-------------|
| ENF-10 | Fonctionnement hors ligne | Le scanner fonctionne a 100% sans internet |
| ENF-11 | Tolerance aux pannes reseau | La synchronisation reprend automatiquement |
| ENF-12 | Persistance des donnees | Les scans ne sont jamais perdus (stockage local) |
| ENF-13 | Plan B | Recherche par nom si le QR est inutilisable |

### 3.3 Utilisabilite

| ID | Exigence | Description |
|----|----------|-------------|
| ENF-20 | Zero installation | L'app scanner fonctionne dans un navigateur |
| ENF-21 | Lisibilite en conditions difficiles | Grands indicateurs de couleur, contraste eleve |
| ENF-22 | Utilisation sans formation | Interface intuitive pour les agents d'accueil |
| ENF-23 | Mode sombre | Economie de batterie pour les ecrans OLED |

### 3.4 Securite

| ID | Exigence | Description |
|----|----------|-------------|
| ENF-30 | Authenticite des QR | Signature HMAC-SHA256 sur chaque QR code |
| ENF-31 | Cle secrete | Cle de 32 caracteres minimum, non exposee dans le QR |
| ENF-32 | Non-devinabilite | Codes uniques generes avec UUID4 ou secrets.token_hex |
| ENF-33 | Detection de duplicata | Alerte si un QR deja scanne est presente a nouveau |

### 3.5 Compatibilite

| ID | Exigence | Description |
|----|----------|-------------|
| ENF-40 | Navigateurs mobiles | Chrome Android, Safari iOS (versions recentes) |
| ENF-41 | Python | Version 3.8 ou superieure |
| ENF-42 | Formats de sortie | PNG (min 1080px largeur), PDF (A5 ou A4) |
| ENF-43 | Taille du QR | Lisible a une distance de 20-30 cm sur ecran mobile |

### 3.6 Theme visuel

Palette extraite de la photo du couple :
- Fond app : noir chaud (#2D1F10)
- Texte principal : creme satine (#F5E6D0)
- Accents : or champagne (#D4A574), terracotta (#CD853F, #B5651D)
- Couleurs fonctionnelles : vert (#5DCAA5), orange (#FAC775), rouge (#F09595)
- Voir le fichier palette_couleurs.md pour la reference complete

---

## 4. Stack technique

### 4.1 Partie generation (avant le mariage)

| Composant | Technologie | Version | Justification |
|-----------|-------------|---------|---------------|
| Langage | Python | >= 3.8 | Ecosysteme riche pour manipulation d'images et fichiers |
| QR codes | qrcode | 7.x | Bibliotheque de reference, support PIL integre |
| Images | Pillow (PIL) | 10.x | Composition d'images, texte, superposition |
| PDF | FPDF2 | 2.x | Leger, sans dependance Java, API simple |
| Excel | openpyxl | 3.x | Lecture/ecriture native .xlsx |
| Crypto | hmac + hashlib | stdlib | Signature HMAC-SHA256, pas de dependance externe |
| IDs uniques | secrets | stdlib | Generation securisee de tokens |
| JSON | json | stdlib | Export des donnees pour l'app scanner |

**Installation :**
```
pip install qrcode[pil] Pillow fpdf2 openpyxl
```

### 4.2 Partie scanner (jour du mariage)

| Composant | Technologie | Version | Justification |
|-----------|-------------|---------|---------------|
| Langage | JavaScript | ES2020+ | Natif dans tous les navigateurs modernes |
| Scanner QR | html5-qrcode | 2.x | Acces camera, decodage rapide, multi-format |
| Interface | HTML5 + CSS3 | - | Zero framework, zero build, zero dependance |
| Stockage | localStorage | Web API | Persistant, 5-10 MB, suffisant pour 300 invites |
| Crypto | Web Crypto API | Web API | HMAC-SHA256 natif dans le navigateur |
| Recherche | Fuzzy matching maison | - | Algorithme Levenshtein simplifie, ~50 lignes |
| Sync | Fetch API | Web API | Requetes HTTP pour la synchronisation |

**Aucune installation requise.** L'app scanner est un fichier HTML unique ouvert dans le navigateur.

### 4.3 Justification des choix "zero framework"

Le jour du mariage, le systeme doit fonctionner sans faille. Chaque dependance externe est un point de defaillance potentiel. En utilisant JavaScript vanilla :
- Pas de CDN a charger (hors html5-qrcode)
- Pas de build a executer
- Pas de version a gerer
- Le fichier HTML peut etre ouvert hors ligne depuis le stockage du telephone
- Maintenance simplifiee : tout le code est lisible sans connaitre un framework

---

## 5. Structure des donnees

### 5.1 Fichier Excel — liste_invites.xlsx

| Colonne | Type | Obligatoire | Description |
|---------|------|-------------|-------------|
| A — id | Entier auto | Oui | Identifiant sequentiel |
| B — code_unique | Texte (8 car.) | Oui (pour principal) | Token hex genere par secrets.token_hex(4). Vide pour les accompagnants |
| C — nom | Texte | Oui | Nom de famille |
| D — prenom | Texte | Oui | Prenom |
| E — type | Texte | Oui | "principal" ou "accompagnant" |
| F — code_principal | Texte | Oui (pour accompagnant) | Code unique de l'invite principal. Vide si type = principal |
| G — telephone | Texte | Non | Numero de telephone (principal uniquement) |
| H — email | Texte | Non | Adresse email (principal uniquement) |
| I — cote_famille | Texte | Oui | "marie" ou "mariee" |
| J — statut_confirmation | Texte | Non | "confirme", "en_attente", "decline" |
| K — statut_invitation | Texte | Non | "non_genere", "genere", "envoye" |
| L — est_arrive | Booleen | Non | TRUE si arrive le jour J |
| M — heure_arrivee | Heure | Non | Horodatage de l'arrivee |

**Exemple :**

| id | code_unique | nom | prenom | type | code_principal | telephone | cote_famille |
|----|-------------|-----|--------|------|----------------|-----------|--------------|
| 1 | a1b2c3d4 | Kabore | Moussa | principal | — | 70123456 | marie |
| 2 | | Kabore | Awa | accompagnant | a1b2c3d4 | | marie |
| 3 | | Kabore | Issouf | accompagnant | a1b2c3d4 | | marie |
| 4 | | Kabore | Mariam | accompagnant | a1b2c3d4 | | marie |
| 5 | e5f6g7h8 | Traore | Ibrahim | principal | — | 76543210 | mariee |

### 5.2 Fichier JSON — invites_data.json

```json
{
  "version": "1.0",
  "evenement": {
    "nom_marie": "Prenom Nom",
    "nom_mariee": "Prenom Nom",
    "date_ceremonie": "2026-08-15",
    "heure_ceremonie": "10:00",
    "lieu_ceremonie": "Eglise Saint-Paul",
    "lieu_reception": "Salle des Fetes Ouaga 2000"
  },
  "securite": {
    "algorithme": "HMAC-SHA256",
    "cle_verification": "sha256_de_la_cle_pour_verification_cote_client"
  },
  "statistiques": {
    "total_invites": 200,
    "total_personnes": 487,
    "total_cote_marie": 102,
    "total_cote_mariee": 98
  },
  "invites": [
    {
      "code_unique": "a1b2c3d4",
      "nom": "Kabore",
      "prenom": "Moussa",
      "cote_famille": "marie",
      "statut_confirmation": "confirme",
      "accompagnants": [
        {"nom": "Kabore", "prenom": "Awa"},
        {"nom": "Kabore", "prenom": "Issouf"},
        {"nom": "Kabore", "prenom": "Mariam"}
      ]
    }
  ]
}
```

### 5.3 Donnees encodees dans le QR code

Le QR code contient une chaine JSON signee :

```json
{
  "d": {
    "c": "a1b2c3d4",
    "n": "Kabore",
    "p": "Moussa",
    "acc": ["Awa Kabore","Issouf Kabore","Mariam Kabore"]
  },
  "s": "e5f6a7b8c9d0..."
}
```

| Champ | Description |
|-------|-------------|
| d.c | Code unique de l'invite principal |
| d.n | Nom de famille |
| d.p | Prenom |
| d.acc | Liste des noms complets des accompagnants |
| s | Signature HMAC-SHA256 de d (hex) |

Les noms de champs sont raccourcis pour minimiser la taille du QR code. Les accompagnants sont stockes en "Prenom Nom" pour compacite.

### 5.4 Stockage local (localStorage)

| Cle | Contenu | Description |
|-----|---------|-------------|
| mariage_invites | JSON array | Cache de la liste des invites |
| mariage_scans | JSON array | Historique des scans effectues |
| mariage_scans_pending | JSON array | Scans en attente de synchronisation |
| mariage_config | JSON object | Configuration (cle, event info) |
| mariage_last_sync | ISO timestamp | Dernier horodatage de synchronisation |

---

## 6. Securite

### 6.1 Processus de signature HMAC

**Generation (Python) :**
```
cle_secrete = "cle_aleatoire_32_caracteres_minimum"
donnees = json.dumps({"c": code, "n": nom, "p": prenom, "a": nb_acc}, sort_keys=True)
signature = hmac.new(cle_secrete.encode(), donnees.encode(), hashlib.sha256).hexdigest()
qr_payload = json.dumps({"d": donnees_dict, "s": signature})
```

**Verification (JavaScript) :**
```
const donnees_str = JSON.stringify(qr.d, Object.keys(qr.d).sort());
const signature_calculee = await hmacSHA256(cle_secrete, donnees_str);
const est_valide = signature_calculee === qr.s;
```

### 6.2 Matrice des menaces

| Menace | Impact | Probabilite | Mitigation |
|--------|--------|-------------|------------|
| QR code photographie par un tiers | Moyen | Faible | Detection du double scan + verification verbale du nom |
| Fabrication d'un faux QR | Eleve | Tres faible | Signature HMAC-SHA256 (infalsifiable sans la cle) |
| Perte du telephone de l'agent | Moyen | Faible | Donnees en cache sur chaque appareil |
| Coupure internet | Faible | Moyenne | Mode hors ligne natif (Option C) |
| Vol de la cle secrete | Eleve | Tres faible | Cle stockee uniquement dans le fichier de config, jamais dans le QR |

---

## 7. Structure du projet

```
gestion_invite_de_mariage/
│
├── conception/
│   ├── diagrammes/
│   │   ├── diagramme_classes.html
│   │   ├── sequence_generation_invitations.html
│   │   ├── sequence_scan_jour_j.html
│   │   ├── sequence_recherche_manuelle.html
│   │   └── architecture_systeme.md
│   └── specs/
│       └── specifications_techniques.md     ← ce document
│
├── src/
│   ├── generation/                          ← Python (avant le mariage)
│   │   ├── main.py                          Point d'entree, orchestration
│   │   ├── modeles.py                       Classes du domaine (Invite, QRCode, etc.)
│   │   ├── qr_generator.py                 Generation et signature des QR codes
│   │   ├── invitation_designer.py           Composition visuelle de l'invitation
│   │   ├── excel_manager.py                 Lecture/ecriture du fichier Excel
│   │   ├── pdf_generator.py                 Export PDF des invitations
│   │   ├── exporter_json.py                 Export invites_data.json
│   │   ├── config.py                        Configuration (cle secrete, chemins)
│   │   └── assets/
│   │       ├── fonts/                       Polices pour l'invitation
│   │       ├── templates/                   Images de fond, bordures
│   │       └── logo/                        Logo ou monogramme des maries
│   │
│   └── scanner/                             ← HTML/JS (jour du mariage)
│       ├── index.html                       App scanner (fichier unique)
│       ├── dashboard.html                   Tableau de bord (optionnel, fichier separe)
│       └── lib/
│           └── html5-qrcode.min.js          Bibliotheque scanner (copie locale)
│
├── data/
│   ├── liste_invites.xlsx                   Fichier Excel source
│   └── invites_data.json                    Donnees exportees pour le scanner
│
├── output/
│   └── invitations/
│       ├── a1b2c3d4/
│       │   ├── invitation_kabore_moussa.png
│       │   └── invitation_kabore_moussa.pdf
│       └── ...
│
└── docs/
    └── guide_utilisation.md                 Guide pour les agents d'accueil
```

---

## 8. Plan de versioning et livraison

### 8.1 Versions planifiees

| Version | Contenu | Statut |
|---------|---------|--------|
| v0.1 | Conception : diagrammes UML, specs, maquettes UI | En cours |
| v0.2 | Noyau : modeles de donnees, generation QR, gestion Excel | A faire |
| v0.3 | Invitations : design rose et bordeaux, generation en lot PNG + PDF | A faire |
| v0.4 | Scanner : interface de scan, verification HMAC, mode hors ligne | A faire |
| v0.5 | Recherche manuelle + ajout d'invite de derniere minute | A faire |
| v0.6 | Tableau de bord + synchronisation entre appareils | A faire |
| v0.7 | Tests avec donnees fictives (50 invites) | A faire |
| v0.8 | Tests en conditions reelles (telephone, conditions de lumiere) | A faire |
| v1.0 | Version finale, guide d'utilisation, formation agents | A faire |

### 8.2 Criteres d'acceptation par version

**v0.2 — Noyau**
- [ ] Le fichier Excel est lu correctement
- [ ] Un code unique est genere pour chaque invite
- [ ] Le QR code est genere et signe avec HMAC-SHA256
- [ ] Le fichier invites_data.json est exporte correctement

**v0.3 — Invitations**
- [ ] L'invitation respecte le theme rose et bordeaux
- [ ] Le QR code est lisible sur l'image PNG (test avec 3 applis de scan)
- [ ] Le PDF est imprimable en qualite correcte
- [ ] La generation en lot de 300 invitations prend moins de 10 minutes

**v0.4 — Scanner**
- [ ] Le scanner detecte un QR en moins de 2 secondes
- [ ] La verification HMAC fonctionne sans internet
- [ ] Les 3 etats (autorise/refuse/deja scanne) s'affichent correctement
- [ ] L'interface est lisible sur un ecran de 5 pouces

**v1.0 — Finale**
- [ ] Test bout en bout avec 50 invites fictifs
- [ ] Test en conditions reelles (exterieur, nuit, bruit)
- [ ] Guide d'utilisation redige et teste par un non-technicien
- [ ] Plan B documente (liste imprimee)

---

## 9. Risques identifies

| Risque | Probabilite | Impact | Mitigation |
|--------|-------------|--------|------------|
| QR code illisible (impression basse qualite) | Moyenne | Eleve | Taille minimale 3cm x 3cm, test d'impression obligatoire |
| Batterie des telephones insuffisante | Moyenne | Eleve | Mode sombre, interface legere, prevoir chargeurs |
| Agent d'accueil non familier avec l'outil | Faible | Moyen | Guide simple + 10 min de formation + interface intuitive |
| Afflux simultane a l'entree | Moyenne | Moyen | Prevoir 2-3 agents avec chacun leur telephone |
| Invite sans smartphone pour montrer le QR | Faible | Faible | Impression papier disponible, recherche par nom |

---

## 10. Glossaire

| Terme | Definition |
|-------|------------|
| Unite d'invitation | Un invite et ses accompagnants, identifie par un seul QR code |
| HMAC-SHA256 | Algorithme de signature qui garantit l'integrite et l'authenticite des donnees |
| Fuzzy matching | Recherche approximative tolerant les fautes d'orthographe |
| Cache local | Copie des donnees stockee dans le navigateur (localStorage) |
| Synchronisation opportuniste | Envoi des donnees vers un serveur uniquement quand internet est disponible |
| Fichier pont | Le fichier invites_data.json qui relie la partie Python a la partie JavaScript |
