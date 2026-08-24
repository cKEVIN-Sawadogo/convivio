# Les polices — source unique, et discipline de licence

`registre.json` est lu par **deux** programmes : le backend Python
(`carte_document`) pour la liste blanche, et le service de rendu Node
(`serveur.mjs`) pour l'enregistrement des fontes.

Deux listes séparées auraient dérivé. Une police autorisée d'un côté et absente
de l'autre fait retomber fabric sur une autre fonte **en silence** : le rendu
cesse alors de correspondre à ce que l'organisateur a validé, et c'est
précisément la faute que l'ADR-004 existe pour empêcher.

## Ajouter une police

1. Déposer le fichier `.ttf` ou `.otf` dans ce dossier.
2. Ajouter son entrée dans `registre.json`, **licence comprise**.
3. Ajouter le texte de licence dans `licences/`.
4. Relancer les tests : `python -m pytest tests/test_polices.py`.

Le service **refuse de démarrer** si une police déclarée n'a pas son fichier.
Un service qui démarre en mentant est pire qu'un service qui ne démarre pas.

## Les deux paliers

**`libre`** — SIL Open Font License 1.1. Redistribuable, incorporable,
utilisable commercialement, y compris dans une image Docker publiée. Aucun
coût, aucun suivi. C'est ce qui remplit le registre aujourd'hui.

**`payante`** — vide, et volontairement.

### Pourquoi vide

Trois faits juridiques qu'il faut avoir en tête avant d'acheter quoi que ce
soit :

- **Rendre en PNG n'est pas redistribuer.** La sortie est une image ; la
  plupart des licences commerciales l'autorisent sans clause particulière.
- **Installer le fichier sur un serveur en est une autre.** Cela relève d'une
  licence *serveur* ou *desktop* selon le fondeur, souvent facturée par police
  et par machine, parfois par volume de rendus.
- **Exporter un PDF pour l'imprimeur incorpore la police dans le fichier.**
  C'est une troisième permission. Nos cartons partent chez Gelato : la
  question se posera.

Et un fait économique : un catalogue de polices achetées est un coût récurrent
face à une recette non prouvée. C'est le « tapis roulant » signalé dans
l'ADR-004 §9.

### Ce qui fait vraiment la valeur d'un modèle payant

La mise en page, les ornements vectoriels, les palettes, et la justesse de
l'appariement typographique. Un organisateur ne paie pas pour posséder une
fonte qu'il ne saura pas nommer — il paie pour une carte qui a l'air dessinée.

Le jour où une police précise vaut vraiment l'écart, on achètera **cette
licence-là**, on l'inscrira ici avec sa portée exacte, et ce sera le seul
poste du produit qui coûte de l'argent par événement. D'ici là, le champ
`palier` existe pour que la question soit posée, pas pour être rempli.

## Les alphabets non latins

Pour l'arabe et le chinois, la police du palier ne s'applique pas : on prend
celle qui couvre le script (`replis` dans le registre), sinon les glyphes
sortent en carrés vides. **Le choix esthétique cède devant la lisibilité** —
une carte illisible n'est pas une carte.

## Reproductibilité

Les fichiers de police sont **versionnés** dans le dépôt, comme
`requirements.lock` et `package-lock.json`. Une police téléchargée au moment
du build rendrait deux images différentes à un mois d'écart, et l'identité des
rendus serveur/navigateur ne tiendrait plus.

Pour les récupérer la première fois :

```
cd backend
.\.venv\Scripts\python.exe -m pip install fonttools
.\.venv\Scripts\python.exe ..\scripts\telecharger_polices.py
```

Ce script ne tourne **qu'une fois**, à la main ; il n'est jamais appelé par un
build, et `fonttools` n'entre pas dans `requirements.lock`.

## Pourquoi des instances statiques, et pas les fichiers d'origine

Les familles de `google/fonts` sont aujourd'hui des **fontes variables** : un
seul fichier `EBGaramond[wght].ttf` porte toutes les graisses. Or
`registerFont` (node-canvas) enregistre une fonte variable **à son instance par
défaut**, et n'expose aucun moyen d'en choisir une autre.

Télécharger le même fichier sous deux noms donnerait donc deux Regular. Une
carte composée en Bold sortirait en Regular — **sans erreur, sans
avertissement, sans test rouge.** On ne s'en apercevrait qu'en comparant deux
cartes côte à côte, probablement après impression.

Le script découpe donc les instances statiques une fois, avec `fonttools`, et
ce sont elles qui sont versionnées. C'est aussi pourquoi il **découvre** les
noms de fichiers par l'API GitHub au lieu de les deviner : le dossier `static/`
a disparu de la plupart des familles, et une URL devinée est une panne
différée.
