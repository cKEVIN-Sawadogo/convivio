# La date et le lieu sur une carte

> Ce que la carte doit porter, ce qu'elle doit refuser, et comment ça se
> compose. Écrit avant les huit modèles du socle, parce qu'aucun modèle ne se
> dessine sans avoir tranché ça.

---

## 1. La question qu'il faut poser avant toutes les autres

Une invitation de papier doit être **autosuffisante**. C'est tout ce que
l'invité possède : s'il perd la carte, il a perdu l'adresse. D'où la formule
classique complète — date, heure, lieu, adresse, code vestimentaire, RSVP,
plan d'accès au dos.

**Une carte Convivio n'est pas une carte de papier. C'est une porte.**

Chaque carte porte un QR signé qui ouvre la page personnelle de son invité
(`pass_vivant.py`) : le compte à rebours, le lieu avec sa carte, l'ajout au
calendrier, sa table le matin même, la galerie après. Cette page est **vivante,
traduite, et corrigeable**.

Donc tout ce qu'on imprime sur la carte est **dupliqué** — et, pire, **figé**.

Le produit l'avait déjà découvert sans le formuler. Le commentaire de
`_lieu_court` dit : *« L'adresse complète reste affichée sur la page
publique. »* Cette fonction tronque les adresses depuis toujours, parce
qu'elles ne tenaient pas. Ce n'était pas un pis-aller : c'était la bonne règle,
trouvée par la contrainte.

## 2. La règle

> **La carte porte ce qu'on retient. Le lien porte ce qu'on consulte.**

| Sur la carte | Sur la page (le lien) |
|---|---|
| La date, en toutes lettres | Le compte à rebours, l'ajout au calendrier |
| L'heure | Les horaires détaillés, le programme |
| Le **nom** du lieu | L'adresse complète, la carte, l'itinéraire |
| La ville | Le stationnement, les transports |
| — | La table de l'invité, le jour J |
| — | Le pagne, la parure du côté |
| — | Ce qui change entre l'envoi et la fête |

### Pourquoi la date, elle, est obligatoire

Ce n'est pas une raison d'information — le lien la porte aussi. C'est que
**sans date, ce n'est pas une invitation.** C'est une annonce, un faire-part,
une carte de vœux. La date est ce qui transforme un beau papier en engagement :
elle demande quelque chose au lecteur, elle réclame une place dans sa vie.

Et c'est la seule donnée qui ne bouge jamais vraiment. Un lieu change ; une
heure glisse ; une date qui change, ce n'est plus le même mariage.

### Pourquoi l'adresse ne l'est pas

Trois raisons, dans l'ordre de force.

**Elle ment.** Une adresse imprimée en juin et changée en août reste imprimée.
La page, elle, se corrige. Imprimer une adresse, c'est graver la seule
information qui a une chance de devenir fausse.

**Elle ne se retient pas.** Personne ne mémorise « 32, rue des Lilas, 75010 ».
On retient « au Baobab ». Le nom du lieu porte le registre de la soirée ; le
numéro de rue ne porte rien.

**Elle déséquilibre.** Une adresse complète fait deux lignes de petit texte au
milieu d'une carte composée pour trois blocs. `_lieu_court` la tronquait déjà à
46 caractères — le moteur a passé des mois à réparer un symptôme.

**Exception assumée :** le carton imprimé pour l'invité sans téléphone
(`carton_honneur.py`) n'a pas de lien vivant. Lui doit porter l'adresse, au
verso. La règle n'est pas « jamais d'adresse » : c'est « pas d'adresse là où un
lien la porte mieux ».

## 3. La date : trois rangs, jamais un seul

L'erreur d'amateur est de traiter la date comme un champ. Une date a **trois
rangs de lecture**, et les composer à plat, c'est perdre l'information.

| Rang | Contenu | Rôle |
|---|---|---|
| Contexte | le jour de la semaine | situe |
| **Ancre** | **le quantième** | **c'est ce qu'on retient** |
| Contexte | le mois, l'année | situe |

Le quantième est le seul chiffre qu'un invité répétera à quelqu'un d'autre.
Il mérite d'être vu en premier.

### Les deux formes canoniques

**La ligne sobre.** Tout sur un rang, en capitales espacées :

```
S A M E D I   1 2   S E P T E M B R E   2 0 2 6
```

