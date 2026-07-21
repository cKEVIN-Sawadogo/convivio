# La barre Convivio — notre charte d'excellence

> Ce document n'est pas une liste de vœux. C'est la barre qu'on franchit avant
> d'écrire « c'est prêt ». On la relit à chaque fonctionnalité. Si un point
> n'est pas tenu, ce n'est pas fini — ou c'est un choix assumé et écrit.
>
> Principe fondateur : **irréprochable là où ça compte, mémorable là où ça touche.**

---

## 1. La règle des trois registres

Toute fonctionnalité tombe dans l'un de ces registres. On ne les traite pas pareil.

**Registre A — La fiabilité ennuyeuse (là où la vie des gens est en jeu).**
Le scan à la porte le jour J, le paiement, le contrôle d'accès, la sauvegarde,
la purge RGPD. Ici, **zéro fantaisie**. On vise la prévisibilité totale :
le même geste donne le même résultat, même hors-ligne, même à 4h du matin,
même quand le réseau de la salle sature. L'originalité n'a rien à y faire —
un scanner qui « surprend » est un scanner qui trahit. La touche d'excellence,
ici, c'est le garde-fou invisible : on refuse un paiement qu'on ne peut pas
honorer plutôt que de débiter dans le vide.

**Registre B — L'émotion (là où naît le souvenir).**
La carte d'invitation, la galerie, le mur de souvenirs, la relance
anniversaire, la page publique de l'événement. Ici vit **la touche d'âme** :
le supplément qui fait qu'un invité se dit « je veux le même pour mon mariage ».
C'est le seul registre où l'originalité est un devoir — mais une originalité
qui sert l'émotion, jamais une décoration gratuite.

**Registre C — Le quotidien de l'organisateur (là où on gagne sa confiance).**
Le tableau de bord, l'import de liste, l'envoi groupé, les statistiques.
Ici, l'excellence est **la fluidité** : moins de clics, des états clairs,
rien qui fasse douter. L'originalité se niche dans les petits soulagements —
un compteur qui rassure, un tri qui devine ce qu'on cherche.

---

## 2. La définition de « fini » (checklist non négociable)

Une fonctionnalité n'est livrée que si **tous** ces points sont cochés — ou
qu'un manquement est écrit noir sur blanc dans la PR avec sa justification.

- [ ] **Le détail invisible.** État de chargement soigné. Message d'erreur en
      langage humain (jamais une trace technique). Le vide a un état pensé
      (« Soyez le premier à… »), pas un blanc. Le cas « ça a raté » est aussi
      soigné que le cas « ça a marché ».
- [ ] **La réversibilité.** Toute action destructive prévient avant, ou se
      défait après. On ne surprend jamais l'utilisateur avec une perte.
- [ ] **La fiabilité dégradée.** Que se passe-t-il sans réseau ? Si le
      fournisseur externe tombe ? Si on rejoue deux fois ? (idempotence)
      La réponse doit être « rien de grave », par conception.
- [ ] **L'accessibilité.** Contraste suffisant, cibles tactiles ≥ 44px,
      `aria-label` sur les actions icônes, navigation clavier, RTL pour l'arabe.
- [ ] **Les 6 langues.** Aucune chaîne codée en dur. Parité i18n vérifiée par
      test (front `parite.test.mjs` + emails `notif_i18n`). Une clé absente
      dans une langue = un test rouge.
- [ ] **La vie privée par conception.** Toute donnée personnelle a une durée de
      conservation, une base légale, et part à la purge. Pas de PII dans les
      URL, les logs, l'analytics. Consentement explicite là où il le faut.
- [ ] **Les tests.** Le chemin nominal ET les chemins tordus (abus, doublon,
      quota, non-autorisé). Un correctif s'accompagne du test qui l'aurait
      attrapé. La CI reste verte.
- [ ] **La touche d'originalité (registre B et C).** Une chose, une seule,
      qui fait sourire ou qui soulage — et qui sert l'utilisateur. Si on n'en
      trouve pas, c'est peut-être que la fonctionnalité mérite mieux.

---

## 3. Le goût : savoir retenir sa main

L'excellence n'est pas l'accumulation. Le choix le plus raffiné est souvent la
sobriété. Trois garde-fous contre le sur-raffinement :

- **L'originalité au service, jamais en vitrine.** Une animation qui ralentit
  le scan, un dégradé qui nuit à la lisibilité, une fonctionnalité « cool »
  que personne n'a demandée : à couper. La question n'est pas « est-ce
  impressionnant ? » mais « est-ce que ça aide la personne devant l'écran ? ».
- **Pas de dépendance gratuite.** On réutilise la pile existante (Flask,
  Postgres, Redis, R2, Stripe, Brevo) avant d'en importer une nouvelle. Une
  dépendance, c'est une dette d'exploitation à vie. (cf. dHash en Pillow pur
  plutôt qu'`imagehash` + numpy.)
- **La preuve avant le code.** Aucune grosse fonctionnalité ne démarre sans que
  son déclencheur soit atteint (données pilote, marge chiffrée, avis juridique).
  Construire ce qui ne sert pas est le contraire de l'excellence : c'est du
  gaspillage soigné.

---

## 4. Ce que « excellent » a déjà voulu dire ici

Pour que la barre soit tangible, quelques exemples tirés du produit :

- **Le QR signé par événement (HMAC).** Une invitation ne peut être ni
  falsifiée ni réutilisée ailleurs. Le détail technique qui devient l'argument
  de vente central. *(Registre A, excellence par la conception.)*
- **La page de retour de paiement honnête (PAY-03).** On n'annonce « merci »
  que si le serveur a confirmé — trois états francs plutôt qu'un check vert
  menteur. *(Registre A, le refus de la fausse bonne nouvelle.)*
- **La purge RGPD qui prévient à J-14 et garde les stats agrégées.** La
  contrainte légale transformée en point de contact de rétention. *(Registre C,
  la contrainte devenue attention.)*
- **La relance anniversaire J+365.** Le pied de l'email rappelle la purge des
  photos à 13 mois : on protège l'utilisateur en même temps qu'on le fait
  revenir. *(Registre B, l'émotion et le soin dans le même geste.)*
- **Le garde-fou anti « paiement sans livraison » du livre photo.** Le bouton
  se désactive plutôt que d'encaisser sans pouvoir honorer. *(Registre A,
  l'excellence est parfois un bouton grisé.)*

---

## 5. Le rituel

1. **Avant de commencer** une fonctionnalité : dans quel registre suis-je ?
   Quelle est la touche d'originalité juste (ou le choix de sobriété) ?
2. **Avant de dire « fini »** : relire la checklist du §2, point par point.
3. **En revue** : un manquement non écrit est un bug. Un « on verra plus tard »
   se consigne dans `AUDIT_CONVIVIO.md` ou la `ROADMAP.md`, jamais dans l'oubli.

> Dernière mise à jour : 2026-07-20. Charte vivante : on l'affine quand
> l'expérience nous apprend une nouvelle exigence.
