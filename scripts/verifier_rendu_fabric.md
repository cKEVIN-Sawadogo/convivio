# Banc d'essai — l'identité des deux rendus (ADR-004, étape 1)

> **À lancer sur ta machine, pas dans un bac à sable.** L'environnement où ce
> fichier a été écrit bloque le registre npm : le pari central de l'ADR-004
> n'a donc **pas** été vérifié. Tant que ce banc n'est pas vert, l'architecture
> reste une hypothèse.

## Ce qu'on cherche à prouver

Le même document JSON, rendu par `fabric/node` côté serveur et par `fabric.js`
dans un navigateur, produit **la même image**. Si ce n'est pas vrai, tout
l'ADR-004 change : il faudra soit un autre moteur, soit renoncer à l'aperçu
vivant et n'afficher que des rendus serveur.

C'est la question la plus risquée du chantier. Elle se répond en une heure.

## Préparer

**Version : `fabric@^7`, pas `@6`.** Corrigé le 2026-08-05 après l'essai —
voir §« Ce que l'audit a appris » plus bas. La v6 traîne deux avis de sécurité
qui ne seront jamais corrigés dans cette branche.

```bash
mkdir -p /tmp/essai-fabric && cd /tmp/essai-fabric
npm init -y
npm install fabric@^7
npm audit          # doit annoncer 0 vulnérabilité. Sinon, s'arrêter et relire.
```

**Vérifier d'abord que le point d'entrée serveur existe toujours en v7 :**

```bash
node -e "import('fabric/node').then(m => console.log(Object.keys(m).slice(0,10)))"
```

S'il n'existe plus sous ce nom, tout le reste attend : c'est le point d'entrée
sur lequel repose l'ADR.

### Sous Windows

`npm install` récupère un binaire précompilé et passe sans rien installer
d'autre. **Ça ne prouve rien pour la production**, qui est sous Linux. La
compilation native ne se joue pas ici mais à la construction de l'image
Docker — c'est un essai distinct, à faire avant de s'engager :

```bash
docker run --rm -it node:22-slim bash -c \
  "apt-get update -qq && apt-get install -y build-essential libcairo2-dev \
   libpango1.0-dev libjpeg-dev libgif-dev librsvg2-dev >/dev/null && \
   npm init -y >/dev/null && time npm install fabric@^7"
```

Noter le temps et la taille. Ces paquets devront entrer dans l'image de
production : c'est la première dépendance native du projet.

## Le document d'essai

Il doit contenir les cas durs, pas un carré bleu. Écrire `document.json` :

```json
{
  "version": "6",
  "objects": [
    { "type": "Rect", "left": 30, "top": 30, "width": 1180, "height": 1720,
      "fill": null, "stroke": "#C9A96E", "strokeWidth": 5 },
    { "type": "Textbox", "left": 120, "top": 300, "width": 1000,
      "text": "Marie-Christine Ouédraogo-Kaboré",
      "fontFamily": "serif", "fontSize": 96, "textAlign": "center",
      "fill": "#23190F" },
    { "type": "Textbox", "left": 120, "top": 500, "width": 1000,
      "text": "Un accent, une ligature : æ œ ﬁ — et une espace fine.",
      "fontFamily": "serif", "fontSize": 44, "textAlign": "center",
      "fill": "#6B5B45" },
    { "type": "Circle", "left": 560, "top": 700, "radius": 60,
      "fill": "#C9A96E" }
  ],
  "background": "#FAF3E9"
}
```

## Rendre côté serveur

`rendu.mjs` :

```js
import { StaticCanvas } from 'fabric/node';
import { readFileSync, writeFileSync } from 'node:fs';

const doc = JSON.parse(readFileSync('document.json', 'utf8'));
const canvas = new StaticCanvas(null, { width: 1240, height: 1780 });
await canvas.loadFromJSON(doc);
canvas.renderAll();
writeFileSync('serveur.png', canvas.toBuffer? canvas.toBuffer() : canvas.getNodeCanvas().toBuffer());
console.log('serveur.png écrit');
```

```bash
node rendu.mjs
```

## Rendre côté navigateur

`page.html`, ouverte en local, avec le même `fabric` (version identique, pas
« la dernière ») :

