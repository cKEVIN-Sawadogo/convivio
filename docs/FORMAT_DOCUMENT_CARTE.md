# Format de document — carte d'invitation (studio, ADR-004)

> **ARCHIVÉ le 2026-11-19 (ADR-010).** Le studio, le moteur de rendu et les modèles calculés sont retirés ; ce document décrit le code sous l'étiquette git `studio-v1`. Il est gardé pour l'histoire des décisions, pas comme référence du produit.

> Le document est **la seule vérité** de la carte. Le navigateur le rend pour
> l'édition, le serveur le rend pour de bon, une fois par invité. Les deux
> rendus doivent être identiques : c'est la contrainte qui commande tout ce
> fichier.
>
> Version du schéma : **1**. Toute rupture incrémente `v` et exige une
> migration écrite — un document créé aujourd'hui doit se rendre dans dix ans.

---

## 1. Les unités, et pourquoi il y en a deux

**La géométrie est en millimètres.** Positions, tailles, marges, épaisseurs de
trait. Jamais de pixels dans un document : un pixel n'a pas de taille tant
qu'on ne connaît pas la résolution, et le studio doit produire un fichier
d'imprimeur.

**La typographie est en points.** Le corps d'un texte est en pt (1 pt =
0,352778 mm), parce que c'est l'unité que connaissent les polices, les
imprimeurs et les typographes. Mélanger mm pour la géométrie et pt pour le
corps n'est pas une incohérence : c'est la convention du métier.

**Les pixels n'apparaissent qu'au rendu**, par une seule formule :

```
px = mm ÷ 25,4 × ppp
```

Un seul point de conversion dans tout le code, côté serveur comme côté
navigateur. C'est là que se gagne ou se perd l'identité des deux rendus.

## 2. Le repère

L'origine `(0, 0)` est le **coin haut-gauche du format fini** (la coupe), pas
du fond perdu. `x` va vers la droite, `y` vers le bas.

Le fond perdu s'étend donc en coordonnées **négatives** : sur une carte avec
3 mm de fond perdu, la zone imprimée réelle va de `-3` à `largeur + 3`.

C'est la convention des imprimeurs, et elle a un avantage concret : les
coordonnées d'un objet ne changent pas quand on modifie le fond perdu.

## 3. La structure

```json
{
  "v": 1,
  "format": { "largeur": 105, "hauteur": 148, "fond_perdu": 3, "marge": 6 },
  "fond":   { "couleur": "#FAF3E9" },
  "faces": {
    "recto": { "objets": [ ... ] },
    "verso": { "objets": [ ... ] }
  },
  "acces": { "face": "recto", "x": 52.5, "y": 120, "taille": 26, "ancrage": "centre" }
}
```

`marge` est la marge de sécurité : rien d'essentiel ne doit s'en approcher, car
la coupe d'un massicot dérive de 1 à 2 mm. Le studio la montre, il ne
l'interdit pas — sauf pour le bloc d'accès (§6).

Le **verso est facultatif**. Une carte sans verso est un document valide.

## 4. Les objets

L'ordre du tableau `objets` **est** l'ordre d'empilement : le premier est au
fond, le dernier au-dessus. Pas de champ `z` — un ordre implicite ne peut pas
entrer en contradiction avec lui-même.

Tout objet porte : `t` (type), `x`, `y`, `largeur`, `hauteur` en mm, et
`rotation` en degrés (défaut 0). `x` et `y` désignent le coin haut-gauche de sa
boîte, avant rotation.

Tout objet peut porter `depend_de` — voir §4.5.

**Un objet doit toucher la carte.** Déborder est légitime : c'est le fond
perdu, un aplat qui court sous la coupe, un ornement dont on ne veut qu'une
moitié. Un objet *entièrement* hors de la carte est refusé. Ce n'est jamais une
intention — c'est un chiffre saisi de travers ou un glisser-déposer fini dans
le vide — et c'est le défaut le plus silencieux du format : le document valide,
le rendu réussit, l'image sort, et il manque un élément. **Un élément absent ne
se remarque pas comme un élément déplacé.** La carte part chez trois cents
invités sans le nom des mariés.

