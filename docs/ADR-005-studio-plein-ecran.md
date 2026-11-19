# ADR-005 — Le studio plein écran : un espace d'édition complet

**Statut : accepté (Christian, 2026-10-29).**
**Remplacé (2026-11-19) par l'ADR-010 : le studio plein écran est retiré avec le moteur. Le journal §9 s'arrête là ; le code est sous l'étiquette git `studio-v1`.**
**Prolonge : ADR-004 (studio de cartes). Corrige : ADR-004 §12.5.**

## 1. Contexte

L'éditeur de l'ADR-004 §12.5 est un panneau logé dans la fiche de
l'événement. On y déplace et redimensionne des blocs ; le fond est l'image
rendue par le serveur, rafraîchie environ 400 ms après chaque geste.

La demande : **un espace d'édition complet et total, convivial, où l'on se
repère facilement — comme Canva ou Word — quitte à occuper toute la page.**

Deux limites de l'éditeur actuel rendent cette demande impossible en l'état :

1. **Le texte ne s'édite pas sur la carte.** On ne peut pas taper un prénom et
   le voir s'écrire : chaque frappe attendrait un aller-retour serveur.
2. **Rien ne s'ajoute, sauf une photo.** Pas de texte, de forme, de filet ni
   d'ornement nouveaux ; pas de suppression, de duplication, de rotation, de
   calques.

## 2. Décision centrale — la carte est dessinée dans le navigateur

**Le navigateur dessine la carte avec le même moteur que le serveur** :
`fabric` 7.4.0, épinglé à l'identique des deux côtés, et le **même module**
`rendu/document-vers-fabric.mjs` — importé tel quel, jamais copié. Ce module
a été écrit dès l'origine pour être chargé deux fois.

**Le serveur reste la référence.** L'Épreuve, les aperçus sur de vrais
invités et la génération des cartes passent par lui. Le rendu navigateur sert
à composer ; le rendu serveur sert à décider.

### 2.1 — Ce que cette décision corrige

L'ADR-004 §12.5 avait écarté fabric dans le navigateur avec deux arguments.
**Les deux étaient faux**, et il faut l'écrire :

- « Fabric dans le navigateur ne mesure pas le texte pareil. » L'essai du
  2026-08-05 (ADR-004 §2.2) avait mesuré l'inverse : à police et version
  identiques, **les mesures de texte sont identiques**, retours à la ligne
  compris.
- « Fabric pèse ~300 Ko. » C'est le poids brut. **Compressé, 94 Ko** avec le
  module partagé (mesuré au build Vite le 2026-10-29), dans un chunk chargé
  **uniquement** sur la page du studio — jamais par les invités, ni par la
  page d'accueil.

L'argument qui tenait — un second moteur qui dériverait — tombe si le moteur
n'est PAS second : même bibliothèque, même version, même module, mêmes
fichiers de police.

### 2.2 — Les conditions sans lesquelles la décision s'effondre

Reprises de l'ADR-004 §2.2, et chacune devient un garde-fou vérifiable :

| Condition | Garde-fou |
|---|---|
| Même version de fabric des deux côtés | Un test compare les verrous `frontend` et `rendu` et tombe s'ils divergent |
| Même conversion document → scène | Un seul fichier, importé par le serveur et par le navigateur |
| Même **assemblage** de la scène (ordre des calques, ornements, ajustements) | Extrait de `serveur.mjs` vers le module partagé (P0) — il n'existait que côté serveur |
| Mêmes fichiers de police, chargés explicitement | Le navigateur charge les fichiers du registre par `FontFace`, servis par le backend depuis `polices/` — les mêmes octets |
| Même **jugement du QR recouvert** (registre A) | Ajouté le 2026-11-01, voir §9 P1 : `couvre.js`, double de `carte_document.couvre`, tenu par `vecteurs_couvre.py` |
| Même **personnalisation** (marqueurs, lignes vides, `depend_de`, police de repli et plancher par langue) | Ajoutée le 2026-10-29, voir §9 : les valeurs viennent du serveur (`etat.personnalisation`) ; la substitution, réécrite en JavaScript, est tenue par des vecteurs communs produits par la fonction Python réelle |
| Aucune dérive non vue | Comparaison automatique rendu navigateur / rendu serveur sur les 64 modèles, en CI avec un navigateur sans tête |

## 3. L'organisation de l'espace

Une page dédiée, plein écran : `/evenements/:id/studio`.