Moderne, discrète, sûre. Elle convient quand les prénoms dominent déjà la
carte — et c'est le cas dès qu'on emploie une calligraphie.

**La date en croix.** La forme classique de la papeterie de mariage, et la
plus belle quand elle est bien faite :

```
              S A M E D I
         ─────────────────────
    SEPTEMBRE     12      2 0 2 6
         ─────────────────────
                16 h
```

Le quantième au centre, grand ; le jour et l'heure au-dessus et au-dessous,
séparés par deux filets ; le mois et l'année de part et d'autre. Elle occupe
un carré, elle est symétrique, et elle donne au chiffre le rang qu'il mérite.

**Elle est impossible aujourd'hui.** Le document ne peut imprimer que
`date_ceremonie` en un bloc. Composer une date en croix exige d'accéder
séparément au jour, au quantième, au mois, à l'année. C'est la raison
technique de `carte_dates.py`.

### Règles de forme

1. **On épelle, on ne numérote pas.** « 12.09.2026 » est une base de données ;
   « samedi 12 septembre 2026 » est une invitation. Le format numérique est
   par ailleurs ambigu entre l'Europe et l'Amérique du Nord — sur un marché
   qui va du Québec au Burkina, c'est disqualifiant.
2. **Jamais deux registres de date sur la même carte.** Épelée au recto,
   numérique au verso : la carte a l'air d'avoir eu deux auteurs.
3. **L'ordinal quand la langue l'exige.** « 1er septembre », pas
   « 1 septembre ». En anglais, « 1st ». C'est le genre de détail qu'un
   francophone remarque immédiatement.
4. **L'heure appartient à la phrase de la date**, pas au lieu. « samedi
   12 septembre à 16 h » se lit ; « Salle Le Baobab, 16 h » se subit.

## 4. Le lieu : deux rangs, et pas trois

| Rang | Contenu | Traitement |
|---|---|---|
| **Nom** | « Salle Le Baobab » | Le nom propre : serif, ou italique. Il porte le registre de la soirée. |
| Localité | « Ouagadougou » | Capitales espacées, plus petit, plus clair. |
| ~~Adresse~~ | ~~« 32, avenue Kwame Nkrumah »~~ | **Sur la page, pas sur la carte** (§2). |

Le nom d'un lieu n'est pas une information, c'est une **promesse**. « Salle Le
Baobab », « Chapelle Saint-Antoine », « Domaine des Cèdres » : chacun annonce
une soirée différente avant même la date. Il mérite donc le traitement d'un
nom propre — jamais la linéale qu'on donne aux renseignements pratiques.

### Un nom de lieu se compose sur DEUX lignes

Mesuré le 2026-08-08, et les cinq structures du socle étaient fautives.

Elles donnaient toutes **une** ligne au nom du lieu — parce qu'elles avaient
été composées autour de « Salle Le Baobab », c'est-à-dire autour de la
démonstration. « Cathédrale de l'Immaculée Conception » existe à Ouagadougou et
en demande deux. Elle aurait été tronquée sur les vingt-cinq cartes.

Trois lignes dans une colonne étroite : la double colonne dispose de 38 mm.

Et une cause qui ne se devine pas : sur une carte **arabe ou chinoise**, un nom
latin est composé dans la police de repli (`carte_rendu.police_pour`), et Noto
est plus large qu'EB Garamond. Le même nom passe de une ligne à deux **à cause
de la langue de la carte**, pas de son contenu. Quatre structures sur cinq ne
fautaient qu'en `ar` et `zh`.

Le corollaire vaut pour tout ce qui vient de l'organisateur : **une composition
éprouvée sur les valeurs de la démonstration n'est pas éprouvée.**

### Le cas des deux lieux

Convivio porte `lieu_ceremonie` et `lieu_reception`. Deux lieux ne se
composent pas l'un sous l'autre en deux paragraphes : ça fait une liste. La
forme juste est la **double colonne**, séparée par un filet vertical ou un
petit ornement :

```
      CÉRÉMONIE          │          RÉCEPTION
   Chapelle Saint-Paul   │      Salle Le Baobab
        14 h 30          │           19 h
```

Symétrique, lisible en un regard, et elle dit visuellement ce qu'elle dit :
deux moments d'une même journée, pas deux événements.

**La gouttière doit être plus large que l'interlettrage des libellés.** Sinon
les deux colonnes se lisent d'un trait, et on obtient « CÉRÉMONIE RÉCEPTION »
sur une ligne. 6 mm pour deux colonnes de 38 mm dans le cas de fumée.

