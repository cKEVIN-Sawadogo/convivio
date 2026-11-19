# ADR-004 — Studio de cartes (éditeur intégré)

**Statut : accepté (Christian, 2026-08-05).**
**Remplacé en partie (2026-11-19) : §3 par l'ADR-009 (l'invitation n'est plus un titre d'accès) ; le studio, le moteur de rendu et le document de carte par l'ADR-010 (retirés ; code sous l'étiquette git `studio-v1`).**
**Remplace : le mode « mon visuel » (`generer_depuis_gabarit`) — supprimé, voir §11.**
**Dépendance bloquante : ADR-001 (génération asynchrone) devient un pré-requis, plus une option.**

**Arbitrages rendus le 2026-08-05 :**

1. **Le document se définit en millimètres** (§4). Le studio est un outil
   d'impression autant que d'écran.
2. **Le mode « mon visuel » est supprimé** (§11). Le studio est le seul chemin
   vers une carte. La contre-proposition du calque de fond est écartée.

---

## 1. Intention

Un module unique, natif, où l'organisateur compose sa carte élément par élément
jusqu'à un résultat fini — et une bibliothèque de modèles dont les plus
recherchés se paient.

Le niveau visé n'est pas « on peut bouger les objets ». Il est : **une carte
sortie de Convivio doit pouvoir être imprimée par un imprimeur sans qu'il
demande un autre fichier.** Tout le reste de ce document découle de cette
phrase.

## 2. Le principe fondateur : un document, deux rendus

Une carte est un **document JSON**. Ce document est la seule vérité.

- Le **navigateur** le rend pour l'édition (aperçu vivant, manipulation).
- Le **serveur** le rend pour de bon, une fois par invité, avec ses données.

Ces deux rendus doivent être **identiques au pixel près**, sinon l'organisateur
valide une carte et en reçoit une autre — la faute impardonnable d'un éditeur.
C'est la contrainte n°1 et elle élimine d'emblée l'idée d'écrire deux moteurs.

**Décision : `fabric.js` v7** (corrigé le 2026-08-05, voir §2.1). `fabric/node`
rend le même document côté serveur via `node-canvas`, sans navigateur. Un
schéma, un moteur, deux exécutions. `Polotno` est écarté : SDK commercial,
licence, et il embarque une interface qu'on veut justement dessiner nous-mêmes.

**Conséquence lourde, à assumer maintenant :** un service Node entre dans la
pile, avec les dépendances natives Cairo. C'est la première dépendance
d'exploitation vraiment coûteuse du projet. Elle est justifiée par la contrainte
n°1 et par rien d'autre.

### 2.1 — Version et confinement (essai du 2026-08-05)

Le premier essai a installé `fabric@^6` : `npm audit` a rendu **4 avis, 3 hauts
et 1 critique**. Deux XSS dans `fabric` à la sérialisation SVG, et une chaîne
`canvas` → `@mapbox/node-pre-gyp` → `tar` critique. L'avis `fabric` couvre
toute la branche 6 : elle ne sera pas corrigée.

**Décision : `fabric@7.4.0` ou plus.** Les quatre avis y sont résolus. Le
« breaking change » est sans objet — aucune ligne n'est écrite. Au jour zéro
d'une dépendance, on part de la version saine.

Cette dépendance est la plus large jamais entrée dans le projet (68 paquets,
un binaire natif). Elle vient donc avec cinq règles, non négociables :

1. **Épinglage strict.** Lockfile committé, `npm ci`, jamais `^` en production
   — même discipline que `requirements.lock`.
2. **Jamais `toSVG()`.** Les deux XSS connues sont toutes deux dans la
   sérialisation SVG. Notre chaîne sort du PNG. C'est une règle, pas une
   habitude : elle se vérifie par un test.
3. **Service isolé.** Le rendu tourne dans son propre conteneur : sans réseau
   sortant, système de fichiers en lecture seule, utilisateur non privilégié,
   aucun accès à la base ni aux secrets. Il reçoit un document, il rend une
   image. Compromis, il ne peut atteindre rien.
4. **Risque à la construction, pas à l'exécution.** La chaîne `tar` s'exécute
   pendant `npm install`, donc pendant `docker build`. Image de base épinglée,
   construction reproductible, et on préfère une version de `canvas` qui livre
   des binaires précompilés sans `node-pre-gyp`.
5. **Audit du lundi étendu** au service de rendu. Un audit rouge en permanence
   finit ignoré — c'est le même mécanisme que l'alerte qui crie au loup.

### 2.2 — Le pari est vérifié (2026-08-05)

`scripts/essai-rendu/` a été exécuté. Même document, même fichier de police,
même version de fabric : **les mesures de texte sont identiques des deux
côtés** — hauteurs et nombres de lignes, sur trois blocs dont un paragraphe
long dont le retour à la ligne se décide.

La contrainte n°1 de cet ADR n'est donc plus une hypothèse. C'est la
différence entre « on pense que ça marchera » et « on l'a vu ».

**Les deux conditions sans lesquelles ce résultat s'effondre**, apprises en le
mesurant, et qui deviennent des règles :

- **La police est un fichier que nous embarquons**, chargé explicitement des
  deux côtés (`registerFont` côté Node, `FontFace` côté navigateur). Un nom
  générique comme `serif` ne désigne pas le même fichier ici et là : largeurs
  différentes, retours à la ligne différents, deux cartes différentes.
- **La version de fabric est épinglée à l'identique** côté serveur et côté
  navigateur. Servir le navigateur depuis un CDN « dernière 7.x » pendant que
  le serveur tient une autre version rouvre l'écart sans prévenir.

**Ce que l'essai ne prouve pas**, et qu'il ne faut pas laisser croire :

| Question | État |
|---|---|
| Identité des mesures, police et version identiques | **Vérifié** |
| Stabilité entre résolutions (96 / 150 / 300 ppp) | **Vérifié — voir §2.3** |
| Compilation native sous Linux, dans l'image Docker | Non vérifié (l'essai était sous Windows, binaire précompilé) |
| Arabe et RTL | Hors périmètre par décision (§9) |

### 2.3 — Le prochain risque : la stabilité entre résolutions

L'essai a rendu à une taille de canvas fixe. La production rend **le même
document à trois résolutions** : 96 ppp pour l'aperçu, 150 pour l'envoi, 300
pour l'impression.

Si la mesure du texte s'arrondit différemment selon l'échelle, un retour à la
ligne peut basculer entre l'aperçu et le fichier d'imprimeur. L'organisateur
validerait alors une carte à l'écran et en recevrait une autre sur papier —
exactement la faute que la contrainte n°1 cherche à empêcher, déplacée d'un
cran.

**Résultat (`scripts/essai-rendu/essai-resolutions.mjs`, 2026-08-05) : stable.**
Même carte A6 rendue à 96, 150 et 300 ppp — 397 × 559, 620 × 874 et
1240 × 1748 px. Nombres de lignes identiques (2 / 2 / 3), et hauteurs
normalisées identiques **au centième près** : écart maximal **0,00 px**.