- **Barre du haut** : retour à l'événement, nom de la carte, annuler /
  rétablir, état « Enregistré », **Épreuve**, **Terminer**.
- **Rail à gauche** : Modèles · Textes · Photos · Éléments · Habillage ·
  Calques. Chaque entrée ouvre son panneau de contenu.
- **Au centre** : la carte, à l'échelle, avec zoom. Au-dessus, une **barre
  contextuelle** qui change selon la sélection (police, corps, couleur,
  alignement pour un texte ; cadrage pour une photo) ; un bouton ouvre les
  propriétés précises (position en mm, rotation, verrou).
- **Barre du bas** : recto et verso comme des pages, zoom, et un bouton
  **Vérifications** qui compte ce qui reste à régler.

Sur téléphone : la même structure, le rail en bas, les panneaux en feuilles
qui montent du bas, la barre contextuelle défilante.

## 4. Ce que « édition complète » recouvre

- Écrire **directement sur la carte** ; ajouter, dupliquer, supprimer, faire
  pivoter, aligner, distribuer ; sélection multiple ; ordre des calques ;
  raccourcis clavier usuels.
- **Champs de l'invité** (Prénom, Nom, Table, Date, Lieu…) insérés comme des
  étiquettes dans le texte.
- **Changer d'habillage après retouche sans rien perdre.** Exige que chaque
  objet garde son **rôle** (« encre », « police des noms ») et pas seulement
  sa valeur résolue. C'est la seule évolution du format de document de tout
  l'ADR (version 2 du document, migration des cartes existantes).
- **Enregistrement automatique** quelques secondes après chaque geste, garde
  `maj_le` conservée, et **historique des versions** côté serveur.

**Le bloc d'accès reste en registre A.** Il apparaît comme un calque
cadenassé : déplaçable et redimensionnable dans les limites que le serveur
vérifie, jamais supprimable, jamais restylable. L'ADR-004 §3 (« sa
composition est du code ») tient intégralement.

## 5. L'Épreuve — ce que Canva ne fait pas

Avant **Terminer**, la carte se voit :

- sur **trois vrais invités** — le nom le plus court, le plus long, un invité
  avec accompagnants (ADR-004 §5) ;
- **telle que WhatsApp la livrera**, recompressée ;
- **telle que l'imprimeur la recevra**, avec ses traits de coupe.

**Terminer** ne lance la génération qu'une fois les Vérifications réglées
(registre A bloquant, emplacements photo vides bloquants, registre B
signalé).

## 6. Étapes

Chacune est déployable seule. L'éditeur actuel reste en place jusqu'à la fin
de P1.

| Étape | Contenu |
|---|---|
| **P0 · Fondations** | Assemblage de scène partagé ; routes de lecture (registre, polices, images) ; construction du front avec le module partagé et fabric épinglé ; chargement des polices par `FontFace` ; rendu navigateur ; page plein écran et sa structure |
| **P1 · Le texte** | Édition sur la carte, typographie, champs de l'invité, ajout / suppression / duplication, calques, rotation, sélection multiple, alignement |
| **P2 · Éléments et habillage** | Formes, filets, ornements, photos ; rôles dans le document (v2) et changement d'habillage sans perte ; format |
| **P3 · Enregistrement** | Automatique, historique des versions |
| **P4 · L'Épreuve** | Trois invités réels, WhatsApp, imprimeur ; Vérifications ; Terminer |
| **P5 · Téléphone** | Adaptation mobile, accessibilité clavier et lecteur d'écran |

## 7. Conséquences

- **Plus facile** : tout ce qu'un éditeur doit faire en temps réel — écrire,
  glisser, faire pivoter — devient possible sans aller-retour serveur. La
  charge du service de rendu baisse : il ne sert plus que l'Épreuve et la
  génération.
- **Plus difficile** : deux exécutions du même moteur à garder identiques. Les
  garde-fous du §2.2 existent pour ça, et le serveur garde le dernier mot.
- **À revoir** : le §13 de l'ADR-004 (« tests de non-régression visuelle
  obligatoires ») trouve ici son outil — la comparaison navigateur / serveur.

## 8. La règle d'or

Comme pour le studio lui-même (ADR-004 §13) et l'éditeur (§12.5), ce
chantier démarre **avant** la preuve qu'il sera utilisé : la mesure
(`repartition_modeles`) n'a pas encore 20 cartes. C'est une décision produit
explicite de Christian, consignée ici pour qu'elle reste un choix et non un
oubli.

