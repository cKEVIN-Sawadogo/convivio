# Structures et habillages — comment huit compositions en font trente

> **ARCHIVÉ le 2026-11-19 (ADR-010).** Le studio, le moteur de rendu et les modèles calculés sont retirés ; ce document décrit le code sous l'étiquette git `studio-v1`. Il est gardé pour l'histoire des décisions, pas comme référence du produit.

> Décision produit du 2026-08-08, en application de l'ADR-004 §9 (« trente
> modèles perçus pour huit structures maintenues »).
>
> Voir `docs/MODELES_CARTE.md` (ce qu'est un modèle), `docs/FORMAT_DOCUMENT_CARTE.md`
> (le document), `docs/DATES_ET_LIEUX.md` (ce que porte une carte).

---

## 1. Le problème que ça résout

Un catalogue de modèles dessinés un par un est un **tapis roulant** : il faut en
produire indéfiniment, et chaque correction se répète autant de fois qu'il y a
de modèles. L'ADR-004 §9 le nomme comme le risque principal du chantier. Un
fondateur seul plus un catalogue à nourrir donne un catalogue daté en dix-huit
mois — exactement le reproche fait aujourd'hui aux plateformes installées.

La sortie n'est pas de dessiner plus vite. C'est de **séparer ce qui se dessine
de ce qui s'habille.**

Une carte de mariage en or et une carte de gala en anthracite peuvent partager
la même ossature : un titre calligraphié en haut, une date en croix au centre,
un lieu sous un séparateur, le QR en bas. Ce qui les distingue n'est pas la
composition, c'est la **palette**, l'**appariement de polices** et le **jeu
d'ornements**. Ce sont trois choses qu'une machine sait recombiner et qu'un
humain n'a pas besoin de redessiner.

Huit compositions × quelques habillages donnent une trentaine de cartes
perçues. Et une correction faite sur une composition les corrige toutes.

**Le revers, à dire franchement :** deux types d'événement partagent une
ossature, et un œil averti peut le voir. C'est le prix, il est assumé — un
catalogue vivant vaut mieux qu'un catalogue plus varié qui cesse d'être
entretenu au bout d'un an.

## 2. Les trois objets

**Une structure** est un document au sens de `FORMAT_DOCUMENT_CARTE.md` où les
couleurs, les polices et les ornements sont remplacés par des **rôles** — des
jetons symboliques. Elle porte la composition : les positions en millimètres,
les corps, les alignements, les dépendances (`depend_de`), le bloc d'accès.

**Un habillage** donne une valeur à chaque rôle. Rien d'autre. Il ne déplace
rien, il ne change aucune taille.

**Un modèle** est le résultat : structure × habillage, résolu en un document
ordinaire que le reste du moteur ne distingue pas d'un document écrit à la
main.

C'est la propriété qui compte : **le format de document ne connaît ni
structures ni habillages.** La recombinaison a lieu avant lui et s'arrête à sa
porte. Aucune notion nouvelle n'entre dans `carte_document.py`, dans le service
de rendu, ni dans les cartes déjà produites.

### 2.1 — Les structures écrites, et ce que chacune éprouve

Une structure n'entre au socle que si elle apporte une **composition**, pas une
variante. Le critère est simple et sévère : posée à côté des autres en niveaux
de gris, se distingue-t-elle encore ?

| Structure | Format | Ce qu'elle apporte | Ce qu'elle a appris au système |
|---|---|---|---|
| `croix` | A6 | la date en croix, le quantième domine | l'empreinte du bloc d'accès vaut `taille × 1,344` (§5.2) |
| `deux_colonnes` | A6 | cérémonie et réception côte à côte | une composition doit savoir se **replier** (`depend_de`) |
| `bandeau` | A6 | un aplat en haut, prénoms en réserve | l'aplat est la carte **retournée** : aucun rôle nouveau |
| `laterale` | A6 | l'axe rompu, tout ferré à gauche | le bloc d'accès se cale sur l'axe, il ne se centre pas |
| `paysage` | A6 ↔ | la seule qui ne soit pas en portrait | une structure ne change jamais d'orientation (§5.3) |
| `carre` | 140 × 140 | **aucun axe dominant**, une diagonale construite | l'orientation ne suffisait pas : c'est la **proportion** (§5.3) |
| `talon` | 90 × 200 | le billet à souche, le QR **isolé par un trait** | une carte peut porter deux densités de lecture |
| `ample` | A5 | la marge haute : 42 mm de silence | ce qui remplit une carte n'est pas son format (§5.4) |

Les trois premières partageaient toutes le **même axe centré**. C'était
exactement le risque annoncé au §1 — des cartes qui ne sont qu'une carte
repeinte. `laterale` est la première à rompre l'axe, et c'est pour ça qu'elle
existe : le catalogue avait besoin d'un contraste de composition, pas d'une
sixième palette.

### 2.2 — Pourquoi les trois dernières changent de format (2026-08-11)

En cherchant une sixième composition en **A6 portrait**, l'arithmétique a
tranché avant le dessin, comme au §5.4 :

    148 mm de hauteur
    − 12 mm    de marges
    − 28,2 mm  d'empreinte du bloc d'accès
    − ~88 mm   de prénoms, date, heure, lieu, ville
    = ~20 mm   de blanc, répartis en quatre intervalles

**L'A6 portrait est saturé.** Quatre structures s'y tiennent déjà, et une
cinquième n'aurait pu être qu'une des quatre repeinte — précisément ce que le
§1 interdit. Ce n'est pas un manque d'imagination : c'est que sur 105 × 148 mm,
le jeu de renseignements et le QR occupent tout, et qu'il ne reste pas de quoi
faire un geste.

Le catalogue grandit donc de deux façons, et **aucune des deux n'est de serrer
davantage** :

1. **changer de format** — le carré n'a pas d'axe, le billet a deux registres,
   l'A5 a de l'air. Chacun pose un problème de composition que l'A6 ne pose pas ;
2. **ajouter un habillage** — cinq fois moins cher qu'une structure, et §8 dit
   pourquoi c'est le levier à privilégier.

Conséquence à assumer : un organisateur en A6 portrait voit 20 modèles sur 40.
C'est honnête — les vingt autres ne tiendraient pas sur sa carte, et le
catalogue le lui dit avant qu'il ne choisisse plutôt qu'après.

Un détail que cette rupture a imposé : **le QR ne se centre pas sur la carte,
il se cale sur la colonne.** Un élément centré au milieu d'une page ferrée à
gauche détruit l'effet, et un bloc d'accès est un élément comme un autre. Son
bord gauche tombe donc à 26 mm — ce qui met son centre à 40,112, un nombre
qu'on ne devine pas et qu'on calcule depuis l'empreinte.

## 3. Les rôles

Peu, et nommés par leur **fonction dans la lecture**, jamais par leur
apparence. Un rôle qui s'appellerait `or` serait faux dès le premier habillage
anthracite.

| Rôle | Ce qu'il porte |
|---|---|
| `$fond` | le papier |
| `$encre` | ce qui doit être lu en premier — les noms, le quantième |
| `$encre_douce` | ce qui situe sans réclamer — la ville, l'heure |
| `$accent` | les filets, les ornements, ce qui structure sans dire |
| `$titre` | la police des noms |
| `$chiffre` | la police du quantième et des nombres composés en grand |
| `$courant` | la police du texte qui se lit en phrase |
| `$menu` | la police des libellés en capitales espacées |
| `$cadre` | l'ornement de cadre, s'il y en a un |
| `$angle` | l'ornement d'angle |
| `$separateur` | le petit ornement qui sépare deux blocs |

Un habillage peut laisser un rôle d'ornement **vide** : la structure perd son
cadre et devient sa propre variante dépouillée. C'est le même mécanisme que
`depend_de` (`FORMAT_DOCUMENT_CARTE.md` §4.5) — l'objet disparaît, il ne reste
pas un trou.

## 4. La règle qui décide de tout : on refuse, on n'ajuste pas

Une structure déclare ses corps en points, choisis pour cette composition-là.
Un habillage propose des polices. **Toutes les polices ne tiennent pas à tous
les corps.**

Le registre porte pour chaque police un `corps_min_pt` **mesuré**, pas déclaré
(`MODELES_CARTE.md` §3.4). Cormorant demande 23,8 pt : c'est une police de
titrage, ses déliés disparaissent à l'impression en dessous. EB Garamond tient
à 14,9.

Deux issues possibles quand un habillage propose Cormorant là où la structure
compose à 16 pt :

1. **Remonter le corps à 23,8.** Non. La structure a été composée autour de
   16 pt — les blancs, les alignements, la place laissée au QR. Remonter un
   corps casse la composition ailleurs, sans le dire.
2. **Refuser la combinaison.** Oui. Elle n'est pas offerte, c'est tout.

Et le corollaire, qui est la vraie décision de ce document :

> **Le catalogue n'est pas déclaré, il est calculé.** Ce qu'un organisateur
> voit, c'est exactement l'ensemble des combinaisons qui ont passé la mesure.

« Trente modèles » n'est donc pas une promesse : c'est un nombre qu'un test
recompte à chaque exécution. S'il tombe à vingt-deux parce qu'une police a
changé de plancher, on le sait le jour même — et non le jour où un organisateur
imprime.

### 4.1 — Un rôle a le PLUS HAUT des planchers de ses polices

Appris en se faisant refuser deux fois de suite, à deux structures d'intervalle.

`$titre` reçoit Cormorant Bold chez le mariage (19,8 pt), EB Garamond au
baptême (14,9) et **Playfair Display au gala et à l'anniversaire (23,8)**. Le
plancher de `$titre` n'est donc pas 14,9 : c'est **23,8**. Composer en dessous
n'est pas interdit — c'est n'être compatible qu'avec une partie du catalogue.
Parfois voulu, jamais par surprise.

`modeles.planchers_des_roles()` les calcule. Aujourd'hui :

| Rôle | Plancher | Ce que ça veut dire |
|---|---|---|
| `$texte` | 8,5 pt | dates, heures, libellés, villes |
| `$nom_propre` | 14,9 pt | un nom de lieu à taille de lecture |
| `$accent` | 17,0 pt | la phrase en italique |
| `$titre` | 23,8 pt | **du titrage au sens propre** |
| `$noms` | 29,8 pt | la calligraphie des prénoms |

La conséquence pratique tient en une phrase : **une date, une heure ou un
libellé se composent en `$texte`.** Deux structures ont voulu mettre `$titre`
sur une heure ou une date, et les deux se sont fait refuser.

Un test le vérifie désormais avant `composer`, non pour doubler le refus mais
pour **désigner le coupable** — le rôle, son plancher, et l'habillage qui
l'impose. « Playfair Display à 20 pt » laisse chercher où et pourquoi.

### 4.2 — Avertir un humain, refuser un catalogue

`carte_document.avertissements()` **avertit** au lieu de refuser, et c'est
juste : sur SA carte, l'organisateur a le droit de garder un choix imparfait
(`FORMAT_DOCUMENT_CARTE.md`, registre B).

Mais un modèle qu'on **livre** n'est la carte de personne encore. Le même
avertissement y devient un refus. Ce n'est pas une incohérence : c'est la même
règle appliquée à deux moments différents de la responsabilité.

## 5. Ce que la matrice doit vérifier, en entier

Pas un échantillon. Chaque structure × chaque habillage × chaque langue :

- **les planchers typographiques**, en tenant compte de `corps_min` — un texte
  qui rétrécit peut passer sous le plancher pour un seul invité, et pour lui
  seul (`avertissements`) ;
- **la contenance** — le document valide, donc rien hors carte, rien sur le QR,
  bloc d'accès dans la marge ;
- **le contraste du bloc d'accès** — un habillage sombre exige le cartouche
  clair, ce que `contraste_suffisant` signale et que le tampon pose ;
- **les six langues** — l'arabe et le chinois exigent leurs polices ; un
  habillage qui ne propose que des polices latines doit déclarer ses replis,
  sinon fabric retombe sur une autre fonte **en silence** et le rendu cesse de
  correspondre à ce qui a été validé.

Le nombre de combinaisons est le produit de trois petits nombres. Il n'y a
aucune raison d'échantillonner.

### 5.1 — Le catalogue dépend aussi du format

Découvert le 2026-08-08 en éprouvant la structure de référence : en dessous
d'un certain format, « Or sur ivoire » tombe alors que les autres habillages
passent.

La raison est physique, pas esthétique. **Le plancher du QR ne rétrécit pas
avec la carte** (`QR_MM_MIN`, `MODELES_CARTE.md` §3.2) ; le cadre, lui,
rétrécit. `cadre_coins` a l'intérieur le plus étroit du registre : à un certain
point, l'ornement vient recouvrir le QR, et `valider` refuse — ce qui est
exactement son travail.

Conséquence : `catalogue()` prend un format. Sans lui, on offrirait un modèle
qu'il faudrait ensuite retirer à l'organisateur, ce qui est la pire façon de
dire non.

C'est aussi pourquoi une structure ne choisit pas la position de son QR « à
l'œil » : elle doit valoir pour tous les ornements qu'un habillage peut poser
dans `$cadre`, **y compris aucun**. Le test de la matrice le revérifie à chaque
combinaison plutôt que de faire confiance à un commentaire.

Aucun format frontière n'est écrit en dur dans les tests. Elle bouge dès qu'on
retouche une composition — remonter le bloc d'accès de 3,5 mm l'a fait passer
de 90 × 130 à 85 × 120, ce qui est une bonne nouvelle et n'a aucune raison de
faire échouer quoi que ce soit. On vérifie deux règles : un format plus petit
n'offre jamais davantage, et il existe un format où le catalogue se réduit —
faute de quoi le contrôle serait du code mort qui rassure.

### 5.2 — `taille` n'est pas l'encombrement

Corollaire de la même journée, et le piège le plus coûteux rencontré jusqu'ici.

**L'empreinte réelle du bloc d'accès vaut `taille × 1,344`.** Trois couches
s'ajoutent, dont aucune n'apparaît dans le document : le code écrit sous le QR
(le repli de SCAN-01), la zone de silence du QR, puis le cartouche clair. Un
auteur de structure qui raisonne avec les 21 mm qu'il a écrits se trompe d'un
tiers.

Pire : la troisième couche était invisible pour le validateur. `CARTOUCHE_MARGE`
vivait dans `carte_tampon`, le module qui la **peint** — ce qui semblait
naturel et ne l'était pas. Le validateur garantissait donc la place du bloc
sans le cartouche pendant que le tampon en peignait 1,5 mm de plus tout autour.
Ces 1,5 mm n'étaient vus par rien : ni la marge de sécurité (le massicot), ni
la zone interdite (le texte voisin), ni le contrôle « hors carte ».

La règle qui en sort : **un chiffre qui décide d'une géométrie appartient au
module qui valide la géométrie**, pas à celui qui la dessine.

### 5.3 — Une structure ne change jamais de **proportion**

Trouvé le jour où la première structure paysage est entrée au socle.

`adapter_format` met à l'échelle et recentre. Demandez-lui de passer une
composition paysage en portrait : **elle réussit.** Elle produit une petite
carte paysage flottant au milieu d'une carte portrait, avec d'énormes blancs en
haut et en bas. Le document est valide, tous les invariants tiennent, et
personne n'a jamais voulu ça. Deux combinaisons passaient ainsi pour
disponibles en A6 portrait.

Ce n'est pas une adaptation, c'est **une erreur avec des marges**. Une
composition est pensée pour un sens de lecture ; changer ce sens n'est pas un
redimensionnement, c'est un autre dessin.

Le contrôle vit dans `tient_au_format` — donc dans le catalogue, qui promet — et
non dans `adapter_format`, qui reste une transformation de bas niveau.

**Généralisé le 2026-08-11.** Le contrôle comparait `largeur >= hauteur`. Deux
structures entrées le même jour l'ont mis en défaut coup sur coup :

| | Rapport | Rangée | Offerte à tort en | Le résultat |
|---|---|---|---|---|
| `carre` | 1,00 | paysage | 148 × 105 | un carré de 105 mm, 21 mm de blanc de chaque côté |
| `talon` | 0,45 | portrait | 105 × 148 | un billet de 66 mm de large au milieu d'une carte de 105 |

« Portrait » va du A6 (0,71) au billet (0,45) : l'orientation n'était qu'un cas
particulier grossier. La règle est la **proportion**, à 6 % près
(`modeles.proportion_compatible`). Six pour cent, parce que `adapter_format`
recentre : l'écart se partage entre les deux bords et laisse au plus 3 % de
blanc de chaque côté — 3 mm sur un A6, l'ordre de grandeur d'une marge.

`orientation()` demeure, mais pour **nommer** : un catalogue se présente à un
humain, et « aucune structure carrée à ce format » se lit mieux que « rapport
1,000 incompatible avec 1,410 ».

### 5.3 bis — Un modèle offert à un format doit aussi s'y **imprimer**

Trouvé le même jour, en mesurant. `composer` refuse un modèle qui produit le
moindre avertissement (§4.2). `adapter_format`, elle, ne fait que **valider** —
elle vérifie que le document tient, pas qu'il s'imprime bien.

L'indulgence du registre B rentrait donc par la porte de derrière : à
85 × 120 mm — le format frontière que §5.1 cite justement — **douze
combinaisons** étaient offertes alors que Great Vibes y descendait à 24,1 pt et
Jost à 6,9.

Rétrécir une carte rétrécit ses corps. Le plancher d'impression, lui, est une
propriété du **papier** : il ne rétrécit pas. `tient_au_format` exige désormais
zéro avertissement **au format demandé**, et 85 × 120 mm est passé de quinze
modèles à trois. Ce n'est pas une perte : les douze autres promettaient des
déliés qui disparaissent au tirage.

### 5.4 — Ce qu'une carte A6 ne peut PAS porter

En cherchant à écrire une structure à photo, l'arithmétique a tranché avant le
dessin, et le résultat mérite d'être écrit pour que personne ne le recommence :

    148 mm de hauteur
    − 28,2 mm  d'empreinte du bloc d'accès
    − ~50 mm   de bandeau photo digne de ce nom
    = 70 mm    pour les prénoms, la date, l'heure, le lieu et la ville

Ces 70 mm suffisent au texte, mais sans un millimètre d'air entre les blocs —
et l'air est ce qui distingue une composition d'un empilement. **Une photo et
le bloc d'information complet ne tiennent pas ensemble sur un A6 portrait.**

Trois sorties étaient possibles. **Tranchées le 2026-08-11, et deux le sont par
la mesure plutôt que par le goût.**

**Sortie 2 — la bande verticale : REFUSÉE, arithmétiquement.** Une bande de
40 mm sur un A6 laisse 53 mm utiles. Le nom le plus banal du public visé,
« Ouédraogo-Kaboré », y demande — chaque police de `$noms` composée à **son
propre plancher d'impression**, c'est-à-dire aussi petit qu'elle a le droit
d'aller :

| Police de `$noms` | Plancher | Largeur exigée | Verdict |
|---|---|---|---|
| Playfair Display | 23,8 pt | 75,1 mm | déborde de 22,1 mm |
| Great Vibes | 29,8 pt | 68,3 mm | déborde de 15,3 mm |
| Dancing Script | 23,8 pt | 57,0 mm | déborde de 4,0 mm |
| Inter Bold | 3,8 pt | 12,5 mm | tient — à 3,8 pt |

Trois polices sur quatre ne peuvent pas écrire un patronyme burkinabè dans
cette colonne. La quatrième le peut en descendant à 3,8 pt, ce qui n'est plus
un prénom, c'est une mention légale. Une bande verticale rendrait donc la
structure incompatible avec quatre habillages sur cinq — et le catalogue le
dirait, mais après coup.

**Sortie 1 — le verso : gardée, mais pas comme réponse.** Elle marche, et elle
ne coûte rien. Mais neuf invités sur dix reçoivent leur carte par WhatsApp
(ADR-004 §5), où l'on regarde **une** image. Une photo au verso est une photo
que presque personne ne voit. C'est un complément légitime, pas la réponse à
« je veux une carte avec notre photo ».

**Sortie 3 — le format plus haut : RETENUE.** L'A5 (148 × 210) est le premier
format où l'air existe, et il reste **standard** — même enveloppe, même
machine, aucune surprise à l'impression. Le coût que §3 annonçait est réel : le
papier double. Mais il devient alors un choix lisible — « la photo demande une
plus grande carte » — au lieu d'une contrainte cachée.

**Ce que l'A5 n'a PAS donné, et qui est la vraie leçon.** La structure `ample`
a été écrite en A5 sans photo, et elle n'a dégagé que **42 mm** de silence.
Doubler la surface n'a pas doublé le vide, parce que les prénoms, la date,
l'heure, le lieu, la ville et le QR grandissent avec la carte. **Ce qui remplit
une carte n'est pas son format, c'est son jeu de renseignements.** Un champ
photo vraiment vaste exigera de renoncer à une ligne — la ville, ou l'heure de
réception — pas d'agrandir encore.

### 5.5 — La structure à photo attend une chose, et ce n'est pas un dessin

Elle est la **neuvième**, hors socle, et elle est bloquée sur le format de
document, pas sur la composition :

`MODELES_CARTE.md` §5 dit que « les emplacements photo sont vides, avec un état
vide pensé ». **Cet état n'existe pas.** `carte_document._valider_image` exige
une `cle` non vide, préfixée par l'événement — un modèle étant partagé, il ne
peut référencer aucune clé, et `test_aucune_structure_ne_reference_d_image` le
vérifie. Une structure ne peut donc pas contenir d'objet image du tout.

**Les trois étapes sont faites (2026-09-09).** Ce qui suit remplace la liste
de ce qui restait à faire, et conserve le raisonnement.

#### L'arbitrage : un troisième état, à côté des registres A et B

Un emplacement vide n'est **ni valide-et-bon, ni invalide**. Il est
**INCOMPLET**, et le vocabulaire du document n'avait pas de mot pour ça :

| État | Qui le tient | Ce qui se passe |
|---|---|---|
| Registre A | `valider()` | refusé, la carte ne s'enregistre pas |
| Registre B | `avertissements()` | signalé ; ça s'enregistre et ça s'imprime |
| **Incomplet** | `emplacements_vides()` | s'enregistre, se MONTRE, et **bloque la génération** |

1. **`cle: ""` est admis par le validateur.** Refuser à l'enregistrement serait
   absurde : on ne peut pas exiger la photo avant que la carte existe.

2. **Le rendu dessine une HACHURE.** Trois façons de le faire, et deux sont
   mauvaises. *Ne rien dessiner* laisse un trou qui se lit comme une panne de
   rendu — l'organisateur croit avoir choisi un modèle raté et n'apprend jamais
   que l'emplacement existait. *Un aplat uni* se lit comme un choix de design :
   on le laisse en place, et il part chez trois cents invités. *Une hachure* ne
   ressemble à rien de fini, et c'est tout son intérêt : elle dit « il manque
   quelque chose ici, et c'est prévu », sans qu'on ait à l'expliquer. Le pas
   de la hachure suit la résolution, sinon elle deviendrait un aplat à 300 ppp.

3. **La génération refuse (409).** Pas un avertissement. Trois cents cartons
   postés avec un trou à la place de la photo du couple ne sont pas un résultat
   dégradé : c'est un résultat faux, et une fois partis, ça ne se rattrape pas.
   C'est la décision du bouton grisé du livre photo (`EXCELLENCE.md` §4) — on
   n'encaisse pas ce qu'on ne peut pas honorer.

   Le refus arrive **avant la boucle**, pas dedans : un emplacement vide manque
   pour tous les invités ou pour aucun, et le vérifier au premier rendu
   laisserait des fichiers écrits pour les précédents — un échec à moitié fait.

   409 et non 400 : la requête est bien formée, c'est l'ÉTAT de la carte qui
   l'empêche. Le front doit proposer d'ouvrir le studio, pas afficher
   « requête invalide ».

#### Deux garde-fous qui n'ont pas bougé d'un millimètre

`cle: ""` est la SEULE permissivité ajoutée. Une URL distante, une clé d'un
autre événement, un `file://`, une traversée de chemin : tout cela reste refusé,
et un test le vérifie clé par clé. La permissivité neuve ne doit jamais
s'étendre par capillarité — c'est ainsi que les frontières cèdent.

`emplacements_vides()` est une **fonction**, pas un champ du document. La
réponse se recalcule à chaque lecture : un booléen posé à la sauvegarde
resterait vrai après le téléversement de la photo, ou faux après sa suppression.
Ce genre de champ dérive toujours du côté permissif.

#### Ce qui reste avant d'écrire la structure

Le format sait l'exprimer, le moteur sait le rendre, la génération sait le
refuser. Il manque le geste : **déposer une photo dans l'emplacement depuis
l'éditeur**. Tant qu'il n'existe pas, la structure serait une carte que
personne ne peut compléter.

Une contrainte à noter au passage : **aucun texte ne se pose sur un
emplacement de photo.** Les couleurs d'une photo sont inconnues à l'écriture de
la structure, donc aucun contraste ne peut être garanti (§4, §5). Le QR, lui,
le peut — `carte_tampon` mesure le fond réellement rendu et pose un cartouche
si besoin. C'est la seule chose de la carte qui sache se défendre toute seule.

## 6. Ce qu'un habillage ne fait pas

- **Il ne déplace rien.** Un habillage qui bougerait un bloc de deux
  millimètres serait une structure déguisée, et la promesse « une correction
  les corrige toutes » tomberait.
- **Il ne change aucun corps NOMINAL.** Voir §4.
- **Il n'ajoute ni ne retire d'objet.** Il peut vider un rôle d'ornement (§3),
  ce qui fait disparaître l'objet qui en dépend — mais c'est la structure qui a
  prévu cette disparition, pas l'habillage qui l'improvise.

### 6.1 — `corps_min`, lui, VARIE d'un habillage à l'autre — et c'est la règle

Précision apportée le 2026-08-11, en réparant dix tests restés rouges depuis le
2026-08-08. Ils gardaient l'ancienne lecture, et ils avaient raison contre
eux-mêmes : ils exigeaient un `corps_min` identique partout, alors que
`_plancher_effectif` venait justement de le rendre variable.

Les deux valeurs ne sont pas de même nature :

| | Qui la fixe | Varie avec l'habillage ? |
|---|---|---|
| `corps` | le **dessin**, pour cette composition-là | **non, jamais** |
| `corps_min` | le dessin **propose**, la police **impose** | **oui, forcément** |

Une structure qui écrit `corps_min: 22` sur `$noms` ne commet pas de faute :
elle dit « descends jusqu'à 22 si la police le permet ». Chez « Nuit et or »,
Playfair Display le permet jusqu'à 23,8 ; chez « Or sur ivoire », Great Vibes
ne le permet pas et le plancher remonte à 29,8 tout seul. Imposer 29,8 partout
était exactement le défaut du 2026-08-08 — « Ouédraogo-Kaboré » bloqué à 30 pt
en Playfair alors qu'il tenait à 20.

Et comme `corps_min` est un plancher et non une cible, l'abaisser ne rapetisse
rien : le rétrécissement s'arrête dès que le texte tient.

Ce que les tests vérifient depuis :

- `test_un_habillage_ne_deplace_rien_et_ne_change_aucun_corps` — position,
  boîte, alignement, **corps nominal**. Plus `corps_min` ;
- `test_aucune_structure_ne_compose_sous_le_plancher_de_son_role` — le **corps
  nominal** contre le plancher du rôle, plus « un repli ne dépasse pas le corps » ;
- `test_le_plancher_derive_reste_un_plancher` — **nouveau** : après résolution,
  habillage par habillage, `corps_min ≤ corps` et `corps_min` jamais sous le
  plancher d'impression de la police réellement employée.

La justesse d'un plancher, elle, ne se juge pas à sa valeur mais au résultat :
c'est `test_carte_contenance` qui regarde si un nom long **tient**.

### 6.2 — Le catalogue est calculé, et désormais mémorisé

`composer` résout les rôles puis **mesure du texte**, police par police.
`catalogue()` l'appelle 25 fois, `rejets()` 25, la matrice de tests plusieurs
centaines. La mémorisation (forme sérialisée, copie neuve à chaque appel) fait
passer la suite de 2 min 48 à 48 s.

Le contrat qu'elle crée, écrit ici parce qu'il se contournerait sinon : **qui
modifie en mémoire une structure ou un habillage doit appeler
`modeles.vider_compositions()`.** Seuls des tests le font — pour éprouver un
refus sans écrire un habillage bancal sur le disque. `vider_cache()` ne
convient pas dans ce cas : il relirait les fichiers et effacerait la
modification qu'on voulait éprouver.

Si un habillage a besoin de l'une de ces trois choses, c'est qu'il s'agit d'une
**neuvième structure**. Il faut l'écrire comme telle.

## 7. Le rapport aux types d'événement

Un habillage porte les types auxquels il **convient** — pas ceux auxquels il
est réservé. Un organisateur de baptême qui veut l'habillage du gala l'obtient.
Le type sert à ordonner ce qu'on montre en premier, jamais à interdire.

### 7.1 — Trois habillages ajoutés le 2026-08-11, et ce que chacun réparait

Le levier bon marché, appliqué : **8 structures × 8 habillages = 64
combinaisons, 0 rejet.** Aucune composition nouvelle, donc aucune géométrie de
plus à entretenir (§8).

| Type | avant | après |
|---|---|---|
| conference | **8** | 24 |
| bapteme | 16 | 24 |
| concert | 16 | 32 |
| anniversaire | 24 | 32 |
| gala | 24 | 40 |
| mariage | 32 | 40 |

**`affiche`** — l'appariement `concert` était raisonné et **mesuré** dans
`polices/registre.json` depuis le début, et aucun habillage n'en héritait :
Bebas Neue, « l'affiche, le talon, l'énergie », n'était employée nulle part.
Un appariement que rien n'emploie est un travail fait pour rien, et surtout une
police que personne ne vérifie jamais en conditions réelles.

**`ardoise`** — la conférence n'avait qu'un habillage sur cinq qui lui
convienne : huit modèles sur quarante, le type le plus pauvre du catalogue et
le moins cher à nourrir.

**`feuille_tendre`** — le baptême n'en avait que deux, dont « Or sur ivoire »
qui parle d'institution là où l'on annonce un commencement. Il fallait un
second registre doux qui ne soit pas le bleu de « Ciel clair » : la moitié des
familles ne veulent pas de la couleur qu'on associe à un garçon.

### 7.2 — La liste écrite à la main qui a disparu

`ardoise` est le **second fond sombre** du socle, et son arrivée a montré que
le contrôle du bloc d'accès reconnaissait les fonds sombres par une **liste de
teintes écrite à la main** — `("#10141A",)`, c'est-à-dire le seul habillage
sombre qui existait alors.

Il ne testait donc rien pour les quatre autres, et il aurait cessé de protéger
au premier habillage ajouté — silencieusement, puisqu'un `if` sur une liste qui
ne correspond à rien passe toujours.

Le contrôle mesure désormais : sur ce fond, le noir se lit-il mieux que le
blanc ? Le juge est `contraste_ratio`, une autre fonction que celle qu'on
vérifie et fondée sur un autre calcul — le test ne redit donc pas le code de
production avec d'autres mots. Un fond sombre pris pour clair, c'est un QR sans
cartouche : la carte sort inutilisable et rien ne le signale.

C'est la différence entre un produit qui aide à choisir et un produit qui
choisit à la place. Un mariage traditionnel et un mariage moderne n'ont rien
en commun ; les enfermer dans « Mariage » serait le retour de la carte unique
qui a lancé ce chantier.

## 8. Ce qui décidera de la suite

`modele_origine` porte **la structure et l'habillage séparément** — sans quoi
on saurait que « croix-or » plaît, sans savoir si c'est la croix ou l'or.

C'est la seule instrumentation qui permette d'ajouter un habillage plutôt
qu'une structure — c'est-à-dire de faire varier le catalogue sans en augmenter
le coût d'entretien.

### 8.1 — Fait le 2026-08-11, et pourquoi la séparation n'est pas un détail

`evenements.carte_structure` et `evenements.carte_habillage` (migration 0034),
lus par `python -m repartition_modeles`.

Les deux facettes ne coûtent pas la même chose :

| | Ce que c'est | Ce que coûte une de plus |
|---|---|---|
| **habillage** | de la donnée pure | **+8 modèles**, rien à entretenir |
| **structure** | une composition | +5 modèles, **une géométrie de plus** à corriger à chaque correction |

D'où les deux lectures qu'un identifiant concaténé rendrait impossibles :

- **un habillage choisi sur plusieurs structures** → le catalogue veut une
  palette de plus. C'est le levier bon marché, et c'est celui qu'on prend ;
- **une structure choisie sous plusieurs habillages** → il faut une composition
  de plus. C'est cher, et il faut le savoir avant de s'y mettre.

Sur quarante combinaisons, un champ unique donnerait quarante comptes de 1 et
ne dirait ni l'un ni l'autre.

**La discipline tient parce qu'elle est éprouvée, pas parce qu'elle est écrite.**
`modele_origine` ne conditionne aucun rendu, et un test le prouve en rendant la
même carte avec trois origines différentes — dont une qui ne correspond à aucun
modèle existant — puis en comparant les octets. Le jour où le moteur irait lire
l'origine, la copie cesserait d'en être une et améliorer un modèle changerait
des cartes déjà validées (`MODELES_CARTE.md` §2).