Fabric mesure le texte en flottant et met à l'échelle linéairement, sans dérive
d'arrondi. La conséquence pratique est importante : **une seule résolution de
référence n'est pas nécessaire** ; on peut rendre à l'échelle cible
directement, sans mesurer puis mettre à l'échelle. Le moteur en est simplifié
d'autant.

### 2.4 — Le dernier inconnu de l'étape 1 : la construction sous Linux

L'essai a tourné sous Windows, où `npm` livre un binaire `canvas` précompilé.
La production est sous Linux, dans une image Docker : c'est là que la
compilation native se joue vraiment.

Ce n'est pas un verrou — `node-canvas` sur Debian est un chemin balisé — mais
c'est un **coût à chiffrer** avant de figer l'architecture : temps de
construction de l'image, taille finale, et la liste exacte des paquets système
à ajouter.

```bash
docker run --rm node:22-slim bash -c '
  set -e
  apt-get update -qq
  apt-get install -y -qq build-essential libcairo2-dev libpango1.0-dev \
      libjpeg-dev libgif-dev librsvg2-dev > /dev/null
  mkdir -p /build && cd /build          # PAS dans / : npm sy perd
  npm init -y > /dev/null
  time npm install fabric@^7
  echo "--- taille ---";  du -sh node_modules
  echo "--- compile ou precompile ---"
  [ -d node_modules/canvas/build ] && echo "compile sur place" || echo "binaire precompile"
  echo "--- le binding natif charge-t-il ? ---"
  node -e "require(\"canvas\"); console.log(\"canvas OK\")"
  node -e "import(\"fabric/node\").then(() => console.log(\"fabric/node OK\"))"
'
```

Les deux dernières lignes comptent autant que le reste : une installation qui
réussit ne prouve pas qu'un binding natif se charge à l'exécution.

**Résultat (VPS de production, `node:22-slim`, 2026-08-06) :**

| Mesure | Valeur |
|---|---|
| Installation | **8,9 s**, 77 paquets |
| `node_modules` | **71 Mo** |
| `npm audit` | **0 vulnérabilité** (confirmé aussi sous Linux) |
| `require('canvas')` | OK |
| `import('fabric/node')` | OK |

**Lecture, et correction d'un test mal conçu.** Le script annonçait « compilé
sur place » parce qu'il cherchait le dossier `node_modules/canvas/build` — que
les deux chemins créent. C'est un mauvais indicateur. En 8,9 secondes, aucune
compilation de Cairo n'a lieu : une vraie construction `node-gyp` prend une à
trois minutes. L'avertissement `prebuild-install` dans la sortie confirme
qu'un **binaire précompilé** a été téléchargé et déposé dans `build/Release/`.

**Ce que ça change pour l'image de production.** Si `canvas` ne compile pas,
`build-essential` et les paquets `-dev` ne servent qu'à un repli qui ne se
produit pas. Seules les **bibliothèques d'exécution** sont nécessaires
(`libcairo2`, `libpango-1.0-0`, `libpangocairo-1.0-0`, `libjpeg62-turbo`,
`libgif7`, `librsvg2-2`). L'image y gagne plusieurs centaines de mégaoctets,
une construction plus rapide, et une surface d'attaque réduite — pas de chaîne
de compilation dans une image qui tourne en production.

**Contrepartie à connaître :** dépendre d'un binaire précompilé, c'est
dépendre de sa disponibilité au moment du `docker build`, et d'une origine de
téléchargement qui n'est pas le registre npm. Deux parades, à décider : figer
l'image de rendu et ne la reconstruire que délibérément, ou garder une image
de secours avec la chaîne de compilation.

À vérifier avant de figer le Dockerfile :

```bash
docker run --rm node:22-slim bash -c '
  set -e
  apt-get update -qq
  apt-get install -y -qq libcairo2 libpango-1.0-0 libpangocairo-1.0-0 \
      libjpeg62-turbo libgif7 librsvg2-2 > /dev/null
  mkdir -p /build && cd /build && npm init -y > /dev/null
  time npm install fabric@^7
  du -sh node_modules
  node -e "require(\"canvas\"); console.log(\"canvas OK sans chaine de compilation\")"
'
```

**Résultat (2026-08-06) : confirmé.** 8,7 s, 71 Mo, 0 vulnérabilité, `canvas`
se charge — **sans `build-essential` ni aucun paquet `-dev`**. L'image de
rendu n'embarquera donc aucune chaîne de compilation.

### 2.5 — Bilan de l'étape 1

| Inconnue | Verdict |
|---|---|
| `fabric/node` existe en v7 | Oui |
| Rendu serveur ≡ rendu navigateur | Oui, mesures identiques |
| Stabilité 96 / 150 / 300 ppp | Oui, écart 0,00 px |
| Construction sous Linux | 8,7 s, 71 Mo, binaire précompilé, sans compilateur |
| Sécurité de la dépendance | 0 avis en v7, sous Linux comme sous Windows |

Les quatre risques qui pouvaient invalider l'architecture sont levés. Le
service de rendu peut s'écrire.

## 3. La frontière de registre : le bloc d'accès n'entre pas dans l'éditeur

> **Remplacé en partie par l'ADR-009 (2026-11-17)** : l'invitation n'est plus
> un titre d'accès. Le QR signé vit sur la carte d'entrée, remise après le
> « oui », et la porte applique la règle de l'organisateur (avertir /
> refuser) à qui n'a pas dit « oui ». Les invariants ci-dessous restent vrais
> pour les cartes du studio déjà imprimées, jusqu'au retrait (ADR-010).

La carte porte deux objets de nature opposée (cf. `EXCELLENCE.md` §1).

**La zone d'annonce** (photo, titre, dates, lieux, ornements) est du registre B.
Libre, jusqu'au déplacement au pixel.

**Le bloc d'accès** (le QR signé, le nom, le code) est du registre A. C'est ce
qui ouvre la porte. L'organisateur choisit **où** il se pose ; il ne touche
jamais à sa composition, ni à sa taille minimale, ni à sa zone de silence, ni à
son contraste.

Trois invariants, vérifiés **côté serveur** avant tout rendu — jamais côté
client seul :

1. **Taille plancher.** Le QR ne descend jamais sous un côté minimal en
   millimètres réels (à fixer par un test de scan en pénombre, pas au jugé).
   *Trou existant à boucher : le mode gabarit actuel accepte une taille en
   pourcentage libre — un organisateur peut aujourd'hui produire un QR de 54 px
   que le scanner ne lira pas.*
2. **Zone interdite.** Le rectangle du bloc d'accès, marge de silence comprise,
   n'accepte aucun autre objet. Le bloc est toujours le calque du dessus.
3. **Contraste.** Le QR reste sombre sur clair. Si le fond sous le bloc est
   sombre ou chargé, on pose un cartouche clair — automatiquement, sans
   demander.

Un document qui viole un invariant est **refusé au rendu**, pas corrigé en
silence : l'organisateur doit savoir.

## 4. L'unité du document — tranché : le millimètre

Aujourd'hui la carte est en pixels (1080 × 1530), soit environ 135 ppp — assez
pour un écran, insuffisant pour un imprimeur.

