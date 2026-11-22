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