### 4.1 — `texte`

```json
{ "t": "texte", "x": 10, "y": 40, "largeur": 85, "hauteur": 18,
  "contenu": "{{prenom}} {{nom}}",
  "police": "cormorant_bold", "corps": 22, "interligne": 1.25,
  "interlettre": 0, "align": "centre", "couleur": "#23190F",
  "ajustement": "retrecir", "corps_min": 12 }
```

`contenu` peut porter des champs dynamiques (§5).

`ajustement` dit ce qui arrive quand le texte ne tient pas dans sa boîte —
et il n'y a pas de valeur par défaut raisonnable, donc le champ est
**obligatoire** :

| Valeur | Comportement |
|---|---|
| `retrecir` | réduit le corps jusqu'à `corps_min`, puis coupe |
| `retour` | passe à la ligne, la boîte grandit vers le bas |
| `couper` | tronque avec une élision |

### 4.2 — `image`

```json
{ "t": "image", "x": 0, "y": 0, "largeur": 105, "hauteur": 60,
  "cle": "evt_123/photo.jpg", "cadrage": "couvrir",
  "zoom": 1.0, "decalage_x": 0, "decalage_y": 50, "opacite": 1 }
```

`cle` est une **clé de notre stockage**, jamais une URL. Elle doit appartenir à
l'événement du document (§7). `cadrage` vaut `couvrir` (remplit la boîte, rogne)
ou `contenir` (entre entièrement, laisse du vide).

### 4.3 — `forme`

```json
{ "t": "forme", "forme": "rect", "x": 8, "y": 8,
  "largeur": 89, "hauteur": 132,
  "trait": "#C9A96E", "epaisseur": 0.4, "remplissage": null, "rayon": 0 }
```

`forme` vaut `rect`, `ligne`, `cercle`. `epaisseur` est en mm — un filet de
0,25 mm est la limite basse de ce qu'un imprimeur rend proprement.

### 4.4 — `ornement`

```json
{ "t": "ornement", "id": "arabesque_coin", "x": 6, "y": 6,
  "largeur": 24, "hauteur": 24, "couleur": "#C9A96E", "rotation": 0 }
```

Un ornement est un **SVG de notre bibliothèque**, désigné par son identifiant —
jamais un SVG envoyé par le client (un SVG est un document exécutable). Il est
recolorable et net à toute résolution.

### 4.5 — `depend_de`, ou comment une composition se replie

```json
{ "t": "texte", "contenu": "RÉCEPTION", "depend_de": ["lieu_reception"], … }
```

Une liste de marqueurs (§5). **Si tous sont vides, l'objet disparaît
entièrement** — quel que soit son type, et même s'il n'affiche aucun d'eux.

Pourquoi ce champ existe alors que la règle de la ligne vide (§5) fait déjà
disparaître une ligne dont tous les marqueurs sont vides.

Prenons la mise en page à deux colonnes — « CÉRÉMONIE » à gauche, « RÉCEPTION »
à droite. Sur un mariage où tout se passe au même endroit — **le cas le plus
fréquent** — les lignes de la colonne droite disparaissent bien : elles portent
des marqueurs vides. Mais le **libellé** « RÉCEPTION » est du texte fixe, sans
marqueur : la règle de la ligne ne l'atteint pas. Il reste, seul, en capitales
espacées, au-dessus de rien. Et le **filet de gouttière** reste lui aussi, à
séparer une colonne d'un vide.

La carte n'a pas l'air simplifiée. Elle a l'air cassée.

Un objet peut donc déclarer ce dont il dépend même s'il ne l'affiche pas.
C'est ce qui permet à une composition à deux colonnes de se replier **en une
colonne** au lieu de s'afficher à moitié — libellé, filet et ornements
compris.