## 9. Journal d'avancement

### P0 — 2026-10-29

- **Assemblage partagé.** `peuplerScene` quitte `serveur.mjs` pour
  `rendu/document-vers-fabric.mjs` ; `rendu/test-assemblage.mjs` (job CI
  `rendu`) vérifie l'ordre des calques, les ornements, les emplacements vides,
  et que le serveur n'assemble plus lui-même.
- **Lecture côté navigateur.** Polices servies par `/api/studio/polices/<fichier>`
  (liste blanche du registre), ornements dans la palette, images de la carte
  par `/api/evenements/<id>/carte/images/<nom>` (locataire vérifié).
- **Construction du front.** Le contexte Docker du front est la racine du
  dépôt ; l'alias Vite `@moteur-carte` vise **le seul fichier**
  `rendu/document-vers-fabric.mjs`, et `server.fs.allow` n'ouvre que lui hors
  de `frontend/` (vérifié : 200 sur le module, 403 sur `rendu/package.json`).
  fabric 7.4.0 épinglé des deux côtés. `frontend/tests/moteur-partage.test.mjs`
  tombe si les versions divergent, si l'une devient une plage, si l'alias
  change de cible, si une copie de `versFabric`/`peuplerScene` apparaît dans
  `src/`, ou si le Dockerfile oublie le module (cinq mutations vérifiées).