**Décision retenue : le document se définit en millimètres, pas en pixels.** Il porte un
format (A6, A5, 10 × 15, format billet 50 × 140 mm), un fond perdu de 3 mm, des
marges de sécurité, et une résolution de sortie choisie au rendu (150 ppp pour
l'écran, 300 ppp pour l'impression).

C'est le seul choix de ce document qu'on ne pourra pas revoir plus tard sans
tout casser. Un éditeur né en pixels ne devient jamais un outil d'impression :
tous les documents créés avant la bascule sont perdus. Et le carton d'honneur
(`carton_honneur.py`, chaîne Gelato déjà construite) est précisément une
impression.

Corollaire : les **ornements sont vectoriels** (SVG), jamais bitmap. Net à toute
taille, recolorable, et quelques kilo-octets.

## 5. Ce que Canva ne sait pas faire — et qui est notre raison d'être

Canva produit **une** carte. Convivio en produit trois cents, toutes
différentes. C'est là, et nulle part ailleurs, que le studio doit être meilleur.

**Champs dynamiques.** Un objet texte peut contenir `{{prenom}}`, `{{nom}}`,
`{{table}}`, `{{accompagnants}}`, `{{cote}}`, `{{code}}`. Le rendu par invité
les résout.

**Politique d'ajustement — le détail qui fait tout.** « Awa » et
« Marie-Christine Ouédraogo-Kaboré » n'occupent pas la même largeur. Chaque
texte dynamique porte donc une règle : rétrécir jusqu'à tenir (la logique de
`_font_ajuste` existe déjà), passer à la ligne, ou couper. Sans cette règle, une
carte sur trente déborde et personne ne le voit avant l'impression.

**L'aperçu montre le pire cas, pas le meilleur.** L'éditeur prévisualise en
permanence sur **trois invités réels tirés de la liste** : le nom le plus court,
le nom le plus long, et un invité avec accompagnants. Un éditeur qui ne montre
que « Jean Dupont » ment à son utilisateur.

**L'aperçu WhatsApp.** La carte sera reçue par 90 % des invités dans WhatsApp,
qui la recompresse et la redimensionne. Une typographie fine et un texte gris
clair y deviennent illisibles. Le studio montre donc, à côté de l'aperçu net,
**la carte telle que WhatsApp la livrera**. Aucun outil de design ne fait ça, et
sur ce marché c'est le seul aperçu qui compte vraiment.

**Héritage des couleurs de délégation.** Un modèle peut lier sa couleur d'accent
au côté de l'invité (`cotes.py`, aso ebi) : même carte, plusieurs coloris, comme
un pagne. Variété entre les fêtes, uniformité dans la fête.

## 6. Le document est une entrée utilisateur

Un JSON envoyé par un navigateur est une entrée utilisateur, avec la même
discipline que n'importe quelle autre — c'est le point où un éditeur amateur se
distingue d'un éditeur professionnel.

- **Bornes** : nombre d'objets, profondeur, taille du document, longueur des
  textes. Un document non borné est un déni de service à la génération.
- **Polices** : liste blanche stricte. Pas d'URL de police arbitraire.
- **Images** : uniquement des clés de stockage appartenant à **cet** événement.
  Jamais une URL distante — une image distante dans un rendu serveur, c'est une
  requête sortante depuis notre infrastructure (exfiltration, SSRF).
- **Rendu** : dans le worker, avec un temps maximal et une mémoire bornée.
  Un document pathologique doit échouer, pas geler la file.

## 7. Les six langues

**Décision initiale, ERRONÉE (2026-08-05) :** « mettre en forme l'arabe côté
Python avec `arabic-reshaper` + `bidi` avant de dessiner, car fabric ne fait
pas de bidi ».

**Corrigée le 2026-08-06, après vérification.** Le moteur de rendu n'est plus
Pillow mais Pango/HarfBuzz, qui **façonne et réordonne tout seul**. Appliquer
les deux produit une carte mangée : un texte déjà retourné, façonné une
seconde fois avec une direction de base fausse, joint ses lettres à l'envers.
Constaté en comparant la carte à un rendu de référence — le résultat
correspondait exactement à la variante « double inversion ».

**Ce qui est fait maintenant :**

- le document stocke et transmet le **texte logique** ; aucune mise en forme
  préalable ;
- la **direction est déclarée**, jamais devinée (`rtl` dans la charge utile →
  `direction` sur le Textbox). Pango sait la déduire du contenu, mais une
  ligne mêlant arabe et chiffres (« Table : 2 ») bascule selon le premier
  caractère fort. On dit ce qu'on veut plutôt que de l'espérer ;
- la **police est substituée** pour les alphabets non latins
  (`carte_rendu.police_pour`, replis du registre).

La leçon dépasse l'arabe : la décision d'origine était raisonnable pour le
moteur d'hier et fausse pour celui d'aujourd'hui. Un ADR se relit quand la
brique change.

`invitations.py` (moteur Pillow) garde son reshaper : lui n'a pas Pango.

Les polices réelles remplacent DejaVu : c'est un choix esthétique majeur et
c'est la moitié de la différence entre « généré » et « dessiné ».

## 8. Ce qui fait le niveau de réalisation

Les détails, faute desquels l'éditeur sera « correct » et pas remarquable :

- grille, repères magnétiques, alignement et distribution ;
- annuler / rétablir, avec historique ;
- verrouillage et groupement d'objets ;
- appariements typographiques proposés, pas une liste de 400 polices ;
- palettes extraites de la photo (`extraire_palette` existe) ou du pagne ;
- **états vides pensés** : un modèle vierge n'est jamais une page blanche ;
- **réversibilité** : quitter sans perdre, versions successives du document ;
- travail au doigt : la moitié des organisateurs éditeront sur téléphone. Un
  éditeur pensé souris d'abord sera inutilisable là où sont les utilisateurs.

## 9. Modèle économique

