# Déploiement — Internationalisation (6 langues)

Récapitulatif des étapes pour pousser et déployer le lot i18n :
interface en 6 langues (FR, EN, ES, PT, AR, ZH), langue par événement
(carte + e-mails), cartes natives arabe/chinois, pages légales FR/EN.

---

## 0. Avant de pousser — vérification rapide

> ⚠️ **Important** : ne pousse **que depuis ta propre machine** (Windows / OneDrive),
> jamais depuis une session de l'assistant. Le montage de l'assistant peut servir
> des copies tronquées des fichiers ; un commit depuis là pourrait supprimer des
> dizaines de clés de traduction sans prévenir.

Ouvre `frontend/src/i18n/locales/fr.js` et vérifie qu'il :

- fait **~540 lignes** (et non ~65),
- se termine par les clés `dp.cardLang…` (et non par `footer.login`).

Si c'est le cas, tout est bon.

Validation optionnelle du frontend :

```bash
cd frontend
npm run build
```

---

## 1. Pousser (depuis ta machine)

```bash
git add -A
git commit -m "i18n: interface 6 langues + langue par evenement (carte + e-mails), cartes natives AR/ZH, pages legales FR/EN"
git push
```

Le `git add -A` inclut aussi les 3 nouveaux fichiers backend :

- `backend/card_i18n.py` — textes de la carte (6 langues)
- `backend/notif_i18n.py` — e-mails de notification (6 langues)
- `backend/migrations/versions/0014_langue.py` — migration de la colonne `langue`

---

## 2. Sauvegarder la base de production (avant de déployer)

À lancer **sur le VPS**, dans le dossier qui contient `docker-compose.prod.yml`,
juste avant le déploiement. La migration est sans danger (elle ajoute seulement
une colonne), mais une sauvegarde fraîche ne coûte rien.

```bash
docker compose -f docker-compose.prod.yml exec -T db \
  pg_dump -U convivio convivio > convivio_backup_$(date +%Y%m%d_%H%M).sql
```

- Crée `convivio_backup_AAAAMMJJ_HHMM.sql` dans le dossier courant.
- Aucun mot de passe demandé (connexion locale dans le conteneur).
- Vérifie qu'il n'est pas vide : `ls -lh convivio_backup_*.sql`

Optionnel — sauvegarder aussi les fichiers générés (invitations, photos) :

```bash
docker run --rm \
  -v "$(docker volume ls -q | grep storage_data)":/data \
  -v "$PWD":/backup alpine \
  tar czf /backup/storage_$(date +%Y%m%d_%H%M).tar.gz -C /data .
```

Restauration (uniquement en cas de besoin) :

```bash
cat convivio_backup_AAAAMMJJ_HHMM.sql | \
  docker compose -f docker-compose.prod.yml exec -T db psql -U convivio -d convivio
```

---

## 3. Déployer

```bash
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

- **`--build` est obligatoire** : le backend a besoin de nouvelles **polices
  système** (Noto arabe + Noto CJK pour les cartes) et de nouvelles **dépendances
  pip** (`arabic-reshaper`, `python-bidi`). Un simple redémarrage sans rebuild ne
  les installerait pas.
- La **migration de base de données s'exécute automatiquement** : la commande du
  conteneur lance `alembic upgrade head` au démarrage. La colonne `langue` est
  ajoutée toute seule (valeur par défaut `fr` pour les événements existants).
- **Tu n'as pas besoin d'installer alembic sur ton PC** : il est embarqué dans
  l'image Docker.

Confirmer que la migration a tourné (données intactes) :

```bash
docker compose -f docker-compose.prod.yml logs backend | grep -i "upgrade\|0014\|langue"
```

Tu dois voir `Running upgrade 0013_accompagnants_max -> 0014_langue`.

---

## 4. Tester en local (optionnel, avant de pousser)

Le backend de dev tourne sur SQLite, donc **pas besoin d'alembic** :

1. Supprime la base de dev : `backend/dev_multitenant.db`
2. Relance le backend → `create_all()` recrée le schéma avec la colonne `langue`.

> Les scripts `.bat` à la racine lancent l'**ancienne** application `src/server`,
> pas le nouveau backend. Ne pas s'en servir pour tester l'i18n.

---

## 5. Vérifications après déploiement

- [ ] Le site s'affiche dans la langue du navigateur ; le sélecteur (icône
      traduction) change toute l'interface et la garde mémorisée.
- [ ] Dans un événement → onglet **Design → Textes** : le menu « Langue de la
      carte et des e-mails » est présent ; l'aperçu de la carte se régénère dans
      la langue choisie.
- [ ] Génère une carte en **arabe** et en **chinois** : le texte fixe (cérémonie,
      programme, « présentez ce QR », etc.) s'affiche dans la bonne langue, sans
      carrés vides. *(Première vérification visuelle à faire après le build, car
      le rendu arabe/police n'a pas pu être testé hors production.)*
- [ ] Pages **Conditions** et **Confidentialité** : français en FR, anglais dans
      les autres langues.
- [ ] Un RSVP déclenche bien l'e-mail à l'organisateur dans la langue de
      l'événement.

---

## Notes

- **E-mail de réinitialisation de mot de passe** : reste en français (lié au
  compte, pas à un événement — hors périmètre de la langue par événement).
- **Repli police** : si une police arabe/CJK manque sur le serveur, le moteur
  retombe sur DejaVu (sans casser la génération) ; le `--build` avec
  `fonts-noto-core` + `fonts-noto-cjk` évite ce cas.
- **Suivi possible** : tonalité/relecture native des traductions AR/ZH par un
  locuteur, si tu veux un rendu parfait sur la carte imprimée.
