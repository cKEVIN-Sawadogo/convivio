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

1. ~~Les textes par langue~~ — **FAIT** (voir §7).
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

### 5·b Fait le 2026-12-01 (avec Christian, dans son Chrome)

- **Search Console** : propriété **Domaine** `conviviotech.com`, compte
  `contact@conviviotech.com`. Validée par un enregistrement TXT
  `google-site-verification=…` chez Namecheap (BasicDNS). Les enregistrements
  TXT existants (SPF, Brevo, Zoho) n'ont pas été touchés. **Ne jamais
  supprimer cet enregistrement** : Google retirerait l'accès.
- **Sitemap** envoyé : « Opération réussie », 15 pages découvertes.
- **Indexation demandée** pour `/`, `/fetes/mariage`, `/tarifs`,
  `/comment-ca-marche` et `/fetes/bapteme`. L'accueil passe le test en direct
  (« Google a accès à cette URL », indexable). L'« erreur serveur 5xx »
  affichée dans l'index datait du rideau (503 voulu).
- **Confidentialité** : une adresse `/i/…` répond « bloquée par robots.txt »
  au test en direct ; Googlebot n'y entre pas.
- **Bing Webmaster Tools** : site importé depuis la Search Console (accès en
  lecture seule autorisé par Christian) et sitemap soumis (« en traitement »).
- **Résultats enrichis** (accueil) : « Organisation », 1 élément valide.
- **PageSpeed Insights, mobile** (accueil) : 100 / 100 / 100 / 100.

Reste : la fiche Google Business (facultative) ; les adresses par langue
(`/en/…`, `hreflang`) ; les liens entrants et le contenu (§5).

## 6. Non vérifié

Le rendu réel par Googlebot (outil d'inspection d'URL de la Search Console,
après le rideau) ; les signaux Web essentiels chez de vrais visiteurs ; la
validation des données structurées par l'outil de Google (Rich Results
Test) ; la configuration nginx en production (testée par la logique, pas
servie) — `fumee.sh` devrait vérifier qu'une page publique renvoie son
propre titre.


## 7. Les textes par langue (2026-11-23) — fait, non commité

- `outils/paquets-langues.mjs` génère un paquet par langue
  (`src/i18n/paquets/<langue>.js`, NON versionné : `npm run dev`, `build`
  et `test` le lancent d'abord ; `npm run build` aussi dans Docker). Les
  sources ne changent pas (`i18n/locales`, `textes/`).
- `src/i18n/dictionnaires.js` : le français inclus d'office (défaut, repli
  ultime) ; les cinq autres langues chargées à la demande, avec l'anglais
  (leur repli). Un visiteur dans une autre langue attend SON paquet : il ne
  voit jamais le français s'afficher puis changer. `setLangue` charge, puis
  bascule.
- Fichier principal : **804 → 400 Ko**. Une page en français ne télécharge
  aucun autre paquet ; l'anglais pèse 152 Ko, à la demande.
- Vérifié dans Chromium : français (aucun paquet de plus), passage à
  l'anglais (le paquet anglais seul), visiteur en arabe (droite à gauche dès
  le premier affichage, sans français fugace).
- **Vitesse** (même mesure qu'au §2) : contenu affiché en **2,8 à 3,7 s**
  (était 4,2 à 5,9 s) — de « mauvais » à « à améliorer ».
- Tests : la règle de repli est désormais testée POUR DE VRAI (on charge
  l'espagnol, une clé que seul l'anglais traduit tombe sur l'anglais) au
  lieu de relire le source ; un test refuse qu'une autre langue que le
  français redevienne incluse d'office (prouvé en cassant).
  Frontend 215 tests.
- **Reste pour « bon » (≤ 2,5 s)** : les polices (l'arabe et le chinois
  seulement dans ces langues, les autres servies par Convivio), le « saut »
  de certaines pages (CLS 0,13 à 0,24), le préchargement limité aux pages
  publiques.

## 8. Les polices, les sauts, le préchargement (2026-11-23) — fait, non commité

- **Polices servies par Convivio** (`src/ui/polices.css`, `public/polices/`,
  licence OFL) : Cormorant Garamond (droit, italique) et Outfit, polices
  VARIABLES en caractères latins — 3 fichiers, 112 Ko —, annoncées dès le
  début du HTML (`<link rel="preload">`). Plus de feuille Google qui bloque
  l'affichage, plus de deux connexions supplémentaires.
- **L'arabe et le chinois** ne se chargent que dans ces langues (la police
  chinoise, ~120 Ko, partait sur chaque page française pour un caractère du
  sélecteur de langue).
- **Préchargement** limité aux pages publiques (était ~50 écrans, console et
  administration comprises).
- **Résultat** : 321 Ko téléchargés par page publique (était 606 à 738).
  Sauts : Tarifs 0,10 → 0,017 ; Aide 0,13 → 0,002 (bon ≤ 0,1).
- **Mesure, honnêtement** : avec le processeur ralenti 4×, la mesure varie
  trop sur cet ordinateur (2,4 à 9 s pour une même page) pour comparer deux
  versions. `mesure-vitesse.mjs` prend désormais la MÉDIANE de 5 passages et
  permet `CPU=1` (réseau 4G lente seul, stable à ±0,1 s) : **contenu affiché
  en 2,1 s sur les cinq pages mesurées — « bon »**. Annoncer ou non la
  police des titres n'y change rien (A/B, médianes égales).
- **« Comment ça marche » sautait encore (CLS 0,229) — cause trouvée et
  corrigée.** C'ÉTAIT bien une police, mais pas celle que je croyais :
  l'ITALIQUE de Cormorant (un fichier à part), utilisé par une partie des
  grands titres, n'était pas annoncé ; il ne partait qu'au premier affichage
  et le titre se recomposait ~500 ms plus tard. Mes vérifications
  précédentes ne regardaient que le Cormorant droit — d'où la conclusion
  « ce n'est pas la police », FAUSSE, écrite ici plus haut. Pistes écartées
  en chemin, par la mesure : une fuite de styles des pages préchargées
  (aucune règle étrangère ne touche la page), la barre de défilement (la
  largeur ne change pas). L'italique est annoncé : **CLS 0,000** sur
  Comment ça marche, Tarifs et Aide. `tests/polices.test.mjs` exige que
  CHAQUE police servie soit annoncée (prouvé en cassant).
- **Toutes les pages publiques** (réseau 4G lente, médiane de 3) : contenu
  affiché en **2,2 à 2,3 s — « bon »**, CLS 0 partout ; la démonstration
  2,7 s (« à améliorer » : elle charge en plus la page invité et ses
  données).
- **Non vérifié** : les signaux Web essentiels chez de vrais visiteurs (Search
  Console, après le rideau) ; un vrai téléphone Android d'entrée de gamme.