Le constat du 2026-08-04 tient : l'abonnement Pro **vend aujourd'hui un
plafond** (`abonnement_actif` lève `quota_invites`, et rien d'autre). La
bibliothèque de modèles est ce qui lui donne enfin un contenu.

Structure proposée :

| Niveau | Contenu | Prix |
|---|---|---|
| **Socle** | 8 modèles, tous types, irréprochables | inclus partout |
| **Signature** | collections travaillées, saisonnières | à l'unité, ou incluses dans Prestige |
| **Agence (Pro)** | toute la bibliothèque, nouveautés comprises | abonnement mensuel |

Trois disciplines :

**Le gratuit n'est pas humiliant.** Décision déjà prise et à conserver
(`app.py`) : aucune invitation n'est filigranée. La carte est reçue par 300
personnes qui n'ont rien demandé ; y imprimer un filigrane est le contraire du
registre B. Un **crédit discret au verso**, retirable par un plan payant, est
acceptable — c'est un choix de viralité, pas une punition. À trancher
explicitement.

**Le risque réel, à dire franchement : la tendance est un tapis roulant.** Vendre
« des modèles plus tendance » engage à en produire indéfiniment. Un fondateur
seul + un catalogue à nourrir = un catalogue daté en dix-huit mois, exactement
le reproche fait à Evite aujourd'hui. Deux sorties, à combiner :

1. **Des modèles génératifs plutôt qu'un catalogue.** Un système — grilles,
   appariements typographiques, ornements vectoriels recolorables, palettes —
   qui recombine. Trente modèles perçus pour huit structures maintenues.
2. **Des designers de la diaspora.** Sourcer les collections auprès des
   graphistes qui font déjà les cartes de mariage sur WhatsApp. C'est un canal
   d'acquisition autant qu'une chaîne de production.

**La place de marché est hors périmètre.** Rémunérer des designers au
pourcentage, c'est un flux d'argent multi-tenant : ADR-002 / Stripe Connect,
bloqué jusqu'à sa propre preuve. Version 1 : commandes forfaitaires, droits
acquis. Pas de reversement automatique.

## 10. Ce qu'on refuse

- **Un catalogue de polices infini.** Le choix tue le goût, et chaque police est
  une licence à vérifier.
- **L'animation, la vidéo, le son.** Un autre produit.
- **Les images distantes.** Voir §6.
- **Le filigrane sur la carte de l'invité.** Voir §9.
- **Laisser l'organisateur casser le QR.** Voir §3. C'est le seul endroit du
  studio où l'utilisateur n'a pas raison.

## 11. Le mode « mon visuel » — tranché : suppression

**Décision retenue : le mode gabarit est supprimé.** Le studio devient le seul
chemin vers une carte. La contre-proposition du calque de fond est écartée : un
seul module, une seule qualité, une seule chose à maintenir.

Raisons retenues : il court-circuite la bibliothèque payante, il laisse sortir
des cartes dont nous ne répondons pas, et il dédouble la surface de test (deux
moteurs, deux jeux d'invariants pour le QR).

### 11.1 — Supprimer l'offre et supprimer le code sont deux gestes distincts

La charte impose la réversibilité : « toute action destructive prévient avant,
ou se défait après ». Retirer le code **avant** que le studio existe laisserait
un organisateur sans carte du tout. L'ordre est donc :

1. ~~**Mesurer**~~ **Fait — mais APRÈS, et c'est la faute de ce chantier.**
   `mesure_gabarit.py` a été écrit, puis déployé **dans le même lot** que la
   migration qui supprime la colonne qu'il lit. Il n'a donc jamais tourné sur
   l'état qu'il devait mesurer : il est parti avec lui.

   La décision reposait sur « il n'y a pas de comptes actifs », compris comme
   « la base est vide ». Elle ne l'était pas : **8 comptes, 12 événements.**
   Personne n'a vérifié avant que la migration destructive ne parte.

   Ce qui a sauvé la situation n'est pas la prudence, c'est `deployer.sh`, qui
   sauvegarde avant de migrer. La question a été tranchée après coup sur le
   dump : **zéro** événement avec `gabarit.actif` — la suppression n'a privé
   personne. Bonne réponse, mauvaise méthode, et la différence est celle qui
   compte le jour où le chiffre n'est pas zéro.

   **La règle qui en sort :** un outil de mesure et le geste qu'il autorise ne
   voyagent pas dans le même déploiement. La mesure atteint la production, on
   la lit, et seulement ensuite le geste part. Sans quoi l'outil ne sert qu'à
   donner l'impression qu'on a mesuré.
2. ~~**Fermer l'entrée maintenant**~~ **Fait le 2026-08-11.** On ne peut plus
   **activer** le mode : `PATCH /api/evenements/<id>` refuse la transition
   éteint → allumé (409), et le dépôt d'un visuel aussi — déposer est le
   premier pas vers l'activation, et le fermer à moitié laisserait la porte
   entrouverte. L'interface ne montre plus le bouton qu'aux événements qui
   l'ont déjà activé. Geste réversible, aucune donnée touchée : **il empêche
   d'entrer, il ne met personne dehors.** Deux tests tiennent les deux moitiés
   — la porte est fermée, et ceux qui étaient à l'intérieur travaillent encore.
3. **Prévenir** les organisateurs concernés, s'il y en a, avec une date.
   *Non automatisable : la date est une décision, pas un calcul.*
4. **Supprimer le code** — `generer_depuis_gabarit`, `_composer_face`, la
   branche `gab.get("actif")` de la route de génération, les routes de dépôt et
   de lecture du gabarit, l'interface associée — **le jour où le studio le
   remplace**, pas avant.
5. **Purger le stockage** `{evenement_id}/gabarit/` dans la foulée de la purge
   RGPD, pas par un script à part.

### 11.2 — La bascule de `/generer`, faite le 2026-08-11

Le studio a cessé d'être un aperçu : **quand un événement a une carte de
studio, c'est elle qui part chez les invités.** Sinon, le moteur historique,
exactement comme avant.

**Aucun repli silencieux, dans aucun sens.** C'est le cœur de la bascule. Si
l'événement a une carte de studio et que le studio est fermé, on **refuse** —
on ne retombe pas sur le moteur historique. Retomber enverrait à trois cents
invités une carte que personne n'a validée, et personne ne s'en apercevrait
avant l'impression : la faute exacte que le §2 nomme « impardonnable ».

**Le lot est imposé, et il est petit.** Une carte de studio coûte deux rendus
Node plus un tampon Pillow — un ordre de grandeur au-dessus d'une carte Pillow.
Le moteur historique accepte quarante invités par requête ; le studio en prend
**six** (`STUDIO_LOT_MAX`), et l'appelant boucle comme le front le fait déjà.
C'est ce qui rend la bascule tenable **sans attendre ADR-001** : ce ne sont
jamais trois cents rendus dans une requête, c'est six. La file d'attente reste
la bonne réponse au jour J d'un gros événement ; elle a cessé d'être un
préalable.

**260 ppp, pas 150.** C'est la résolution du moteur historique (1080 × 1530 px
pour un A6, soit 261 ppp). Livrer le studio à la résolution de l'aperçu aurait
dégradé le produit d'un tiers sans que personne ne le décide.

**Les mêmes noms de fichiers.** `{evenement}/{code}/{recto|verso|apercu}.png` —
parce que la purge RGPD supprime par préfixe, que le retrait d'un invité en
dépend, et que les routes publiques y lisent. Un moteur qui se substitue à un
autre doit tenir les promesses de l'autre avant de tenir les siennes.

**Les coupes remontent.** Rétrécir et replier ne coûtent rien ; **couper** perd
un morceau de nom. En aperçu, l'organisateur regarde. En génération de masse,
trois cents cartes s'écrivent d'un coup et personne ne les ouvre une par une :
la réponse porte donc le nombre de coupes et trois exemples.

**Une panne en cours de lot garde ce qui est fait**, rend la main, et dit où
reprendre. Une panne au troisième invité ne coûte pas les deux premiers.

### 11.2 — Ce qu'on perd, et qu'il faut assumer par écrit

L'organisateur qui arrive avec une carte déjà payée à un graphiste — cas
fréquent dans la diaspora — n'a plus de chemin. Le studio doit donc être assez
bon pour qu'il n'ait pas voulu de graphiste, ou assez souple pour reproduire ce
qu'il avait. C'est une barre haute, et c'est le pari de cet ADR.

Signal à surveiller après livraison : le taux d'abandon à l'étape « carte ».
S'il grimpe, c'est ce chemin fermé qui parle.

## 12. Séquencement

0. ~~Trancher §4 et §11.~~ **Fait le 2026-08-05** : millimètre, et suppression
   de l'import.
1. **Le format de document et le moteur de rendu serveur.** Rendre un document
   figé, sans éditeur, et le comparer au rendu navigateur. Tant que les deux ne
   sont pas identiques, rien d'autre n'a de sens. En parallèle, geste réversible
   et gratuit : fermer l'entrée du mode gabarit (§11.1, étapes 1 à 3).
2. **ADR-001 (RQ + worker).** Trois cents rendus Node par événement ne passent
   pas dans une requête HTTP. Ce n'est plus différable.
3. ~~**Les invariants du bloc d'accès + la validation serveur** (§3, §6), avec
   leurs tests, avant la première ligne d'interface.~~ **Fait**
   (`carte_document`, `carte_tampon`, `carte_rendu`, `carte_dates`).
4. **L'éditeur**, en commençant par le mobile.
   - 4.a ~~**L'API.**~~ **Faite le 2026-08-11** — voir §12.1.
   - 4.b ~~**Le CHOIX du modèle.**~~ **Fait le 2026-08-11** (`StudioPanel.jsx`) :
     parcourir les 64 modèles, en choisir un, le voir rendu avec ses propres
     données, changer de format. Le studio cesse d'être une API que seul `curl`
     sait atteindre. Avec 64 modèles au socle, la plupart des organisateurs
     choisissent et s'arrêtent là.
   - 4.c ~~**L'éditeur d'objets.**~~ **Fait le 2026-09-09** — voir §12.5.
     Déplacer et redimensionner un bloc, à la souris, au doigt et au clavier.
     ⚠ **Sans `fabric.js` dans le navigateur** : cette ligne annonçait le
     contraire, et le renversement est argumenté en §12.5. Le fond de
     l'éditeur EST l'aperçu du serveur ; les boîtes sont du DOM par-dessus.
     Retoucher le contenu d'un texte, ajouter un objet et la rotation à la
     poignée restent à faire.
5. ~~**Les huit modèles du socle.**~~ **Fait le 2026-08-11.** 8 structures ×
   8 habillages = **64 combinaisons, 0 rejet**, et chaque type d'événement en
   reçoit au moins 24. Les trois dernières structures — `carre` (140 × 140),
   `talon` (90 × 200), `ample` (A5) — changent de FORMAT, parce que l'A6
   portrait est saturé : quatre structures s'y tiennent déjà et une cinquième
   n'aurait pu être qu'une des quatre repeinte
   (`STRUCTURES_ET_HABILLAGES.md` §2.2). Les trois habillages ajoutés dans la
   foulée n'ajoutent **aucune** composition à entretenir (§7.1) — c'est le
   levier bon marché, et il est mesurable désormais (`modele_origine`).
   La structure à **photo** est la neuvième, hors socle : elle attend
   l'emplacement d'image vide, qui n'existe pas dans le format de document
   (§5.5) — et de toute façon l'éditeur, puisqu'il faut bien quelqu'un pour y
   déposer une photo. Elle vient donc APRÈS l'étape 4.b. Voir §12.3.
6. **Les collections payantes et la facturation.**

### 12.1 — L'API, branchée le 2026-08-11

Les modules du studio existaient et se parlaient dans `scripts/fumee_carte.py`.
Aucun n'était joignable depuis le produit. `backend/studio.py` est la jonction,
et `app.py` expose sept routes :

| Route | Ce qu'elle fait |
|---|---|
| `GET /api/studio/palette` | polices, ornements, marqueurs, **planchers**, formats, limites — l'éditeur charge tout en un appel |
| `GET /api/studio/modeles` | le catalogue, filtré par type et par format |
| `GET /api/evenements/<id>/carte` | le document, son horodatage, ses avertissements |
| `PUT /api/evenements/<id>/carte` | valide et enregistre |
| `POST …/carte/depuis-modele` | compose un modèle du catalogue |
| `POST …/carte/format` | transpose, ou refuse |
| `POST …/carte/apercu` | rend **une** carte, en PNG |

Quatre décisions valent d'être écrites, parce qu'elles se paient si on les
oublie :

**Le document vit dans une colonne, pas dans un fichier** (`evenements.carte_doc`,
migration 0033). Il change à chaque geste de l'éditeur et doit changer dans la
même transaction que l'événement. Un fichier posé à côté de la transaction
diverge un jour — et ce jour-là l'organisateur valide une carte et en reçoit
une autre, la faute que le §2 existe pour empêcher. Il est absent de
`to_dict()` : `carte: {existe, maj_le}` suffit à un tableau de bord.

**`carte_maj_le` est une garde de concurrence, pas une décoration.** Deux
onglets ouverts sur le même studio — on ouvre le second pour comparer — et le
second enregistrement écrase le premier. C'est la seule perte de tout ce
chantier qui ne laisse **aucune trace** : ni erreur, ni journal, juste une
modification disparue qu'on finit par croire n'avoir jamais faite. Le client
renvoie l'horodatage reçu ; périmé, il obtient 409 et recharge.

**Aucune génération de masse ne passe par l'API.** Un appel = un rendu.
L'étape 2 (ADR-001, file d'attente et worker) reste un préalable, et
`RATE_LIMIT_APERCU` le rend vrai plutôt que déclaratif.

