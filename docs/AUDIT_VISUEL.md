# Audit visuel : responsivité et accessibilité

Outil : `frontend/outils/audit-visuel.mjs` (Playwright + axe-core, dans un
Chromium réel, sans rien installer dans l'image de production). Consigne de
Christian (2026-11-21) : **une expérience visuelle cohérente, pas une
reproduction exacte des couleurs ; l'accessibilité et le contraste passent
avant la fidélité des teintes.**

## 2026-11-21 — Première mesure (avant toute correction)

26 pages × 7 largeurs (320, 375, 414, 768, 1024, 1440, 1920 px) = 182
mesures, contre un serveur de développement et une base jetable (un
organisateur, une fête de mariage aux noms longs, un invité). axe-core
(WCAG 2.0/2.1/2.2, niveaux A et AA) à 375 et 1440 px. Aucune page en erreur.

**Ce qui est déjà bon :**
- 23 pages sur 26 sans aucun défilement horizontal, de 320 à 1920 px :
  vitrine, page invité (ouverture, carte, programme), démo, connexion,
  espace de la fête, scanner, mes fêtes ;
- axe ne relève ni titre manquant, ni champ sans étiquette, ni image sans
  texte alternatif, ni lien vide.

**Ce qui est à corriger :**

| Constat | Où | Mesure | Correction prévue |
|---|---|---|---|
| Défilement horizontal | création (étapes 1 à 3) | 336 px de contenu à 320, 378 à 375 | le menu du compte dans l'en-tête de la création déborde de 15 px : le laisser passer sous le titre ou se réduire à l'initiale |
| Contraste 2,4 à 2,6:1 | « Toucher pour ouvrir » (ouverture de la page invité, démo, aperçu de l'étape 2) | texte de 12 px à opacité 0,7 qui respire jusqu'à 0,3 | **défaut du lot 3** : texte à pleine encre ; la respiration passe sur un trait discret, pas sur le texte |
| Contraste 3,7:1 | accueil, vignette « baptême » | bleu #4d7fb3 sur sable, 18 px | bleu plus sombre (≥ 4,5:1), même famille |
| Contraste 1,4:1 | « Comment ça marche », grands numéros décoratifs | #e3d3b0 sur ivoire, 64 px | décoratifs (masqués aux lecteurs d'écran), mais à peine visibles : les porter à ≥ 3:1 |
| Zone de défilement inaccessible au clavier | création, barre des étapes | `nav` qui défile sans pouvoir recevoir le focus | la rendre focalisable (ou supprimer le défilement à 320 px) |
| Cibles de 22 px de haut | pied de page public (Confidentialité, Conditions, Devenir artisan…) | < 24 px (WCAG 2.2, 2.5.8) | hauteur minimale de 24 px (44 px visés) |
| Cible de 17 px de haut | connexion, « Utiliser un mot de passe » | bouton-lien | hauteur minimale de 44 px |

**Faux positifs écartés :** les cases à cocher de 18 à 20 px de la création
et des réglages sont dans leur étiquette, qui se touche entière (WCAG 2.5.8
compte la zone de l'étiquette) ; l'outil a été corrigé en conséquence.

**Non mesuré par l'outil :** l'ordre de lecture, l'arabe (droite à gauche),
le zoom à 200 %, le thème sombre du système, et un vrai téléphone.

**Points de rupture** : 13 valeurs différentes dans les CSS (560 à 900 px),
presque toutes « de l'ordinateur vers le téléphone ». À ramener à trois,
déclarées dans les jetons, lors des corrections.

## 2026-11-22 — Les sept points corrigés, nouvelle mesure

| Point | Correction |
|---|---|
| Création : défilement horizontal à 320/375 px | en-tête du compte : la gauche cède, la droite ne rétrécit plus, le libellé s'abrège (`mises-en-page.css`) |
| « Toucher pour ouvrir » à 2,5:1 (défaut du lot 3) | texte à pleine encre ; un trait de 28 px respire dessous (`invite/page.css`) |
| Vignette baptême à 3,7:1 | `--bapteme-fonce` (5,9:1), même famille |
| Grands numéros à 1,4:1 | nouveau jeton `--papier-numero` #a3834a (3,3:1 sur ivoire, 3,6:1 sur blanc), même famille dorée ; gardé par `@contraste` dans jetons.css (mutation : le test tombe) |
| Barre des étapes inaccessible au clavier | `tabIndex={0}` et contour de focus |
| Liens du pied de page à 22 px | zone tactile de 44 px |
| « Utiliser un mot de passe » à 17 px | zone tactile de 44 px |

**Mesure après correction** (182 mesures, mêmes pages, mêmes largeurs) :
**0 défilement horizontal**, **0 violation axe** (WCAG 2.0/2.1/2.2 A et AA),
aucune cible visible sous 24 px (les deux restantes étaient des champs masqués
à dessein ; l'outil les ignore désormais). `npm test` 195 / 195, build.

**Reste à faire** (non commencé) : ramener les 13 points de rupture à trois ;
vérifier l'ordre de lecture, l'arabe (RTL), le zoom à 200 % et le thème sombre
du système ; un vrai téléphone (iPhone et Android d'entrée de gamme).

## 2026-11-22 — Le chantier terminé

**Points de rupture : trois.** 560 px (téléphone), 900 px (tablette, petit
portable), 1200 px (écran large), écrits dans `ui/jetons.css`. Les 18 valeurs
d'avant (380 à 1180 px) ont été montées au point supérieur : une règle de
petit écran s'applique un peu plus largement, jamais moins.
`tests/responsive.test.mjs` refuse toute autre valeur (mutation : une
`max-width: 700px` ajoutée fait tomber le test), interdit le zoom bloqué
(`user-scalable=no`), et exige la règle de base des images.

**Images** : il n'y avait AUCUNE règle de base qui retienne une image dans
son conteneur (point de la liste de contrôle). `img, video { max-width: 100%;
height: auto; }` dans `ui/convivio.css`.

**L'outil mesure désormais aussi** : 560, 640 (un écran de 1280 px zoomé à
200 %, WCAG 1.4.4) et 900 px ; l'arabe (droite à gauche) sur 7 pages ; le
thème sombre du système ; l'ordre de lecture (titres, zones de la page).

**Trouvé par ces nouvelles mesures, corrigé :**
- l'étape 2 de la création n'avait pas de titre de page (h1), et l'aperçu y
  insérait une seconde zone principale (`main`) : l'aperçu est désormais
  « incrusté » (un simple bloc) ;
- l'onglet « Confidentialité » n'avait pas de titre de page ;
- **défaut du lot 4** : la clause « Ma propre carte » avait été écrite dans
  le BROUILLON de la page légale (`?brouillon=1`), invisible des visiteurs.
  Elle est maintenant dans les conditions en vigueur, article 5 (fr, en).

**Mesure finale** (326 mesures : 26 pages × 10 largeurs, plus l'arabe, le
sombre et la lecture) : **0 erreur, 0 défilement horizontal, 0 cible sous
24 px, 0 violation WCAG A/AA**. Une remarque de bonne pratique reste, hors
norme : le lien « Aller au contenu » de la démo est hors des zones de la
page — c'est la place d'un lien d'évitement ; gardé.

`npm test` 198 / 198 ; `npm run build`.

**Ce que l'outil ne peut pas faire : le vrai téléphone.** À faire par
Christian, sur un iPhone et un Android d'entrée de gamme :
1. la page d'un invité de test : l'ouverture (fluide ?), « Passer », la
   carte, « Je serai là », la carte d'entrée ;
2. la même page avec le téléphone en arabe ;
3. la création d'une fête jusqu'à l'étape 2, l'aperçu « Voir comme » ;
4. le scanner : ouvrir, scanner un QR, chercher un nom ;
5. agrandir le texte du téléphone au maximum : rien ne doit se couvrir.


## Les écrans des lots V1 et V2 (2026-11-23)

Question de Christian : « les critères de responsivité ont-ils été respectés
pour ces écrans ? » — Réponse honnête : **pas avant cette mesure**. Seul le
test statique des points de rupture avait tourné.

- L'outil a été mis à jour : la page invité s'ouvre par son lien SIGNÉ (un
  lien nu mène désormais à « lien à renouveler », audit de sécurité H1) ;
  la fête d'audit est REMPLIE (ordre de passage, hébergement aux noms longs,
  covoiturage, surprise, co-organisateur) ; + les pages Compte et Rejoindre.
  28 pages × 10 largeurs + axe : 350 mesures.
- **Premier passage** : défilement horizontal du Programme à 320-375 px
  (hébergements en ligne flexible, +28 à +36 px), lien « Réserver » 20 px de
  haut et contraste 1,9:1 (or sur papier), flèches de l'ordre de passage
  13 px de large, un bouton de la page Compte dépassant d'1 px à 320 px,
  lien « Covoiturage » 20 px de haut. Tous corrigés (styles commentés).
- **Passages suivants** : 0 défilement horizontal, 0 débordement, 0 cible
  < 24 px. axe signalait encore le lien « Covoiturage » « partiellement
  recouvert » : la barre d'onglets collée en bas de l'espace invité.
  Corrigé par `scroll-padding-bottom` ; prouvé par
  `outils/verif-barre-onglets.mjs` (amené en vue, le lien s'arrête au-dessus
  de la barre ; sans la marge, il reste dessous — le contrôle tombe).
  axe peut encore le signaler sur la capture au chargement (le lien est
  alors réellement sous la barre, comme tout ce qui est en bas d'une page
  plus haute que l'écran) : limite de la capture, pas du parcours.
- Un essai de contrôle « une page » a été **retiré** : cassé exprès, il ne
  tombait pas — il ne prouvait rien.
- **`/demo`, axe « region » sur le lien d'évitement — corrigé.** Cause : le
  bandeau « Démonstration » (et ses liens) précédait le lien « Aller au
  contenu », rendu par l'espace invité ; il n'était plus le premier élément
  atteint au clavier, et axe ne le reconnaissait plus comme lien
  d'évitement. La démo place désormais son lien AVANT le bandeau, l'espace
  invité n'en ajoute pas (`evitement={!demo}`). Vérifié dans Chromium : un
  seul lien, premier élément atteignable, axe sans violation à 375 et
  1440 px ; remis dans l'ancien ordre, axe « region » revient. Banc jsdom :
  un seul lien d'évitement dans l'espace invité, aucun dans celui de la
  démo.
- **Non vérifié** : un vrai téléphone ; le mode sombre et l'arabe pour ces
  écrans (l'outil a des variantes, pas relancées ici).


> **Correction du 2026-11-23** (voir `AUDIT_ACCES.md` §8) : les variantes
> « sombre » de cet outil émulent `prefers-color-scheme: dark`, que les pages
> de la refonte ne suivent pas (ambiances fixes, nuit ou ivoire). Elles ont
> mesuré la même apparence qu'en clair.
