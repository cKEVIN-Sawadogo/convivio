# Les modèles de carte — spécification

> **ARCHIVÉ le 2026-11-19 (ADR-010).** Le studio, le moteur de rendu et les modèles calculés sont retirés ; ce document décrit le code sous l'étiquette git `studio-v1`. Il est gardé pour l'histoire des décisions, pas comme référence du produit.

> Décisions produit prises le 2026-08-07. Ce document dit ce qu'est un modèle,
> ce qu'il n'est pas, et ce qui arrive quand on en change.
>
> Voir aussi `docs/ADR-004-studio-de-cartes.md` et
> `docs/FORMAT_DOCUMENT_CARTE.md`.

---

## 1. Un modèle est un document pré-rempli

Pas un cadre, pas un gabarit contraint : **un point de départ.** Un modèle est
un document au sens de `FORMAT_DOCUMENT_CARTE.md` — positions en millimètres,
polices, couleurs, ornements — où le contenu est remplacé par des marqueurs
(`{{prenom}}`, `{{table}}`).

Conséquence directe : **un modèle est une donnée, pas du code.** En ajouter un,
c'est ajouter un fichier JSON. Rien à écrire, rien à déployer d'autre.

Et le corollaire qui compte pour l'éditeur : le modèle et le document de
l'organisateur sont **le même objet**. Il n'y a pas de « mode modèle » à
quitter, pas de conversion. Dès le premier glissement de souris, c'est sa
carte.

## 2. Copié, et traçable

**Choisir un modèle duplique son JSON dans l'événement.** L'organisateur édite
sa copie. Améliorer un modèle six mois plus tard ne change **aucune** carte
existante.

C'est le choix sûr : personne ne voit sa carte bouger sans l'avoir demandé.
Une carte validée le mardi et envoyée le samedi doit être la même.

**On garde `modele_origine`** — le modèle de départ, purement informatif,
jamais lu au rendu. Il répond à une seule question, et elle décide de tout le
reste du chantier : **quels modèles servent réellement ?** Sans lui, on
produirait des modèles au jugé. Avec lui, on produit ce qui est choisi.

Discipline : `modele_origine` ne doit **jamais** conditionner un rendu. Le jour
où le moteur va chercher quelque chose dans le modèle d'origine, la copie
cesse d'être une copie et la garantie du §2 tombe.

### 2.1 — Écrit le 2026-08-11, et en DEUX colonnes

`evenements.carte_structure` et `evenements.carte_habillage` (migration 0034).
Séparément, jamais concaténés — voir `STRUCTURES_ET_HABILLAGES.md` §8 pour la
raison, qui est la seule qui compte : les deux facettes n'ont pas le même coût
d'entretien, et un identifiant unique les cacherait toutes les deux derrière
quarante comptes de 1.

Ce qui les écrit, et ce qui n'y touche pas :

| Geste | Effet sur l'origine |
|---|---|
| partir d'un modèle | **écrite** — le seul moment où l'organisateur *choisit* |
| déplacer, retoucher, réécrire | **inchangée** — la question est « d'où sont-ils partis ? » |
| changer de format | **inchangée** |
| composer sans modèle (PUT nu) | **absente**, et on l'écrit `null` plutôt que d'attribuer |
| supprimer la carte | **effacée** avec elle |

Effacer l'origine à la première retouche reviendrait à ne mesurer que les
cartes que personne n'a ouvertes — c'est-à-dire les moins intéressantes.

**La discipline se prouve au résultat, pas par une relecture.** Un `grep`
vérifierait aujourd'hui et pas demain.
`test_l_origine_ne_conditionne_aucun_rendu` rend la même carte trois fois — avec
son origine, avec une origine mensongère qui ne correspond à aucun modèle
existant, sans origine — et compare les **octets**. S'ils diffèrent un jour,
c'est que la copie a cessé d'en être une.

## 3. Le format appartient au modèle, mais reste adaptable

Un modèle porte un format par défaut, parce qu'il n'a de sens qu'à ce
format-là : le talon détachable suppose un billet, le portrait un A6.

L'organisateur peut en changer. **Et c'est le point dangereux de cette
spécification.**