`depend_de` est un **OU** : il suffit d'un marqueur rempli pour garder l'objet.

On n'en a pas fait une déduction automatique (« un libellé disparaît avec
l'objet d'en dessous ») : « en dessous » n'existe pas dans un document en
coordonnées libres, et une règle géométrique devinée se tromperait un jour sur
une carte qu'on ne verrait pas passer.

## 5. Les champs dynamiques

Un `texte` peut contenir des marqueurs résolus au rendu, par invité :

| Marqueur | Source |
|---|---|
| `{{prenom}}`, `{{nom}}` | `Invite` |
| `{{code}}` | code de l'invité |
| `{{table}}` | table attribuée, vide si aucune |
| `{{accompagnants}}` | nombre de places, formulé selon la langue |
| `{{cote}}` | délégation (`cotes.py`) |
| `{{date}}`, `{{jour_semaine}}`, `{{jour}}`, `{{mois}}`, `{{annee}}`, `{{heure}}` | `carte_dates`, **construits** par langue |
| `{{lieu}}`, `{{ville}}` | nom du lieu et ville de la cérémonie |
| `{{lieu_reception}}`, `{{ville_reception}}`, `{{heure_reception}}` | la réception, quand elle est distincte |

Les rangs de date sont séparés parce que la **date en croix** — le quantième au
centre, grand, entre deux filets — les exige un à un. Voir
`docs/DATES_ET_LIEUX.md`.

Trois règles, apprises de la carte actuelle :

**Un marqueur vide n'imprime pas de trou.** Si `{{table}}` est vide, la ligne
entière disparaît plutôt que de laisser « Table : ». Un `texte` dont *toutes*
les lignes se sont tues disparaît lui aussi : une boîte vide garde sa place,
pousse le reste vers le bas et décentre la composition — ce qui se voit, alors
qu'elle-même ne se voit pas. Ce qu'une ligne vide ne sait pas faire seule
relève de `depend_de` (§4.5).

**Rien ne sort de sa boîte — et la boîte ne bouge pas.** Un texte trop haut
rétrécit puis se coupe (§4.1). Un texte trop **large** — un nom sans espace ni
trait d'union, qu'aucun retour à la ligne ne peut couper — se resserre d'abord
par l'interlettrage, puis se coupe par caractère.

Le resserrage cherche par dichotomie le **plus grand** interlettrage qui tienne,
et son plancher est relatif à **zéro**, pas à la valeur déclarée : on peut
toujours reprendre l'approche qu'on a ajoutée, on ne peut pas beaucoup creuser
en dessous. Un libellé à +400 ramené à +150 reste un libellé espacé ; un texte
courant descendu à −100 devient un texte dont les lettres se touchent. Au-delà
de −40, couper le mot est plus honnête que l'abîmer.

La deuxième moitié de cette règle n'est pas une figure de style. Face à un mot
plus large que la boîte, fabric ne le laisse pas déborder : **il élargit la
boîte** (`Textbox.initDimensions`, `if (this.dynamicMinWidth > this.width)
this._set("width", …)`). C'est cohérent dans un éditeur, où la poignée suit ;
ici la largeur vient du document, en millimètres, posée par rapport à un cadre
et à un QR. Et un texte centré se centre alors dans la boîte élargie : il
déborde des **deux** côtés.

Le rendu réimpose donc la largeur voulue après chaque mesure. Une vérification
qui compare l'encre à la largeur *courante* de l'objet ne voit jamais rien —
c'est l'erreur qu'a corrigée le premier passage des tests dans Docker.

Mesuré par `rendu/test-ajustement.mjs`, **dans Docker uniquement** : hors de
là, une police manquante fait retomber node-canvas sur une autre fonte et la
mesure ne veut plus rien dire.

**L'aperçu se fait sur le pire cas.** Le studio prévisualise en permanence sur
trois invités réels de la liste : le nom le plus long, le plus court, et un
avec accompagnants. Un éditeur qui ne montre que « Jean Dupont » ment.