```html
<canvas id="c" width="1240" height="1780"></canvas>
<script type="module">
  import { Canvas } from 'https://cdn.jsdelivr.net/npm/fabric@6/+esm';
  const doc = await (await fetch('document.json')).json();
  const canvas = new Canvas('c');
  await canvas.loadFromJSON(doc);
  canvas.renderAll();
  const a = document.createElement('a');
  a.href = canvas.toDataURL({ format: 'png' });
  a.download = 'navigateur.png';
  a.click();
</script>
```

## Comparer

```bash
# ImageMagick : nombre de pixels différents
compare -metric AE serveur.png navigateur.png diff.png 2>&1
```

## Lire le résultat honnêtement

| Écart | Lecture |
|---|---|
| **0 pixel** | Le pari tient. On continue l'ADR-004 tel quel. |
| **Quelques pixels sur les bords des glyphes** | Anticrénelage différent. Acceptable : l'organisateur ne le verra jamais. À documenter, pas à corriger. |
| **Le texte se place ailleurs, ou revient à la ligne autrement** | **Le pari ne tient pas.** C'est le cas grave, et le plus probable : il vient des polices. Voir ci-dessous. |
| **Formes décalées, tailles différentes** | Problème de conversion ou de DPR. Cherchable, pas bloquant. |

## Le piège prévisible : les polices

`serif` ne désigne pas la même police sur ton serveur et dans ton navigateur.
Une police différente = des largeurs différentes = des retours à la ligne
différents = deux cartes différentes. C'est l'écart le plus probable, et il
n'invalide pas `fabric` — il invalide l'usage des polices système.

Conclusion à en tirer, le cas échéant : **les polices doivent être des
fichiers que nous embarquons**, chargés explicitement des deux côtés
(`registerFont` côté Node, `FontFace` côté navigateur), jamais un nom
générique. C'est de toute façon ce que §9 de l'ADR impose pour les licences.

Relancer l'essai avec une police embarquée avant de conclure quoi que ce soit.

## Ce que l'audit a appris (essai du 2026-08-05)

`npm install fabric@^6` réussit — 68 paquets — et `npm audit` sort **4 avis,
3 hauts et 1 critique**. Le détail compte, parce que tous ne pèsent pas pareil.

**`fabric` ≤ 7.3.1 — deux XSS, et elles concernent l'export SVG**
(`GHSA-hfvx-25r5-qc3w`, `GHSA-w22m-hvvm-xmwx` : échappement des `colorStops`
de dégradé à la sérialisation SVG). Notre chaîne sort du **PNG**, jamais du
SVG : le vecteur n'est pas sur notre chemin. Mais l'avis couvre *toute* la
branche 6 — il n'y aura pas de correctif en 6.x. Rester en v6, c'est porter
un audit rouge à vie.

**`tar` ≤ 7.5.20 — critique**, atteint par `canvas` → `@mapbox/node-pre-gyp`.
Traversée de chemin, poisoning de liens symboliques, dénis de service. Ce sont
des risques **au moment de l'installation**, pas à l'exécution : `node-pre-gyp`
télécharge et extrait une archive pendant `npm install`, donc pendant
`docker build`. Ça ne rend pas le risque nul — ça dit où il se trouve.

**La correction est la même pour les quatre : `fabric@7.4.0`.** « Breaking
change » est sans effet ici : aucune ligne n'est encore écrite. Le bon réflexe
au jour zéro d'une dépendance est de partir de la version saine, pas de
partir vieux et de migrer plus tard.

### Ce que ça dit du coût de la dépendance

L'ADR-004 §2 annonçait « la première dépendance d'exploitation vraiment
coûteuse du projet ». L'audit vient de le chiffrer : 68 paquets et un binaire
natif pour une fonctionnalité. En face, la chaîne actuelle tient sur Pillow,
déjà dans l'image, sans transitive.

La décision ne change pas — deux moteurs de rendu seraient pire — mais elle
s'accompagne désormais de garde-fous écrits (ADR-004 §2.1).

## Ce que l'essai ne dit pas

Il ne dit rien de l'arabe. `fabric` ne fait pas de bidi, et la décision est
déjà prise (ADR-004 §9) : la mise en forme reste côté serveur. À vérifier
séparément, et c'est un essai distinct.
