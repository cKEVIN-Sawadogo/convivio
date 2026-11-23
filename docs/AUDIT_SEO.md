# Audit du référencement (SEO) — 2026-11-23

Le site est derrière le **rideau** (503) : Google ne l'indexe pas tant qu'il
n'est pas levé. Ce qui suit prépare le jour où il le sera.

## 1. Ce qui existait (ADR-010, 2026-11-19)

`robots.txt` (pages privées interdites), `sitemap.xml` (15 pages publiques,
gardé par `tests/seo.test.mjs`), `X-Robots-Tag: noindex` posé par Caddy sur
les pages privées, titres et descriptions par page dans six langues
(`textes/seo.js`), posés dans le navigateur (`routes/seo.js`).

## 2. Constats

1. **Toutes les adresses recevaient le même HTML** : même titre (« Invitations
   & contrôle d'accès »), même description — qui parlait encore de
   « conférences et concerts », d'avant le recentrage. Les bons titres
   n'arrivaient qu'après le JavaScript : Google les voit en différé, Bing en
   partie, les aperçus WhatsApp / LinkedIn / Facebook jamais.
2. **Aucune adresse canonique, aucune donnée structurée** (schema.org).
3. **La vitesse** (`outils/mesure-vitesse.mjs` : téléphone, processeur ÷ 4,
   4G lente 1,6 Mb/s, cache vide) : le contenu n'apparaît qu'en **4,2 à
   5,9 s** (Google : « bon » ≤ 2,5 s) ; certaines pages « sautent » au
   chargement (CLS 0,10 à 0,25 ; bon ≤ 0,1).
   Causes relevées fichier par fichier :
   - **MUI, emotion, le sélecteur de date et dayjs** chargés sur chaque page
     pour des composants que plus aucun écran n'affiche — RETIRÉS (§3) ;
   - **les textes des six langues** dans le fichier principal : ~700 Ko des
     804 Ko restants (un visiteur francophone télécharge aussi l'anglais,
     l'espagnol, le portugais, l'arabe, le chinois) ;
   - **les polices Google** bloquent l'affichage ; la police CHINOISE
     (~120 Ko) est téléchargée sur une page française, pour un caractère du
     sélecteur de langue ;
   - **le préchargement** de ~50 écrans (console, administration comprises)
     occupe le réseau quand la page en a besoin.

## 3. Fait (non commité)

- **Une page HTML par page publique** (`outils/pages-seo.mjs`, lancé par
  `npm run build`) : titre, description, adresse canonique, aperçu de partage
  (Open Graph, Twitter), données structurées (Organization et WebSite sur
  l'accueil, fil d'Ariane ailleurs). L'accueil est servi à part
  (`index-accueil.html`) pour que les pages privées n'héritent pas de son
  adresse canonique ; nginx sert chaque page SANS redirection vers
  « /tarifs/ ». L'adresse canonique suit aussi la navigation interne.
- `index.html` (secours des pages privées) : titre et description du
  recentrage.
- **MUI, emotion, le sélecteur de date et dayjs retirés de la racine** :
  fichier principal 948 → 804 Ko (311 → 267 Ko compressé). Aucun écran ne
  change (frontend 214 tests).
- Préchargement : après le chargement complet, et jamais en 2G/3G ni en mode
  « économie de données ».
- Tests : `tests/pages-seo.test.mjs` (titres uniques, canonique, données
  structurées valides, rien ne peut fermer leur balise, secours neutre) —
  3 mutations, 3 tombées.

## 4. À faire — par ordre de gain

1. **Les textes par langue** : ne charger que la langue du visiteur
   (≈ −550 Ko). Le plus gros levier de vitesse ; touche l'i18n de tout le
   site — un lot à part, avec ses tests.
2. **Les polices** : ne charger l'arabe et le chinois qu'en arabe et en
   chinois ; servir Cormorant et Outfit depuis Convivio, préchargées ; régler
   le « saut » (CLS) qu'elles provoquent.
3. **Le préchargement** : seulement les pages publiques proches (pas la
   console ni l'administration).
4. **Les langues dans Google** : aujourd'hui une seule adresse par page,
   la langue suit le navigateur → Google n'indexe que le français. Des
   adresses par langue (/en/…) avec `hreflang` ouvriraient l'anglais, le
   portugais… — un choix de produit.
5. Remesurer avec `mesure-vitesse.mjs` après chaque étape.

## 5. Ce que seul Christian peut faire (le jour du rideau levé)

- **Google Search Console** : vérifier le domaine (enregistrement DNS TXT),
  soumettre `https://conviviotech.com/sitemap.xml`, suivre la couverture et
  les signaux Web essentiels mesurés chez les vrais visiteurs.
- **Bing Webmaster Tools** (importe la Search Console en un clic).
- **Fiche Google Business** si Convivio a une adresse d'entreprise.
- **Liens entrants** : partenaires (salles, traiteurs, photographes de
  l'annuaire), associations de la diaspora, articles invités ; un lien
  « Créé avec Convivio » discret sur la page publique d'une fête (à décider).
- **Contenu** : des guides utiles (« faire-part de mariage africain »,
  « organiser une dot », « invitation de baptême ») — ce que les gens
  cherchent vraiment.

## 6. Non vérifié

Le rendu réel par Googlebot (outil d'inspection d'URL de la Search Console,
après le rideau) ; les signaux Web essentiels chez de vrais visiteurs ; la
validation des données structurées par l'outil de Google (Rich Results
Test) ; la configuration nginx en production (testée par la logique, pas
servie) — `fumee.sh` devrait vérifier qu'une page publique renvoie son
propre titre.