### 3.1 — Pourquoi ce n'est pas une simple multiplication

A6 : 105 × 148 mm, rapport 0,71. Billet : 50 × 140 mm, rapport 0,36.

- Une mise à l'échelle **uniforme** conserve les formes mais laisse une bande
  vide : une photo pleine largeur cesse de l'être.
- Une mise à l'échelle **non uniforme** déforme les cercles et écrase les
  lettres. Un corps de texte ne peut pas s'étirer dans un seul axe.

On retient l'uniforme : `k = min(l₂/l₁, h₂/h₁)`, puis recentrage. Le corps des
textes est multiplié par le même `k`.

### 3.2 — Ce qui ne se met PAS à l'échelle

Le bloc d'accès. Sa taille minimale est **absolue, en millimètres**, parce
qu'elle vient d'une contrainte physique : un QR trop petit ne se lit pas, quel
que soit le format de la carte.

Donc : `taille` est multipliée par `k`, puis **ramenée au plancher** si elle
passe dessous.

Les chiffres, mesurés plutôt que supposés — une première version de ce
document affirmait qu'un billet de 50 mm ne pouvait pas porter le QR, ce qui
était faux :

| Largeur de carte | Marge | Largeur utile | Le bloc (24 mm) tient ? |
|---|---|---|---|
| 40 mm | 6 mm | 28 mm | oui |
| 40 mm | 12 mm | 16 mm | **non** |
| 50 mm | 12 mm | 26 mm | oui |
| 105 mm | 6 mm | 93 mm | oui |

Le vrai cas limite n'est donc pas la petite carte : c'est **la marge de
sécurité trop grande pour elle**. Un imprimeur exigeant 12 mm sur une carte de
40 mm ne laisse que 16 mm utiles quand le bloc en demande 24.

### 3.3 — La règle : transformer, puis REVALIDER

Après tout changement de format, le document repasse par
`carte_document.valider`. Les invariants existants font alors le travail :

- le bloc d'accès tient-il dans la marge de sécurité ?
- quelque chose le recouvre-t-il ?
- les épaisseurs de trait sont-elles encore imprimables ?

**Si la validation échoue, on refuse le changement et on dit pourquoi.** On ne
livre pas une carte tordue en espérant que l'organisateur le remarque.

C'est l'inverse du réflexe habituel — on ne « fait de son mieux », on
n'approxime pas. Une carte dont le QR sort de la coupe est une invitation qui
n'ouvre pas la porte, et ça ne se voit qu'à l'entrée.

## 3.4 — Les corps minimaux, mesurés

`scripts/mesurer_polices.py --ecrire` inscrit dans le registre, pour chaque
police, le **corps en deçà duquel ses déliés passent sous le plancher
d'impression** (0,18 mm). Ce n'est pas une interdiction : c'est la limite
d'emploi de la police.

| Police | Genre | Corps minimal |
|---|---|---|
| Inter Bold | linéale | 3,8 pt |
| Inter | linéale | 6,0 pt |
| Bebas Neue | display | 6,3 pt |
| Montserrat | linéale | 7,4 pt |
| Nunito | linéale | 7,9 pt |
| Jost | linéale | 8,5 pt |
| EB Garamond | serif | 14,9 pt |
| EB Garamond Italique | serif | 17,0 pt |
| Cormorant Bold | serif | 19,8 pt |
| Cormorant · Playfair · Playfair Bold · Dancing Script | serif / script | 23,8 pt |
| Great Vibes | script | 29,8 pt |
| Cormorant Italique | serif | 39,7 pt |

**La règle qui en découle, et qui gouverne tous les modèles :** les serifs de
titrage montent, les linéales descendent. Un lieu et une date se composent en
Jost ou Montserrat, jamais en Cormorant — l'imprimeur rendrait une bouillie.

**Deux conséquences concrètes.** Aucune italique du registre n'est utilisable
sous **17 pt** : un accent se compose donc à 17 pt ou plus, ou pas du tout. Et
Great Vibes exige **30 pt**, ce qui confirme par la mesure la convention
visuelle de la catégorie : les prénoms dominent la carte, ou ils n'ont rien à
faire en calligraphie.