**`STUDIO_ACTIF` est éteint par défaut**, comme `CARTON_ACTIF` et
`LIVRAISON_PRO_ACTIF`. Le service de rendu est une dépendance d'exploitation
neuve ; il s'allume quand il a fait ses preuves ici, pas le jour où le code est
écrit. Les routes répondent 503 avec `studio_actif: false` — un 404 ferait
chercher un bug d'interface.

### 12.2 — Deux défauts trouvés en branchant, et qui n'avaient rien à voir

Aucun des deux n'était visible depuis les tests : sur le poste, tout est là.

**Le backend n'aurait pas démarré en production.** `carte_document` lit
`polices/registre.json` et `ornements/registre.json` **à l'import**, et lève si
l'un manque — délibérément. Ces dossiers vivent à la racine du dépôt, parce
qu'ils sont la source unique partagée avec le service de rendu. Le backend se
construisait avec `build: ./backend` : ils n'entraient pas dans l'image. La
première ligne `import carte_document` dans `app.py` aurait tué **tout** le
backend au démarrage, pas seulement le studio. Corrigé : contexte à la racine,
comme `rendu`, et un `python -c "import carte_document…"` dans le Dockerfile —
un import qui échoue à la construction arrête le build ; le même import qui
échoue en production arrête le site.

