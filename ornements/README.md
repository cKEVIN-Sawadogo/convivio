# Les ornements — bibliothèque, sécurité, et une règle de nommage

`registre.json` est lu par **deux** programmes : `backend/carte_document.py`
(liste blanche des identifiants) et le service de rendu Node (chargement des
SVG). Même discipline que les polices : une source unique, jamais deux listes
tenues à la main.

## Un SVG est un document exécutable

Ce n'est pas une image. Un SVG peut porter du script, des références qui font
sortir notre serveur sur le réseau, des entités qui explosent en mémoire, une
feuille de style qui contourne le recolorage.

`backend/ornements.verifier_svg` n'autorise qu'un sous-ensemble : les formes,
et rien d'autre. **Liste blanche, jamais liste noire** — une liste noire oublie
toujours le prochain vecteur.

| Autorisé | Refusé |
|---|---|
| `svg g path rect circle ellipse line polyline polygon title desc` | `script`, `style`, `image`, `use`, `foreignObject`, `a`, `animate`, `defs` |
| attributs de géométrie et de trait | `href`, `xlink:href`, `on*`, `url(...)`, `<!DOCTYPE`, `<!ENTITY` |

Le contrôle se fait **à l'entrée de la bibliothèque** (un test), pas à chaque
rendu : un ornement validé une fois n'a pas à l'être trois cents fois par
événement.

Aujourd'hui les neuf fichiers sont dessinés ici — la protection ne sert donc à
rien. Elle sert au **dixième**, qui viendra d'un graphiste externe. Une
protection écrite après le premier fichier tiers n'est plus une protection,
c'est un rattrapage.

## Aucune couleur dans un fichier

`fill` et `stroke` ne valent que `none` ou `currentColor`. Le rendu applique
ensuite la couleur du document à **toutes** les formes.

Le recolorage est donc total et prévisible, et un ornement ne peut pas faire
entrer une couleur en fraude — sans quoi la palette d'un modèle mentirait.

## `zone_libre` : mesurée, jamais déclarée

Le cadre est l'ornement le plus courant de la papeterie de mariage. Sa boîte
englobante couvre toute la carte, QR compris, alors qu'il n'y a rien au milieu.

Une zone interdite calculée sur les boîtes refuserait donc le cas le plus
normal du métier — et une règle qui interdit le cas normal finit désactivée.
C'est ce qui la rend dangereuse.

`scripts/mesurer_ornements.py --ecrire` rastérise chaque SVG et calcule le plus
grand rectangle centré **sans une goutte d'encre**, en proportions du viewBox.
Le bloc d'accès n'est refusé que s'il sort de cette zone.

| Ornement | Zone libre |
|---|---|
| `cadre_double` | 94 % × 96 % |
| `cadre_coins` | 92 % × 94 % |
| `angle_feuillage` | 57 % × 57 %, en bas à droite |
| `losange_fin` | 46 % au centre |
| `losange_orne` | **rien** — son centre porte la croix |
| `separateur_feuilles` | **rien** — les feuilles sont au milieu |

Ce script exige ImageMagick ou `rsvg-convert`. C'est un outil de
bibliothèque, lancé à la main quand on ajoute un ornement : il n'entre ni dans
les tests, ni dans un build, ni dans `requirements.lock`.

## La règle de nommage

**On ne nomme jamais un motif d'après une culture qu'il n'imite pas.**

Une première version de cette bibliothèque portait `bande_kente` et
`losange_adinkra`. Ni l'un ni l'autre ne ressemblait à un kente — un tissage —
ou à un adinkra — un système de glyphes porteurs de sens. C'était une rangée de
barres et un losange à croix.

Un pastiche se voit d'abord par ceux à qui il prétend s'adresser. Sur un marché
qui est précisément celui de la diaspora ouest-africaine, c'est le contraire de
ce qu'on cherche à faire.

Les noms décrivent donc la **forme** : `bande_losanges`, `losange_orne`. De
vrais motifs ouest-africains viendront de graphistes qui les connaissent —
c'est exactement l'objet des collections Signature (ADR-004 §9), et c'est aussi
un canal d'acquisition.

Un test refuse tout identifiant contenant `kente`, `adinkra`, `bogolan`, `wax`
et quelques autres.

## Ajouter un ornement

1. Dessiner le SVG : aucune couleur, un `viewBox`, des formes seulement.
2. L'ajouter à `registre.json` avec sa licence, sa provenance, son `type` et
   son `usage` — un ornement sans emploi écrit finira posé au hasard.
3. `python scripts/mesurer_ornements.py --ecrire`
4. `python -m pytest tests/test_ornements.py -q`
5. Le regarder rendu, à la taille où il servira. Un ornement réduit de moitié
   n'est pas le même dessin.