**Et elle doit savoir se replier.** Au Burkina, le cas le plus fréquent n'est
pas deux lieux : c'est un seul. Une double colonne dont la droite est vide ne
donne pas une carte plus simple, elle donne une carte cassée — le libellé
« RÉCEPTION » suspendu au-dessus de rien, le filet séparant une colonne d'un
vide. Ni l'un ni l'autre ne porte de marqueur, donc la règle de la ligne vide
ne les atteint pas : il faut le déclarer, avec `depend_de`
(`FORMAT_DOCUMENT_CARTE.md` §4.5).

C'est le sens de la double colonne : **une composition doit valoir pour les
deux cas, ou elle ne vaut pour aucun.** Un modèle « avec réception » et un
modèle « sans » divergeraient à la première retouche.

Vérifié par les cas de fumée `deux_lieux` et `deux_lieux_replie`, qui rendent
le **même document** avec et sans réception, à regarder côte à côte.

## 5. Le couple date-lieu

Ce sont **un bloc, pas deux lignes**. Un invité les lit ensemble : « quand et
où ». Les séparer par un grand blanc casse la lecture.

L'ordre canonique, de haut en bas :

```
        [ les prénoms, en calligraphie ]

              ~ ornement séparateur ~

              [ LA DATE ]
              [ l'heure ]

              [ Le Lieu ]
              [ L A   V I L L E ]
```

Trois règles d'agencement qui ne se voient que quand on les manque.

**Le centrage optique.** Un bloc centré mathématiquement paraît **trop bas** —
l'œil place le centre au-dessus du milieu géométrique. Un bloc de texte doit
donc remonter d'environ 2 à 3 % de la hauteur de la carte. Sur un A6, c'est
3 à 4 mm.

**Les blancs se hiérarchisent.** L'espace entre la date et l'heure doit être
plus petit que celui entre l'heure et le lieu, qui doit être plus petit que
celui entre le lieu et les prénoms. Des blancs égaux donnent une liste ; des
blancs gradués donnent une composition. Rapport de travail : 1 · 1,6 · 2,6 —
la suite de Fibonacci, qui n'est pas une superstition mais une façon simple de
garantir que deux écarts ne se confondent jamais.

**Un seul axe.** Centré ou aligné à gauche, jamais les deux. Une date centrée
sur un lieu aligné à gauche, c'est le défaut le plus fréquent des cartes
faites à la main.

## 6. Les six langues

La date n'est pas une chaîne traduite, c'est une **construction par langue**.

| Langue | Forme |
|---|---|
| fr | samedi 12 septembre 2026 · **1er** septembre |
| en | Saturday, 12 September 2026 · **1st** September |
| es | sábado 12 de septiembre de 2026 |
| pt | sábado, 12 de setembro de 2026 |
| ar | السبت 12 سبتمبر 2026 |
| zh | 2026年9月12日 星期六 |

Trois pièges, chacun invisible depuis le français :

- **Les prépositions.** L'espagnol et le portugais insèrent « de » deux fois.
  Traduire les mots sans traduire la structure donne « sábado 12 septiembre
  2026 », qui sonne faux à une oreille hispanophone.
- **L'ordre.** Le chinois va du grand au petit — année, mois, jour — et met le
  jour de la semaine **après**. Ce n'est pas une variante de présentation,
  c'est l'ordre de la langue.
- **Les noms de mois arabes varient par région.** سبتمبر au Machrek et en
  Égypte, شتنبر au Maroc. On emploie les formes les plus largement comprises,
  et **c'est un choix, pas une vérité** — à revoir si les pilotes viennent
  d'une région précise.

## 7. Ce qu'on refuse

- **Le format numérique.** Voir §3.
- **L'adresse postale sur la carte à lien.** Voir §2.
- **Le code vestimentaire en petit caractère au coin.** S'il compte, il a son
  rang ; sinon il est sur la page. Un renseignement chuchoté n'est pas lu.
- **« RSVP avant le… ».** Le QR *est* le RSVP. Écrire l'un à côté de l'autre,
  c'est avouer qu'on ne croit pas au sien.
- **Le nom du lieu en capitales.** Un nom propre en capitales perd sa
  silhouette — et c'est justement par sa silhouette qu'on reconnaît un nom.