**La validation laissait passer ce qu'elle ne comprenait pas.** `valider`
reconstruit le document à la racine, donc un champ ajouté au premier niveau
disparaissait bien. Les **objets**, eux, étaient recopiés par `dict(o)` puis
complétés sur place : un champ inconnu à l'intérieur d'un objet — ou du bloc
d'accès — traversait intact, entrait en base et repartait vers le service de
rendu. Rien ne l'exploite aujourd'hui, et c'est ce qui rend le défaut sournois :
il attend qu'un champ prenne un sens pour devenir un canal que personne n'a
ouvert. `carte_document._epurer` ferme la frontière (7 tests).

### 12.3 — Le socle à huit, et les deux défauts que les trois nouvelles ont sortis

Chaque structure entrée au socle a jusqu'ici appris quelque chose au système.
Les trois du 2026-08-11 n'ont pas dérogé, et les deux fois le défaut portait
sur le **catalogue**, pas sur le dessin.

**L'orientation n'était qu'un cas particulier grossier de la proportion.** Le
contrôle du 2026-08-08 comparait `largeur >= hauteur`. Le carré (rapport 1,00)
était donc rangé du côté du paysage et offert en 148 × 105 ; le billet (0,45)
du côté du portrait et offert en A6. Les deux passaient la validation, les deux
étaient « une erreur avec des marges » — un carré de 105 mm flottant dans une
carte paysage, un billet de 66 mm au milieu d'une carte de 105. « Portrait » va
du A6 (0,71) au billet (0,45) : la règle est la proportion, à 6 % près.

**Un modèle offert à un format ne s'y imprimait pas forcément.** `composer`
refuse un modèle qui produit le moindre avertissement — un modèle qu'on livre
n'est la carte de personne (§4.2 de `STRUCTURES_ET_HABILLAGES`). Mais
`adapter_format` ne fait que valider : elle vérifie que le document tient, pas
qu'il s'imprime bien. À 85 × 120 mm, douze combinaisons étaient offertes alors
que Great Vibes y descendait à 24,1 pt. Rétrécir une carte rétrécit ses corps ;
le plancher d'impression est une propriété du papier et ne rétrécit pas.

**La photo, tranchée par la mesure.** La bande verticale est refusée : sur les
53 mm que laisse une bande de 40 mm en A6, trois des quatre polices de `$noms`
ne peuvent pas écrire « Ouédraogo-Kaboré » à leur propre plancher
d'impression. La réponse retenue est le format plus haut (A5). Et la leçon qui
la dépasse : **ce qui remplit une carte n'est pas son format, c'est son jeu de
renseignements** — l'A5 n'a dégagé que 42 mm de silence, parce que tout
grandit avec la carte.

### 12.4 — Le studio devient le SEUL chemin (2026-08-24)

`DesignPanel` — thèmes, palette, police, recadrage photo, textes — est retiré,
avec `/api/themes`, `/api/evenements/<id>/palette` et `/api/apercu-design`.
`STUDIO_ACTIF` disparaît : un interrupteur qu'on ne peut plus actionner sans
priver tout le monde de toute configuration n'est pas un interrupteur, c'est un
piège qui attend une nuit d'incident.

**Le MOTEUR historique reste.** Douze événements en production n'ont pas de
carte de studio : ils continuent de générer exactement ce qu'ils ont, avec leur
thème et leurs couleurs enregistrés. On leur retire le réglage, pas leurs
invitations — un organisateur dont la fête est samedi ne doit pas découvrir un
lundi qu'il ne peut plus rien envoyer. `StudioPanel` le leur dit en toutes
lettres.

#### Ce que l'audit des effets de bord a trouvé

**Les couleurs ne servaient pas qu'à la carte.** `couleur_primaire` et
`couleur_secondaire` habillent aussi la **page publique**, la **page RSVP** et
la vignette du tableau de bord (`EventPublic.jsx`, `Dashboard.jsx`). Deux rôles
avaient été regroupés par commodité dans le même panneau ; le studio a repris
celui de la carte, celui de la PAGE n'appartenait à personne. Les retirer aurait
supprimé un réglage sans que ce soit une décision. Elles vivent désormais avec
le reste de l'identité de l'événement, séparées de la carte — ce qu'elles
auraient toujours dû être.

**Le téléversement de la photo survit** : `PhotoUpload` était monté à part.
Seul le RECADRAGE (`photo_offset`, `photo_zoom`) disparaît, avec le panneau. Les
valeurs enregistrées restent lues par le moteur ; on ne peut plus les ajuster.

**Le backend ne dépend pas de `rendu`.** Vérifié : `depends_on` ne cite que la
base et Redis. Un service de rendu mort donne des 503 sur le studio, pas un
backend qui refuse de démarrer. C'est le bon couplage, et il devient critique
maintenant que le studio est le seul chemin.

**Le poids des images ne dérive pas.** À 260 ppp, un A6 fait 1,6 Mpx contre
1,65 pour le moteur historique — identique. Un A5 monte à 3,3 Mpx : deux fois
plus, parce que la carte est deux fois plus grande. C'est le prix du format, pas
une régression du moteur.

**39 clés i18n orphelines** (`dp.*`, `it.modeAuto`, `it.modePerso`) retirées des
six langues, parité conservée à 669 clés. Une clé morte est moins grave qu'une
colonne morte, mais elle se périme de la même façon.

### 12.5 — L'éditeur d'objets, et le renversement de `fabric.js` (2026-09-09)

L'étape 4.c est faite. Elle contredit une phrase écrite en §12 :

> « 4.c L'éditeur d'objets — glisser, retoucher un texte, déplacer un bloc.
> C'est lui qui demande `fabric.js` côté navigateur, **et lui seul**. »

**C'était faux, et voici pourquoi.**

**Un second moteur de rendu réintroduit exactement le risque que §2 a été écrit
pour éliminer.** « Un moteur, deux rendus » signifiait *le même fabric* des deux
côtés. Fabric dans le navigateur ne charge pas les polices comme le service
Node, ne mesure pas le texte pareil et n'applique pas `_font_ajuste` : on
obtiendrait une carte à l'écran et une autre à l'impression. C'est le divorce
que tout cet ADR cherche à empêcher, réintroduit par la porte de service.

**L'éditeur ne manipule pas des pixels, il manipule de la géométrie.** Le
document est du millimètre : `x`, `y`, `largeur`, `hauteur`. Une poignée posée
sur un `<div>` en pourcentage change ces nombres exactement aussi bien qu'un
canevas — et les garde en millimètres, sans conversion aller-retour.

**Le fond de l'éditeur est l'aperçu SERVEUR lui-même.** C'est le point qui
emporte la décision : au lieu de dessiner une approximation, on affiche l'image
que l'imprimeur recevra, et on pose par-dessus des boîtes transparentes qu'on
attrape. Ce qu'on voit *est* la vérité. Un canevas fabric serait forcément une
imitation.

S'y ajoutent deux bénéfices : aucune dépendance ajoutée (fabric pèse ~300 Ko, et
l'organisateur de Ouagadougou le télécharge en 3G — `EXCELLENCE.md` §3, « pas de
dépendance gratuite ») et de vrais nœuds DOM, donc focus clavier, flèches au
dixième de millimètre, lecteur d'écran, et **un seul chemin de code pour la
souris, le doigt et le stylet** via Pointer Events. Le §12 disait « en commençant
par le mobile » ; un canevas est un angle mort pour tout cela.

