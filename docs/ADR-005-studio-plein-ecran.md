# ADR-005 — Le studio plein écran : un espace d'édition complet

**Statut : accepté (Christian, 2026-10-29).**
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