- **Dépendances optionnelles de fabric.** fabric déclare `canvas` et `jsdom`
  en optionnelles, pour tourner sous Node. Le front s'installe avec
  `npm ci --ignore-scripts` (image et CI) : `canvas` est déballé mais jamais
  compilé ni téléchargé, et n'entre pas dans le bundle navigateur. Le `jsdom`
  de développement (banc de l'éditeur) passe de 24 à 26 : l'ancien tirait
  `canvas` 2 → `node-pre-gyp` → `tar` (vulnérabilité critique). `npm audit`,
  complet comme `--omit=dev` : 0.

### P0 (suite) — 2026-10-29 : la page

**Ce que l'ADR n'avait pas vu : la personnalisation.** Le moteur partagé
reçoit un document DÉJÀ personnalisé. Côté serveur, c'est
`carte_rendu.personnaliser` (Python) qui substitue les marqueurs, retire les
lignes et les objets vides, remplace la police qui n'a pas les glyphes de la
langue et abaisse le plancher. Sans elle, le navigateur aurait dessiné
« {{ table }} » là où la carte n'a rien. Décision :

- les **valeurs** (dates construites par langue comprises) sont calculées par
  le serveur et publiées dans `etat.personnalisation` — jamais recalculées en
  JavaScript ;
- la **substitution** est réécrite dans `frontend/src/studio/personnaliser.js`
  et tenue identique par `backend/vecteurs_personnaliser.py` : douze cas
  passés dans la fonction Python réelle, écrits dans
  `backend/tests/vecteurs_personnaliser.json`. `pytest` tombe si le fichier
  n'est plus à jour ; `npm test` tombe si le JavaScript ne donne plus les
  mêmes sorties. Une modification commence côté Python ;
- `test_les_valeurs_publiees_donnent_le_document_que_le_serveur_rend` ferme
  la boucle : les valeurs publiées, passées à la personnalisation, donnent
  exactement le document que l'aperçu serveur envoie au rendu.

**Livré.**

- `/evenements/:id/studio`, hors du `Layout` : barre du haut (retour,
  annuler / rétablir, enregistrer, **Épreuve** = rendu serveur du document en
  cours), rail (**Calques**, **Photos** — les seules entrées qui fonctionnent
  en P0 ; les autres arrivent avec leur étape), barre contextuelle (position
  et taille au dixième de mm), carte au centre avec zoom, barre du bas (faces,
  **Vérifications** comptées, zoom). Le bloc d'accès est un calque cadenassé,
  à la place que le serveur réserve. Lien depuis la fiche : « Ouvrir le studio
  plein écran » ; l'éditeur en panneau reste.
- L'état d'édition (`useEditionCarte`), l'aperçu serveur (`useApercuServeur`),
  les réglages photo et les dialogues sont **extraits** de l'éditeur en
  panneau et partagés : un défaut corrigé l'est pour les deux.
- Rendu local (`useRenduLocal`, `moteur.js`) : polices de la carte seulement
  (Noto Sans SC pèse 10 Mo), chargées par `FontFace` et **vérifiées
  appliquées** ; une police qui ne s'applique pas fait retomber sur l'aperçu
  serveur, annoncé, avec « Réessayer ». Rendu hors écran puis recopié d'un
  coup ; un rendu à la fois, la dernière demande gagne ; un échec n'efface
  rien. Le cache de chasses de fabric est vidé à chaque police nouvelle.
- fabric dans **un chunk à part**, chargé seulement par la page du studio,
  qui n'est **pas** dans le préchargement à l'inactivité
  (`importeursALaDemande`). `tests/chunk-studio.test.mjs` le garde ; vérifié
  sur le build : seul `Studio-*.js` référence le chunk de fabric.
- Compatible avec la CSP de production (Caddyfile) : polices servies par la
  même origine (`font-src 'self'`), photos en URL d'objet (`img-src blob:`),
  et aucun `eval` ni `new Function` dans fabric ou le module partagé
  (vérifié sur le build).

**Vérifié en cassant** (chaque garde-fou tombe) : blancs à la JavaScript,
plancher non abaissé, `depend_de` ignoré, marqueur partiel, moteur sans
personnalisation, direction RTL perdue, import statique du moteur depuis la
fiche, studio dans le préchargement, police « appliquée » sans vérification,
secours serveur coupé, annulation qui empile `null`, échec synchrone de
`FontFace` mis en cache (défaut réel trouvé et corrigé), valeurs publiées
sans l'événement, réception publiée différente du rendu.

**Ce qui n'est PAS encore vérifié, et qu'il ne faut pas croire vérifié.**

- Le rendu local n'a tourné que contre des doublures de fabric et dans jsdom
  (qui n'a ni canevas ni `FontFace` : il valide le chemin de secours). Il n'a
  pas encore été vu dans un vrai navigateur sur l'application en marche.
- La comparaison automatique navigateur / serveur (§2.2, dernière ligne)
  reste à construire : elle demande un navigateur sans tête ET le service de
  rendu avec Cairo dans la même CI.
- Divergence connue, à mesurer par cette comparaison : sur une carte arabe
  ou chinoise, un texte LATIN composé dans la police de repli (Noto) n'a pas
  ses glyphes ; Pango et le navigateur choisissent chacun leur propre fonte
  de secours, glyphe par glyphe.

### P0 — vu dans un vrai navigateur (2026-11-01)

Le moteur partagé a tourné dans Chromium sur un vrai modèle
(`deux_colonnes.affiche`) avec les fichiers de police du registre : polices
appliquées et vérifiées, personnalisation juste, contre-épreuve d'une police
cassée détectée, 81 ms par rendu à 150 ppp. Puis la page entière du studio,
dans le même navigateur, sur « La croix ». Ce second banc a trouvé deux
défauts, corrigés :

- **La carte débordait de son aire**, coupée à droite : l'aire n'était
  mesurée que par un `ResizeObserver`, qui ne rappelle qu'à la peinture
  suivante — et pas du tout tant que la page est masquée. Mesure synchrone
  au montage, puis suivie (`useLayoutEffect`, plus `resize`).
- **Fausse alarme du registre A.** L'éditeur jugeait le QR recouvert sur les
  BOÎTES ; le serveur juge l'ENCRE (`carte_document.couvre`). Le cadre de la
  carte entourait le QR : bordure rouge et « Un élément recouvre le QR »
  bloquant dans les Vérifications — un refus que le serveur ne prononce pas.
  Le défaut existait aussi dans l'éditeur en panneau. La règle est réécrite
  dans `frontend/src/studio/couvre.js`, tenue par
  `backend/vecteurs_couvre.py` (seize cas, dont les miroirs d'un ornement
  d'angle) ; la palette publie les zones libres des ornements et l'épaisseur
  minimale. Le banc jsdom vérifie qu'il n'y a plus d'alarme sur « La croix » —
  après avoir été corrigé lui-même : son faux serveur ne renvoyait pas la zone
  du QR après un enregistrement, et tout contrôle fait ensuite passait à vide.

### P1 — les textes (2026-11-01)

**Livré.**

- Rail **Textes** (ouvert par défaut) : contenu, **champs de l'invité** en
  puces insérées au curseur, police, taille, « si le texte ne tient pas »
  (rétrécir / à la ligne / couper, avec ce que chacun fait), taille minimale,
  couleur (sélecteur et couleurs déjà présentes sur la carte), alignement,
  interligne, espacement des lettres. **Double-clic** sur un texte de la
  carte : on écrit.
- **Le plancher d'impression n'est pas proposé** : le curseur de taille
  commence au `corps_min_pt` mesuré de la police ; changer pour une police
  plus exigeante remonte la taille. Une carte déjà en dessous le dit et
  propose de remonter.
- **Un champ inconnu se voit en tapant** (`{{surnom}}`), avant d'être refusé
  à l'enregistrement.
- **Ajouter, dupliquer, supprimer, avancer / reculer d'un plan** : barre
  contextuelle et raccourcis (Suppr, Ctrl+D, Ctrl+] / Ctrl+[) — jamais quand
  on écrit dans un champ. Les opérations sont des fonctions pures
  (`operations.js`) ; le gabarit d'un texte neuf (`texte-neuf.json`) passe
  dans le vrai validateur (`test_studio_gabarits.py`), qui vérifie aussi que
  chaque champ du serveur a son libellé. Un document produit par le banc
  (texte ajouté, champ inséré, copie) a été passé dans `carte_document.valider` :
  accepté, aucun avertissement.
- **L'annulation suit le geste, pas la touche** : une frappe est UN pas
  (posé quand on quitte le champ) ; Ctrl+Z pendant la frappe défait la
  frappe ; une opération faite pendant une frappe clôt d'abord la frappe ; une
  opération sans effet (déjà au premier plan) n'empile rien et ne marque pas
  la carte « modifiée ». Les trois derniers étaient des défauts réels, trouvés
  par le banc jsdom.

**Vérifié en cassant** : entrée modifiée en place, texte neuf sous le
plancher, copie non décalée, bornes de calque, Suppr dans un champ, frappe
lettre par lettre, champ inconnu muet, opération sans effet qui empile,
geste ouvert non annulé, opération qui ne clôt pas la frappe, miroir /
opacité / anneau ignorés dans `couvre.js`, studio revenu aux boîtes, et côté
Python une règle de `couvre` modifiée sans régénérer les vecteurs.

**Reste de P1** : écrire directement dans la boîte sur la carte (le
double-clic ouvre aujourd'hui le champ du panneau), rotation, sélection
multiple, alignement et distribution.

### P1·a — écrire directement sur la carte (2026-11-05)

**Livré.**

- **Double-clic, ou Entrée sur la boîte** (le clavier seul suffit) : une
  zone d'écriture se pose sur la boîte du texte, curseur à la fin, dans la
  police, le corps, l'interligne, l'interlettrage, l'alignement et le sens
  que le moteur emploiera — police de repli de la langue comprise
  (`policePour`, déjà tenue par vecteurs). Pendant l'écriture, le moteur
  dessine la carte SANS ce texte (`masquerPourEcriture`) : sinon on le
  verrait deux fois, « {{prenom}} » sur « Awa ». En secours serveur, la zone
  prend la couleur du fond de la carte, l'image montrant encore l'ancien
  texte. Le panneau Textes reste ouvert à côté et suit la frappe ; ses puces
  de champs s'insèrent **dans la zone de la carte**, au curseur, sans lui
  voler le focus.
- **Trois sorties, chacune UN pas d'annulation** : quitter la zone garde la
  frappe ; Ctrl/Cmd+Entrée la garde et rend le clavier à la boîte ; Échap
  l'abandonne — par la pile, « Rétablir » la rend. Entrée seule va à la
  ligne. Échap **sans avoir rien tapé ne défait rien** (`abandonner`, ajouté
  à `useEditionCarte` : appeler `annuler` aurait défait le geste d'avant,
  l'ajout du texte par exemple). Changer de sélection ou de face ferme la
  zone ET clôt la frappe, sinon le geste suivant s'y fondait.
- **Pendant une composition** (pinyin, certains claviers arabes), Échap et
  Entrée appartiennent à l'outil de saisie : ils ne ferment pas la zone.
- Le style de la zone (`ecriture.js`) est **comparé au vrai module partagé** :
  `tests/ecriture.test.mjs` passe le même objet dans `styleEcriture` et dans
  `versFabric` (corps, graisse, style, interlignage, interlettrage,
  alignement, sens, couleur), et lit `_fontSizeMult` et `_fontSizeFraction`
  dans fabric installé.
- **Vu dans Chromium** (banc jetable, non commité : fabric 7.4.0 + vrais
  fichiers du registre, la zone en rouge par-dessus le rendu fabric en noir,
  6 cas). Ce banc a trouvé deux écarts, corrigés :
  - **la zone écrivait 2 à 9 px trop bas**, d'un écart constant : fabric pose
    sa ligne de base à `corps × 1,13 × (1 − 0,222)` sous le haut de ligne,
    CSS centre la police dans sa ligne selon ses métriques. `decalageBase`
    compense, avec les métriques mesurées (`OffscreenCanvas`) de la police
    une fois chargée ;
  - **CSS ajoute l'interlettrage après la dernière lettre, fabric non** :
    un texte aligné à droite glissait d'un espacement. La zone s'élargit
    d'autant du côté où la ligne finit.
  Après correction : Cormorant (gauche, droite, centré, interlettré), Great
  Vibes, et l'arabe en Noto Naskh (RTL) se superposent ; retours à la ligne
  identiques dans les 6 cas.
- **La parité des six langues devient un test** (`tests/parite.test.mjs`) :
  EXCELLENCE.md la citait, elle n'était vérifiée que par un script lancé à
  la main (`frontend/_keychk.mjs`). Il compare aussi les variables (`{n}`).

**Vérifié en cassant** (22 mutations, toutes tombent) : facteur d'interligne,
fraction de ligne de base, corps sans passer par les millimètres,
interlettrage en points bruts, police déclarée au lieu de celle de la langue,
sens perdu, demi-interlignage ignoré, interlettrage traînant oublié,
métriques d'une police non chargée mises en cache, masquage en place,
composition interceptée, Entrée seule qui valide, Échap branché sur
`annuler`, `abandonner` sans garde, fermeture ou validation sans clore la
frappe, champ inséré dans le panneau au lieu de la carte, Entrée sur la
boîte sans effet, pas de fond en secours, zone sans le style du moteur, zone
sans le focus, clé absente en chinois, variable perdue en anglais. Le
document produit par le banc jsdom (texte ajouté, écrit sur la carte, champ
inséré, abandons, rétablissements) passe `carte_document.valider` : accepté,
aucun avertissement. Aucune règle Python n'a été réécrite dans ce lot.

**Ce qui n'est PAS vérifié.**

- **L'application en marche, dans un vrai navigateur.** Le banc Chromium
  comparait la zone au moteur hors de l'application ; le geste complet
  (double-clic, frappe, sorties) n'a tourné que dans jsdom, qui n'a ni
  canevas, ni `OffscreenCanvas`, ni mise en page. Donc dans jsdom : pas de
  correction de ligne de base, et rien ne prouve le câblage de
  `metriquesPolice` ni du `translateY`. Une mutation qui les retirerait ne
  ferait tomber aucun test.
- **Le masquage du texte pendant l'écriture** n'est tenu que par sa fonction
  pure : dans jsdom, le rendu local est indisponible, et retirer
  `masquerPourEcriture` de `StudioPleinEcran` ne ferait tomber aucun test.
- **La puce qui ne vole pas le focus** (`onMouseDown` + `preventDefault`) :
  jsdom ne déplace pas le focus au clic, le banc ne peut pas le voir.
- Un texte en **« rétrécir »** s'écrit à son corps déclaré : le rétrécissement
  ne s'applique qu'à la sortie de la zone. Choix assumé (le corps changerait
  sous les doigts à chaque lettre), pas encore vu par un organisateur.
- Les réglages du panneau autres que les puces (police, curseurs) ferment
  la zone en lui prenant le focus. La frappe est gardée ; on rouvre d'un
  double-clic.

**Trouvé, hors de ce lot, à traiter avec la comparaison du §2.2.** Inter est
une police **variable** (axe de taille optique). fabric mesure les chasses à
400 px (`CACHE_FONT_SIZE`), où la taille optique est au maximum, puis dessine
au corps réel : à 9 pt, une ligne de 18 caractères mesure 227,9 px chez
fabric, et 235,3 px pour le canevas brut comme pour CSS. Conséquences : la
zone ne peut pas se superposer exactement à un texte en Inter (≈ 3 %
d'écart en largeur, retours à la ligne identiques sur les cas essayés), et
surtout **le serveur (Pango) applique-t-il la taille optique comme
Chromium ?** Si non, retours à la ligne divergents navigateur / serveur sur
toute police variable du registre. À mesurer, pas à supposer.