**Ce que ça coûte, et qu'on assume.** Pas de rotation à la poignée au premier
jet (le champ numérique reste). Le rendu fidèle arrive 400 ms après le
relâchement, pas en continu.

#### Les trois décisions qui protègent le registre A

**L'aperçu accepte un document NON enregistré, et passe par `valider`.** Sans ce
chemin, l'éditeur devrait écrire à chaque bloc déplacé — une écriture par geste,
et plus aucune annulation possible. Mais il traverse exactement la même porte
que l'enregistrement, `evenement.id` compris : un aperçu plus permissif
apprendrait à l'organisateur un geste qui ne marche pas, et il ne le
découvrirait qu'à la fin, son travail déjà fait. L'oubli de `evenement.id` au
premier jet aurait rendu l'aperçu permissif sur le point le plus cher — une
image venue d'un autre stockage, décodée par notre moteur.

**La zone interdite vient du serveur** (`etat.zone_interdite`), jamais d'un
calcul refait en JavaScript. `rect_acces` empile le code sous le QR, la marge de
silence et le cartouche : pour un QR déclaré à 21 mm, l'empreinte réelle vaut
**28,2 mm**, un tiers de plus. Une copie dériverait — et dans le mauvais sens,
en dessinant l'obstacle plus petit qu'il n'est. L'organisateur poserait son bloc
dans un espace que l'écran dit libre et que le serveur refuse.

**`verifierCadrage` surveille ce que rien d'autre ne verrait.** Le canevas du
service de rendu vaut `format.largeur × hauteur` : le fond perdu n'y est pas.
Si cela changeait, toutes les boîtes se décaleraient **ensemble** — cohérentes
entre elles, fausses par rapport au papier, et invisibles jusqu'à l'impression.
On compare donc la proportion de l'image reçue à celle du format rogné (0,7095
contre 0,7208 avec fond perdu : 1,6 % d'écart, très au-dessus du bruit
d'arrondi). Troisième occurrence dans ce projet d'un contrôle qui vérifiait la
cohérence interne au lieu de la correspondance au monde ; celui-ci regarde
dehors.

#### Trois défauts trouvés en chemin, dont deux étaient déjà en production

**`X-Ajustements` revenait en mojibake.** `JSON.parse(atob(entete))` : `atob`
rend du latin-1, un octet par caractère. Tout message accenté arrivait en
`dÃ©liÃ©s`. Personne ne l'avait vu parce que `StudioPanel` ne lisait que
`action === "couper"` et jamais le `message` — l'éditeur, lui, les affiche.
Corrigé par un décodage UTF-8 explicite.

**`StudioPanel` était intégralement en français codé en dur.** « Studio de
cartes », « Format », « Retirer la carte », le bandeau des douze événements.
Un organisateur arabophone voyait son application basculer en français au moment
précis de composer sa carte. `EXCELLENCE.md` §2 l'interdit noir sur blanc, et le
test de parité ne pouvait rien y voir : **il vérifie que les clés existent
partout, pas qu'on s'en serve.** 62 clés ajoutées aux six langues (763 → 825).

**Des effets de bord dans un `setState(fn)`.** La première version de
l'annulation appelait `setDoc` et `setRefait` depuis l'intérieur d'un
`setPile(p => …)`. Le mode strict de React 18 appelle ces fonctions **deux
fois** précisément pour débusquer ce genre de code : la pile de rétablissement
aurait reçu deux entrées par annulation. Un défaut qui n'existe qu'en
développement se répare mal — on finit par croire à un caprice de React.

#### La règle d'or, et ce qu'on en a fait

`ROADMAP.md` §3 : « la preuve précède le code ». Le déclencheur de 4.c serait des
organisateurs qui épuisent le catalogue — ce que `repartition_modeles.py` mesure,
et qui refuse de se prononcer sous 20 cartes quand la production en compte 12.
**La règle est donc écartée une seconde fois, par décision produit explicite, le
2026-09-09.** C'est écrit ici pour que ce soit un choix et pas un oubli, comme
en §13 pour le studio lui-même. Ce qu'on accepte de risquer : avoir construit un
éditeur pour un besoin que personne n'a encore démontré. Ce qu'on gagne si le
pari est perdu : rien, sinon `geometrie.js` et l'aperçu d'un document non
enregistré, qui ne servent à rien d'autre.

**`RATE_LIMIT_APERCU` passe de 20 à 60/min.** « On modifie, on regarde à
nouveau » décrivait le choix d'un modèle ; un éditeur, c'est un appel par bloc
déposé, et 20/min plafonnait à un geste toutes les trois secondes — la limite
serait devenue le rythme de travail. Ce que ça n'ouvre pas : l'éditeur ne garde
jamais plus d'une requête en vol et attend 400 ms après le relâchement ; le
débit réel est borné par l'aller-retour, pas par la limite.

#### Ce que 4.c ne fait pas encore

Retoucher le CONTENU d'un texte, ajouter ou supprimer un objet, faire tourner
un bloc à la poignée, et l'emplacement d'image vide qui débloque la structure à
photo (§5.5). L'aperçu sur le pire cas (§5, trois invités réels) reste à faire —
et il reste, lui, le chantier le mieux justifié du studio : la preuve qu'une
carte sur trente déborde existe déjà dans le produit.

### 12.7 — La charge du QR, et le code tapé à la porte (2026-10-28)

**Statut : accepté (Christian, 2026-10-28).** Registre A.

#### Contexte

En préparant le test de pénombre (`planche_qr`), trois constats :

1. **Le QR imprimé ne fait pas la taille déclarée.** `dessiner_qr` rabat sur un
   nombre entier de pixels par module ; à 260 ppp, un QR « de 20 mm » sortait
   entre 15,5 et 17,9 mm, modules de **0,29 mm**. `QR_MM_MIN` vérifiait une
   grandeur que le papier ne porte jamais.
2. **La charge `{"d":{"c","n","p","acc"},"s":<64 hex>}` portait le nom de
   l'invité, et le scanner ne le lisait jamais** (`Scanner.jsx` : seul `d.c`
   sert ; le nom vient du serveur ou de la liste en cache). Ce nom doublait
   presque le nombre de modules.
3. **Le repli « code tapé » était mort pour tous les codes automatiques.** Le
   code est imprimé en capitales, les codes `token_hex` sont en minuscules, la
   recherche était sensible à la casse.

Une simulation de la caméra du scanner (flux 720 px, flou, bruit de capteur,
lumière latérale, décodeur ZXing) a donné, pour l'ancienne charge : lecture
fiable sous ~9 cm en pénombre modérée, nulle en pénombre dure.

#### Options

| | Gain de lecture | Coût | Verdict |
|---|---|---|---|
| A. Relever `QR_MM_MIN` | proportionnel à la taille | toutes les structures à recomposer, de la place prise aux textes | écartée |
| B. Corriger l'arrondi de `dessiner_qr` | jusqu'à +22 % | modules irréguliers, ce que l'arrondi entier évitait | écartée |
| **C. Raccourcir la charge** | **modules ×1,7 à ×2, même taille de QR** | un format à faire accepter à côté de l'ancien | **retenue** |