## 6. Le bloc d'accès — le seul objet que le document ne décrit pas

Le bloc d'accès porte le QR signé, le nom et le code. C'est ce qui ouvre la
porte : registre A.

**Il n'est pas dans `objets`.** Le document ne dit que trois choses : sur quelle
face, où, et à quelle taille. Sa composition interne est du code, pas de la
donnée — **un bloc d'accès cassé n'est donc pas exprimable dans le schéma.**
C'est plus fort qu'une vérification : c'est une impossibilité.

Trois invariants, vérifiés côté serveur avant tout rendu :

1. **Taille plancher.** `taille` ≥ `QR_MM_MIN`. Valeur provisoire : **20 mm**
   pour le côté du QR — *à confirmer par un vrai test de scan en pénombre, pas
   au jugé.* Un QR trop petit ne se voit pas à l'écran, il se découvre à la
   porte.
2. **Zone interdite.** Le rectangle du bloc, plus sa marge de silence (10 % du
   côté, minimum 2 mm), n'accepte aucun autre objet. Le bloc est toujours
   dessiné en dernier.
3. **Contraste.** Le QR reste sombre sur clair. Si ce qu'il y a dessous est
   sombre ou chargé, on pose un cartouche clair — automatiquement, sans
   demander.

Le bloc doit en outre tenir **entièrement dans la marge de sécurité**. Un QR
rogné par le massicot est une invitation qui n'ouvre pas la porte.

Un document qui viole un invariant est **refusé**, pas corrigé en silence.

## 7. Le document est une entrée utilisateur

Un JSON venu d'un navigateur se traite comme n'importe quelle entrée : avec
méfiance. C'est le point qui sépare un éditeur amateur d'un éditeur
professionnel.

| Contrôle | Règle |
|---|---|
| Version | `v` connu, sinon refus |
| Taille | document sérialisé borné |
| Objets | nombre maximal par face |
| Textes | longueur bornée, marqueurs connus uniquement |
| Polices | **liste blanche** — jamais un nom libre, jamais une URL |
| Ornements | liste blanche d'identifiants |
| Images | clé de **cet** événement uniquement — jamais d'URL distante |
| Géométrie | valeurs finies, dans des bornes plausibles |
| Couleurs | `#RRGGBB` strict |

L'interdiction des URL distantes n'est pas du zèle : une image distante dans un
rendu **côté serveur**, c'est une requête sortante depuis notre infrastructure,
déclenchée par un utilisateur. C'est un vecteur d'exfiltration et de SSRF.

## 8. Le rendu

```
px = mm ÷ 25,4 × ppp
```

| Usage | ppp | Sortie |
|---|---|---|
| Aperçu studio | 96 | écran |
| Envoi aux invités | 150 | PNG |
| Impression (carton, Gelato) | 300 | PNG ou PDF, fond perdu inclus |

L'aperçu d'envoi montre aussi **la carte telle que WhatsApp la livrera**, après
recompression : c'est ainsi que la verront neuf invités sur dix, et une
typographie fine y meurt.

## 9. Les six langues

Le document stocke le **texte logique**. La mise en forme de l'arabe (jonction
des lettres, ordre visuel) reste côté serveur, comme aujourd'hui
(`arabic-reshaper` + `bidi`) — `fabric.js` ne sait pas la faire.

Conséquence assumée : pour l'arabe, l'aperçu navigateur peut différer très
légèrement du rendu final. Ce doit être **écrit dans l'interface**, pas
découvert par l'organisateur.

## 10. Ce que le format ne fait pas, et pourquoi

- **Pas d'animation, pas de vidéo, pas de son.** Un autre produit.
- **Pas de SVG envoyé par le client.** Un SVG est un document exécutable.
- **Pas de police envoyée par le client.** Licence et sécurité.
- **Pas de `z` explicite.** L'ordre du tableau suffit et ne peut pas mentir.
- **Pas de pixels.** Voir §1.