**Où cette règle est vérifiée.** Pas sur les appariements — ils ne portent pas
de taille. Sur les **modèles livrés** : `test_aucun_modele_livre_ne_produit_d_avertissement`
charge chaque modèle et exige zéro avertissement. Une première version de ce
test comparait les planchers mesurés à des tailles de composition inventées ;
elle donnait l'apparence d'une vérification en confrontant un fait à une
supposition.

## 4. Les paliers

| Palier | Contenu | Accès |
|---|---|---|
| **Socle** | 8 modèles, tous types | inclus partout, y compris gratuit |
| **Signature** | collections travaillées | inclus dans **Prestige** |
| **Bibliothèque** | tout, nouveautés comprises | inclus dans l'**abonnement agence** |

**Ce que ce choix règle, et qui vaut mieux qu'une recette de plus.** Le constat
du 2026-08-04 tient : `abonnement_actif` ne fait que lever `quota_invites` —
notre unique revenu récurrent vend **un plafond**. La bibliothèque lui donne
enfin un contenu, et une raison de se renouveler un mois sans mariage.

**Et une conséquence heureuse de la copie (§2) :** un organisateur dont le
Prestige expire garde sa carte. Elle a été dupliquée, elle lui appartient. On
ne reprend jamais ce qui a déjà été composé — un produit qui déshabille une
carte déjà envoyée n'est pas un produit qu'on veut vendre.

**Ce qu'on ne vend pas :** l'accès aux polices. Elles sont toutes libres
(`polices/README.md`). Ce qui se paie, c'est la mise en page, les ornements,
les palettes et la justesse de l'appariement — pas la propriété d'une fonte.

## 5. Ce qu'un modèle ne contient pas

- **La composition du bloc d'accès.** Un modèle dit *où* le QR se pose. Jamais
  sa taille interne, sa zone de silence, ni son contraste (ADR-004 §3).
- **Des données d'événement.** Ni nom, ni date, ni lieu : uniquement des
  marqueurs.
- **Des images.** Une clé de stockage appartient à un événement ; un modèle est
  partagé. Les emplacements photo sont vides, avec un état vide pensé.
- **Un verrou de type.** Un modèle déclare les types auxquels il convient — ça
  sert à **trier** l'affichage, jamais à interdire. Un mariage qui veut le
  modèle « conférence » doit pouvoir le prendre.

## 6. Ajouter un modèle

1. Écrire le JSON dans `modeles/<identifiant>.json`.
2. Y déclarer : `nom`, `palier`, `types` (pour le tri), `format` par défaut.
3. Les polices citées doivent exister dans `polices/registre.json`.
4. Le rendre pour les cinq cas du test de fumée — nom court, nom long, sans
   table, sans photo, arabe.
5. Le regarder **tel que WhatsApp le livrera** (ADR-004 §5).

Un modèle qui n'a pas été rendu avec le nom le plus long de la liste n'a pas
été vérifié : c'est la carte sur trente qui déborde, et personne ne la voit en
développement où tout tient.

## 7. Ce qui décidera de la suite

Une requête, quand les premiers événements auront tourné : la distribution de
`modele_origine`. Elle dit lesquels sont choisis, lesquels ne le sont jamais,
et si le palier payant intéresse quelqu'un.

Produire huit modèles puis en produire huit autres au jugé serait exactement le
tapis roulant que l'ADR-004 §9 signale. On mesure d'abord.

**La requête existe** (2026-08-11) :

```bash
docker compose -f docker-compose.prod.yml exec backend python -m repartition_modeles
docker compose -f docker-compose.prod.yml exec backend python -m repartition_modeles --csv
```

Elle affiche trois classements — par structure, par habillage, par combinaison —
et surtout la liste des **jamais choisis**. C'est la moitié qu'on oublie
d'écrire : un classement des plus pris dit quoi garder, seule la liste des
jamais pris dit quoi **arrêter de produire**. Une seule des deux fait baisser le
coût d'entretien.

Elle refuse de se prendre au sérieux sous vingt cartes, et le dit à l'écran.
Un tableau qui classe cinq observations a l'air d'une mesure et n'en est pas
une ; on ne retire pas un modèle du catalogue là-dessus.