#### Décision

**`CV1.<code>.<signature>`**, signature = HMAC-SHA256 (clé de l'événement) de
`"CV1|" + code`, tronqué à 80 bits, en base32 (16 caractères).

- **Une seule fabrique** : `qr_signing.charge_invite`. Cinq endroits
  reconstruisaient la charge chacun de leur côté (tampon du studio, moteur
  historique, QR plein écran de la page RSVP, `controle_rendu`, `planche_qr`).
- **L'ancien JSON reste accepté à la lecture.** Des cartons le portent déjà ;
  on ne casse jamais une invitation déjà dans une boîte aux lettres. Seule
  l'émission change.
- **La règle de `scan_admission` est conservée** : une signature fausse ne
  retombe jamais sur le chemin « code tapé », y compris pour le nouveau format.
- **Le code n'est pas mis en capitales** dans le QR : c'est l'identité de
  l'invité, la base la compare telle quelle. On y perd quatre modules (37 au
  lieu de 33), on n'y perd aucune identité.
- **Le code tapé** est cherché exactement, puis sans la casse **si un seul
  invité correspond** (`_invite_a_la_porte`, et `codeConnu` hors ligne). Deux
  codes importés qui ne diffèrent que par la casse ne sont pas départagés au
  hasard.

#### Conséquences

- Modules de 0,49 mm (code automatique) et 0,39 mm au pire, contre 0,29.
  Simulation : ~14 cm en pénombre modérée, ~11 cm en pénombre dure, plus de
  24 cm en pleine lumière.
- Le nom de l'invité ne figure plus en clair dans le QR.
- 80 bits de signature : forger le QR d'un code donné demande 2⁸⁰ essais
  contre une route limitée en débit.
- **À revoir** : l'ancien format pourra cesser d'être accepté quand plus aucun
  événement antérieur au 2026-10-28 n'aura lieu. Pas avant.
- **Reste à faire** : le test physique de pénombre (`RUNBOOK_STUDIO`), qui
  confirme ou dément la simulation.

Défauts trouvés en chemin : la recherche sensible à la casse aux quatre routes
de porte, et dans `Scanner.jsx` une lecture de `code` avant sa déclaration qui,
sur un refus du serveur, faisait basculer le scanner en hors-ligne sans rien
dire.

**Revue de code du même jour, avant commit** — trois défauts de plus :

- `hmac.compare_digest` sur deux `str` lève au premier caractère non ASCII :
  un QR forgé `{"d":…,"s":"é"}` faisait répondre **500** aux routes de
  pointage. Présent depuis l'origine du module. Comparaison désormais en octets.
- La tolérance de casse promettait l'ASCII dans sa docstring sans l'appliquer.
  PostgreSQL abaisse « É », SQLite non : un code accentué aurait été trouvé en
  production et pas dans les tests. Appliquée, côté serveur et hors ligne.
- Aucune borne sur la longueur d'une entrée de scanner : jusqu'à 12 Mo de JSON
  analysés sur une route publique. Borne à 4 096 caractères (un QR n'en porte
  pas plus de 2 953). Son premier test passait **sans** la borne — il gardait
  le refus, pas la protection ; réécrit pour vérifier que rien n'est analysé.

Limite connue, inchangée : hors ligne, le scanner admet sur simple
correspondance du code avec la liste en cache, sans vérifier la signature (il
n'a pas la clé, et ne doit pas l'avoir). C'est le choix documenté dans
`scan_admission.py` ; le nouveau format ne l'élargit pas.

### 12.8 — Déposer une photo dans un emplacement (2026-10-28)

**Le dépôt** : `POST /carte/images` réencode (formats JPEG/PNG/WEBP seulement,
`images_sures`), redresse selon l'EXIF, aplatit la transparence sur blanc,
plafonne à 2 600 px, range sous `{ev}/carte/<empreinte>.jpg` et renvoie la
clé. La clé dérive du contenu : déposer deux fois la même photo ne range qu'un
fichier. **La route ne touche pas au document** : l'éditeur pose la clé dans
sa copie de travail, et l'enregistrement repasse par `valider` et la garde
`maj_le`. Plafond de 40 images par événement ; elles partent avec la purge.

**« Ajouter une photo »** dans l'éditeur. Aucun des 64 modèles ne contient
d'emplacement : sans ce geste, le dépôt aurait été du code qu'aucun
organisateur ne peut atteindre. L'emplacement entre **au fond de la pile** —
posé au-dessus, il cacherait sans bruit le texte qu'il recouvre.

**Registre B** : un texte qui chevauche une photo est signalé, avec deux
messages selon l'ordre d'empilement (« posé dessus, peut devenir illisible » /
« caché dessous »). Indépendant de l'impression : un nom illisible l'est aussi
dans WhatsApp.

#### Défauts trouvés en chemin, dont trois en production

- **« Annuler » n'avait jamais fonctionné** depuis le déploiement de l'éditeur.
  `gesteFini` lisait `baseRef.current` *dans* la fonction de mise à jour de
  React, exécutée après la remise à `null` : chaque geste empilait `null`, et
  la première annulation faisait s'effondrer l'éditeur. Trouvé par un test qui
  rejoue le geste complet dans un DOM simulé (`frontend/tests/editeur/`) — la
  géométrie testée seule et la compilation ne pouvaient pas le voir.
- **L'envoi d'un pagne répondait 500 à chaque fois** : la route appelait
  `storage.write`, qui n'existe dans aucun stockage du projet. Aucun test ne
  l'envoyait.
- **Les photos prises en portrait ressortaient couchées** sur les quatre
  routes d'envoi : le réencodage jetait l'étiquette EXIF « Orientation ».
- **`npm test` n'exécutait que le test de parité i18n** : les tests de
  géométrie et du scanner n'avaient jamais tourné en CI. Il découvre désormais
  tous les fichiers de test (37, contre 2).
- Sur le chemin du dépôt : `"MPO"` dans la liste des formats faisait lever
  Pillow, et les routes auraient refusé tous les PNG et WEBP sans trace ;
  `convert("RGB")` aurait posé les PNG détourés sur du noir. Attrapés par les
  tests avant la mise en service.

**Ce qui reste du lot photo** : la neuvième structure (A5) qui prévoit
l'emplacement dès le modèle (2.2).

## 13. Risques

- **Taille du chantier.** C'est XL, le plus gros du projet à ce jour, et il
  arrive alors que BIZ-01 n'a encore aucun pilote saisi. La règle d'or de la
  ROADMAP (« la preuve précède le code ») est écartée ici par décision produit
  explicite. C'est écrit pour que ce soit un choix, pas un oubli.
- **Régression du jour J.** Toute la chaîne d'invitation est réécrite. Le QR est
  ce qui ouvre la porte. Tests de non-régression visuelle obligatoires : chaque
  modèle × chaque langue, comparés à des images de référence.
- **Dépendance native.** `node-canvas` / Cairo dans l'image de production, et
  une chaîne de polices à maîtriser.
- **Le tapis roulant esthétique.** Voir §9.
