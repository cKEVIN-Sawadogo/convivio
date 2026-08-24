# Service de rendu des cartes

Rend la **zone d'annonce** d'une carte en PNG. Rien d'autre.

## Ce qu'il ne fait pas — et c'est l'essentiel

Il ne pose pas le QR. Il ne connaît ni la base, ni les invités, ni les clés
HMAC, ni le stockage. **Il ne sort pas sur le réseau.**

Le bloc d'accès — QR signé, nom, code — est tamponné ensuite par Pillow, côté
Python. C'est la frontière de registre de l'ADR-004 §3 rendue physique : le
registre A ne traverse jamais cette dépendance. Compromis, ce service ne
pourrait ni forger un QR, ni lire une liste d'invités, ni joindre quoi que ce
soit.

C'est aussi pourquoi les **images arrivent déjà inlinées** par l'appelant :
un service qui ne va rien chercher est un service dont le confinement est réel
et pas décoratif.

## Contrat

```
POST /rendre
{
  "document": { ... },          // validé par carte_document.valider()
  "face": "recto",
  "ppp": 150,
  "images": { "evt_1/photo.jpg": "data:image/jpeg;base64,..." }
}
→ 200 image/png     (en-tête X-Taille : « 620x874 »)
→ 400 document ou conversion invalide
→ 413 corps trop volumineux
→ 504 rendu trop long
```

```
GET /sante → { "ok": true, "polices": 12 }
```

## Polices

Déposer les fichiers dans `polices/`, **nommés d'après la famille** :
`cormorant_bold.ttf` déclare la famille `cormorant_bold`.

La liste doit couvrir exactement celle de `carte_document.POLICES`. **Le
service refuse de démarrer s'il en manque une** — parce que fabric retomberait
silencieusement sur une autre fonte, et que le rendu cesserait alors de
correspondre à ce que l'organisateur a validé. Un service qui démarre en
mentant est pire qu'un service qui ne démarre pas.

Licences : SIL OFL uniquement (ADR-004 §9). Pas de police système, pas de
Microsoft — l'image se redistribue.

## Développement

```bash
npm install
node serveur.mjs

curl -X POST localhost:5001/rendre \
  -H 'Content-Type: application/json' \
  -d @exemple.json --output carte.png
```

## Règles qui ne se négocient pas

1. **Jamais `toSVG()`.** Les deux XSS connues de fabric sont dans la
   sérialisation SVG. Cette chaîne sort du PNG (ADR-004 §2.1).
2. **`npm ci`, jamais `npm install` en production.** Le lockfile fait foi,
   comme `requirements.lock`. Une version qui glisse et le rendu serveur cesse
   de correspondre à celui de l'éditeur.
3. **Aucune dépendance hors `fabric`.** Le serveur HTTP est celui de Node. Une
   dépendance de confort ici serait une dette d'exploitation à vie.
4. **Pas de réseau sortant, système de fichiers en lecture seule, utilisateur
   non privilégié.** À faire respecter par `docker-compose`, pas seulement par
   la bonne volonté du code.

## Ce qui n'est pas encore fait

- **Les ornements.** `document-vers-fabric.mjs` lève une erreur explicite au
  lieu de les ignorer : une carte à laquelle il manque un élément, validée par
  un organisateur qui ne saura jamais pourquoi son dessin a disparu, serait
  pire qu'un refus franc. À implémenter avant les modèles du socle.
- **L'arabe.** Le texte doit être mis en forme côté Python (reshaper + bidi)
  avant d'arriver ici — fabric ne fait pas de bidi (ADR-004 §9).
- **Le tampon Pillow du bloc d'accès**, côté Python.
- **Les tests de non-régression visuelle** : chaque modèle × chaque langue,
  comparés à des images de référence.
