# Essai de rendu — serveur contre navigateur

Prouver, ou infirmer, le pari central de l'ADR-004 : **le même document JSON
rendu par `fabric/node` et par `fabric.js` produit la même image.**

Si ce n'est pas vrai, l'architecture change — il faudra renoncer à l'aperçu
vivant et n'afficher que des rendus serveur.

## Préalable

```bash
cd scripts/essai-rendu
npm init -y
npm install fabric@^7
npm audit            # doit annoncer 0 vulnérabilité
```

Déposer un fichier **`police.ttf`** dans ce dossier. **Ce doit être le même
fichier des deux côtés** — c'est tout l'objet de la mesure.

Pour l'essai, une police système suffit :

```powershell
# Windows
Copy-Item C:\Windows\Fonts\georgia.ttf .\police.ttf
```

```bash
# Linux / macOS
cp /usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf ./police.ttf
```

Éviter les `.ttc` (Cambria, les CJK) : ce sont des collections de plusieurs
polices dans un fichier, et `registerFont` ne sait pas laquelle choisir.

⚠ **Pour l'essai seulement.** Georgia et Times appartiennent à Microsoft et ne
se redistribuent pas dans une image Docker. La police de production devra être
sous licence libre (SIL OFL : EB Garamond, Cormorant, Inter…) — voir ADR-004
§9. Ce choix est esthétique autant que juridique, et il se fait à tête
reposée, pas maintenant.

## Lancer

```bash
# 1. Serveur, police embarquée
node rendu-serveur.mjs police.ttf     # → serveur.png + mesures

# 2. Navigateur (servi en HTTP, jamais en file://)
npx --yes serve .
# ouvrir l'adresse annoncée, cliquer « Télécharger navigateur.png »

# 3. Comparer
compare -metric AE serveur.png navigateur.png diff.png
```

Sans ImageMagick, la comparaison des **mesures de texte** imprimées par les
deux côtés suffit à trancher : ce sont les nombres qui divergent en premier.

## Lire le résultat

Comparer d'abord les mesures, ensuite les images.

| Observation | Lecture |
|---|---|
| Mesures identiques, 0 pixel d'écart | Le pari tient. On continue l'ADR-004. |
| Mesures identiques, écart sur les bords des glyphes | Anticrénelage. Acceptable : personne ne le verra. À documenter, pas à corriger. |
| **Largeurs ou nombres de lignes différents** | **Le pari ne tient pas en l'état.** Voir ci-dessous. |
| Images de tailles différentes | `enableRetinaScaling` non désactivé, ou dimensions du canvas divergentes. Corrigeable. |

## Si les mesures divergent

C'est le cas attendu **avec la police système**, et c'est pour ça que l'essai
se fait avec une police embarquée. `serif` ne désigne pas le même fichier côté
Node et côté navigateur : largeurs différentes, retours à la ligne différents,
deux cartes différentes.

Si elles divergent **malgré une police embarquée identique**, chercher dans cet
ordre : version de `fabric` réellement chargée des deux côtés (le CDN sert la
dernière 7.x, `npm` peut en avoir une autre — les épingler), puis le rendu des
ligatures et du crénage, puis `enableRetinaScaling`.

Conclusion à tirer dans tous les cas : **les polices doivent être des fichiers
que nous embarquons et chargeons explicitement des deux côtés**, jamais un nom
générique. C'est de toute façon ce que l'ADR-004 §9 impose pour les licences.

## Ce que l'essai ne dit pas

Rien sur l'arabe. `fabric` ne fait pas de bidi et la décision est déjà prise
(ADR-004 §9) : la mise en forme reste côté serveur. Essai distinct.

Rien non plus sur la compilation native sous Linux : sous Windows, `npm` livre
un binaire précompilé. La vraie question se pose à la construction de l'image
Docker.
